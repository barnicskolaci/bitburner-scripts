import type { NS } from '../types/NetscriptDefinitions.js';

import { getNsDataThroughFile, getFilePath, getConfiguration, instanceCount, log, getErrorInfo } from '../helpers.js'

const argsSchema = [
    ['spawn-delay', 50], // Delay to allow time for `installBackdoor` to start running before a we connect back to 'home' and optionally start backdooring the next server
    ['reserved-home-ram', 22], // Don't spawn additional backdoor scripts if home free ram dips below this amount (each parallel backdoor consumes 3.6 GB)
] as const;

function parseNumberResult(value: unknown): number {
    if (typeof value !== 'number') throw new TypeError('Expected a number from the game API.');
    return value;
}

function parseStringArrayResult(value: unknown): string[] {
    if (!Array.isArray(value) || !value.every((entry: unknown) => typeof entry === 'string'))
        throw new TypeError('Expected server names from the game API.');
    return value;
}

function parseNumberRecordResult(value: unknown): Record<string, number> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError('Expected a number record.');
    const result: Record<string, number> = {};
    for (const [key, entry] of Object.entries(value)) {
        if (typeof entry !== 'number') throw new TypeError('Server hacking levels must be numeric.');
        result[key] = entry;
    }
    return result;
}

function parseBooleanRecordResult(value: unknown): Record<string, boolean> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError('Expected a boolean record.');
    const result: Record<string, boolean> = {};
    for (const [key, entry] of Object.entries(value)) {
        if (typeof entry !== 'boolean') throw new TypeError('Server root flags must be boolean.');
        result[key] = entry;
    }
    return result;
}

interface BackdoorAutocompleteData {
    flags(schema: Array<[string, string | number | boolean | string[]]>): unknown;
}

export function autocomplete(data: BackdoorAutocompleteData, args: string[]): string[] {
    Reflect.apply(data.flags, data, [argsSchema]);
    return [];
}

/** Scan all servers, backdoor anything that can be backdoored, and leave a file to indicate it's been done
 * Requires: SF-4.1 **/
/** @param {NS} ns **/
export async function main(ns: NS): Promise<unknown> {
    let notAtHome = false;
    try {
        const options = getConfiguration(ns, argsSchema);
        if (!options) return;

        // Prevent multiple instances of this script from being started
        if (await instanceCount(ns, "home", false, false) > 1)
            return log(ns, 'Another instance is already running. Shutting down...');

        const spawnDelay = options['spawn-delay'];

        const servers: string[] = ["home"];
        const routes: Record<string, string[]> = { home: ["home"] };
        const myHackingLevel = await getNsDataThroughFile(ns, 'ns.getHackingLevel()', null, [], false, 5, 50, false, parseNumberResult);
        // Scan all servers and keep track of the path to get to them
        ns.disableLog("scan");
        for (let i = 0; i < servers.length; i++) {
            const server = servers[i];
            if (server === undefined) continue;
            const connectedServers = await getNsDataThroughFile(ns, `ns.scan(ns.args[0])`, null, [server], false, 5, 50, false, parseStringArrayResult);
            for (const next of connectedServers) {
                if (servers.includes(next)) continue;
                const parentRoute = routes[server];
                if (!parentRoute) continue;
                servers.push(next);
                routes[next] = parentRoute.slice();
                routes[next].push(next);
            }
        }

        // Keep owned servers in the scan routes and exclude them from the target list.
        const hackableServers = await getNsDataThroughFile(ns,
            'ns.args.filter(host => !ns.getServer(host).purchasedByPlayer)',
            '/Temp/backdoor-unowned-servers.txt', servers, false, 5, 50, false, parseStringArrayResult);
        if (hackableServers.length === 0) return;

        // Get the required hacking level of each server
        const dictRequiredHackingLevels = await getNsDataThroughFile(ns,
            `Object.fromEntries(ns.args.map(server => [server, ns.getServerRequiredHackingLevel(server)]))`,
            '/Temp/getServerRequiredHackingLevel-all.txt', hackableServers, false, 5, 50, false, parseNumberRecordResult);
        // Get the root status for each server
        const dictRootAccess = await getNsDataThroughFile(ns,
            `Object.fromEntries(ns.args.map(server => [server, ns.hasRootAccess(server)]))`,
            '/Temp/hasRootAccess-all.txt', hackableServers, false, 5, 50, false, parseBooleanRecordResult);

        ns.print(`${hackableServers.length} not-owned servers on the network.`);
        ns.print(`${hackableServers.filter(s => dictRootAccess[s]).length} servers are currently rooted.`);
        ns.print(`${hackableServers.filter(s => myHackingLevel > (dictRequiredHackingLevels[s] ?? Number.NaN)).length} servers are within our hack level (${myHackingLevel}).`);
        ns.print(`${hackableServers.filter(s => myHackingLevel > (dictRequiredHackingLevels[s] ?? Number.NaN) && dictRootAccess[s] === true).length} rooted servers are within our hack level (${myHackingLevel})`);

        // Get the set of servers that do not yet have a backdoor installed
        let toBackdoor = await getNsDataThroughFile(ns,
            `ns.args.filter(server => !ns.getServer(server).backdoorInstalled)`,
            '/Temp/getServers-where-not-backdoorInstalled.txt', hackableServers, false, 5, 50, false, parseStringArrayResult);
        let count = toBackdoor.length;
        // Early exit condition if there are no servers left to backdoor
        ns.print(`${count} servers have yet to be backdoored.`);
        if (count == 0) return;

        // Early exit condition if there are no servers we can currently backdoor
        ns.print(`${toBackdoor.filter(s => dictRootAccess[s]).length} of ${count} servers to backdoor are currently rooted.`);
        toBackdoor = toBackdoor.filter(s => myHackingLevel > (dictRequiredHackingLevels[s] ?? Number.NaN));
        ns.print(`${toBackdoor.length} of ${count} servers to backdoor are within our hack level (${myHackingLevel}).`);
        toBackdoor = toBackdoor.filter(s => dictRootAccess[s]);
        ns.print(`${toBackdoor.length} of ${count} servers to be backdoored are rooted and within our hack level (${myHackingLevel})`);
        if (toBackdoor.length == 0) return;

        // Sort servers by lowest required hacking level (fastest to backdoor)
        toBackdoor.sort((a, b) => (dictRequiredHackingLevels[a] ?? Number.NaN) -
            (dictRequiredHackingLevels[b] ?? Number.NaN))
        ns.print(`Servers will be backdoored in the following order:\n` + toBackdoor.join(', '));

        // Collect information about any servers still being backdoored (from a prior run), so we can skip them
        let scriptPath = getFilePath('/Tasks/backdoor-all-servers.js.backdoor-one.js');
        const serversBeingBackdoored = await getNsDataThroughFile(ns,
            'ns.ps().filter(script => script.filename == ns.args[0]).map(script => script.args[0])',
            '/Temp/servers-being-backdoored.txt', [scriptPath], false, 5, 50, false, parseStringArrayResult);

        for (const server of toBackdoor) {
            if (serversBeingBackdoored.includes(server)) {
                log(ns, `INFO: Server already beeing backdoored: ${server}`);
                continue;
            }

            // If we're running low on home ram, don't spawn any more backdoor scripts
            const homeFreeRam = await getNsDataThroughFile(ns,
                'ns.getServerMaxRam(ns.args[0]) - ns.getServerUsedRam(ns.args[0])',
                '/Temp/getServerFreeRam.txt', ["home"], false, 5, 50, false, parseNumberResult);
            if (homeFreeRam < options['reserved-home-ram'])
                return log(ns, `WARNING: Home is low on RAM, will skip backdooring remaining servers.`);

            ns.print(`Hopping to ${server}`);
            notAtHome = true; // Set a flag to get us back home if we encounter an error
            const success = await getNsDataThroughFile(ns,
                'ns.args.reduce((success, hop) => success && ns.singularity.connect(hop), true)',
                '/Temp/singularity-connect-hop-to-server.txt', routes[server]);
            if (!success)
                log(ns, `ERROR: Failed to hop to server ${server}. Backdoor probably won't work...`, true, 'error');
            if (server === "w0r1d_d43m0n") {
                ns.alert("Ready to hack w0r1d_d43m0n!");
                log(ns, "INFO: Sleeping forever to avoid multiple instances navigating to w0r1d_d43m0n.");
                while (true) await ns.sleep(10000); // Sleep forever so the script isn't run multiple times to create multiple overlapping alerts
            }
            ns.print(`Installing backdoor on "${server}"...`);
            // Kick off a separate script that will run backdoor before we connect to home.
            var pid = ns.run(scriptPath, { temporary: true }, server);
            if (pid === 0)
                return log(ns, `WARN: Couldn't initiate a new backdoor of "${server}" (insufficient RAM?). Will try again later.`, false, 'warning');
            await ns.sleep(spawnDelay); // Wait some time for the external backdoor script to initiate its backdoor of the current connected server
            const backAtHome = await getNsDataThroughFile(ns, 'ns.singularity.connect(ns.args[0])', null, ["home"]);
            if (backAtHome)
                notAtHome = false;
        }
    }
    catch (err) {
        log(ns, `ERROR: ${ns.getScriptName()} Caught an unexpected error:\n${getErrorInfo(err)}`, false, 'error');
    } finally {
        // Try to clean-up by re-connecting to home before we shut down
        if (notAtHome)
            await getNsDataThroughFile(ns, 'ns.singularity.connect(ns.args[0])', null, ["home"]);
    }
};

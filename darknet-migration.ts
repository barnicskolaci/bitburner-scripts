import type { NS } from '@ns';

/** @param {NS} ns */
export async function main(ns: NS): Promise<void> {
    const options = ns.flags([
        ["origin", "home"],
        ["interval", 60000],
        ["verbose-terminal", false],
        ["help", false],
    ]);
    if (options["help"]) {
        ns.tprint(`Usage: run ${ns.getScriptName()} [--origin home] [--interval 60000] [--verbose-terminal]`);
        return;
    }
    if (!ns.dnet) return;
    ns.disableLog("sleep");

    const interval = Math.max(1000, Number(options["interval"]) || 60000);
    const origin = String(options["origin"]);
    while (true) {
        try {
            await induceOneMigration(ns, origin, Boolean(options["verbose-terminal"]));
        } catch (error: unknown) {
            ns.print(`WARN: Darknet migration helper failed on ${ns.getHostname()}: ${formatError(error)}`);
        }
        await ns.sleep(interval);
    }
}

async function induceOneMigration(ns: NS, origin: string, verboseTerminal: boolean): Promise<void> {
    const host = ns.getHostname();
    const neighbors = ns.dnet.probe(false).filter(server => server !== origin && server !== host);
    for (const target of neighbors) {
        const details = getDarknetServerDetails(ns, target);
        if (!readOptionalProperty(details, 'isOnline') || readOptionalProperty(details, 'isStationary')) continue;
        const result = await ns.dnet.induceServerMigration(target);
        if (result.success) terminalLog(ns, verboseTerminal, `INFO: Induced migration pressure on ${target}.`);
        return;
    }
}

function getDarknetServerDetails(ns: NS, target: string): unknown {
    try {
        const getServerDetails: unknown = Reflect.get(ns.dnet, 'getServerDetails');
        if (typeof getServerDetails === 'function') return Reflect.apply(getServerDetails, ns.dnet, [target]);
        const getServer: unknown = Reflect.get(ns.dnet, 'getServer');
        if (typeof getServer === 'function') return Reflect.apply(getServer, ns.dnet, [target]);
        const getServerAuthDetails: unknown = Reflect.get(ns.dnet, 'getServerAuthDetails');
        if (typeof getServerAuthDetails === 'function') return Reflect.apply(getServerAuthDetails, ns.dnet, [target]);
    } catch {
        return {};
    }
    return {};
}

function terminalLog(ns: NS, verboseTerminal: boolean, message: string): void {
    if (verboseTerminal) ns.tprint(message);
    else ns.print(message);
}

function formatError(error: unknown): unknown {
    if (typeof error === "string") return error;
    if ((typeof error === 'object' && error !== null) || typeof error === 'function') {
        const message = 'message' in error ? error['message'] : undefined;
        return message ?? JSON.stringify(error);
    }
    return JSON.stringify(error);
}

function readOptionalProperty(value: unknown, key: string): unknown {
    if (value === null || value === undefined)
        throw new TypeError(`Cannot read properties of ${value} (reading '${key}')`);
    if (typeof value !== 'object' && typeof value !== 'function') return undefined;
    return Reflect.get(value, key);
}

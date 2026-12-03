/** @param {NS} ns */
export async function main(ns) {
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
    if (!ns.dnet)
        return;
    ns.disableLog("sleep");
    const interval = Math.max(1000, Number(options["interval"]) || 60000);
    const origin = String(options["origin"]);
    while (true) {
        try {
            await induceOneMigration(ns, origin, Boolean(options["verbose-terminal"]));
        }
        catch (error) {
            ns.print(`WARN: Darknet migration helper failed on ${ns.getHostname()}: ${formatError(error)}`);
        }
        await ns.sleep(interval);
    }
}
async function induceOneMigration(ns, origin, verboseTerminal) {
    const host = ns.getHostname();
    const neighbors = ns.dnet.probe(false).filter(server => server !== origin && server !== host);
    for (const target of neighbors) {
        const details = getDarknetServerDetails(ns, target);
        if (!readOptionalProperty(details, 'isOnline') || readOptionalProperty(details, 'isStationary'))
            continue;
        const result = await ns.dnet.induceServerMigration(target);
        if (result.success)
            terminalLog(ns, verboseTerminal, `INFO: Induced migration pressure on ${target}.`);
        return;
    }
}
function getDarknetServerDetails(ns, target) {
    try {
        const getServerDetails = Reflect.get(ns.dnet, 'getServerDetails');
        if (typeof getServerDetails === 'function')
            return Reflect.apply(getServerDetails, ns.dnet, [target]);
        const getServer = Reflect.get(ns.dnet, 'getServer');
        if (typeof getServer === 'function')
            return Reflect.apply(getServer, ns.dnet, [target]);
        const getServerAuthDetails = Reflect.get(ns.dnet, 'getServerAuthDetails');
        if (typeof getServerAuthDetails === 'function')
            return Reflect.apply(getServerAuthDetails, ns.dnet, [target]);
    }
    catch {
        return {};
    }
    return {};
}
function terminalLog(ns, verboseTerminal, message) {
    if (verboseTerminal)
        ns.tprint(message);
    else
        ns.print(message);
}
function formatError(error) {
    if (typeof error === "string")
        return error;
    if ((typeof error === 'object' && error !== null) || typeof error === 'function') {
        const message = 'message' in error ? error['message'] : undefined;
        return message ?? JSON.stringify(error);
    }
    return JSON.stringify(error);
}
function readOptionalProperty(value, key) {
    if (value === null || value === undefined)
        throw new TypeError(`Cannot read properties of ${value} (reading '${key}')`);
    if (typeof value !== 'object' && typeof value !== 'function')
        return undefined;
    return Reflect.get(value, key);
}

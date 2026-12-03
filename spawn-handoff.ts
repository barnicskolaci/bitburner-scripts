import type { NS } from './types/NetscriptDefinitions.js';

type HandoffArg = string | number | boolean;

/** @param {NS} ns */
export async function main(ns: NS): Promise<void> {
    ns.ramOverride(3.6);
    const [targetScript, rawArgs = "[]"] = ns.args;
    const args = parseScriptArgs(String(rawArgs));
    await ns.sleep(100);
    ns.spawn(String(targetScript), {
        threads: 1,
        spawnDelay: 100,
    }, ...args);
}

function parseScriptArgs(rawArgs: string): HandoffArg[] {
    const parsed: unknown = JSON.parse(rawArgs);
    if (!Array.isArray(parsed)) throw new TypeError("Spawn handoff arguments must be an array.");
    const args = parsed.filter(isScriptArg);
    if (args.length !== parsed.length)
        throw new TypeError("Spawn handoff arguments must be strings, numbers, or booleans.");
    return args;
}

function isScriptArg(value: unknown): value is HandoffArg {
    return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

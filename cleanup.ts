import type { NS } from './types/NetscriptDefinitions.js';

/** @param {NS} ns **/
export async function main(ns: NS): Promise<void> {
    for (const file of ns.ls('home', 'Temp/'))
        ns.print((ns.rm(file) ? "Removed " : "Failed to remove ") + file);
}

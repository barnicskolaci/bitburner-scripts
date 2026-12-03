import type { NS } from './types/NetscriptDefinitions.js';

export async function main(ns: NS): Promise<void> {
    while (true) {
        const target = ns.read("/dnet/promote-target.txt").trim();
        if (target) await ns.dnet.promoteStock(target);
        else await ns.sleep(5000);
    }
}

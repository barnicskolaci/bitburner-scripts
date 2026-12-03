import type { NS } from '../types/NetscriptDefinitions.js';

/** @param {NS} ns
 * Wait until an appointed time and then execute a manual hack. */
export async function main(ns: NS): Promise<void> {
    // Keep the batch-worker argument contract aligned with hack-target.js.
    const desiredStartTime = Number(ns.args[1] ?? 0);
    const expectedDuration = Number(ns.args[2] ?? 0);
    const disableToastWarnings = Boolean(ns.args[5] ?? false);
    const loop = Boolean(ns.args[6] ?? false);
    const sleepDuration = desiredStartTime - Date.now();
    let cycleTime = expectedDuration * 4;
    if (cycleTime < 100) cycleTime = Math.max(1, Math.min(5, cycleTime * 2)); // For fast hacking loops, inject a delay on hack in case grow/weaken are running a bit slow.
    if (sleepDuration > 0)
        await ns.sleep(sleepDuration);
    do {
        if (!await ns.singularity.manualHack() && !disableToastWarnings)
            ns.toast(`Warning, hack stole 0 money. Might be a misfire. ${JSON.stringify(ns.args)}`, 'warning');
        if (loop) await ns.sleep(cycleTime - expectedDuration);
    } while (loop);
}

import type { NS } from '../types/NetscriptDefinitions.js';

/** @param {NS} ns
 * Wait until an appointed time and then execute a grow. */
export async function main(ns: NS): Promise<void> {
    const target = String(ns.args[0] ?? "");
    const start_time = Number(ns.args[1] ?? 0);
    const duration = Number(ns.args[2] ?? 0);
    const description = String(ns.args[3] ?? "");
    const manipulateStock = Boolean(ns.args[4] ?? false);
    const silentMisfires = Boolean(ns.args[5] ?? false);
    const loopingMode = Boolean(ns.args[6] ?? false);
    const suppressMisfireToasts = silentMisfires || description == "growForXp";

    // We may need to sleep before we start the operation to align ourselves properly with other batch cycle (HGW) operations
    // Hybrid batches use an absolute completion deadline. Account for skill
    // changes between planning and execution, rather than reusing stale duration.
    let sleepDuration = description.startsWith("Batch hybrid-") ?
        start_time + duration - Date.now() - ns.getGrowTime(target) : start_time - Date.now();
    if (sleepDuration < 0) {
        if (!suppressMisfireToasts)
            ns.toast(`Misfire: Grow started ${-sleepDuration} ms too late. ${JSON.stringify(ns.args)}`, 'warning');
        sleepDuration = 0;
    }
    // We use the "additionalMsec" option to bundle the initial sleep time we require with the built-in operation timer
    const hgwOptions = {
        stock: manipulateStock,
        additionalMsec: sleepDuration
    }

    // In looping mode, we want increase the run time to match the time-to-weaken, so that we fire once per cycle
    if (loopingMode)
        hgwOptions.additionalMsec += duration * 0.25 // (duration*4/3.2 (time-to-weaken) - duration)

    let firstLoop = true;
    do {
        const growPct = await ns.grow(target, hgwOptions);
        // If enabled, warn of any misfires
        if (growPct == 0 && !suppressMisfireToasts)
            ns.toast(`Misfire: Grow achieved no growth. ${JSON.stringify(ns.args)}`, 'warning');
        // (looping mode only) After the first loop, remove the initial sleep time used to align our start with other HGW operations
        if (firstLoop) {
            hgwOptions.additionalMsec -= sleepDuration;
            firstLoop = false;
        }
    } while (loopingMode); // Keep going only if we were started in "looping mode"
}

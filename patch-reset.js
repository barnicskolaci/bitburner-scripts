
/** @param {NS} ns */
export async function main(ns) {
    const MAX_MINUTES = 60;
    const MIN_AUGS = 4;

    const file = "faction-manager.js";
    const backup = "faction-manager-original.txt";
    const marker = "// MAX-RESET-TIME-PATCH";

    const original = ns.read(file);

    if (!original || original.includes(marker)) {
        ns.tprint("File missing or already patched.");
        return;
    }

    let code = original.replace(/\r\n/g, "\n");

    function replace(before, after) {
        if (code.split(before).length !== 2)
            throw new Error("Source mismatch: " + before);
        code = code.replace(before, after);
    }

    try {
        // Add the maximum cycle duration condition.
        replace(
            "const earlyInstallReason = getLongFactionRepGrindEarlyInstallReason",
            `const maxCycleReached =
        Date.now() - resetInfo.lastAugReset >= ${MAX_MINUTES} * 60 * 1000 &&
        summary.pendingAugCount >= ${MIN_AUGS};

    const earlyInstallReason = (maxCycleReached
        ? "Maximum augmentation cycle reached (${MAX_MINUTES} minutes, ${MIN_AUGS}+ augmentations ready)."
        : null) || getLongFactionRepGrindEarlyInstallReason`
        );

        // Override optional delays even when the
        // standard augmentation threshold is already met.
        replace(
            "if (!shouldReset && earlyInstallReason) {",
            "if (maxCycleReached || (!shouldReset && earlyInstallReason)) {"
        );

        // Accept four already-purchased augmentations.
        replace(
            "const delayReason = await shouldDelayAutomatedInstall(ns, resetInfo, status, augsNeeded, augsNeededInclNf,",
            `const delayReason = await shouldDelayAutomatedInstall(ns, resetInfo, status,
        maxCycleReached ? Math.min(augsNeeded, ${MIN_AUGS}) : augsNeeded,
        augsNeededInclNf,`
        );

        // Cancel any existing or extended countdown.
        replace(
            "if (state.installCountdown > Date.now()) {",
            `if (maxCycleReached) {
        state.installCountdown = 0;
        writeInstallState(ns, state);
        log(ns, earlyInstallReason, true, 'info');
    }
    if (state.installCountdown > Date.now()) {`
        );

        if (ns.fileExists(backup, "home"))
            throw new Error("Backup already exists. Check it first.");

        await ns.write(backup, original, "w");
        await ns.write(file, marker + "\n" + code, "w");

        ns.tprint("SUCCESS: Reset policy patched.");
        ns.tprint("Maximum cycle: " + MAX_MINUTES + " minutes");
        ns.tprint("Minimum distinct augmentations: " + MIN_AUGS);
        ns.tprint("Original backed up to " + backup);

    } catch (error) {
        ns.tprint("PATCH ABORTED: " + error.message);
    }
}

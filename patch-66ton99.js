
/** @param {NS} ns */
export async function main(ns) {
    const CFG = {
        resetMinutes: 60,
        minUniqueAugs: 4,
        enableDonations: true,
        disableNFWaiting: true,
        disableCountdownExtensions: true
    };

    const FILE = "faction-manager.js";
    const BACKUP = "66ton99-progression-backup.txt";
    const MARKER = "// 66TON99-PROGRESSION-V2";
    const print = msg => ns.tprint("[PATCH] " + msg);

    const dryRun = ns.args.includes("--dry-run");
    const rollback = ns.args.includes("--rollback");
    const status = ns.args.includes("--status");

    let src = ns.read(FILE);
    const original = src;

    function replace(oldText, newText, label) {
        const count = src.split(oldText).length - 1;

        if (count !== 1)
            throw new Error(
                label + ": expected 1 match, found " + count
            );

        src = src.replace(oldText, () => newText);
        print("Verified: " + label);
    }

    async function writeChecked(file, data) {
        await ns.write(file, data, "w");

        if (ns.read(file) !== data)
            throw new Error("Write verification failed: " + file);
    }

    function readBackup() {
        if (!ns.fileExists(BACKUP, "home"))
            throw new Error("Backup not found.");

        const data = JSON.parse(ns.read(BACKUP));

        if (typeof data.original !== "string" ||
            typeof data.patched !== "string")
            throw new Error("Invalid backup.");

        return data;
    }

    try {
        if (ns.getHostname() !== "home")
            throw new Error("Run on home.");

        if (!src.trim())
            throw new Error(FILE + " missing or empty.");

        if (status) {
            print(src.includes(MARKER) ? "PATCHED" : "UNPATCHED");
            print("Backup: " +
                (ns.fileExists(BACKUP, "home") ? "YES" : "NO"));
            return;
        }

        if (!dryRun || rollback) {
            const running = ns.ps("home").filter(
                p => p.pid !== ns.pid
            );

            if (running.length)
                throw new Error("Stop other home scripts first.");
        }

        // ROLLBACK

        if (rollback) {
            const backup = readBackup();

            if (src !== backup.patched &&
                src !== backup.original)
                throw new Error(
                    "Source changed since patching. " +
                    "Refusing to overwrite local changes."
                );

            await writeChecked(FILE, backup.original);
            print("Rollback complete.");
            return;
        }

        if (src.includes(MARKER)) {
            print("Already patched.");
            return;
        }

        if (src.includes("// MAX-RESET-TIME-PATCH") ||
            src.includes("// PROGRESSION-PATCH"))
            throw new Error(
                "Older patch detected. Restore clean source first."
            );

        if (ns.fileExists(BACKUP, "home")) {
            const backup = readBackup();

            if (backup.original !== original)
                throw new Error(
                    "Backup belongs to another source version. " +
                    "Rename the old backup before proceeding."
                );
        }

        // 1. DONATIONS FOR DESIRED UNIQUE AUGMENTATIONS
        // Preserve existing Red Pill and special BN rules.

        if (CFG.enableDonations) {
            replace(
                "function shouldAllowDonationForAug(aug) {",
                `function shouldAllowDonationForAug(aug) {
    if (![3, 8, 10].includes(bitNode) && aug?.desired &&
        aug.name !== strNF && aug.name !== augTRP &&
        !ownedAugmentations.includes(aug.name)) return true;`,
                "General augmentation donations"
            );
        }

        // 2. TIMED RESET ELIGIBILITY
        // Count distinct affordable and purchased augs.
        // Exclude installed augs and NeuroFlux.

        replace(
            "let installCountdown = Number(options['install-countdown']) || 0;",
            `let installCountdown = Number(options['install-countdown']) || 0;

    const progressionOrdinary = ![3, 8, 10].includes(bitNode) &&
        !inFirstBn9Aug && !installedAugmentations.includes(augTRP);

    const progressionPending = new Set(
        [...status.purchased_augs, ...status.affordable_augs]
            .filter(a => a !== strNF && !status.installed_augs.includes(a))
    );

    const progressionForceDue = progressionOrdinary &&
        Date.now() - resetInfo.lastAugReset >= ${CFG.resetMinutes} * 60000 &&
        progressionPending.size >= ${CFG.minUniqueAugs};`,
            "Timed reset eligibility"
        );

        // 3. REUSE NATIVE EARLY INSTALL MECHANISM
        // This also bypasses optional faction rep blockers
        // during both planning and purchasing.

        replace(
            "const earlyInstallReason = getLongFactionRepGrindEarlyInstallReason(ns, status, summary) ||",
            `const earlyInstallReason = progressionForceDue
        ? "[PROGRESSION] Timed reset safeguard: " +
            progressionPending.size + " unique augmentations ready."
        : getLongFactionRepGrindEarlyInstallReason(ns, status, summary) ||`,
            "Native early-install integration"
        );

        replace(
            "if (!shouldReset && earlyInstallReason) {",
            "if (earlyInstallReason && (!shouldReset || progressionForceDue)) {",
            "Immediate timed reset decision"
        );

        // 4. SECONDARY INSTALLATION GATE
        // Allow four already-purchased augs to qualify.
        // Keep grafting, 4S and Daedalus safeguards.

        replace(
            "const delayReason = await shouldDelayAutomatedInstall(ns, resetInfo, status, augsNeeded, augsNeededInclNf,",
            `const delayReason = await shouldDelayAutomatedInstall(ns, resetInfo, status,
        progressionForceDue ? Math.min(augsNeeded, ${CFG.minUniqueAugs}) : augsNeeded, augsNeededInclNf,`,
            "Secondary installation threshold"
        );

        // 5. NEUROFLUX
        // Continue buying affordable levels.
        // Do not grind extra reputation just for NeuroFlux.

        if (CFG.disableNFWaiting) {
            replace(
                "const nfRepTopUpBlocker = earlyInstallReason ? null : getInstallBatchNeuroFluxRepTopUpBlocker();",
                "const nfRepTopUpBlocker = (earlyInstallReason || progressionOrdinary) ? null : getInstallBatchNeuroFluxRepTopUpBlocker();",
                "Disable optional NeuroFlux reputation waiting"
            );
        }

        // 6. COUNTDOWN EXTENSIONS

        if (CFG.disableCountdownExtensions) {
            replace(
                "else if (addedConcrete == 0 && addedNf == 0",
                "else if (!progressionOrdinary && addedConcrete == 0 && addedNf == 0",
                "Disable ordinary countdown extensions"
            );
        }

        replace(
            "if (state.installCountdown > Date.now()) {",
            "if (!progressionForceDue && state.installCountdown > Date.now()) {",
            "Bypass countdown when safeguard is due"
        );

        // 7. FINAL PURCHASE VALIDATION
        // Native purchase-failure handling is retained.
        // Additionally verify the timed reset minimum
        // against actual owned augmentations.

        replace(
            "return { status: launchAscendForManagedInstall(ns, status, summary), installing: true };",
            `if (progressionForceDue) {
        const actual = new Set(ownedAugmentations.filter(a =>
            a !== strNF && !installedAugmentations.includes(a)));

        if (actual.size < ${CFG.minUniqueAugs}) return {
            status: "[PROGRESSION] Only " + actual.size +
                " unique augmentations purchased; retrying later."
        };
    }

    return { status: launchAscendForManagedInstall(ns, status, summary), installing: true };`,
            "Final purchased augmentation validation"
        );

        // 8. BACKUP AND DEPLOYMENT

        const patched = MARKER + "\n" + src;

        print("Reset threshold: " + CFG.resetMinutes + " minutes");
        print("Minimum unique augs: " + CFG.minUniqueAugs);
        print("Donations enabled: " + CFG.enableDonations);

        if (dryRun) {
            print("DRY RUN PASSED. No files changed.");
            return;
        }

        await writeChecked(BACKUP, JSON.stringify({
            version: 2,
            created: Date.now(),
            config: CFG,
            original,
            patched
        }));

        try {
            await writeChecked(FILE, patched);
        } catch (error) {
            await writeChecked(FILE, original);
            throw error;
        }

        print("==============================");
        print("66TON99 PROGRESSION PATCH READY");
        print("==============================");
        print("Infiltration unchanged.");
        print("Hacking unchanged.");
        print("IPvGO unchanged.");
        print("Run start to resume Autopilot.");

    } catch (error) {
        print("ERROR: " + String(error));
        print("Patch aborted.");
    }
}

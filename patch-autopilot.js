/** @param {NS} ns */
export async function main(ns) {
    const CFG = {
        resetMinutes: 60,
        minUniqueAugs: 4,
        enableDonations: true,
        disableNFWaiting: true,
        disableCountdownExtensions: true,
        verifyPurchases: true,
        casinoCutoff: 10e9
    };

    const VERSION = "1.1";
    const MARKER = "// PROGRESSION-PATCH " + VERSION;
    const BACKUP = "progression-patch-backup.txt";

    const FILES = [
        "faction-manager.js",
        "autopilot.js"
    ];

    const dryRun = ns.args.includes("--dry-run");
    const rollback = ns.args.includes("--rollback");
    const statusOnly = ns.args.includes("--status");

    const print = msg => ns.tprint("[PATCH] " + msg);

    if (ns.getHostname() !== "home") {
        print("Run this patch on home.");
        return;
    }

    // Replace exactly one occurrence.
    // Abort on unexpected source versions.
    function replaceOne(src, oldText, newText, label) {
        const first = src.indexOf(oldText);

        if (first < 0)
            throw new Error("Missing anchor: " + label);

        if (src.indexOf(
            oldText, first + oldText.length
        ) >= 0)
            throw new Error("Ambiguous anchor: " + label);

        print("Verified: " + label);

        return src.slice(0, first)
            + newText
            + src.slice(first + oldText.length);
    }

    function replaceRegex(src, regex, replacement, label) {
        const flags = regex.flags.includes("g")
            ? regex.flags
            : regex.flags + "g";

        const matches = [...src.matchAll(
            new RegExp(regex.source, flags)
        )];

        if (matches.length !== 1)
            throw new Error(
                label + ": expected one match, found "
                + matches.length
            );

        print("Verified: " + label);

        return src.replace(regex, () => replacement);
    }

    async function writeChecked(file, content) {
        await ns.write(file, content, "w");

        if (ns.read(file) !== content)
            throw new Error(
                "Write verification failed: " + file
            );
    }

    function readBackup() {
        if (!ns.fileExists(BACKUP, "home"))
            throw new Error("No backup found.");

        const backup = JSON.parse(ns.read(BACKUP));

        if (!backup.original || !backup.patched)
            throw new Error("Invalid backup.");

        for (const file of FILES) {
            if (typeof backup.original[file] !== "string"
                || typeof backup.patched[file] !== "string")
                throw new Error(
                    "Incomplete backup: " + file
                );
        }

        return backup;
    }

    function ensureStopped() {
        const running = ns.ps("home").filter(
            p => p.pid !== ns.pid
        );

        if (running.length > 0)
            throw new Error(
                "Other home scripts are running. "
                + "Run killall, then rerun the patcher."
            );
    }

    try {
        if (statusOnly) {
            for (const file of FILES) {
                const patched = ns.read(file).includes(MARKER);
                print(file + ": "
                    + (patched ? "PATCHED" : "UNPATCHED"));
            }

            print("Backup: " + (
                ns.fileExists(BACKUP, "home")
                    ? "Available"
                    : "Not found"
            ));

            return;
        }

        // ==========================================
        // ROLLBACK
        // ==========================================

        if (rollback) {
            ensureStopped();

            const backup = readBackup();

            // Do not overwrite subsequent user edits.
            for (const file of FILES) {
                const current = ns.read(file);

                if (current !== backup.original[file]
                    && current !== backup.patched[file])
                    throw new Error(
                        "File changed since patching: " + file
                    );
            }

            for (const file of FILES) {
                await writeChecked(
                    file, backup.original[file]
                );
                print("Restored: " + file);
            }

            print("Rollback complete.");
            return;
        }

        // ==========================================
        // PREFLIGHT
        // ==========================================

        const original = {};
        const patched = {};

        for (const file of FILES) {
            if (!ns.fileExists(file, "home"))
                throw new Error("Missing file: " + file);

            original[file] = ns.read(file);

            if (!original[file].trim())
                throw new Error("Empty file: " + file);

            if (original[file].includes(
                "// PROGRESSION-PATCH"
            ))
                throw new Error(
                    "Already patched: " + file
                    + ". Roll back before reapplying."
                );
        }

        if (!dryRun)
            ensureStopped();

        if (ns.fileExists(BACKUP, "home")) {
            const backup = readBackup();

            for (const file of FILES) {
                if (original[file] !== backup.original[file])
                    throw new Error(
                        "Existing backup belongs to different "
                        + "source. Preserve or rename "
                        + BACKUP + " before continuing."
                    );
            }
        }

        // ==========================================
        // PATCH FACTION MANAGER
        // ==========================================

        let fm = original["faction-manager.js"];

        // 1. Enable donations for useful augmentations.
        // Preserve BN3 and BN8 special purchasing policy.

        if (CFG.enableDonations) {
            fm = replaceOne(
                fm,
                "if (bitNode == 10 && aug.desired) return true;",
                `if (bitNode != 3 && bitNode != 8
                    && aug.name != strNF
                    && aug.desired) return true;`,
                "General augmentation donations"
            );
        }

        // 2. Disable additional NeuroFlux rep waiting.
        // Affordable NeuroFlux purchases still happen.

        if (CFG.disableNFWaiting) {
            fm = replaceOne(
                fm,
                "const maxInstallBatchNeuroFluxRepTopUp = 25000;",
                "const maxInstallBatchNeuroFluxRepTopUp = 0;",
                "Disable NeuroFlux reputation delays"
            );
        }

        // 3. Add time-based reset safeguard.
        // Count distinct affordable and purchased augs.
        // Do not count NeuroFlux or installed augs.
        // Preserve special BitNode progression modes.

        fm = replaceOne(
            fm,
            "let installCountdown = Number(options['install-countdown']) || 0;",
            `
    let installCountdown = Number(options['install-countdown']) || 0;

    // Progression patch: adaptive reset safeguard.
    const progressionElapsed =
        Date.now() - resetInfo.lastAugReset;

    const progressionInstalled =
        new Set(status.installed_augs);

    const progressionPending = new Set(
        [
            ...status.purchased_augs,
            ...status.affordable_augs
        ].filter(name =>
            name !== strNF &&
            !progressionInstalled.has(name)
        )
    );

    const progressionForceDue =
        ![3, 8, 10].includes(bitNode) &&
        !inFirstBn9Aug &&
        !installedAugmentations.includes(augTRP) &&
        progressionElapsed >= ${CFG.resetMinutes} * 60 * 1000 &&
        progressionPending.size >= ${CFG.minUniqueAugs};

    if (progressionForceDue) {
        shouldReset = true;
        installCountdown = 0;
        state.installCountdown = 0;

        resetStatus =
            "[PROGRESSION] Time safeguard reached: " +
            Math.floor(progressionElapsed / 60000) +
            " minutes, " +
            progressionPending.size +
            " distinct pending augmentations. " +
            resetStatus;
    }
`,
            "Time-based augmentation safeguard"
        );

        // 4. Ensure the secondary installation gate
        // accepts the reduced threshold too.
        // Preserve grafting, 4S, Daedalus, etc.

        fm = replaceOne(
            fm,
            "const delayReason = await shouldDelayAutomatedInstall(ns, resetInfo, status, augsNeeded, augsNeededInclNf);",
            `
    const delayReason = await shouldDelayAutomatedInstall(
        ns,
        resetInfo,
        status,
        progressionForceDue
            ? Math.min(augsNeeded, ${CFG.minUniqueAugs})
            : augsNeeded,
        augsNeededInclNf
    );`,
            "Secondary reset eligibility gate"
        );

        // 5. Stop optional purchases from extending
        // an already-running installation countdown.

        if (CFG.disableCountdownExtensions) {
            fm = replaceRegex(
                fm,
                /else if \(addedConcrete == 0 && addedNf == 0 && !status\.affordable_augs\.includes\(augTRP\) && !status\.awaiting_install_augs\.includes\(augTRP\)\) \{[\s\S]*?state\.installCountdown = newCountdown;\s*\}/,
                `// Progression patch:
        // Increasing the purchase budget does not
        // extend the existing installation countdown.`,
                "Disable countdown extensions"
            );

            // Do not restart an existing countdown
            // merely because the reservation was cleared.
            fm = replaceOne(
                fm,
                "if (state.reservedPurchase == 0)\n            state.installCountdown = Date.now()",
                "if (state.reservedPurchase == 0 && state.installCountdown == 0)\n            state.installCountdown = Date.now()",
                "Preserve existing countdown"
            );
        }

        // Force-due installs do not wait for countdown.

        fm = replaceOne(
            fm,
            "if (state.installCountdown > Date.now()) {",
            "if (!progressionForceDue && state.installCountdown > Date.now()) {",
            "Immediate safeguard installation"
        );

        // 6. Verify concrete augmentation purchases.
        // Do not install an unexpectedly incomplete batch.

        if (CFG.verifyPurchases) {
            fm = replaceOne(
                fm,
                'await purchaseManagedAugs(ns, state, bn8FrequentInstall ? "no-neuroflux" : null);',
                `
        const progressionExpectedAugs = [
            ...new Set(
                purchaseableAugs
                    .map(aug => aug.name)
                    .filter(name => name !== strNF)
            )
        ];

        await purchaseManagedAugs(
            ns,
            state,
            bn8FrequentInstall ? "no-neuroflux" : null
        );

        const progressionMissingAugs =
            progressionExpectedAugs.filter(
                name => !ownedAugmentations.includes(name)
            );

        if (progressionMissingAugs.length > 0) {
            const message =
                "[PROGRESSION] Purchase incomplete. " +
                "Deferring installation. Missing: " +
                progressionMissingAugs.join(", ");

            log(ns, message, true, "warning");

            return { status: message };
        }
`,
                "Verify augmentation purchases"
            );

            fm = replaceOne(
                fm,
                "return { status: launchAscendForManagedInstall(ns, status, summary), installing: true };",
                `
    const progressionActualPending = new Set(
        ownedAugmentations.filter(name =>
            name !== strNF &&
            !installedAugmentations.includes(name)
        )
    );

    if (progressionForceDue &&
        progressionActualPending.size < ${CFG.minUniqueAugs}) {
        return {
            status:
                "[PROGRESSION] Safeguard purchase verification " +
                "failed. Only " +
                progressionActualPending.size +
                " distinct augmentations actually purchased."
        };
    }

    if (summary.pendingAugInclNfCount > 0 &&
        numAugsAwaitingInstall <= 0) {
        return {
            status:
                "[PROGRESSION] No purchased augmentations " +
                "to install. Retrying later."
        };
    }

    return {
        status: launchAscendForManagedInstall(
            ns, status, summary
        ),
        installing: true
    };`,
                "Final installation validation"
            );
        }

        patched["faction-manager.js"] =
            MARKER + "\n" + fm;

        // ==========================================
        // PATCH AUTOPILOT
        // ==========================================

        let ap = original["autopilot.js"];

        ap = replaceOne(
            ap,
            "if (playerWealth >= 1e12) {",
            `if (playerWealth >= ${CFG.casinoCutoff}) {`,
            "Casino wealth cutoff"
        );

        ap = replaceOne(
            ap,
            "> 1t).",
            `>= ${CFG.casinoCutoff / 1e9}b).`,
            "Casino diagnostic message"
        );

        patched["autopilot.js"] =
            MARKER + "\n" + ap;

        // ==========================================
        // VALIDATION AND DRY RUN
        // ==========================================

        for (const file of FILES) {
            if (patched[file] === original[file])
                throw new Error(
                    "No modifications produced: " + file
                );

            if (!patched[file].includes(MARKER))
                throw new Error(
                    "Missing patch marker: " + file
                );

            print("Prepared: " + file);
        }

        print("Reset safeguard: "
            + CFG.resetMinutes + " minutes");

        print("Minimum unique augs: "
            + CFG.minUniqueAugs);

        if (dryRun) {
            print("DRY RUN PASSED.");
            print("No files changed.");
            return;
        }

        // ==========================================
        // BACKUP AND COMMIT
        // ==========================================

        const backup = {
            version: VERSION,
            created: Date.now(),
            config: CFG,
            original,
            patched
        };

        await writeChecked(
            BACKUP,
            JSON.stringify(backup)
        );

        print("Backup verified.");

        try {
            for (const file of FILES) {
                await writeChecked(file, patched[file]);
                print("Patched: " + file);
            }
        } catch (error) {
            print("Deployment failed. Restoring originals.");

            for (const file of FILES)
                await writeChecked(file, original[file]);

            throw error;
        }

        print("================================");
        print("PROGRESSION PATCH INSTALLED");
        print("Version: " + VERSION);
        print("================================");
        print("Start with: run autopilot.js");
        print("Rollback: run patch-autopilot.js --rollback");

    } catch (error) {
        print("ERROR: " + String(error));
        print("Patch aborted.");
    }
}
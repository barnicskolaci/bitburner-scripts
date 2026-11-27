
/** @param {NS} ns */
export async function main(ns) {
    const CFG = {
        priorityHomeRam: 8192,
        priorityExpiryMs: 120000
    };

    const MARKER = "// INFRASTRUCTURE-ECONOMY-V1";
    const BACKUP = "infrastructure-economy-backup.txt";

    const D = "daemon.js";
    const N = "Tasks/darknet-manager.js";
    const P = "Tasks/program-manager.js";
    const R = "Tasks/ram-manager.js";
    const S = "stockmaster.js";

    const files = [D, N, P, R, S];
    const original = {};
    const src = {};

    const dry = ns.args.includes("--dry-run");
    const rollback = ns.args.includes("--rollback");
    const print = msg => ns.tprint("[INFRA] " + msg);

    function replace(file, old, replacement, expected = 1) {
        const count = src[file].split(old).length - 1;

        if (count !== expected)
            throw new Error(
                file + ": expected " + expected +
                " matches, found " + count +
                "\nAnchor: " + old
            );

        src[file] = src[file].split(old).join(replacement);
    }

    function regex(file, pattern, replacement) {
        const matches = [...src[file].matchAll(pattern)];

        if (matches.length !== 1)
            throw new Error("Source mismatch: " + pattern);

        replace(file, matches[0][0], replacement);
    }

    async function writeChecked(file, data) {
        await ns.write(file, data, "w");

        if (ns.read(file) !== data)
            throw new Error("Write verification failed: " + file);
    }

    try {
        if (ns.getHostname() !== "home")
            throw new Error("Run on home.");

        if (dry && rollback)
            throw new Error("Choose dry-run or rollback.");

        if (!dry && ns.ps("home").some(p =>
            p.pid !== ns.pid &&
            /(^|\/)(autopilot|daemon|hack|darknet|darknet-manager|program-manager|ram-manager|stockmaster)\.js$/
                .test(p.filename)))
            throw new Error("Run stop first.");

        // ROLLBACK

        if (rollback) {
            if (!ns.fileExists(BACKUP, "home"))
                throw new Error("Backup missing.");

            const backup = JSON.parse(ns.read(BACKUP));

            for (const file of files) {
                const current = ns.read(file);

                if (current !== backup.original[file] &&
                    current !== backup.patched[file])
                    throw new Error("Local modifications: " + file);
            }

            for (const file of files)
                await writeChecked(file, backup.original[file]);

            print("Rollback complete.");
            return;
        }

        for (const file of files) {
            original[file] = ns.read(file);
            src[file] = original[file];

            if (!src[file].trim())
                throw new Error("Missing file: " + file);

            if (src[file].includes(MARKER))
                throw new Error("Already patched: " + file);
        }

        // ==========================================
        // 1. DYNAMIC DARKNET RAM ELIGIBILITY
        // ==========================================

        // Supports original 8192 GB gate and our
        // previous experimental 64 GB patch.

        regex(
            D,
            /const darknetMinHomeRam = (?:8192|64);/g,
            `const priorityHomeRam = ${CFG.priorityHomeRam};`
        );

        // Darknet is an income generator, not a side
        // activity. Allow it in money-focus mode.

        replace(
            D,
            "'graft-manager.js', 'darknet-manager.js', 'faction-manager.js', 'backdoor-all-servers.js'",
            "'graft-manager.js', 'faction-manager.js', 'backdoor-all-servers.js'"
        );

        // Measure actual missing script RAM.
        // Already running scripts are not counted twice.

        replace(
            D,
            "    function getManagedHackArgs(ns) {",
            `    function darknetPendingHomeRam(ns) {
        const running = new Set(
            ns.ps("home").map(p => p.filename.split("/").pop())
        );

        let ram = 0;

        for (const file of ["Tasks/darknet-manager.js", "darknet.js"]) {
            const cost = ns.getScriptRam(getFilePath(file), "home");

            if (!(cost > 0)) return Infinity;

            if (!running.has(file.split("/").pop()))
                ram += cost;
        }

        return ram;
    }

    function getManagedHackArgs(ns) {`
        );

        // Prevent hacking from consuming all RAM
        // needed by the pending Darknet scripts.

        replace(
            D,
            'args = setOrReplaceArg(args, "--reserved-ram", homeReservedRam);',
            `const pending = options['autopilot-mode'] &&
            !options['disable-darknet'] ?
            darknetPendingHomeRam(ns) : 0;

        const total = ns.getServerMaxRam("home");

        const reserve = total >= homeReservedRam + pending +
            ns.getScriptRam(getFilePath("hack.js"), "home") ?
            homeReservedRam + pending : homeReservedRam;

        args = setOrReplaceArg(args, "--reserved-ram", reserve);`
        );

        // Replace artificial progression threshold.
        // Retain home-only scheduling safety and
        // existing daemon RAM reserve.

        regex(
            D,
            /shouldRun: \(\) => (?:options\['casino-complete'\] && )?!options\['disable-darknet'\] && reqRam\(darknetMinHomeRam\),/g,
            `shouldRun: () => !options['disable-darknet'] && reqRam(32) &&
                        ns.fileExists("DarkscapeNavigator.exe", "home") &&
                        homeServer.ramAvailable(true) >=
                            homeReservedRam + darknetPendingHomeRam(ns),
                    relaunchIfExited: true,`
        );

        replace(
            D,
            `name: "Tasks/darknet-manager.js",
                    args: () => !openTailWindows ? ['--no-tail-windows'] : [],`,
            `name: "Tasks/darknet-manager.js",
                    args: () => ['--home-reserve', homeReservedRam,
                        ...(!openTailWindows ? ['--no-tail-windows'] : [])],`
        );

        // Schedule Darknet before hacking.
        // Preserve any existing higher faction priority.

        replace(
            D,
            "        // Add any additional scripts to be run provided by --run-script arguments",
            `        const dnetIndex = asynchronousHelpers.findIndex(
            h => h.name === "Tasks/darknet-manager.js");

        const hackIndex = asynchronousHelpers.findIndex(
            h => h.name === "hack.js");

        if (dnetIndex > hackIndex && hackIndex >= 0)
            asynchronousHelpers.splice(
                hackIndex, 0,
                asynchronousHelpers.splice(dnetIndex, 1)[0]
            );

        // Add any additional scripts to be run provided by --run-script arguments`
        );

        // Manager must also respect RAM reserves when
        // launching its child script.

        replace(
            N,
            '["interval", 30000],',
            '["interval", 30000],\n        ["home-reserve", 0],'
        );

        replace(
            N,
            'runOnce(ns, "darknet.js", args);',
            'runOnce(ns, "darknet.js", args, options["home-reserve"]);'
        );

        replace(
            N,
            'function runOnce(ns, script, args = []) {',
            'function runOnce(ns, script, args = [], reserve = 0) {'
        );

        replace(
            N,
            '    const pid = ns.run(script, 1, ...args);',
            `    const ram = ns.getScriptRam(script, "home");
    const free = ns.getServerMaxRam("home") -
        ns.getServerUsedRam("home");

    if (!(ram > 0) ||
        free < ram + Math.max(0, Number(reserve) || 0))
        return 0;

    const pid = ns.run(script, 1, ...args);`
        );

        print("Dynamic Darknet eligibility verified.");

        // ==========================================
        // 2. PURCHASE ALL DARKWEB PROGRAMS
        // ==========================================

        replace(
            P,
            'const programNames = ["BruteSSH.exe", "FTPCrack.exe", "relaySMTP.exe", "HTTPWorm.exe", "SQLInject.exe", "DarkscapeNavigator.exe"];',
            `const programNames = ns.singularity.getDarkwebPrograms();

    if (!programNames.length) return;

    await ns.write(
        "/Temp/darkweb-program-catalog.txt",
        programNames.join("\\n"), "w"
    );

    const order = [
        "BruteSSH.exe", "FTPCrack.exe", "relaySMTP.exe",
        "HTTPWorm.exe", "SQLInject.exe",
        "DarkscapeNavigator.exe"
    ];

    const rank = p => p === "Formulas.exe" ? 1000 :
        order.includes(p) ? order.indexOf(p) : 100;

    programNames.sort((a,b) => rank(a)-rank(b));`
        );

        // Check real software prices.
        // Preserve strategic reserves.
        // Formulas must not steal an imminent RAM upgrade.

        replace(
            P,
            '            if (ns.singularity.purchaseProgram(prog))',
            `            const cost =
                ns.singularity.getDarkwebProgramCost(prog);

            let reserve = Math.max(
                0, Number(ns.read("reserve.txt")) || 0
            );

            if (prog === "Formulas.exe") {
                try {
                    const p = JSON.parse(
                        ns.read("/Temp/home-ram-priority.txt")
                    );

                    if (p.homeRam === ns.getServerMaxRam("home") &&
                        Date.now() - p.updated < ${CFG.priorityExpiryMs} &&
                        p.cost > 0)
                        reserve = Math.max(reserve, p.reserve || 0)
                            + p.cost;
                } catch {}
            }

            if (!Number.isFinite(cost) || cost < 0 ||
                ns.getServerMoneyAvailable("home") - reserve < cost) {
                foundMissingProgram = true;
                continue;
            }

            if (ns.singularity.purchaseProgram(prog))`
        );

        // Do not stop scheduling purchases when
        // SQLInject.exe exists.

        replace(
            D,
            'shouldRun: () => 4 in dictSourceFiles && !ns.fileExists("SQLInject.exe", "home")',
            `shouldRun: () => hasSingularityAccess() &&
                ns.scan("home").includes("darkweb") &&
                (() => {
                    const catalog = ns.read(
                        "/Temp/darkweb-program-catalog.txt"
                    ).split("\\n").filter(Boolean);

                    return !catalog.length ||
                        catalog.some(p => !ns.fileExists(p, "home"));
                })()`
        );

        print("Complete software purchasing verified.");

        // ==========================================
        // 3. PERMANENT RAM SPENDING PRIORITY
        // ==========================================

        // Ordinary BitNodes: prioritise permanent RAM
        // until the configured infrastructure target.
        // Preserve special BN3, BN8 and BN10 policies.

        replace(
            D,
            "return ['--budget', bn3Bootstrap ? 1 : 0.5, '--reserve', bn3Bootstrap ? 0 : reservedMoney(ns)];",
            `const priority = ![3, 8, 10].includes(bitNodeN) &&
                        ns.getServerMaxRam("home") < priorityHomeRam;

                    return [
                        '--budget', bn3Bootstrap || priority ? 1 : 0.5,
                        '--reserve', bn3Bootstrap ? 0 : priority ?
                            Number(ns.read("reserve.txt") || 0) :
                            reservedMoney(ns),
                        '--priority-target',
                            priority ? priorityHomeRam : 0
                    ];`
        );

        replace(
            R,
            "    ['budget', 0.2],",
            "    ['priority-target', 0],\n    ['budget', 0.2],"
        );

        // Publish the real next-upgrade price for
        // stockmaster and program-manager.

        replace(
            R,
            "        const nextRam = currentRam * 2;",
            `        if (currentRam < options['priority-target'] &&
            Number.isFinite(cost) && cost > 0) {

            await ns.write(
                "/Temp/home-ram-priority.txt",
                JSON.stringify({
                    homeRam: currentRam,
                    cost,
                    reserve,
                    updated: Date.now()
                }), "w"
            );
        }

        const nextRam = currentRam * 2;`
        );

        print("Permanent RAM purchase priority verified.");

        // ==========================================
        // 4. STOCKMASTER CAPITAL ALLOCATION
        // ==========================================

        // Protect upgrade capital even while waiting
        // to purchase stock market API access.

        replace(
            S,
            'const reserve = options[\'reserve\'] != null ? options[\'reserve\'] : Number(ns.read("reserve.txt") || 0);',
            'const reserve = homeRamStockReserve(ns, options);',
            2
        );

        // Sell only enough positions to fund the upgrade.
        // Lowest expected return positions go first.
        // Do not reset stockmaster or lose market history.

        replace(
            S,
            '            if (pre4s && !mock && await tryGet4SApi(ns, playerStats, corpus * (options[\'buy-4s-budget\'] - fracH) - reserve))',
            `            const priority = readHomeRamPriority(ns);

            if (!mock && priority && playerStats.money < reserve &&
                corpus >= reserve && myStocks.length) {

                for (const stk of [...myStocks].sort(
                    (a,b) => a.absReturn() - b.absReturn()
                )) {
                    if (ns.getServerMoneyAvailable("home") >= reserve)
                        break;

                    await doSellAll(ns, stk);
                }

                await ns.sleep(sleepInterval);
                continue;
            }

            if (!priority && pre4s && !mock &&
                await tryGet4SApi(ns, playerStats,
                    corpus * (options['buy-4s-budget'] - fracH) - reserve))`
        );

        replace(
            S,
            "async function liquidate(ns) {",
            `function readHomeRamPriority(ns) {
    try {
        const p = JSON.parse(
            ns.read("/Temp/home-ram-priority.txt")
        );

        return p.homeRam === ns.getServerMaxRam("home") &&
            Date.now() - p.updated < ${CFG.priorityExpiryMs} &&
            Number.isFinite(p.cost) && p.cost > 0 ? p : null;

    } catch {
        return null;
    }
}

function homeRamStockReserve(ns, options) {
    const base = options['reserve'] != null ?
        options['reserve'] :
        Number(ns.read("reserve.txt") || 0);

    const p = readHomeRamPriority(ns);

    return p ?
        Math.max(base, p.reserve || 0) + p.cost :
        base;
}

async function liquidate(ns) {`
        );

        print("Stock and RAM coordination verified.");

        // ==========================================
        // 5. TRANSACTIONAL INSTALLATION
        // ==========================================

        for (const file of files)
            src[file] = MARKER + "\n" + src[file];

        if (dry) {
            print("DRY RUN PASSED.");
            print("All five files compatible.");
            print("No files changed.");
            return;
        }

        if (ns.fileExists(BACKUP, "home")) {
            const backup = JSON.parse(ns.read(BACKUP));

            for (const file of files)
                if (backup.original[file] !== original[file])
                    throw new Error(
                        "Existing backup belongs to different source."
                    );
        }

        await writeChecked(
            BACKUP,
            JSON.stringify({
                original,
                patched: src,
                config: CFG,
                created: Date.now()
            })
        );

        try {
            for (const file of files) {
                await writeChecked(file, src[file]);
                print("Installed: " + file);
            }
        } catch (error) {
            for (const file of files)
                await writeChecked(file, original[file]);

            throw error;
        }

        print("====================================");
        print("INFRASTRUCTURE ECONOMY PATCH READY");
        print("====================================");
        print("Darknet: dynamic RAM eligibility");
        print("Software: complete Darkweb catalogue");
        print("RAM: permanent infrastructure priority");
        print("Stocks: surplus capital investment");
        print("Augmentation policy unchanged");
        print("Infiltration solver unchanged");
        print("Run start.");

    } catch (error) {
        print("ERROR: " + String(error));
        print("Patch aborted.");
    }
}

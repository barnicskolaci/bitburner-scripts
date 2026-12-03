import { darknetStockStatusFile, darknetStockLauncherFile, freshPromotionStatus } from './stock-influence-policy.js';
import { writeBenchmark } from './benchmark-policy.js';
/** @param {NS} ns */
export async function main(ns) {
    const options = parseOptions(ns.flags([
        ["worker", "darknet-worker.js"],
        ["phishing-worker", "darknet-phishing.js"],
        ["migration-worker", "darknet-migration.js"],
        ["stock-worker", "darknet-stock.js"],
        ["storm-worker", "darknet-storm.js"],
        ["stasis", "stasis.js"],
        ["interval", 30000],
        ["migration-interval", 60000],
        ["stock-promotion-interval", 60000],
        ["promote-stock", ""],
        ["disable-migration", false],
        ["disable-stock-promotion", false],
        ["legacy-resource-allocation", false],
        ["no-tail-windows", false],
        ["verbose-terminal", false],
        ["help", false],
    ]));
    if (options.help) {
        ns.tprint([
            "Automates initial Bitburner 3.0 darknet exploration.",
            `Usage: run ${ns.getScriptName()} [--worker darknet-worker.js] [--stasis stasis.js] [--interval 30000]`,
            `       [--disable-migration] [--disable-stock-promotion] [--promote-stock SYM[,SYM...]] [--verbose-terminal]`,
            `       [--storm-worker darknet-storm.js]`,
            "Requires DarkscapeNavigator.exe / ns.dnet access.",
        ].join("\n"));
        return;
    }
    if (options["no-tail-windows"])
        ns.disableLog("ALL");
    if (!ns.dnet) {
        terminalLog(ns, options, "INFO: ns.dnet is unavailable. Buy TOR + DarkscapeNavigator.exe before running darknet automation.");
        return;
    }
    if (!ns.fileExists("DarkscapeNavigator.exe", "home")) {
        terminalLog(ns, options, "INFO: Darknet is not unlocked yet. Buy TOR + DarkscapeNavigator.exe before running darknet automation.");
        return;
    }
    const worker = String(options.worker);
    const phishingWorker = String(options["phishing-worker"]);
    const migrationWorker = String(options["migration-worker"]);
    const stockWorker = String(options["stock-worker"]);
    const stormWorker = String(options["storm-worker"]);
    const stasis = String(options.stasis);
    const interval = Math.max(1000, Number(options.interval) || 30000);
    const darkweb = "darkweb";
    let loggedWorkerAlreadyRunning = false;
    let loggedWorkerLaunchFailed = false;
    const loggedHelperStatus = {};
    let lastPromotionSignature = "", lastPromotionLog = 0;
    async function reportPromotion(launch) {
        const now = Date.now();
        let worker = null;
        let transfer = null;
        try {
            if (launch.pid > 0) {
                // Pull as well as relying on the worker's push. Reject stale or previous-worker status.
                transfer = await ns.scp(darknetStockStatusFile, "home", darkweb);
                worker = freshPromotionStatus(ns.read(darknetStockStatusFile), launch.pid, Date.now(), Math.max(180000, 3 * Number(options["stock-promotion-interval"] || 60000)));
            }
        }
        catch (e) {
            transfer = "error: " + formatError(e);
        }
        const record = { ts: now, ...launch, transfer, workerStatus: launch.pid > 0 ? (worker ? "fresh" : "missing-or-stale") : "not-running", worker };
        try {
            await ns.write(darknetStockLauncherFile, JSON.stringify(record), "w");
        }
        catch { }
        const signature = JSON.stringify([launch.reason, launch.pid, worker?.['reason'], worker?.['attempts'], worker?.['successes'], transfer]);
        if (signature !== lastPromotionSignature || now - lastPromotionLog >= 60000) {
            lastPromotionSignature = signature;
            lastPromotionLog = now;
            writeBenchmark(ns, { event: "darknet_stock_promotion", ...record }, "darknet", ns.getResetInfo());
        }
    }
    while (true) {
        try {
            if (!ns.dnet.isDarknetServer(darkweb)) {
                terminalLog(ns, options, "INFO: Darknet is not unlocked yet. Buy DarkscapeNavigator.exe and rerun.");
                return;
            }
            const auth = await ns.dnet.authenticate(darkweb, "", 0);
            if (!auth.success) {
                ns.print(`WARN: Could not authenticate to darkweb: ${auth.message} (${auth.code})`);
                await reportPromotion({ reason: "authentication-failed", pid: 0, detail: auth.message ?? null });
                await ns.sleep(interval);
                continue;
            }
            await ns.scp(worker, darkweb, "home");
            if (phishingWorker && ns.fileExists(phishingWorker, "home"))
                await ns.scp(phishingWorker, darkweb, "home");
            if (!options["disable-migration"] && ns.fileExists(migrationWorker, "home"))
                await ns.scp(migrationWorker, darkweb, "home");
            let stockCopy = null;
            if (!options["disable-stock-promotion"] && ns.fileExists(stockWorker, "home"))
                stockCopy = await ns.scp([stockWorker, "stock-influence-policy.js"], darkweb, "home");
            if (stormWorker && ns.fileExists(stormWorker, "home"))
                await ns.scp(stormWorker, darkweb, "home");
            if (stasis && ns.fileExists(stasis, "home"))
                await ns.scp(stasis, darkweb, "home");
            if (!options["legacy-resource-allocation"] && ns.fileExists("share-home-worker.js", "home"))
                await ns.scp("share-home-worker.js", darkweb, "home");
            if (ns.fileExists("/Temp/stock-symbols.txt", "home"))
                await ns.scp("/Temp/stock-symbols.txt", darkweb, "home");
            const workerArgs = [
                "--origin", "home",
                "--dedicated-phishing",
            ];
            if (!options["legacy-resource-allocation"])
                workerArgs.push("--resource-v1");
            if (options["verbose-terminal"])
                workerArgs.push("--verbose-terminal");
            // Launch stock helper before the crawler/phishing can occupy the available RAM.
            const crawlerReserve = findRunningProcess(ns, darkweb, worker) ? 0 : ns.getScriptRam(worker, darkweb);
            const stockLaunch = await launchStockHelper(ns, options, darkweb, stockWorker, stockCopy, loggedHelperStatus, crawlerReserve);
            await reportPromotion(stockLaunch);
            const runningWorker = findRunningProcess(ns, darkweb, worker);
            if (runningWorker && phishingWorker && ns.fileExists(phishingWorker, darkweb) &&
                (!runningWorker.args.includes("--dedicated-phishing") ||
                    (!options["legacy-resource-allocation"] && !runningWorker.args.includes("--resource-v1")))) {
                ns.kill(runningWorker.pid);
                terminalLog(ns, options, `INFO: Restarting ${worker} on ${darkweb} to enable dedicated phishing.`);
                await ns.sleep(100);
            }
            else if (runningWorker) {
                if (!loggedWorkerAlreadyRunning)
                    terminalLog(ns, options, `INFO: ${worker} is already running on ${darkweb}.`);
                loggedWorkerAlreadyRunning = true;
                loggedWorkerLaunchFailed = false;
                await launchOptionalHelpers(ns, options, darkweb, migrationWorker, stockWorker, stormWorker, loggedHelperStatus);
                await ns.sleep(interval);
                continue;
            }
            const pid = ns.exec(worker, darkweb, { threads: 1, preventDuplicates: true }, ...workerArgs);
            if (pid > 0) {
                loggedWorkerAlreadyRunning = true;
                loggedWorkerLaunchFailed = false;
                terminalLog(ns, options, `INFO: Started ${worker} on ${darkweb} (pid ${pid}).`);
                await launchOptionalHelpers(ns, options, darkweb, migrationWorker, stockWorker, stormWorker, loggedHelperStatus);
            }
            else {
                if (!loggedWorkerLaunchFailed)
                    ns.print(`WARN: Failed to start ${worker} on ${darkweb}; not enough RAM or exec was rejected.`);
                loggedWorkerLaunchFailed = true;
            }
        }
        catch (error) {
            ns.print(`WARN: Darknet launcher failed: ${formatError(error)}`);
            try {
                await reportPromotion({ reason: "launcher-error", pid: 0, detail: formatError(error) });
            }
            catch { }
        }
        await ns.sleep(interval);
    }
}
function terminalLog(ns, options, message) {
    if (options["verbose-terminal"])
        ns.tprint(message);
    else
        ns.print(message);
}
async function launchOptionalHelpers(ns, options, host, migrationWorker, stockWorker, stormWorker, loggedStatus) {
    await launchHelperIfPossible(ns, options, host, stormWorker, [
        ...(options["verbose-terminal"] ? ["--verbose-terminal"] : []),
    ], loggedStatus);
    if (!options["disable-migration"])
        await launchHelperIfPossible(ns, options, host, migrationWorker, [
            "--origin", "home",
            "--interval", options["migration-interval"],
            ...(options["verbose-terminal"] ? ["--verbose-terminal"] : []),
        ], loggedStatus);
}
export async function launchStockHelper(ns, options, host, script, copied, loggedStatus, reserve = 0) {
    if (options["disable-stock-promotion"])
        return { reason: "disabled", pid: 0 };
    if (!ns.fileExists(script, "home") || !ns.fileExists("stock-influence-policy.js", "home"))
        return { reason: "missing-home-file", pid: 0 };
    if (!copied || !ns.fileExists(script, host) || !ns.fileExists("stock-influence-policy.js", host))
        return { reason: "copy-failed", pid: 0 };
    const old = findRunningProcess(ns, host, script);
    if (old?.args.includes("--promotion-v2"))
        return { reason: "running", pid: old.pid, threads: old.threads };
    if (old)
        ns.kill(old.pid); // Refresh old remote code after sync/restart.
    const args = ["--origin", "home", "--promotion-v2", "--interval", options["stock-promotion-interval"],
        ...(options["promote-stock"] ? ["--promote-stock", String(options["promote-stock"])] : []),
        ...(options["verbose-terminal"] ? ["--verbose-terminal"] : [])];
    return await launchHelperIfPossible(ns, options, host, script, args, loggedStatus, true, reserve);
}
async function launchHelperIfPossible(ns, options, host, script, args, loggedStatus, stockPromotion = false, reserve = 0) {
    if (!script || !ns.fileExists(script, host))
        return { reason: "missing-remote-file", pid: 0 };
    const existing = findRunningProcess(ns, host, script);
    if (existing)
        return { reason: "running", pid: existing.pid, threads: existing.threads };
    const requiredRam = ns.getScriptRam(script, host);
    const freeRam = Math.max(0, ns.getServerMaxRam(host) - ns.getServerUsedRam(host) - Math.max(0, Number(reserve) || 0));
    const key = `${host}:${script}`;
    if (requiredRam <= 0 || freeRam < requiredRam) {
        if (!loggedStatus[key]) {
            ns.print(`INFO: Skipping ${script} on ${host}; needs ${formatRam(requiredRam)}, free ${formatRam(freeRam)}.`);
            loggedStatus[key] = "skipped";
        }
        return { reason: requiredRam > 0 ? "insufficient-ram" : "invalid-script-ram", pid: 0, requiredRam, freeRam };
    }
    // Stock promotion is optional and launched after other helpers. Use only a bounded
    // fraction of currently free RAM, leaving most capacity for phishing and other tasks.
    const threads = stockPromotion ? Math.max(1, Math.min(8, Math.floor(freeRam * .15 / requiredRam))) : 1;
    const pid = ns.exec(script, host, { threads, preventDuplicates: true }, ...args);
    if (pid > 0) {
        loggedStatus[key] = "started";
        terminalLog(ns, options, `INFO: Started ${script} on ${host} (pid ${pid}).`);
    }
    return { reason: pid > 0 ? "started" : "exec-rejected", pid: pid || 0, threads, requiredRam, freeRam };
}
function isRunning(ns, host, script) {
    return findRunningProcess(ns, host, script) != null;
}
function findRunningProcess(ns, host, script) {
    return ns.ps(host).find(process => process.filename === script || process.filename.endsWith(`/${script}`));
}
function formatError(error) {
    if (typeof error === "string")
        return error;
    if (typeof error === 'object' && error !== null && 'message' in error && error.message)
        return String(error.message);
    return JSON.stringify(error);
}
function formatRam(gb) {
    if (!Number.isFinite(gb))
        return `${gb}`;
    if (gb >= 1024)
        return `${(gb / 1024).toFixed(2)}TB`;
    return `${gb.toFixed(2)}GB`;
}
function parseOptions(flags) {
    return {
        worker: stringFlag(flags, 'worker'),
        'phishing-worker': stringFlag(flags, 'phishing-worker'),
        'migration-worker': stringFlag(flags, 'migration-worker'),
        'stock-worker': stringFlag(flags, 'stock-worker'),
        'storm-worker': stringFlag(flags, 'storm-worker'),
        stasis: stringFlag(flags, 'stasis'),
        interval: numberFlag(flags, 'interval'),
        'migration-interval': numberFlag(flags, 'migration-interval'),
        'stock-promotion-interval': numberFlag(flags, 'stock-promotion-interval'),
        'promote-stock': stringFlag(flags, 'promote-stock'),
        'disable-migration': booleanFlag(flags, 'disable-migration'),
        'disable-stock-promotion': booleanFlag(flags, 'disable-stock-promotion'),
        'legacy-resource-allocation': booleanFlag(flags, 'legacy-resource-allocation'),
        'no-tail-windows': booleanFlag(flags, 'no-tail-windows'),
        'verbose-terminal': booleanFlag(flags, 'verbose-terminal'),
        help: booleanFlag(flags, 'help'),
    };
}
function stringFlag(flags, name) {
    const value = flags[name];
    if (typeof value !== 'string')
        throw new TypeError(`Expected --${name} to be a string`);
    return value;
}
function numberFlag(flags, name) {
    const value = flags[name];
    if (typeof value !== 'number')
        throw new TypeError(`Expected --${name} to be a number`);
    return value;
}
function booleanFlag(flags, name) {
    const value = flags[name];
    if (typeof value !== 'boolean')
        throw new TypeError(`Expected --${name} to be a boolean`);
    return value;
}

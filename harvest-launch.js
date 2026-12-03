// Reclaim only disposable XP before a reset, ordinary hacking workers only after verified victory.
export function harvestReclaimable(p, final = false) {
    const name = String(p.filename).replace(/^\//, "");
    if (!/(^|\/)Remote\/(weak|grow|hack)-target\.js$/.test(name))
        return false;
    return final || (name.endsWith("/weak-target.js") && p.args?.[3] === "weakenForXp");
}
export async function launchHarvestWorker(ns, { script, args, dependencies = [], deadline, final = false }) {
    const d = { script, attempts: 0, requiredRam: null, freeBefore: null, freeAfter: null,
        missingFiles: [], reclaimed: [], reason: "not-attempted", error: null };
    const free = () => ns.getServerMaxRam("home") - ns.getServerUsedRam("home");
    try {
        d.freeBefore = free();
        d.missingFiles = [script, ...dependencies].filter(p => !ns.fileExists(p, "home"));
        if (d.missingFiles.length) {
            d.reason = "missing-files";
            return { pid: 0, ...d };
        }
        d.requiredRam = ns.getScriptRam(script, "home");
        if (!(d.requiredRam > 0)) {
            d.reason = "compile-or-ram-lookup-failed";
            return { pid: 0, ...d };
        }
        if (d.requiredRam > ns.getServerMaxRam("home")) {
            d.reason = "worker-exceeds-home-capacity";
            return { pid: 0, ...d };
        }
        for (let i = 0; i < 3 && Date.now() + 100 < deadline; i++) {
            if (free() < d.requiredRam) {
                for (const p of ns.ps("home").filter(p => harvestReclaimable(p, final))) {
                    if (free() >= d.requiredRam || Date.now() + 100 >= deadline)
                        break;
                    if (ns.kill(p.pid))
                        d.reclaimed.push(p.pid);
                }
                if (d.reclaimed.length)
                    await ns.sleep(50);
            }
            d.attempts++;
            let pid = 0;
            try {
                pid = ns.run(script, 1, ...args);
            }
            catch (e) {
                d.error = String(e);
            }
            d.freeAfter = free();
            if (pid) {
                d.reason = "started";
                return { pid, ...d };
            }
            d.reason = d.freeAfter < d.requiredRam ? "insufficient-free-ram" : "run-returned-zero-or-threw";
            if (i < 2 && Date.now() + 300 < deadline)
                await ns.sleep(200);
        }
        if (!d.attempts)
            d.reason = "deadline-before-launch";
    }
    catch (e) {
        d.reason = "launcher-exception";
        d.error = String(e);
    }
    try {
        d.freeAfter = free();
    }
    catch { }
    return { pid: 0, ...d };
}
/**
 * @param {NS} ns
 * @param {{script:string,args:unknown[],dependencies?:string[],deadline:number,resultFile:string,expected:Record<string,unknown>,final?:boolean}} options
 */
export async function runHarvestPass(ns, { script, args, dependencies = [], deadline, resultFile, expected, final = false }) {
    let launch = { pid: 0, attempts: 0, requiredRam: null, freeBefore: null, freeAfter: null,
        missingFiles: [], reclaimed: [], reason: "not-attempted", error: null };
    let result = null;
    let timedOut = false;
    let error = null;
    try {
        await ns.write(resultFile, "", "w");
        launch = await launchHarvestWorker(ns, { script, args, dependencies, deadline, final });
        while (launch.pid && ns.isRunning(launch.pid) && Date.now() < deadline)
            await ns.sleep(100);
        if (launch.pid && ns.isRunning(launch.pid)) {
            timedOut = true;
            ns.kill(launch.pid);
        }
        try {
            const raw = JSON.parse(ns.read(resultFile) || "null");
            if (isRecord(raw) && Object.entries(expected).every(([key, value]) => raw[key] === value))
                result = raw;
        }
        catch { }
    }
    catch (e) {
        error = String(e);
    }
    finally {
        if (launch.pid && ns.isRunning(launch.pid))
            ns.kill(launch.pid);
    }
    return { workerStarted: !!launch.pid, completed: result?.['completed'] === true && !timedOut,
        reason: error ? "pass-exception" : timedOut ? "worker-timeout" : !launch.pid ? launch.reason : !result ? "worker-exited-without-result" : result['reason'],
        error, launch, result, timedOut };
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

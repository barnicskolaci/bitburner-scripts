// auto-update.js: keeps in-game scripts in sync with a GitHub branch.
// Every --interval minutes it asks GitHub for the branch head commit. When the commit changed it
// runs git-pull.js, kills every other script on every server, and restarts autopilot.js with the
// arguments it was running with. autopilot.js relaunches this script (see ensureAutoUpdater there),
// so a new version of this file is picked up automatically, and aug installs don't stop the loop.
//
//   run auto-update.js                 enable with defaults (barnicskolaci/bitburner-scripts @ live, 20 min)
//   run auto-update.js --now           also check immediately instead of waiting for the first interval
//   run auto-update.js --disable       stop and keep autopilot from relaunching it
const configFile = "auto-update.txt";
const shaFile = "auto-update-sha.txt";
const logFile = "auto-update-log.txt";
const lastCheckFile = "auto-update-last-check.txt"; // ms timestamp of the last GitHub check, survives restarts
const pendingFile = "auto-update-pending.txt"; // head seen but blocked by a busy script, survives restarts
const argsSchema = [
    ["github", "barnicskolaci"],
    ["repository", "bitburner-scripts"],
    ["branch", "live"],
    ["interval", 20],   // minutes between checks
    ["now", false],
    ["disable", false],
];
// Scripts that drive the UI or are mid-reset: never restart underneath them; recheck every few seconds
// so the short gaps between back-to-back infiltration runs are caught.
// Long-lived helpers are deliberately absent: go.js (IPvGO), infiltrate.js (setInterval UI hook), graft-manager.js.
const busyPattern = /(?:^|\/)(?:infiltration-runner|money-infiltration|casino(?:-roulette|-blackjack)?|ascend|git-pull)\.js$/;

export function autocomplete(data) { data.flags(argsSchema); return []; }

/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");
    const flags = ns.flags(argsSchema);
    if (flags.disable) {
        ns.write(configFile, JSON.stringify({ enabled: false }), "w");
        for (const p of ns.ps("home")) if (p.filename === ns.getScriptName() && p.pid !== ns.pid) ns.kill(p.pid);
        ns.tprint("auto-update disabled.");
        return;
    }
    let cfg = {};
    try { cfg = JSON.parse(ns.read(configFile) || "{}"); } catch { }
    // Explicit flags win; otherwise keep what the saved config says (autopilot relaunches with no args).
    const explicit = new Set(ns.args.filter(a => typeof a === "string" && a.startsWith("--")).map(a => a.slice(2)));
    for (const key of ["github", "repository", "branch", "interval"])
        if (explicit.has(key) || cfg[key] === undefined) cfg[key] = flags[key];
    cfg.enabled = true;
    ns.write(configFile, JSON.stringify(cfg), "w");
    // One instance only: a manual run next to autopilot's copy doubled GitHub polling into HTTP 403 rate limits.
    for (const p of ns.ps("home")) if (p.filename === ns.getScriptName() && p.pid !== ns.pid) ns.kill(p.pid);
    log(ns, `started: ${cfg.github}/${cfg.repository}@${cfg.branch}, every ${cfg.interval} min`);

    // Autopilot relaunches this script after every aug install / script restart (every few minutes in BN8
    // frequent-install mode). A fresh 20-min timer on each start meant no check ever ran, so count the
    // interval from the last real check instead.
    const lastCheck = Number(ns.read(lastCheckFile)) || 0;
    let wait = flags.now ? 0 : Math.max(0, Math.min(cfg.interval * 60000, lastCheck + cfg.interval * 60000 - Date.now()));
    // Head already fetched while a busy script blocked the deploy: recheck locally, not via GitHub.
    // Kept across restarts: in the World Daemon phase infiltration runs back to back and was on home at
    // every 1-min recheck for 50+ min, while the infiltration-free minutes right after each install were
    // spent sleeping out the 20-min interval. A pending head now deploys as soon as the updater starts.
    let pending = ns.read(pendingFile).trim() || null;
    if (pending && pending === ns.read(shaFile).trim()) pending = null;
    if (pending) wait = 0;
    let lastWaitLog = 0;
    while (true) {
        await ns.sleep(wait);
        wait = cfg.interval * 60000;
        let sha = pending;
        pending = null;
        if (!sha) {
            ns.write(lastCheckFile, String(Date.now()), "w");
            try { sha = await headSha(cfg); }
            catch (e) { log(ns, `WARN: could not read branch head: ${e}`); continue; }
        }
        if (sha === ns.read(shaFile).trim()) { ns.write(pendingFile, "", "w"); continue; }
        const busy = ns.ps("home").find(p => busyPattern.test(p.filename));
        if (busy) {
            if (Date.now() - lastWaitLog >= 5 * 60000) {
                log(ns, `update ${sha.slice(0, 7)} waiting: ${busy.filename} is running`);
                lastWaitLog = Date.now();
            }
            pending = sha;
            ns.write(pendingFile, sha, "w");
            wait = 5000;
            continue;
        }
        log(ns, `new commit ${sha.slice(0, 7)}; pulling`);
        const pullPid = ns.run("git-pull.js", 1, "--github", cfg.github, "--repository", cfg.repository, "--branch", cfg.branch);
        if (!pullPid) { log(ns, "WARN: could not start git-pull.js (RAM?), retrying in 1 min"); wait = 60000; continue; }
        const deadline = Date.now() + 10 * 60000;
        while (ns.isRunning(pullPid) && Date.now() < deadline) await ns.sleep(1000);
        if (ns.isRunning(pullPid)) { ns.kill(pullPid); log(ns, "WARN: git-pull.js timed out"); continue; }
        // The pull takes ~15 s; work-for-factions can start an infiltration meanwhile. Killing it mid-run
        // strands the game on the sidebar-less infiltration page (casino-roulette then fails, 2026-12-07 20:30).
        const busyDeadline = Date.now() + 10 * 60000;
        let lateBusy = ns.ps("home").find(p => busyPattern.test(p.filename) && p.filename !== "git-pull.js");
        if (lateBusy) log(ns, `update ${sha.slice(0, 7)} pulled; waiting for ${lateBusy.filename} before restart`);
        while (lateBusy && Date.now() < busyDeadline) {
            await ns.sleep(500);
            lateBusy = ns.ps("home").find(p => busyPattern.test(p.filename) && p.filename !== "git-pull.js");
        }
        ns.write(shaFile, sha, "w");
        ns.write(pendingFile, "", "w");
        restart(ns, sha);
        return; // autopilot relaunches the freshly pulled auto-update.js
    }
}

async function headSha(cfg) {
    const url = `https://api.github.com/repos/${cfg.github}/${cfg.repository}/commits/${encodeURIComponent(cfg.branch)}`;
    const response = await fetch(url, { headers: { Accept: "application/vnd.github.sha" }, cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const sha = (await response.text()).trim();
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`unexpected response ${sha.slice(0, 60)}`);
    return sha;
}

/** @param {NS} ns */
function restart(ns, sha) {
    const autopilot = ns.ps("home").find(p => p.filename === "autopilot.js");
    const apArgs = autopilot ? autopilot.args : [];
    const seen = new Set(["home"]), queue = ["home"];
    while (queue.length) for (const next of ns.scan(queue.shift())) if (!seen.has(next)) { seen.add(next); queue.push(next); }
    for (const host of seen) ns.killall(host, true); // safetyGuard keeps this script alive on home
    const pid = ns.run("autopilot.js", 1, ...apArgs);
    log(ns, `deployed ${sha.slice(0, 7)}; restarted autopilot.js [${apArgs.join(" ")}] pid ${pid}`);
}

/** @param {NS} ns */
function log(ns, message) {
    const line = `${new Date().toISOString()} ${message}`;
    ns.print(line);
    const kept = (ns.read(logFile) + line + "\n").split("\n").filter(Boolean).slice(-300);
    ns.write(logFile, kept.join("\n") + "\n", "w");
}

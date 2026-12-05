import { policyOverridesFile, readPolicyOverrides, serializePolicyOverrides, isScriptDisabledByOverrides, withScriptDisabled, scriptBaseName, } from './policy-overrides.js';
const modules = [
    { label: "Stock trading", script: "stockmaster.js", note: "BN8 income" },
    { label: "Hack batcher", script: "hack.js", also: ["hack-target.js", "grow-target.js", "weak-target.js"] },
    { label: "Faction work", script: "work-for-factions.js" },
    { label: "Sleeves", script: "sleeve.js" },
    { label: "Darknet", script: "darknet-manager.js", also: ["darknet.js"] },
    { label: "IPvGO", script: "go.js" },
    { label: "Grafting", script: "graft-manager.js" },
    { label: "Hacknet", script: "hacknet-upgrade-manager.js", also: ["spend-hacknet-hashes.js"] },
    { label: "Gang", script: "gangs.js" },
    { label: "Corporation", script: "run-corporation.js", also: ["corporation.js"] },
    { label: "Bladeburner", script: "bladeburner.js" },
    { label: "Infiltration", script: "money-infiltration.js" },
    { label: "Contracts", script: "contractor.js" },
];
const goConfigFile = "go.js.config.txt";
const goSizes = [5, 7, 9, 13];
function readJson(ns, file) {
    try {
        const v = JSON.parse(ns.read(file) || "null");
        return typeof v === "object" && v !== null && !Array.isArray(v) ? v : null;
    }
    catch {
        return null;
    }
}
function fmtMoney(n) {
    if (!Number.isFinite(n))
        return "$?";
    const a = Math.abs(n), sign = n < 0 ? "-" : "";
    for (const [v, s] of [[1e15, "q"], [1e12, "t"], [1e9, "b"], [1e6, "m"], [1e3, "k"]])
        if (a >= v)
            return `${sign}$${(a / v).toFixed(2)}${s}`;
    return `${sign}$${a.toFixed(0)}`;
}
function isRouter(value) {
    return typeof value === "object" && value !== null && typeof value.toPage === "function";
}
/** Opens the game's built-in developer menu page ("Dev"), the same way SphyxOS's devMenu.js does:
 * find the UI router among the game's webpack modules and route to it. The router is cached after the first find. */
export function openDevMenu() {
    const g = globalThis;
    const known = [g["__bbDashboardRouter"], g["__bbGuardian"]?.router];
    for (const router of known)
        if (isRouter(router)) {
            router.toPage("Dev");
            return "Developer menu opened.";
        }
    const chunk = g["webpackChunkbitburner"];
    if (!chunk)
        return "Developer menu: game modules not found (webpackChunkbitburner missing).";
    if (!g["webpackRequire"])
        chunk.push([[-1], {}, (w) => { g["webpackRequire"] = w; }]);
    const req = g["webpackRequire"];
    if (!req?.m)
        return "Developer menu: webpack require not available.";
    const skip = new Set(Object.keys(chunk[0]?.[1] ?? {}));
    for (const id of Object.keys(req.m)) {
        if (skip.has(id))
            continue;
        let mod;
        try {
            mod = req(id);
        }
        catch {
            continue;
        }
        if (typeof mod !== "object" || mod === null)
            continue;
        for (const value of Object.values(mod)) {
            if (!isRouter(value))
                continue;
            g["__bbDashboardRouter"] = value;
            value.toPage("Dev");
            return "Developer menu opened.";
        }
    }
    return "Developer menu: router not found.";
}
/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");
    if (ns.ps("home").some(p => scriptBaseName(p.filename) === "dashboard.js" && p.pid !== ns.pid)) {
        ns.tprint("dashboard.js is already running.");
        return;
    }
    ns.ui.openTail();
    ns.ui.resizeTail(560, 640);
    ns.ui.setTailTitle("Control panel");
    // Running the panel means you want it: clear a previous Hide so autopilot keeps it open again.
    const startOverrides = readPolicyOverrides(ns);
    if (startOverrides.hideDashboard)
        ns.write(policyOverridesFile, serializePolicyOverrides({ ...startOverrides, hideDashboard: false }), "w");
    const React = globalThis.React;
    const e = (type, props, ...children) => React.createElement(type, props, ...children);
    let message = "";
    let dirty = true;
    // Click handlers run outside the script, where ns calls throw ("concurrent calls" while ns.sleep is pending).
    // So a click only queues its action; the main loop runs it between sleeps.
    const pending = [];
    const runPending = () => {
        while (pending.length) {
            const action = pending.shift();
            try {
                action?.();
            }
            catch (error) {
                message = `Action failed: ${String(error)}`;
            }
            dirty = true;
        }
    };
    const save = (overrides, note) => {
        ns.write(policyOverridesFile, serializePolicyOverrides(overrides), "w");
        message = note;
        dirty = true;
    };
    const killModule = (m) => {
        const names = new Set([scriptBaseName(m.script), ...(m.also ?? [])]);
        let killed = 0;
        for (const p of ns.ps("home"))
            if (names.has(scriptBaseName(p.filename)) && ns.kill(p.pid))
                killed++;
        return killed;
    };
    const toggleModule = (m) => {
        const o = readPolicyOverrides(ns);
        const disable = !isScriptDisabledByOverrides(o, m.script);
        save(withScriptDisabled(o, m.script, disable), disable ?
            `${m.label} off (stopped ${killModule(m)} script(s) on home).` : `${m.label} on: daemon will start it on its next pass.`);
    };
    const setGoSize = (size) => {
        const config = readJson(ns, goConfigFile) ?? {};
        ns.write(goConfigFile, JSON.stringify({ ...config, "board-size": size }), "w");
        const restarted = killModule({ label: "IPvGO", script: "go.js" }) > 0;
        message = `IPvGO board ${size}x${size}${restarted ? " (go.js restarted by daemon shortly)" : ""}. The game in progress counts as a loss if abandoned.`;
        dirty = true;
    };
    while (true) {
        const th = ns.ui.getTheme();
        const o = readPolicyOverrides(ns);
        const running = new Set(ns.ps("home").map(p => scriptBaseName(p.filename)));
        const ap = readJson(ns, "/Temp/autopilot-task-status.txt");
        const installState = readJson(ns, "/Temp/faction-manager-install-state.txt");
        const fm = readJson(ns, "/Temp/affordable-augs.txt");
        const wf = readJson(ns, "/Temp/work-for-factions-hud.txt");
        const stocks = readJson(ns, "/Temp/stock-positions.txt");
        const goConfig = readJson(ns, goConfigFile);
        const goSize = Number(goConfig?.["board-size"] ?? 5);
        const cash = ns.getServerMoneyAvailable("home");
        const box = { border: `1px solid ${th.primary}`, padding: "4px 6px", marginBottom: "6px", fontFamily: "monospace", fontSize: "14px" };
        const h = (text) => e("div", { style: { color: th.primary, fontWeight: "bold", marginBottom: "2px" } }, text);
        const line = (label, value, color = th.primary) => e("div", { style: { display: "flex" } }, e("span", { style: { color: th.secondary, width: "130px", flexShrink: 0 } }, label), e("span", { style: { color, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, String(value ?? "—")));
        const btn = (text, on, onClick, title = "") => e("button", {
            onClick: () => { pending.push(onClick); }, title,
            style: { margin: "2px", padding: "2px 6px", cursor: "pointer", fontFamily: "monospace", fontSize: "13px", minWidth: "118px",
                background: on === null ? "#1a1a2e" : on ? "#0b2e0b" : "#3a0d0d",
                color: on === null ? "#9ecbff" : on ? "#7dff7d" : "#ff8a8a",
                border: `1px solid ${on === null ? "#9ecbff" : on ? "#3fbf3f" : "#bf3f3f"}` },
        }, text);
        // Status
        const positions = stocks?.["positions"] && typeof stocks["positions"] === "object" ? Object.entries(stocks["positions"]) : [];
        const held = positions.filter(([, p]) => p["position"] === "long" || p["position"] === "short");
        const stockValue = held.reduce((sum, [, p]) => sum + (Number(p["value"]) || 0), 0);
        const workAge = Date.now() - Number(wf?.["ts"] ?? 0);
        const status = e("div", { style: box }, h("Status"), line("Autopilot", ap?.["status"]), line("Cash / stocks", `${fmtMoney(cash)} / ${fmtMoney(stockValue)}`), line("Positions", held.length ? held.map(([sym, p]) => `${p["position"] === "short" ? "-" : "+"}${sym} ${fmtMoney(Number(p["value"]))}`).join("  ") : "none"), line("Working for", workAge < 120000 ? `${wf?.["faction"] ?? "?"} (${wf?.["workType"] ?? "?"})` : "—"), line("Augs queued", `${fm?.["awaiting_install_count_ex_nf"] ?? "?"} (+NF ${fm?.["awaiting_install_count_nf"] ?? "?"})`), line("Install", o.holdInstalls ? "HELD by this panel" : (() => {
            const at = Number(installState?.["installCountdown"]) || 0;
            return at > Date.now() ? `countdown: ${Math.ceil((at - Date.now()) / 1000)}s` : "auto (faction-manager decides)";
        })()));
        // Policies
        const policies = e("div", { style: box }, h("Policies"), e("div", null, btn(o.holdInstalls ? "Installs: HELD" : "Installs: auto", !o.holdInstalls, () => save({ ...readPolicyOverrides(ns), holdInstalls: !o.holdInstalls }, o.holdInstalls ? "Installs back on auto." : "Installs held: faction-manager will keep buying but not reset."), "Hold stops faction-manager from handing off to ascend.js (no aug install / reset)."), btn(o.disableStockInfluence ? "Stock push: off" : "Stock push: on", !o.disableStockInfluence, () => save({ ...readPolicyOverrides(ns), disableStockInfluence: !o.disableStockInfluence }, o.disableStockInfluence ? "Hack batcher will push prices toward our positions again." : "Hack batcher stops pushing stock prices."), "hack.js grows servers of stocks we hold long and hacks those we short, with {stock:true}."), btn("Hide panel", null, () => {
            save({ ...readPolicyOverrides(ns), hideDashboard: true }, "Hidden.");
            ns.ui.closeTail();
            ns.exit();
        }, "Close the panel; autopilot will not reopen it until you run dashboard.js again."), btn("Dev menu", null, () => { message = openDevMenu(); dirty = true; }, "Open the game's built-in developer menu page.")), e("div", null, e("span", { style: { color: th.secondary, marginRight: "6px" } }, "IPvGO board"), ...goSizes.map(size => btn(`${size}x${size}`, goSize === size, () => setGoSize(size)))));
        // Modules
        const moduleButtons = modules.map(m => {
            const off = isScriptDisabledByOverrides(o, m.script);
            const run = running.has(scriptBaseName(m.script));
            const state = off ? "OFF" : run ? "running" : "idle";
            return btn(`${m.label}: ${state}`, !off, () => toggleModule(m), `${m.script}${m.note ? " — " + m.note : ""}. "idle" means allowed but not running now (daemon decides).`);
        });
        const modulesBox = e("div", { style: box }, h("Modules (click to turn off/on)"), e("div", { style: { display: "flex", flexWrap: "wrap" } }, ...moduleButtons));
        const footer = e("div", { style: { color: th.info ?? th.secondary, fontFamily: "monospace", fontSize: "13px", whiteSpace: "normal" } }, message || `Overrides live in ${policyOverridesFile}.`);
        ns.clearLog();
        ns.printRaw(e("div", null, status, policies, modulesBox, footer));
        dirty = false;
        for (let i = 0; i < 20 && !dirty; i++) {
            await ns.sleep(100);
            runPending();
        }
    }
}

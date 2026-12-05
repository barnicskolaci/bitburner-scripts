// Watches the running game over Chrome DevTools (Steam launch option --remote-debugging-port=9222)
// and keeps automation alive. Started by benchmark-collector.mjs; can also run on its own:
//   node tools/game-guardian.mjs --out C:\Users\Laszlo\Downloads\bitburner
//
// Every --interval seconds it reads the game's own state (not what scripts log) and writes:
//   game-state.json    latest snapshot: page, focus, current work, money, skills, home RAM, scripts on home
//   game-state.jsonl   history of snapshots plus incidents (kept to the last ~3000 lines)
//   game-console.log   uncaught page errors, console errors and page reloads, with timestamps
// If no controller script (autopilot, casino, ascend, infiltration runner, git-pull) runs on home for two checks
// in a row (a reload after a freeze, a crash, a bad deploy, a crashed post-install casino), it types
// `run autopilot.js <last seen args>` into the game's terminal and records a "recovery" incident.
// Leftover hacking workers don't count: after the 2026-12-05 15:00 install a crashed casino-roulette left one
// Remote/weak-target.js running, which kept the old "no scripts at all" check from ever firing.
// Pause recovery by creating guardian-pause.txt in --out (delete it to resume).
// With remoteApi (set when started by the collector, which is the Remote API server), it also reconnects the
// game's Remote API when it stays Offline: the game's own auto-reconnect is off when its reconnection delay is 0.
import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";

const snapshotExpression = String.raw`(() => {
  let req = globalThis.__bbWebpackRequire;
  if (!req && globalThis.webpackChunkbitburner) {
    globalThis.webpackChunkbitburner.push([[Symbol("guardian")], {}, r => { req = r; }]);
    globalThis.__bbWebpackRequire = req;
  }
  if (!req?.m) throw new Error("webpack runtime not found");
  let found = globalThis.__bbGuardian;
  if (!found) {
    found = {};
    for (const id of Object.keys(req.m)) {
      let e; try { e = req(id); } catch { continue; }
      if (!e || typeof e !== "object") continue;
      for (const k of Object.keys(e)) {
        let v; try { v = e[k]; } catch { continue; }
        if (!v || typeof v !== "object") continue;
        if (!found.player && "skills" in v && "money" in v && "currentWork" in v && typeof v.getHomeComputer === "function") found.player = v;
        else if (!found.terminal && typeof v.executeCommands === "function") found.terminal = v;
        else if (!found.router && typeof v.toPage === "function" && typeof v.page === "function") found.router = v;
      }
      if (found.player && found.terminal && found.router) break;
    }
    if (!found.player || !found.terminal) throw new Error("game modules not found");
    globalThis.__bbGuardian = found;
  }
  let remote = globalThis.__bbGuardianRemote;
  if (remote === undefined) { // the Remote API module: a status function ("Online"/"Reconnecting"/...) and connect()
    remote = null;
    const src = Function.prototype.toString;
    for (const id of Object.keys(req.m)) {
      let s; try { s = src.call(req.m[id]); } catch { continue; }
      if (!s.includes('"Reconnecting"') || !s.includes("startConnection")) continue;
      let e; try { e = req(id); } catch { continue; }
      const fns = Object.values(e ?? {}).filter(v => typeof v === "function");
      const status = fns.find(f => src.call(f).includes('"Reconnecting"'));
      const connect = fns.find(f => /startConnection\(\)/.test(src.call(f)));
      if (status && connect) { remote = { status, connect }; break; }
    }
    globalThis.__bbGuardianRemote = remote;
  }
  const P = found.player, home = P.getHomeComputer();
  const scripts = [...home.runningScriptMap.values()].flatMap(m => [...m.values()])
    .map(r => ({ pid: r.pid, file: r.filename, args: r.args, ram: r.ramUsage, threads: r.threads }));
  const w = P.currentWork;
  return {
    page: (() => { try { return String(found.router.page()); } catch { return null; } })(),
    focus: !!P.focus,
    work: w ? { type: w.type, target: w.factionName ?? w.companyName ?? w.crimeType ?? w.classType ?? w.augmentation ?? null } : null,
    money: P.money, bitNode: P.bitNodeN, hp: P.hp?.current,
    skills: { ...P.skills },
    home: { maxRam: home.maxRam, ramUsed: home.ramUsed, cores: home.cpuCores },
    scripts,
    remoteApi: (() => { try { return remote ? String(remote.status()) : null; } catch { return null; } })(),
  };
})()`;

const reconnectExpression = String.raw`(() => {
  const r = globalThis.__bbGuardianRemote;
  if (!r) throw new Error("remote api module not found");
  r.connect();
  return String(r.status());
})()`;

const controllerPattern = /(?:^|\/)(?:autopilot|casino(?:-roulette|-blackjack)?|ascend|infiltration-runner|money-infiltration|git-pull)\.js$/;

const runExpression = command => String.raw`(() => {
  const t = globalThis.__bbGuardian?.terminal;
  if (!t) throw new Error("terminal not found");
  t.executeCommands(${JSON.stringify(command)});
  return true;
})()`;

export function startGuardian({ out, port = 9222, interval = 60, remoteApi = false } = {}) {
  const stateFile = path.join(out, "game-state.json"), historyFile = path.join(out, "game-state.jsonl");
  const consoleFile = path.join(out, "game-console.log"), pauseFile = path.join(out, "guardian-pause.txt");
  let socket = null, nextId = 1, emptyChecks = 0, lastAutopilotArgs = [], historyLines = 0;
  let lastRecovery = 0, lastRecoveryWasUpdate = false, lastUpdaterNudge = 0;
  let offlineChecks = 0, lastReconnect = 0;
  const pending = new Map();
  const now = () => new Date().toISOString();
  const appendConsole = line => fs.appendFile(consoleFile, `${now()} ${line}\n`).catch(() => { });
  const record = async entry => {
    entry = { ts: now(), ...entry };
    await fs.appendFile(historyFile, JSON.stringify(entry) + "\n").catch(() => { });
    if (++historyLines % 500 === 0) { // trim history
      const lines = (await fs.readFile(historyFile, "utf8").catch(() => "")).split("\n").filter(Boolean);
      if (lines.length > 3000) await fs.writeFile(historyFile, lines.slice(-3000).join("\n") + "\n").catch(() => { });
    }
  };
  try { lastAutopilotArgs = JSON.parse(readFileSync(stateFile, "utf8")).lastAutopilotArgs ?? []; } catch { }

  const send = (method, params = {}, timeoutMs = 20000) => new Promise((resolve, reject) => {
    if (!socket || socket.readyState !== 1) return reject(new Error("devtools not connected"));
    const id = nextId++;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out after ${timeoutMs} ms`)); }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };

  async function connect() {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find(t => t.type === "page" && /bitburner/i.test(t.title + t.url)) ?? list.find(t => t.type === "page");
      if (!page) throw new Error("no page target");
      socket = new WebSocket(page.webSocketDebuggerUrl);
      socket.onopen = async () => {
        appendConsole(`devtools attached (${page.title})`);
        await send("Runtime.enable").catch(() => { });
        await send("Log.enable").catch(() => { });
        await send("Page.enable").catch(() => { });
      };
      socket.onmessage = event => {
        const msg = JSON.parse(event.data);
        if (msg.id && pending.has(msg.id)) {
          const p = pending.get(msg.id); pending.delete(msg.id); clearTimeout(p.timer);
          msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
          return;
        }
        if (msg.method === "Runtime.exceptionThrown") {
          const d = msg.params.exceptionDetails;
          appendConsole(`EXCEPTION ${(d.exception?.description ?? d.text ?? "").split("\n").slice(0, 4).join(" | ")}`);
        } else if (msg.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(msg.params.type)) {
          appendConsole(`console.${msg.params.type} ${msg.params.args.map(a => a.value ?? a.description ?? "").join(" ").slice(0, 600)}`);
        } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
          appendConsole(`log.error ${msg.params.entry.text.slice(0, 600)}`);
        } else if (msg.method === "Page.frameNavigated" && !msg.params.frame.parentId) {
          appendConsole("PAGE RELOADED");
          record({ incident: "page-reload" });
        }
      };
      socket.onclose = () => { socket = null; for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error("devtools closed")); } pending.clear(); };
      socket.onerror = () => { };
    } catch (e) { socket = null; }
  }

  async function check() {
    if (!socket || socket.readyState > 1) { await connect(); return; }
    if (socket.readyState !== 1) return;
    const started = Date.now();
    let snap;
    try { snap = await evaluate(snapshotExpression); }
    catch (e) {
      const ms = Date.now() - started;
      await record({ incident: "snapshot-failed", ms, error: String(e.message ?? e) });
      if (/timed out/.test(String(e))) appendConsole(`UNRESPONSIVE: snapshot took >${ms} ms (game main thread blocked)`);
      return;
    }
    const latencyMs = Date.now() - started;
    const autopilot = snap.scripts.find(s => /(^|\/)autopilot\.js$/.test(s.file));
    if (autopilot) lastAutopilotArgs = autopilot.args;
    emptyChecks = snap.scripts.some(s => controllerPattern.test(s.file)) ? 0 : emptyChecks + 1;
    const state = { ts: now(), latencyMs, lastAutopilotArgs, emptyChecks, ...snap };
    await fs.writeFile(stateFile, JSON.stringify(state, null, 2)).catch(() => { });
    await record({ latencyMs, page: snap.page, focus: snap.focus, work: snap.work, money: Math.round(snap.money),
      hacking: snap.skills.hacking, homeRamUsed: snap.home.ramUsed, homeMaxRam: snap.home.maxRam,
      scripts: snap.scripts.map(s => s.file), remoteApi: snap.remoteApi });
    if (latencyMs > 3000) appendConsole(`SLOW: snapshot took ${latencyMs} ms`);
    // Remote API dropped (game reload, collector restart, toggled in options): reconnect after 2 Offline
    // checks, at most every 5 minutes so a missing server can't spam the game with connection errors.
    offlineChecks = snap.remoteApi === "Offline" ? offlineChecks + 1 : 0;
    if (remoteApi && offlineChecks >= 2 && Date.now() - lastReconnect > 5 * 60000) {
      lastReconnect = Date.now();
      try {
        const status = await evaluate(reconnectExpression);
        await record({ incident: "remote-api-reconnect", status });
        appendConsole(`REMOTE API: offline for ${offlineChecks} checks; asked the game to reconnect (${status})`);
      } catch (e) { await record({ incident: "remote-api-reconnect-failed", error: String(e.message ?? e) }); }
    }
    // Updater starved: autopilot relaunches auto-update.js after every install, and an updater older than 471d244
    // restarts its 20-min timer each time, so in BN8 frequent-install mode (installs every 2-10 min) no GitHub check
    // ran from 15:41 to 17:15 on 2026-12-05 and 3 commits sat undeployed. auto-update-log.txt (copied here by the
    // collector) shows it: only "started:" lines for a long time. Then run `auto-update.js --now` once, at most every
    // 45 min, and only while autopilot is up (the crash-loop path above handles the rest). --now on an up-to-date
    // branch is one GitHub request; on a new commit the updater pulls and restarts autopilot itself.
    if (autopilot && Date.now() - lastUpdaterNudge > 45 * 60000) {
      const lines = (await fs.readFile(path.join(out, "auto-update-log.txt"), "utf8").catch(() => "")).trim().split("\n");
      const lastReal = lines.filter(l => l && !/ started: /.test(l)).pop();
      const lastRealMs = lastReal ? Date.parse(lastReal.slice(0, 24)) : 0;
      const startsSince = lines.filter(l => / started: /.test(l) && Date.parse(l.slice(0, 24)) > lastRealMs).length;
      if (lines.length > 1 && Date.now() - lastRealMs > 45 * 60000 && startsSince >= 3) {
        lastUpdaterNudge = Date.now();
        const command = "run auto-update.js --now";
        try {
          await evaluate(runExpression(command));
          await record({ incident: "updater-nudge", command, startsSince, lastReal: lastReal ?? null, page: snap.page });
          appendConsole(`UPDATER NUDGE: no update check logged for ${Math.round((Date.now() - lastRealMs) / 60000)} min (${startsSince} restarts); ran "${command}"`);
        } catch (e) { await record({ incident: "updater-nudge-failed", command, error: String(e.message ?? e) }); }
      }
    }
    if (emptyChecks >= 2) {
      const paused = await fs.stat(pauseFile).then(() => true, () => false);
      if (paused) { if (emptyChecks === 2) await record({ incident: "no-scripts-paused" }); return; }
      // Crash loop (recovered less than 10 min ago): every recovery kills auto-update.js before its first 20-minute
      // check, so a fix pushed to live never deploys (2026-12-05 15:06-15:14, casino-roulette crashing autopilot every
      // 2 min while its fix 752f432 sat on live). Alternate with `auto-update.js --now`: it pulls and restarts
      // autopilot itself when live has a new commit, and the next recovery runs autopilot again if it had none.
      const useUpdater = Date.now() - lastRecovery < 10 * 60000 && !lastRecoveryWasUpdate;
      const command = useUpdater ? "run auto-update.js --now"
        : ["run autopilot.js", ...lastAutopilotArgs.map(a => typeof a === "string" && /\s/.test(a) ? JSON.stringify(a) : String(a))].join(" ");
      try {
        await evaluate(runExpression(command));
        lastRecovery = Date.now();
        lastRecoveryWasUpdate = useUpdater;
        await record({ incident: "recovery", command, page: snap.page });
        appendConsole(`RECOVERY: no controller script running for ${emptyChecks} checks; ran "${command}"`);
        emptyChecks = 0;
      } catch (e) { await record({ incident: "recovery-failed", command, error: String(e.message ?? e) }); }
    }
  }

  const loop = async () => { try { await check(); } catch { } setTimeout(loop, interval * 1000); };
  loop();
}

if (import.meta.url === `file:///${process.argv[1]?.replaceAll("\\", "/")}`) {
  const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, a) => (i % 2 ? acc : [...acc, [a[i].replace(/^--/, ""), a[i + 1]]]), []));
  startGuardian({ out: path.resolve(args.out ?? process.cwd()), port: Number(args.port ?? 9222), interval: Number(args.interval ?? 60) });
}

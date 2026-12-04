import type { NS } from '@ns';

type FlagValue = string | number | boolean | string[];

interface SweepFlags extends Record<string, unknown> {
  status: FlagValue;
  reset: FlagValue;
  mark: FlagValue;
  'dry-run': FlagValue;
  solver: FlagValue;
  'max-difficulty': FlagValue;
  reserve: FlagValue;
  timeout: FlagValue;
}

type LocationName = Parameters<NS['infiltration']['getInfiltration']>[0];

interface SweepLocation {
  name: LocationName;
  city: string;
}

interface InfiltrationDetails {
  location: SweepLocation;
  difficulty: number;
}

interface SavedProgress {
  version: 1;
  completed: string[];
  updatedAt: string;
}

declare global {
  interface Window {
    autoInfFarmOwner?: boolean | number;
    tmrAutoInf?: ReturnType<typeof setInterval>;
    __infiltrationSweepPid?: number;
    __infFarmKeyShim?: InfiltrationKeyListenerShim;
  }
  interface Document {
    __infFarmKeyShim?: InfiltrationKeyListenerShim;
  }
}

function isFlagValue(value: unknown): value is FlagValue {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ||
    Array.isArray(value) && value.every(item => typeof item === 'string');
}

function isSweepFlags(value: Record<string, unknown>): value is SweepFlags {
  return isFlagValue(value['status']) && isFlagValue(value['reset']) &&
    isFlagValue(value['mark']) && isFlagValue(value['dry-run']) &&
    isFlagValue(value['solver']) && isFlagValue(value['max-difficulty']) &&
    isFlagValue(value['reserve']) && isFlagValue(value['timeout']);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * infiltrate-sweep.js | Bitburner 3.0.1 | no Singularity
 * One success per infiltratable company, with persistent progress.
 * Uses your existing auto-infiltrate.js's --manual minigame solver.
 *
 *   run infiltrate-sweep.js
 *   run infiltrate-sweep.js --status
 *   run infiltrate-sweep.js --mark "VitaLife,ECorp"  // Previously completed
 *   run infiltrate-sweep.js --reset             // Clear saved completions
 *   run infiltrate-sweep.js --dry-run
 *   run infiltrate-sweep.js --max-difficulty 3.0
 *
 * WARNING: Bitburner does not expose past infiltration completions in
 * Netscript. This tracker only knows completions recorded by this script
 * or entered with --mark. Avoid running other UI-driving scripts at once.
 */

const SAVE_FILE = "infiltration-sweep-progress.txt";
const CITIES = ["Sector-12", "Aevum", "Volhaven", "Chongqing", "New Tokyo", "Ishima"];
const GAME_TICK_MS = 25;

/** @param {NS} ns */
export async function main(ns: NS): Promise<void> {
  const parsedFlags = ns.flags([
    ["status", false], ["reset", false], ["mark", ""], ["dry-run", false],
    ["solver", "auto-infiltrate.js"], ["max-difficulty", 3.49],
    ["reserve", 1_000_000], ["timeout", 300_000],
  ]);
  if (!isSweepFlags(parsedFlags)) throw new Error('Unable to parse infiltration sweep flags.');
  const flags = parsedFlags;
  ns.disableLog("ALL");
  if (ns.getHostname() !== "home") {
    ns.tprint("SWEEP: Run this script on home.");
    return;
  }

  const wnd: Window = eval("window");
  const doc = wnd.document;
  const note = (message: string): void => ns.print("[SWEEP] " + message);
  const uiText = (element: HTMLElement | null | undefined): string => (element?.innerText || element?.textContent || "").trim();
  const sleep = (ms = 200): Promise<boolean> => ns.sleep(ms);
  const pageHeading = (pattern: RegExp): boolean => Array.from(doc.querySelectorAll<HTMLElement>("h4")).some(el => pattern.test(uiText(el)));
  const button = (pattern: string | RegExp, root: ParentNode = doc): HTMLButtonElement | undefined => Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find(
    el => !el.disabled && (typeof pattern === "string" ? uiText(el) === pattern : pattern.test(uiText(el)))
  );

  function loadProgress(): Set<string> {
    try {
      const saved: unknown = JSON.parse(ns.read(SAVE_FILE) || "{}");
      if (saved === null) throw new Error('Progress JSON is null.');
      const completed = isRecord(saved) ? saved['completed'] : undefined;
      return new Set(Array.isArray(completed) ? completed.filter((item): item is string => typeof item === "string") : []);
    } catch (_) {
      throw Error("Progress file is malformed: " + SAVE_FILE + ". Back it up before using --reset.");
    }
  }
  async function saveProgress(done: Set<string>): Promise<void> {
    await ns.write(SAVE_FILE, JSON.stringify({
      version: 1, completed: [...done].sort(), updatedAt: new Date().toISOString(),
    }, null, 2), "w");
  }

  let done = loadProgress();
  const allLocations = ns.infiltration.getPossibleLocations();
  const validNames = new Set<string>(allLocations.map(loc => loc.name));
  if (flags.reset) {
    done = new Set();
    await saveProgress(done);
    ns.tprint("SWEEP: Completion history cleared. No companies were infiltrated.");
    return;
  }
  if (flags.mark) {
    const requested = String(flags.mark).split(",").map(s => s.trim()).filter(Boolean);
    const invalid = requested.filter(s => !validNames.has(s));
    if (invalid.length) {
      ns.tprint("SWEEP: Unknown company name(s): " + invalid.join(", "));
      return;
    }
    requested.forEach(s => done.add(s));
    await saveProgress(done);
    ns.tprint("SWEEP: Marked previously completed: " + requested.join(", "));
    return;
  }
  if (flags.status) {
    const validDone = [...done].filter(x => validNames.has(x));
    ns.tprint(`SWEEP: ${validDone.length}/${allLocations.length} companies recorded complete.`);
    ns.tprint(`SWEEP: ${allLocations.length - validDone.length} not recorded. Save: ${SAVE_FILE}`);
    if (validDone.length) ns.tprint("SWEEP: Completed: " + validDone.join(", "));
    return;
  }

  const maxDifficulty = Math.min(3.49, Math.max(0, Number(flags["max-difficulty"]) || 3.49));
  const reserve = Math.max(0, Number(flags.reserve) || 0);
  const timeout = Math.max(20_000, Number(flags.timeout) || 300_000);
  const currentCity = ns.getPlayer().city;
  const cityOrder = [currentCity, ...CITIES.filter(x => x !== currentCity)];
  const targetDetails: InfiltrationDetails[] = [];
  const deferred: string[] = [];
  for (const loc of allLocations) {
    if (done.has(loc.name)) continue;
    try {
      const details = ns.infiltration.getInfiltration(loc.name);
      if (details.difficulty >= 3.5 || details.difficulty > maxDifficulty) {
        deferred.push(`${loc.name} (${details.difficulty.toFixed(2)})`);
      } else {
        targetDetails.push(details);
      }
    } catch (err) {
      deferred.push(`${loc.name} (${String(err)})`);
    }
  }
  targetDetails.sort((a, b) =>
    cityOrder.indexOf(a.location.city) - cityOrder.indexOf(b.location.city) ||
    a.difficulty - b.difficulty
  );
  if (flags["dry-run"]) {
    ns.tprint(`SWEEP: ${done.size} recorded complete, ${targetDetails.length} accessible, ${deferred.length} deferred.`);
    for (const x of targetDetails) ns.tprint(`NEXT: ${x.location.city} / ${x.location.name} (${x.difficulty.toFixed(2)})`);
    for (const x of deferred) ns.tprint("TOO HARD: " + x);
    return;
  }

  ns.ui.openTail();
  ns.ui.setTailTitle("INFILTRATION SWEEP | RUNNING");
  ns.ui.resizeTail(590, 390);
  note(`${done.size} already completed; ${targetDetails.length} available; ${deferred.length} too difficult.`);
  if (deferred.length) note("Deferred: " + deferred.join(", "));
  if (!targetDetails.length) {
    note("No new accessible companies. Sweep complete.");
    ns.ui.setTailTitle("INFILTRATION SWEEP | DONE");
    return;
  }

  // Never compete with the main reputation farmer for the same browser UI.
  if (wnd.autoInfFarmOwner || (ns.ps("home").some(p => p.filename === flags.solver && !p.args.includes("--manual")))) {
    note("Stop the automatic infiltration farmer before launching a sweep.");
    ns.ui.setTailTitle("INFILTRATION SWEEP | BLOCKED");
    return;
  }
  if (wnd.__infiltrationSweepPid && ns.isRunning(wnd.__infiltrationSweepPid, "home")) {
    note("Another infiltration sweep is already running.");
    return;
  }
  wnd.__infiltrationSweepPid = ns.pid;

  let ownsSolver = false;
  let cleaned = false;
  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    if (wnd.__infiltrationSweepPid === ns.pid) delete wnd.__infiltrationSweepPid;
    if (!ownsSolver) return;
    // This cleanup matches the cached-factions / performancefix solver.
    if (wnd.tmrAutoInf !== undefined) {
      clearInterval(wnd.tmrAutoInf);
      delete wnd.tmrAutoInf;
    }
    try { doc.__infFarmKeyShim?.restore?.(); } catch (_) {}
  }
  ns.atExit(cleanup);

  async function ensureSolver() {
    if (wnd.tmrAutoInf !== undefined) {
      note("Reusing an already-running manual infiltration solver.");
      return;
    }
    const preferred = String(flags.solver);
    const candidates = [preferred, "autoinfiltrate.js", "autoinfiltrate-farm.js"];
    const filename = candidates.find(f => ns.fileExists(f, "home"));
    if (!filename) throw Error("Missing minigame solver. Save the cached-factions version as auto-infiltrate.js.");
    const source = ns.read(filename);
    if (!source.includes('"manual"')) {
      throw Error(`${filename} is not the --manual-capable infiltration solver.`);
    }
    const pid = ns.run(filename, 1, "--manual", "--quiet");
    if (!pid) throw Error("Could not start " + filename + " (check home RAM).");
    ownsSolver = true;
    for (let i = 0; i < 30 && wnd.tmrAutoInf === undefined; i++) await sleep(100);
    if (wnd.tmrAutoInf === undefined) throw Error("Manual solver never initialized its browser timer.");
    note(`Minigame solver online (${filename}).`);
  }

  function sidebarItem(name: string): HTMLElement | undefined {
    return Array.from(doc.querySelectorAll<HTMLElement>(".MuiDrawer-root .MuiListItem-root"))
      .find(el => uiText(el) === name);
  }
  async function openPage(name: string): Promise<void> {
    let entry = sidebarItem(name);
    if (!entry) {
      sidebarItem("World")?.click();
      await sleep(200);
      entry = sidebarItem(name);
    }
    if (!entry) throw Error("Sidebar option unavailable: " + name);
    entry.click();
    await sleep(300);
  }
  async function dismissTravelNotice(): Promise<void> {
    for (const modal of Array.from(doc.querySelectorAll<HTMLElement>(".MuiModal-root"))) {
      if (/You are now in /.test(uiText(modal))) {
        modal.querySelector<HTMLButtonElement>('button[aria-label="Close"]')?.click();
        // The close icon may have no aria-label in this game version.
        if (/You are now in /.test(uiText(modal))) modal.querySelector<HTMLButtonElement>("button")?.click();
        await sleep(100);
      }
    }
  }
  async function travel(city: string): Promise<void> {
    if (ns.getPlayer().city === city) return;
    if (ns.getServerMoneyAvailable("home") - 200_000 < reserve) {
      throw Error(`Travel to ${city} would breach cash reserve ($${ns.format.number(reserve)}).`);
    }
    await openPage("Travel");
    let travelControl: HTMLElement | undefined = button("Travel to " + city);
    if (!travelControl) {
      travelControl = Array.from(doc.querySelectorAll<HTMLElement>("span")).find(el =>
        uiText(el) === city[0] && !el.closest(".MuiDrawer-root") &&
        wnd.getComputedStyle(el).cursor === "pointer"
      );
    }
    if (!travelControl) throw Error("Cannot find travel destination: " + city);
    travelControl.click();
    await sleep(200);
    const confirmation = Array.from(doc.querySelectorAll<HTMLElement>(".MuiModal-root")).find(el =>
      uiText(el).includes("Would you like to travel to " + city)
    );
    if (confirmation) {
      const confirm = button("Travel", confirmation);
      if (!confirm) throw Error("Travel confirmation unavailable: " + city);
      confirm.click();
      await sleep(300);
    }
    if (ns.getPlayer().city !== city) throw Error("Travel did not reach " + city);
    await dismissTravelNotice();
  }
  function cityLocationLink(name: string): HTMLElement | undefined {
    return Array.from(doc.querySelectorAll<HTMLElement>('span[aria-label]')).find(el =>
      el.getAttribute("aria-label") === name
    ) || button(name);
  }
  function clickInfiltrate(el: HTMLButtonElement): boolean {
    // CompanyLocation.tsx in v3.0.1 rejects untrusted .click() events.
    const propKey = Object.keys(el).find(k => k.startsWith("__reactProps$"));
    const props: unknown = propKey ? Reflect.get(el, propKey) : undefined;
    const handler = isRecord(props) ? props['onClick'] : undefined;
    if (typeof handler !== "function") return false;
    Reflect.apply(handler, undefined, [{ isTrusted: true, target: el, currentTarget: el,
      preventDefault() {}, stopPropagation() {} }]);
    return true;
  }
  async function enterCompany(loc: SweepLocation): Promise<void> {
    await travel(loc.city);
    await openPage("City");
    const link = cityLocationLink(loc.name);
    if (!link) throw Error(`Company ${loc.name} not present in ${loc.city}.`);
    link.click();
    let infiltrate: HTMLButtonElement | undefined;
    for (let i = 0; i < 30; i++) {
      if (ns.getPlayer().city === loc.city && ns.getPlayer().location === loc.name) {
        infiltrate = button("Infiltrate Company");
        if (infiltrate) break;
      }
      await sleep(100);
    }
    if (!infiltrate) throw Error("Company infiltration button unavailable for " + loc.name);
    if (!clickInfiltrate(infiltrate)) throw Error("React infiltration handler missing for " + loc.name);
    for (let i = 0; i < 50; i++) {
      if (pageHeading(/^Infiltrating\b/i) || pageHeading(/^Infiltration successful!/i)) return;
      await sleep(100);
    }
    throw Error("Infiltration page did not open for " + loc.name);
  }
  async function waitForVictory(ms: number): Promise<'victory' | 'failure' | 'hospitalized' | 'interrupted' | 'timeout'> {
    const start = Date.now();
    let sawActivity = false;
    while (Date.now() - start < ms) {
      if (pageHeading(/^Infiltration successful!/i)) return "victory";
      if (pageHeading(/^Infiltration failed/i)) return "failure";
      if (Array.from(doc.querySelectorAll<HTMLElement>(".MuiModal-root")).some(el =>
        /hospitalized|automate infiltration/i.test(uiText(el)))) return "hospitalized";
      const active = pageHeading(/^Infiltrating\b/i) ||
        Array.from(doc.querySelectorAll<HTMLElement>("h5")).some(el => /^Level\s+\d+\s*\/\s*\d+/i.test(uiText(el)));
      if (active) sawActivity = true;
      if (sawActivity && !active && Date.now() - start > 5000) return "interrupted";
      await sleep(200);
    }
    return "timeout";
  }
  async function claimMoney(): Promise<void> {
    const sell = button(/^Sell for\b/i);
    if (!sell) throw Error("Victory appeared but Sell reward button was unavailable.");
    sell.click();
    for (let i = 0; i < 35; i++) {
      if (!pageHeading(/^Infiltration successful!/i)) return;
      await sleep(100);
    }
    throw Error("Sell reward click did not exit victory screen.");
  }

  let successes = 0;
  let failures = 0;
  try {
    await ensureSolver();
    for (const entry of targetDetails) {
      const loc = entry.location;
      if (done.has(loc.name)) continue;
      note(`Attempt ${successes + failures + 1}/${targetDetails.length}: ${loc.name} (${loc.city}), difficulty ${entry.difficulty.toFixed(2)}`);
      try {
        await enterCompany(loc);
        const outcome = await waitForVictory(timeout);
        if (outcome !== "victory") {
          failures++;
          note(`NOT COMPLETED: ${loc.name} (${outcome}). Will be retried on a future sweep.`);
          // A lost UI/failed trusted-keyboard patch can cause hospitalization.
          // Do not chain straight into another infiltration after that.
          if (["hospitalized", "interrupted", "timeout"].includes(outcome)) {
            note("Stopping safely after interrupted mission. Check the solver before resuming.");
            break;
          }
          await sleep(1200);
          continue;
        }
        await claimMoney();
        done.add(loc.name);
        await saveProgress(done);
        successes++;
        note(`COMPLETE: ${loc.name} (${done.size}/${allLocations.length} total recorded).`);
        await sleep(Math.max(500, GAME_TICK_MS * 20));
      } catch (err) {
        failures++;
        note(`ERROR ${loc.name}: ${String(err)}`);
        // Navigation errors are not safe to retry blindly.
        break;
      }
    }
    note(`Finished this sweep: ${successes} new completions, ${failures} unsuccessful, ${deferred.length} deferred.`);
    note(`Progress saved in ${SAVE_FILE}. Re-run later for remaining companies.`);
  } catch (err) {
    note("STOPPED: " + String(err));
  } finally {
    cleanup();
    ns.ui.setTailTitle("INFILTRATION SWEEP | STOPPED");
  }
}

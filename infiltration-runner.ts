import type { NS } from '@ns';
import { returnToTerminal, dismissSafeNotification } from './ui-idle.js';
import { parseRewardQuote, inspectionPauseRemaining, pauseForInspection, isManualInfiltrationCancel } from './infiltration-reward-policy.js';

type InfiltrationOptions = {
    company: string;
    city: string;
    faction: string;
    cash: boolean;
    'allow-travel': boolean;
    'result-file': string;
    'on-completion-script': string;
    'on-completion-script-args': NS['args'][number] | NS['args'][number][];
    'location-ready': boolean;
    debug: boolean;
    'single-key': boolean;
};
type InfiltrationUiState = 'hospitalized' | 'success' | 'start' | 'running' | 'other';
type InfiltrationWatchdog = {
    startedAt: number;
    progressAt: number;
    state: InfiltrationUiState | null;
    stateAt: number;
    highestLevel: number;
    maxLevel: number | null;
};
type InfiltrationResult = {
    success: boolean;
    reason: string;
    solverPerformance?: unknown;
    marketStart?: number | null;
    quotedRep?: number | null;
    quotedCash?: number | null;
    retries?: number;
    watchdog?: Record<string, unknown>;
};
type InfiltrationWindow = Window & {
    tmrAutoInf?: boolean;
    bbInfPerformance?: { version?: string; startedAt?: number; elapsedMs?: number };
    __bbWebpackRequire?: unknown;
    webpackChunkbitburner?: unknown;
    bbDevConsoleGapThreshold?: number;
};
type WebpackRequire = (moduleName: string) => unknown;
type WebpackChunk = { push: (payload: unknown[]) => unknown };

const argsSchema: [string, string | boolean][] = [
    ['company', ''],
    ['city', ''],
    ['faction', ''],
    ['cash', false],
    ['allow-travel', false],
    ['result-file', '/Temp/infiltration-runner-result.txt'],
    ['on-completion-script', ''],
    ['on-completion-script-args', ''],
    ['location-ready', false],
    ['debug', false],
    ['single-key', false],
];

const infiltrationStartLockFile = "/Temp/work-for-factions-infiltration-lock.txt";
const infiltrationActiveLockFile = "/Temp/work-for-factions-infiltration-active.txt";
// Watchdog v1: progress is clearance advancement, not a running process or changing timer.
const infiltrationWatchdogLimits = { start: 20000, running: 45000, other: 15000, hard: 900000 };
const maxHospitalizationRetries = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function newInfiltrationWatchdog(now: number): InfiltrationWatchdog {
    return { startedAt: now, progressAt: now, state: null, stateAt: now, highestLevel: 0, maxLevel: null };
}

function observeInfiltrationProgress(w: InfiltrationWatchdog, now: number, state: InfiltrationUiState, level: number | null, maxLevel: number | null): string | null {
    if (state !== w.state) {
        w.state = state;
        w.stateAt = now;
    }
    if (typeof maxLevel === 'number' && Number.isInteger(maxLevel) && maxLevel > 0) w.maxLevel = maxLevel;
    // Only increasing clearance is progress. Countdown, game title and solver ticks do not count.
    if (typeof level === 'number' && Number.isInteger(level) && level > w.highestLevel) {
        w.highestLevel = level;
        w.progressAt = now;
    }
    if (state === "success" || state === "hospitalized") return null;
    if (now - w.startedAt >= infiltrationWatchdogLimits.hard) return "hard-deadline";
    if (state === "start" && now - w.startedAt >= infiltrationWatchdogLimits.start) return "start-stalled";
    if (state === "other" && now - w.stateAt >= infiltrationWatchdogLimits.other) return "ui-missing";
    if (now - w.progressAt >= infiltrationWatchdogLimits.running) return "clearance-stalled";
    return null;
}

function getClearanceProgress(): { level: number | null; maxLevel: number | null } {
    // Source-verified for v3.0.1: InfiltrationRoot renders "Level X / Y" in an h5.
    for (const el of Array.from(getDocument().querySelectorAll("h5"))) {
        const m = /^Level\s+(\d+)\s*\/\s*(\d+)$/.exec(el.textContent?.trim() || "");
        if (m) return { level: Number(m[1]), maxLevel: Number(m[2]) };
    }
    return { level: null, maxLevel: null };
}

async function cancelStalledInfiltration(ns: NS, state: InfiltrationUiState): Promise<boolean> {
    const doc = getDocument();
    const buttons = Array.from(doc.querySelectorAll("button"));
    // Only the specific game's cancel controls. Never cancel a victory/reward screen.
    const cancel = buttons.find(b => !b.disabled && b.getClientRects().length > 0 &&
        (getText(b) === "Cancel Infiltration" ||
            (state === "start" && getText(b) === "Cancel" &&
                b.closest(".MuiContainer-root")?.querySelector("h4")?.textContent?.startsWith("Infiltrating "))));
    if (cancel) cancel.click();
    return await waitForInfiltrationIdle(ns, infiltrationTeardownTimeout);
}

const infiltrationTeardownTimeout = 5000;
const hospitalizationRetryDelay = 500;

/** @param {NS} ns **/
export async function main(ns: NS): Promise<boolean> {
    ns.ramOverride(4.6);
    const rawOptions = ns.flags(argsSchema);
    const options: InfiltrationOptions = {
        company: String(rawOptions['company'] ?? ''),
        city: String(rawOptions['city'] ?? ''),
        faction: String(rawOptions['faction'] ?? ''),
        cash: Boolean(rawOptions['cash']),
        'allow-travel': Boolean(rawOptions['allow-travel']),
        'result-file': String(rawOptions['result-file'] ?? '/Temp/infiltration-runner-result.txt'),
        'on-completion-script': String(rawOptions['on-completion-script'] ?? ''),
        'on-completion-script-args': rawOptions['on-completion-script-args'] ?? '',
        'location-ready': Boolean(rawOptions['location-ready']),
        debug: Boolean(rawOptions['debug']),
        'single-key': Boolean(rawOptions['single-key']),
    };
    ns.disableLog('sleep');
    ns.write(options['result-file'], JSON.stringify({ success: false, reason: 'started' }), 'w');
    let finalResult: InfiltrationResult | undefined;
    const doc = getDocument();
    const manualCancel = (event: Event): void => { if (isManualInfiltrationCancel(event)) pauseForInspection(); };
    doc.addEventListener('click', manualCancel, true);
    ns.atExit(() => doc.removeEventListener('click', manualCancel, true));
    try {
        if (inspectionPauseRemaining() > 0) finalResult = { success: false, reason: 'manual-inspection-pause' };
        if (!options.city || !options.company || (!options.cash && !options.faction))
            finalResult = { success: false, reason: 'missing-args' };

        let hospitalizationRetries = 0;
        while (!finalResult) {
            const result = await runInfiltrationAttempt(ns, options);
            if (result.reason == 'hospitalized' && shouldRetryHospitalized(options) && hospitalizationRetries < maxHospitalizationRetries) {
                hospitalizationRetries++;
                ns.write(options['result-file'], JSON.stringify({
                    success: false,
                    reason: 'hospitalized-retrying',
                    retries: hospitalizationRetries,
                }), 'w');
                log(ns, `WARNING: Hospitalized during ${options.company}. Restarting infiltration attempt ${hospitalizationRetries + 1}.`);
                await ns.sleep(hospitalizationRetryDelay);
                continue;
            }
            finalResult = result;
        }
    } catch (error) {
        finalResult = { success: false, reason: `exception: ${String(error)}` };
    } finally {
        doc.removeEventListener('click',manualCancel,true);
        try { await ensureInfiltrationAutomationStopped(ns); }
        finally { clearInfiltrationActiveLock(ns); }
    }
    if (finalResult?.success) {
        await dismissQueuedSafeNotifications(ns);
        // The reward is already claimed and the solver stopped. Leave the UI on Terminal
        // unless a completion handoff needs to own navigation (e.g. the casino bootstrap).
        if (!options['on-completion-script']) returnToTerminal();
    }
    return finish(ns, options['result-file'], finalResult || { success: false, reason: 'unknown' },
        options['on-completion-script'], parseCompletionArgs(options['on-completion-script-args']));
}

function log(ns: NS, message: string): void {
    ns.print(message);
}

async function runInfiltrationAttempt(ns: NS, options: InfiltrationOptions): Promise<InfiltrationResult> {
    await dismissQueuedSafeNotifications(ns);
    if (!await waitForInfiltrationIdle(ns, infiltrationTeardownTimeout)) {
        log(ns, `WARNING: Previous infiltration UI did not fully clear before starting ${options.company}.`);
        return { success: false, reason: "previous-infiltration-active" };
    }
    if (!await goToCity(ns, options.city, options['allow-travel'])) {
        return { success: false, reason: 'travel-failed' };
    }
    if (!options['location-ready'] && !await goToLocation(ns, options.company)) {
        return { success: false, reason: 'go-to-location-failed' };
    }

    const startTs = Date.now();
    ns.write(infiltrationStartLockFile, `${startTs}`, 'w');
    ns.write(infiltrationActiveLockFile, `${startTs}`, 'w');
    let automationStarted = false;
    automationStarted = await ensureInfiltrationAutomationStarted(ns, options['single-key']);
    if (!automationStarted) {
        clearInfiltrationActiveLock(ns);
        return { success: false, reason: 'infiltrate.js-start-failed' };
    }

    if (!await startInfiltrationFromCompanyPage(ns, options)) {
        clearInfiltrationActiveLock(ns);
        return { success: false, reason: 'start-failed' };
    }
    const watchdog = newInfiltrationWatchdog(Date.now());
    let marketStart=null;
    while (true) {
        const state = await getInfiltrationUiState(ns);
        if(state==="running"&&marketStart===null)marketStart=Date.now();
        if (state == "success") {
            const solverPerformance = readSolverPerformance();
            // Quote capture is optional; a DOM/parser error must never prevent reward collection.
            let quoted: { quotedRep: number | null; quotedCash: number | null } = { quotedRep: null, quotedCash: null };
            try{quoted=readVictoryQuotes();}catch{}
            const clicked = await clickInfiltrationRewardButton(ns, options.faction, options.cash, 5000, options.debug);
            clearInfiltrationActiveLock(ns);
            if (!await waitForInfiltrationIdle(ns, infiltrationTeardownTimeout))
                log(ns, `WARNING: Infiltration UI did not fully clear after success at ${options.company}.`);
            log(ns, clicked ?
                `SUCCESS: Claimed infiltration reward from ${options.company} for ${options.cash ? 'cash' : `faction rep with "${options.faction}"`}.` :
                `WARNING: Failed to claim infiltration reward from ${options.company} for ${options.cash ? 'cash' : `faction rep with "${options.faction}"`}.`);
            return { success: clicked, reason: clicked ? 'success' : 'reward-click-failed', solverPerformance, marketStart, ...quoted };
        }
        if (state == "hospitalized") {
            clearInfiltrationActiveLock(ns);
            await dismissHospitalizedDialog(ns);
            if (!await waitForInfiltrationIdle(ns, infiltrationTeardownTimeout))
                log(ns, `WARNING: Infiltration UI did not fully clear after hospitalization at ${options.company}.`);
            return { success: false, reason: 'hospitalized', solverPerformance: readSolverPerformance() };
        }
        if(inspectionPauseRemaining()>0){
            await ensureInfiltrationAutomationStopped(ns);
            await cancelStalledInfiltration(ns,state);
            clearInfiltrationActiveLock(ns);
            return {success:false,reason:'manual-inspection-pause'};
        }
        const now = Date.now();
        const { level, maxLevel } = getClearanceProgress();
        const cause = observeInfiltrationProgress(watchdog, now, state, level, maxLevel);
        if (cause) {
            const detail = { cause, state, highestLevel: watchdog.highestLevel, maxLevel: watchdog.maxLevel,
                elapsedMs: now - watchdog.startedAt, noProgressMs: now - watchdog.progressAt };
            log(ns, `WARNING: Infiltration watchdog: ${options.company} ${JSON.stringify(detail)}`);
            // Stop synthetic input before clicking the game's explicit cancel button.
            const solverStopped = await ensureInfiltrationAutomationStopped(ns);
            const currentState = await getInfiltrationUiState(ns);
            // If a final stage completed during teardown, claim its reward normally.
            if (currentState === "success" || currentState === "hospitalized") continue;
            const recovered = await cancelStalledInfiltration(ns, currentState);
            clearInfiltrationActiveLock(ns);
            return { success: false, reason: "timeout", watchdog: { ...detail, solverStopped, recovered }, solverPerformance: readSolverPerformance() };
        }
        await ns.sleep(100);
    }
}

function readSolverPerformance(): unknown {
    try {
        const p=getWindow().bbInfPerformance;
        if(p?.version!=="v3"||p.startedAt==null)return null;
        return JSON.parse(JSON.stringify({...p,elapsedMs:p.elapsedMs??Date.now()-p.startedAt}));
    }catch{return null;}
}
function shouldRetryHospitalized(options: InfiltrationOptions): boolean {
    return options.cash && options.city == 'Sector-12' && options.company == "Joe's Guns";
}

function parseCompletionArgs(rawArgs: NS['args'][number] | NS['args'][number][]): NS['args'][number][] {
    if (!rawArgs) return [];
    if (Array.isArray(rawArgs)) return rawArgs;
    if (typeof rawArgs === 'string') {
        try {
            const parsed: unknown = JSON.parse(rawArgs);
            return Array.isArray(parsed) ? parsed : [rawArgs];
        } catch {
            return [rawArgs];
        }
    }
    return [rawArgs];
}

function finish(ns: NS, resultFile: string, result: InfiltrationResult, onCompletionScript = '', onCompletionScriptArgs: NS['args'][number][] = []): boolean {
    ns.write(resultFile, JSON.stringify(result), 'w');
    if (result.success && onCompletionScript) {
        log(ns, `INFO: Spawning completion script ${onCompletionScript}.`);
        ns.spawn(onCompletionScript, {
            threads: 1,
            spawnDelay: 100,
        }, ...onCompletionScriptArgs);
    }
    return result.success;
}

function getDocument(): Document {
    return eval("document");
}

function getWindow(): InfiltrationWindow {
    return eval("window");
}

function getText(element: Element | null | undefined): string {
    return element?.textContent?.trim()?.replace(/\s+/g, " ") || "";
}

function clickElement(element: Element | null | undefined): boolean {
    if (!element) return false;
    const wnd = getWindow();
    const click = Reflect.get(element, 'click');
    if (typeof click === "function") Reflect.apply(click, element, []);
    element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: wnd }));
    element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: wnd }));
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: wnd }));
    return true;
}

function findElementByXPath(xpath: string): Element | null {
    const doc = getDocument();
    const node = doc.evaluate(xpath, doc, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
    return node instanceof Element ? node : null;
}

async function waitForElementByXPath(ns: NS, xpath: string, timeout = 3000): Promise<Element | null> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
        const element = findElementByXPath(xpath);
        if (element) return element;
        await ns.sleep(50);
    }
    return null;
}

function getInfiltrationUiStateDirect(): InfiltrationUiState {
    const doc = getDocument();
    const bodyText = doc.body?.innerText || "";
    const h4Text = Array.from(doc.querySelectorAll("h4")).map(el => el.textContent?.trim() || "");
    if (bodyText.includes("Infiltration was cancelled because you were hospitalized")) return "hospitalized";
    if (h4Text.some(text => text.toLowerCase() === "infiltration successful!")) return "success";
    if (h4Text.some(text => text.startsWith("Infiltrating ")) &&
        Array.from(doc.querySelectorAll("button")).some(btn => btn.textContent?.trim() === "Start")) return "start";
    // Includes countdown stages, which have no minigame title.
    if (Array.from(doc.querySelectorAll("button")).some(btn => getText(btn) === "Cancel Infiltration"))
        return "running";
    if (h4Text.some(text => /^Type it(?: backward)?[!.]?$/i.test(text))) return "running";
    if (bodyText.includes("Enter the Code!")) return "running";
    if (bodyText.includes("Close the brackets.")) return "running";
    if (bodyText.includes("Slash when his guard is down!")) return "running";
    if (bodyText.includes("Remember all the mines!")) return "running";
    if (bodyText.includes("Mark all the mines!")) return "running";
    if (bodyText.includes("Say something nice about the guard.")) return "running";
    if (bodyText.includes("Match the symbols!")) return "running";
    if (bodyText.includes("Cut the wires with the following properties!")) return "running";
    if (bodyText.includes("Enter the Code")) return "running";
    if (bodyText.includes("Maximum clearance level:")) return "running";
    return "other";
}

function clickCashRewardButton(): { clicked: boolean; found: boolean; disabled: boolean; text: string | null } {
    const doc = getDocument();
    const wnd = getWindow();
    const button = Array.from(doc.querySelectorAll("button"))
        .find(btn => btn.textContent?.trim()?.includes("Sell for"));
    if (!button || button.disabled) {
        return {
            clicked: false,
            found: !!button,
            disabled: !!button?.disabled,
            text: button?.textContent?.trim() || null,
        };
    }
    const reactHandlerKey = Object.keys(button).find(key => key.startsWith("__reactProps"));
    const reactProps = reactHandlerKey ? Reflect.get(button, reactHandlerKey) : null;
    const onClick = isRecord(reactProps) ? reactProps['onClick'] : null;
    if (typeof onClick === "function") {
        Reflect.apply(onClick, reactProps, [{
            isTrusted: true,
            currentTarget: button,
            target: button,
            preventDefault: () => { },
            stopPropagation: () => { },
        }]);
    }
    if (typeof button.click === "function") button.click();
    button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: wnd }));
    button.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: wnd }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: wnd }));
    return {
        clicked: true,
        found: true,
        disabled: false,
        text: button.textContent?.trim() || null,
    };
}

async function goToCity(ns: NS, cityName: string, allowTravel = false): Promise<boolean> {
    if (!allowTravel) return true;
    if (await travelToCityByUi(ns, cityName)) return true;
    log(ns, `WARN: Failed to travel to ${cityName} for infiltration-runner using UI navigation.`);
    return false;
}

async function travelToCityByUi(ns: NS, cityName: string): Promise<boolean> {
    const cityLetterByName: Record<string, string> = {
        "Aevum": "A",
        "Chongqing": "C",
        "Ishima": "I",
        "New Tokyo": "N",
        "Sector-12": "S",
        "Volhaven": "V",
    };
    const travelLetter = cityLetterByName[cityName];
    if (!travelLetter) return false;

    const travelMenu = await waitForElementByXPath(ns, "//div[@role='button' and ./div/p/text()='Travel']", 1500);
    if (!clickElement(travelMenu)) return false;
    await ns.sleep(50);
    const cityButton = await waitForElementByXPath(ns, `//span[contains(@class,'travel') and ./text()='${travelLetter}']`, 1500);
    if (!clickElement(cityButton)) return false;
    await ns.sleep(50);
    const confirm = await waitForElementByXPath(ns, "//button[p/text()='Travel']", 500);
    if (confirm) clickElement(confirm);

    await ns.sleep(250);
    return true;
}

async function goToLocation(ns: NS, locationName: string): Promise<boolean> {
    if (isOnLocationPage(locationName)) return true;
    // Singularity first: the sidebar City button is missing when the user collapses the sidebar, which made
    // every fresh-node Joe's Guns run end "go-to-location-failed" (BN6.2 start, 2026-12-08 22:24-22:34).
    if (await singularityGoToLocation(ns, locationName)) {
        for (let i = 0; i < 20 && !isOnLocationPage(locationName); i++) await ns.sleep(50);
        if (isOnLocationPage(locationName)) return true;
    }
    const cityMenu = await waitForElementByXPath(ns, "//div[(@role = 'button') and (contains(., 'City'))]", 3000);
    if (!clickElement(cityMenu)) return false;
    await ns.sleep(50);

    const locationButton = await waitForLocationElement(ns, locationName, 3000);
    if (!locationButton) return false;
    const clickable = locationButton.closest?.("button,[role='button']") || locationButton;
    if (!clickElement(clickable)) return false;
    return true;
}

const locationWorkerFile = "/Temp/infiltration-nav-worker.js";
const locationWorkerSource = `export async function main(ns) {
    const [resultFile, target] = ns.args;
    let ok = false;
    try { ok = ns.singularity.goToLocation(target); } catch {}
    ns.write(resultFile, JSON.stringify(!!ok), "w");
}`;

/** Open a location page through a temporary Singularity worker, so the runner keeps its 4.6 GB RAM override
 * (ns.read/write are free; no ps/kill). Waits up to ~2 s for the worker's result file. */
export async function singularityGoToLocation(
    ns: Pick<NS, 'read' | 'write' | 'run' | 'sleep' | 'pid'>, locationName: string): Promise<boolean> {
    try {
        const resultFile = `/Temp/infiltration-nav-result-${ns.pid}.txt`;
        if (ns.read(locationWorkerFile) !== locationWorkerSource) ns.write(locationWorkerFile, locationWorkerSource, "w");
        ns.write(resultFile, "", "w");
        const pid = ns.run(locationWorkerFile, { threads: 1, temporary: true }, resultFile, locationName);
        if (!pid) return false;
        for (let i = 0; i < 80; i++) {
            const raw = ns.read(resultFile);
            if (raw) {
                try { return JSON.parse(raw) === true; } catch { return false; }
            }
            await ns.sleep(25);
        }
    } catch { }
    return false;
}

function isOnLocationPage(locationName: string): boolean {
    const doc = getDocument();
    const titleMatches = Array.from(doc.querySelectorAll("h4"))
        .some(element => getText(element) == locationName);
    const canInfiltrate = Array.from(doc.querySelectorAll("button"))
        .some(button => getText(button).includes("Infiltrate Company"));
    return titleMatches && canInfiltrate;
}

async function waitForLocationElement(ns: NS, locationName: string, timeout = 3000): Promise<Element | null> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
        const element = findLocationElement(locationName);
        if (element) return element;
        await ns.sleep(50);
    }
    return null;
}

function findLocationElement(locationName: string): Element | null {
    const doc = getDocument();
    const exactAria = findElementByXPath(`//span[@aria-label = ${xpathString(locationName)}]`);
    if (exactAria) return exactAria;
    return Array.from(doc.querySelectorAll("button,[role='button'],span,p"))
        .find(element => getText(element) == locationName || element.getAttribute?.("aria-label") == locationName) ?? null;
}

function xpathString(value: string): string {
    if (!value.includes("'")) return `'${value}'`;
    if (!value.includes('"')) return `"${value}"`;
    return `concat('${value.replace(/'/g, `', "'", '`)}')`;
}

async function isInfiltrationAutomationActive(_ns: NS): Promise<boolean> {
    return !!getWindow().tmrAutoInf;
}

async function ensureInfiltrationAutomationStarted(ns: NS, singleKey = false): Promise<boolean> {
    await ensureInfiltrationAutomationStopped(ns);
    await ns.sleep(50);
    const pid = ns.run('infiltrate.js', 1, "--quiet", ...(singleKey?["--single-key"]:[]));
    if (!pid) return false;
    const start = Date.now();
    while (Date.now() - start < 5000) {
        if (await isInfiltrationAutomationActive(ns))
            return true;
        await ns.sleep(50);
    }
    return false;
}

async function ensureInfiltrationAutomationStopped(ns: NS): Promise<boolean> {
    ns.run('infiltrate.js', 1, "--stop", "--quiet", "--internal-stop");
    const start = Date.now();
    while (Date.now() - start < 5000) {
        if (!await isInfiltrationAutomationActive(ns))
            return true;
        await ns.sleep(50);
    }
    return !await isInfiltrationAutomationActive(ns);
}

function debugConsole(options: InfiltrationOptions, message: string): void {
    if (options.debug && isDevConsoleLoggingEnabled())
        devConsole("log", `[infiltration-runner] ${message}`);
}

function isDevConsoleLoggingEnabled(): boolean {
    try {
        const wnd = eval("window");
        return isBrowserDevToolsLikelyOpen(wnd);
    } catch {
        return false;
    }
}

function isBrowserDevToolsLikelyOpen(wnd: InfiltrationWindow): boolean {
    const threshold = getDevToolsGapThreshold(wnd);
    const widthGap = Math.abs((wnd.outerWidth || 0) - (wnd.innerWidth || 0));
    const heightGap = Math.abs((wnd.outerHeight || 0) - (wnd.innerHeight || 0));
    return widthGap > threshold || heightGap > threshold;
}

function getDevToolsGapThreshold(wnd: InfiltrationWindow): number {
    const threshold = Number(wnd?.bbDevConsoleGapThreshold);
    return Number.isFinite(threshold) && threshold >= 0 ? threshold : 800;
}

function devConsole(method: string, ...args: unknown[]): void {
    try {
        const wnd = eval("window");
        const consoleMethod = ["debug", "error", "info", "log", "warn"].includes(method) ? method : "log";
        const serializedArgs = JSON.stringify(args.map(arg => typeof arg == "string" ? arg : safeDevConsoleString(arg)));
        wnd?.eval?.(`console.${consoleMethod}(...${serializedArgs})`);
        return;
    } catch { }
    try {
        const wnd = eval("window");
        const consoleRef = wnd?.console || globalThis.console;
        const fn = consoleRef?.[method];
        if (typeof fn === "function") fn.apply(consoleRef, args);
    } catch { }
}

function safeDevConsoleString(value: unknown): string {
    try {
        return JSON.stringify(value);
    } catch {
        return String(value);
    }
}

async function clickInfiltrateCompanyButton(ns: NS, options: InfiltrationOptions): Promise<boolean> {
    const doc = getDocument();
    const buttons = Array.from(doc.querySelectorAll("button"));
    const button = buttons.find(btn => btn.textContent?.trim()?.includes("Infiltrate Company"));
    debugConsole(options, `Infiltrate button scan: found=${!!button}, buttons=${JSON.stringify(buttons.map(btn => btn.textContent?.trim()).filter(Boolean))}`);
    if (!button) return false;

    button.scrollIntoView?.({ block: "center", inline: "center" });
    button.focus?.();
    const reactElement = findElementWithReactHandler(button);
    const reactHandlerKey = reactElement ? Object.keys(reactElement).find(key => key.startsWith("__reactProps")) : null;
    const reactProps = reactElement && reactHandlerKey ? Reflect.get(reactElement, reactHandlerKey) : null;
    const onClick = isRecord(reactProps) ? reactProps['onClick'] : null;
    debugConsole(options, `Infiltrate button React handler: element=${reactElement?.tagName ?? null}, key=${reactHandlerKey ?? null}, hasOnClick=${typeof onClick === 'function'}`);
    if (reactElement && typeof onClick === "function") {
        Reflect.apply(onClick, reactProps, [{
            isTrusted: true,
            currentTarget: reactElement,
            target: reactElement,
            preventDefault: () => { },
            stopPropagation: () => { },
        }]);
        debugConsole(options, `Infiltrate button React onClick invoked with trusted event shim.`);
        return true;
    }
    const clicked = clickElement(button);
    debugConsole(options, `Infiltrate button DOM click fallback result=${clicked}.`);
    return clicked;
}

async function startInfiltrationFromCompanyPage(ns: NS, options: InfiltrationOptions): Promise<boolean> {
    if (!await waitForInfiltrateCompanyButton(ns))
        return false;
    const attemptedStart = await clickInfiltrateCompanyButton(ns, options);
    return attemptedStart && await waitForInfiltrationToStart(ns, 3000);
}

function findElementWithReactHandler(element: Element): Element | null {
    const queue = [element, ...Array.from(element.querySelectorAll?.("*") || [])];
    for (const candidate of queue) {
        const propsKey = Object.keys(candidate).find(key => key.startsWith("__reactProps"));
        const props = propsKey ? Reflect.get(candidate, propsKey) : null;
        if (isRecord(props) && typeof props['onClick'] === "function")
            return candidate;
    }
    return null;
}

async function waitForInfiltrateCompanyButton(ns: NS, timeout = 5000): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
        const buttonExists = Array.from(getDocument().querySelectorAll("button"))
            .some(btn => btn.textContent?.trim()?.includes("Infiltrate Company"));
        if (buttonExists) return true;
        await ns.sleep(50);
    }
    return false;
}

async function waitForInfiltrationToStart(ns: NS, timeout = 1000): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
        const state = await getInfiltrationUiState(ns);
        if (state == "running" || state == "start")
            return true;
        await ns.sleep(50);
    }
    return false;
}

async function clickInfiltrationStartButton(_ns: NS): Promise<boolean> {
    const wnd = getWindow();
    const button = Array.from(getDocument().querySelectorAll("button"))
        .find(btn => btn.textContent?.trim() === "Start");
    if (!button || button.disabled) return false;
    button.click();
    button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: wnd }));
    button.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: wnd }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: wnd }));
    return true;
}

function readVictoryQuotes(): { quotedRep: number | null; quotedCash: number | null } {
    const texts=Array.from(getDocument().querySelectorAll("button")).map(getText);
    const rep=texts.find(t=>t.startsWith("Trade for "))?.match(/^Trade for\s+(.+?)\s+reputation$/i);
    const cash=texts.find(t=>t.startsWith("Sell for "))?.match(/^Sell for\s+(.+)$/i);
    return {quotedRep:parseRewardQuote(rep?.[1]),quotedCash:parseRewardQuote(cash?.[1])};
}
async function clickInfiltrationRewardButton(ns: NS, factionName: string, takeCash = false, timeout = 5000, debug = false): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
        if (takeCash) {
            const result = clickCashRewardButton();
            if (result?.clicked) return true;
            if (debug)
                ns.write('/Temp/infiltration-cash-reward-debug.txt', JSON.stringify(result), 'w');
            await ns.sleep(50);
            continue;
        }

        const doc = getDocument();
        const rewardButton = () => Array.from(doc.querySelectorAll("button")).find(btn => {
            const text = getText(btn);
            return text.includes("Trade for");
        });
        const combo = () => doc.querySelector('[role="combobox"]') || doc.querySelector('[aria-haspopup="listbox"]');
        const selectedFaction = () => getText(combo());
        const isTargetFactionSelected = () => {
            const selected = selectedFaction();
            return !!selected && (selected === factionName || selected.includes(factionName) || factionName.includes(selected));
        };

        if (!takeCash && !isTargetFactionSelected()) {
            const comboElement = combo();
            if (comboElement) {
                clickElement(comboElement);
                await ns.sleep(50);
                const option = Array.from(doc.querySelectorAll('[role="option"]')).find(el => getText(el) === factionName);
                if (option) {
                    clickElement(option);
                    await ns.sleep(50);
                }
            }
        }

        const button = rewardButton();
        if (button && !button.disabled && isTargetFactionSelected())
            return clickElement(button);
        await ns.sleep(50);
    }
    return false;
}

async function dismissHospitalizedDialog(_ns: NS): Promise<boolean> {
    const doc = getDocument();
    const bodyText = doc.body?.innerText || "";
    if (!bodyText.includes("Infiltration was cancelled because you were hospitalized")) return false;
    doc.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    return true;
}

async function dismissQueuedSafeNotifications(ns: NS, timeout = 1500): Promise<void> {
    const end = Date.now() + timeout;
    // No unconditional eight-second sleep and no global Escape.
    while (Date.now() < end && dismissSafeNotification(getDocument()))
        await ns.sleep(100);
}

async function getInfiltrationUiState(_ns: NS): Promise<InfiltrationUiState> {
    return getInfiltrationUiStateDirect();
}

async function getInfiltrationRuntimeState(_ns: NS): Promise<{ uiState: InfiltrationUiState; playerHasInfiltration: boolean | null }> {
    const wnd = getWindow();
    let playerHasInfiltration = null;
    try {
        let req = isWebpackRequire(wnd.__bbWebpackRequire) ? wnd.__bbWebpackRequire : null;
        const chunks = isWebpackChunk(wnd.webpackChunkbitburner) ? wnd.webpackChunkbitburner : null;
        if (!req && chunks) {
            let captured: WebpackRequire | null = null;
            chunks.push([[Symbol("infiltration-runner-runtime-state")], {}, (candidate: unknown) => {
                if (isWebpackRequire(candidate)) captured = candidate;
            }]);
            req = captured;
            wnd.__bbWebpackRequire = req;
        }
        if (req) {
            const playerModule = req("./src/Player.ts");
            const player = isRecord(playerModule) ? playerModule['Player'] : null;
            playerHasInfiltration = isRecord(player) ? Boolean(player['infiltration']) : false;
        }
    } catch {
        playerHasInfiltration = null;
    }
    return { uiState: getInfiltrationUiStateDirect(), playerHasInfiltration };
}

async function waitForInfiltrationIdle(ns: NS, timeout = infiltrationTeardownTimeout): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
        const state = await getInfiltrationRuntimeState(ns);
        const infiltrationActive = state?.playerHasInfiltration === true;
        const uiBusy = ["running", "start", "success", "hospitalized"].includes(state?.uiState);
        if (!infiltrationActive && !uiBusy) return true;
        await ns.sleep(50);
    }
    return false;
}

function clearInfiltrationActiveLock(ns: NS): void {
    ns.write(infiltrationActiveLockFile, "", "w");
}

function isWebpackRequire(value: unknown): value is WebpackRequire {
    return typeof value === 'function';
}

function isWebpackChunk(value: unknown): value is WebpackChunk {
    return isRecord(value) && typeof value['push'] === 'function';
}

import { pauseForInspection, resumeAfterInspection } from './infiltration-reward-policy.js';
import { wireCutsFromLabels } from './soa-policy.js';
function isBooleanGrid(value) {
    return Array.isArray(value) && value.every((row) => Array.isArray(row) && row.every((cell) => typeof cell === 'boolean'));
}
// INFILTRATION-PERFORMANCE-V3
// This script is awesome and will autocomplete the infiltrate tasks in BitBurner.
// This was copied from https://github.com/5p0ng3b0b/bitburner-scripts/blob/main/autoinfiltrate.js and modified.
// Type "wget https://https://raw.githubusercontent.com/66Ton99/bitburner-scripts/refs/heads/main/infiltrate.js infiltrate.js" from you home terminal to download.
// Type 'run autoinfiltrate.js' from home terminal. options are --start --stop --quiet although the --start option is not required.
// Try always running it via an alias eg 'alias autoinfil="run autoinfiltrate.js --stop --quiet; run autoinfiltrate.js --quiet""
// Once the script is running, It will activate when you visit any company and click the infiltrate button.
// You can use infiltrate to quickly get alot of money early in the game or quickly earn rep for any faction.
// ecorp in Aevum is the highest earner followed by megacorp in sector-12 and then KuaiGong International in Chongqing.
const state = {
    // Name of the company that's infiltrated.
    company: "",
    // Whether infiltration started. False means, we're
    // waiting to arrive on the infiltration screen.
    started: false,
    // Details/state of the current mini game.
    // Is reset after every game.
    game: {},
    // Suppress dev-console status logs when automation starts this helper with --quiet.
    quiet: false,
};
// Speed of game actions, in milliseconds. Default 22
const speed = 22;
let batchSize = 8; // Bounded batches for synchronous deterministic inputs.
const idleScanMs = 100;
let lastIdleScan = -Infinity;
let lastHospitalScan = -Infinity;
let phase = null;
function finishPhase() {
    const p = wnd.bbInfPerformance;
    if (!phase || !p)
        return;
    const row = p.phases[phase.title] ??= { count: 0, elapsedMs: 0, keys: 0 };
    row.count++;
    row.elapsedMs += Math.round(performance.now() - phase.started);
    row.keys += phase.keys;
    phase = null;
}
function beginPhase(title) {
    finishPhase();
    phase = { title, started: performance.now(), keys: 0 };
}
function drainKeys() {
    const data = state.game.data;
    if (!Array.isArray(data))
        return;
    for (let i = 0; i < batchSize && data.length; i++)
        pressKey(String(data.shift()));
}
function wrappedAxis(from, to, size, positive, negative) {
    const forward = (to - from + size) % size, backward = (from - to + size) % size;
    return forward <= backward ? Array(forward).fill(positive) : Array(backward).fill(negative);
}
function gridPath(x, y, toX, toY, w, h) {
    return [...wrappedAxis(y, toY, h, "s", "w"), ...wrappedAxis(x, toX, w, "d", "a")];
}
function minePath(grid) {
    if (!isBooleanGrid(grid) || !grid.length)
        return null;
    const firstRow = grid[0];
    if (!firstRow?.length)
        return null;
    const h = grid.length, w = firstRow.length;
    const targets = [];
    if (grid.some(row => row.length !== w))
        return null;
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
            if (grid[y]?.[x])
                targets.push([x, y]);
    let x = 0, y = 0;
    const keys = [];
    while (targets.length) {
        let best = 0, bestPath = null;
        for (let i = 0; i < targets.length; i++) {
            const target = targets[i];
            if (!target)
                continue;
            const path = gridPath(x, y, target[0], target[1], w, h);
            if (bestPath === null || path.length < bestPath.length) {
                best = i;
                bestPath = path;
            }
        }
        if (bestPath)
            keys.push(...bestPath, " ");
        const target = targets.splice(best, 1)[0];
        if (!target)
            break;
        [x, y] = target;
    }
    return keys;
}
// Small hack to save RAM.
// This will work smoothly, because the script does not use
// any "ns" functions, it's a pure browser automation tool.
const wnd = eval("window");
const doc = wnd.document;
function isDevConsoleLoggingEnabled() {
    return isBrowserDevToolsLikelyOpen();
}
function isBrowserDevToolsLikelyOpen() {
    const threshold = getDevToolsGapThreshold();
    const widthGap = Math.abs((wnd.outerWidth || 0) - (wnd.innerWidth || 0));
    const heightGap = Math.abs((wnd.outerHeight || 0) - (wnd.innerHeight || 0));
    return widthGap > threshold || heightGap > threshold;
}
function getDevToolsGapThreshold() {
    const threshold = Number(wnd?.bbDevConsoleGapThreshold);
    return Number.isFinite(threshold) && threshold >= 0 ? threshold : 800;
}
function devConsole(method, ...args) {
    if (!isDevConsoleLoggingEnabled())
        return;
    try {
        const windowConsole = Reflect.get(wnd, "console");
        const windowMethod = windowConsole && typeof windowConsole === "object"
            ? Reflect.get(windowConsole, method) : undefined;
        const consoleMethod = globalThis.console?.[method];
        const receiver = typeof windowMethod === "function" ? windowConsole : globalThis.console;
        const fn = typeof windowMethod === "function" ? windowMethod : consoleMethod;
        if (typeof fn === "function")
            Reflect.apply(fn, receiver, args);
    }
    catch { }
}
function getAutomationTimerIds() {
    if (!Array.isArray(wnd.tmrAutoInfIds)) {
        wnd.tmrAutoInfIds = [];
    }
    return wnd.tmrAutoInfIds;
}
function stopAutomation(print) {
    const timerIds = getAutomationTimerIds();
    if (wnd.tmrAutoInf) {
        timerIds.push(wnd.tmrAutoInf);
    }
    const uniqueTimerIds = [...new Set(timerIds.filter(Boolean))];
    if (uniqueTimerIds.length && print) {
        print("Stopping automated infiltration...");
    }
    for (const timerId of uniqueTimerIds) {
        clearInterval(timerId);
    }
    delete wnd.tmrAutoInf;
    wnd.tmrAutoInfIds = [];
    unwrapEventListeners();
    endInfiltration();
}
// List of all games and an automated solver.
const infiltrationGames = [
    {
        name: "type it",
        init: function (screen) {
            const lines = getLines(getEl(screen, "p"));
            state.game.data = lines[0]?.split("") ?? [];
        },
        play: function (screen) { drainKeys(); },
    },
    {
        name: "type it backward",
        init: function (screen) {
            const lines = getLines(getEl(screen, "p"));
            state.game.data = lines[0]?.split("") ?? [];
        },
        play: function (screen) { drainKeys(); },
    },
    {
        name: "enter the code",
        init: function (screen) { state.game.lastCodeIndex = -1; },
        play: function (screen) {
            const h4 = getEl(screen, "h4");
            const heading = h4[1];
            if (!heading)
                return;
            const spanElements = heading.querySelectorAll("span");
            // Adjust for SoA - Trickery of Hermes augmentation
            // Use the "style" attribute to identify the current code instead of its content
            const spans = Array.from(spanElements);
            const index = spans.findIndex(span => !span.getAttribute("style"));
            if (index < 0 || index === state.game.lastCodeIndex)
                return;
            const activeSpan = spans[index];
            if (!activeSpan)
                return;
            const code = activeSpan.textContent;
            if (!["↑", "↓", "←", "→"].includes(code))
                return;
            state.game.lastCodeIndex = index;
            switch (code) {
                case "↑":
                    pressKey("w");
                    break;
                case "↓":
                    pressKey("s");
                    break;
                case "←":
                    pressKey("a");
                    break;
                case "→":
                    pressKey("d");
                    break;
            }
        },
    },
    {
        name: "close the brackets",
        init: function (screen) {
            const data = getLines(getEl(screen, "p"));
            const brackets = data.join("").split("");
            const keys = [];
            for (let i = brackets.length - 1; i >= 0; i--) {
                const char = brackets[i];
                if ("<" == char) {
                    keys.push(">");
                }
                else if ("(" == char) {
                    keys.push(")");
                }
                else if ("{" == char) {
                    keys.push("}");
                }
                else if ("[" == char) {
                    keys.push("]");
                }
            }
            state.game.data = keys;
        },
        play: function (screen) { drainKeys(); },
    },
    {
        name: "guarding", // attack when his guard is down
        init: function (screen) {
            state.game.data = "wait";
        },
        play: function (screen) { },
    },
    {
        name: "distracted", // attack when his guard is down
        init: function (screen) {
            state.game.data = "wait";
        },
        play: function (screen) {
            if (state.game.data === "done")
                return;
            state.game.data = "done";
            pressKey(" ");
        },
    },
    {
        name: "alerted", // attack when his guard is down
        init: function (screen) {
            state.game.data = "wait";
        },
        play: function (screen) { },
    },
    {
        name: "say something nice about the guard",
        init: function (screen) { state.game.lastWord = null; state.game.done = false; },
        play: function (screen) {
            const correct = [
                "affectionate",
                "agreeable",
                "bright",
                "charming",
                "creative",
                "determined",
                "energetic",
                "friendly",
                "funny",
                "generous",
                "polite",
                "likable",
                "diplomatic",
                "helpful",
                "giving",
                "kind",
                "hardworking",
                "patient",
                "dynamic",
                "loyal",
                "based",
                "straightforward"
            ];
            const word = getLines(getEl(screen, "h5"))[1];
            if (!word || state.game.done || state.game.lastWord === word)
                return;
            state.game.lastWord = word;
            if (-1 !== correct.indexOf(word)) {
                state.game.done = true;
                pressKey(" ");
            }
            else {
                pressKey("w");
            }
        },
    },
    {
        name: "remember all the mines",
        init: function (screen) {
            const rows = getEl(screen, "p");
            let gridSize = null;
            switch (rows.length) {
                case 9:
                    gridSize = [3, 3];
                    break;
                case 12:
                    gridSize = [3, 4];
                    break;
                case 16:
                    gridSize = [4, 4];
                    break;
                case 20:
                    gridSize = [4, 5];
                    break;
                case 25:
                    gridSize = [5, 5];
                    break;
                case 30:
                    gridSize = [5, 6];
                    break;
                case 36:
                    gridSize = [6, 6];
                    break;
            }
            if (gridSize == null) {
                return;
            }
            const [gridWidth, gridHeight] = gridSize;
            if (gridWidth === undefined || gridHeight === undefined)
                return;
            //12 20 30 42
            state.game.data = [];
            let index = 0;
            //for each row
            for (let y = 0; y < gridHeight; y++) {
                //initialize array data
                const row = [];
                state.game.data[y] = row;
                for (let x = 0; x < gridWidth; x++) {
                    //for each column in the row add to state data if it has a child
                    if ((rows[index]?.children.length ?? 0) > 0) {
                        row.push(true);
                    }
                    else
                        row.push(false);
                    index += 1;
                }
            }
        },
        play: function (screen) { },
    },
    {
        name: "mark all the mines",
        init: function (screen) { state.game.data = minePath(state.game.data); },
        play: function (screen) { drainKeys(); },
    },
    {
        name: "match the symbols",
        init: function (screen) {
            const data = getLines(getEl(screen, "h5 span"));
            const rows = getLines(getEl(screen, "p"));
            const keypad = [];
            const targets = [];
            let gridSize = null;
            switch (rows.length) {
                case 9:
                    gridSize = [3, 3];
                    break;
                case 12:
                    gridSize = [3, 4];
                    break;
                case 16:
                    gridSize = [4, 4];
                    break;
                case 20:
                    gridSize = [4, 5];
                    break;
                case 25:
                    gridSize = [5, 5];
                    break;
                case 30:
                    gridSize = [5, 6];
                    break;
                case 36:
                    gridSize = [6, 6];
                    break;
            }
            if (gridSize == null) {
                return;
            }
            //build the keypad grid.
            let index = 0;
            for (let i = 0; i < gridSize[1]; i++) {
                keypad[i] = [];
                for (let y = 0; y < gridSize[0]; y++) {
                    const row = keypad[i];
                    const value = rows[index];
                    if (row && value !== undefined)
                        row.push(value);
                    index += 1;
                }
            }
            //foreach data get coords of keypad entry
            for (let i = 0; i < data.length; i++) {
                const entry = data[i];
                if (entry === undefined)
                    continue;
                const symbol = entry.trim();
                //for each keypad entry
                for (let j = 0; j < keypad.length; j++) {
                    const row = keypad[j];
                    if (!row)
                        continue;
                    const k = row.indexOf(symbol);
                    if (-1 !== k) {
                        targets.push([j, k]);
                        break;
                    }
                }
            }
            if (targets.length !== data.length) {
                state.game.data = null;
                return;
            }
            let x = 0, y = 0;
            const keys = [];
            for (const [toY, toX] of targets) {
                keys.push(...gridPath(x, y, toX, toY, gridSize[0], gridSize[1]), " ");
                x = toX;
                y = toY;
            }
            state.game.data = keys;
        },
        play: function (screen) { drainKeys(); },
    },
    {
        name: "cut the wires with the following properties",
        init: function (screen) {
            const numberHack = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
            const colors = {
                red: "red",
                white: "white",
                blue: "blue",
                "rgb(255, 193, 7)": "yellow",
            };
            const wireColor = {
                red: [],
                white: [],
                blue: [],
                yellow: [],
            };
            //gather the instructions
            const instructionElements = Array.from(screen.children);
            const wiresData = instructionElements.pop();
            instructionElements.shift();
            const instructions = getLines(instructionElements);
            //get the wire information
            const samples = getEl(wiresData, "p");
            const wires = [];
            //get the amount of wires
            let wireCount = 0;
            for (let i = wireCount; i < samples.length; i++) {
                if (numberHack.includes(samples[i]?.textContent ?? ""))
                    wireCount += 1;
                else
                    break;
            }
            // Apollo dims incorrect wires; decode the actual repeated color labels.
            const sampleElements = Array.from(samples);
            const labelCuts = wireCutsFromLabels(instructions, sampleElements.slice(0, wireCount).map(n => n.textContent ?? ""), sampleElements.slice(wireCount).map(n => n.textContent ?? ""));
            if (labelCuts !== null) {
                state.game.data = labelCuts;
                return;
            }
            let index = wireCount;
            //get just the first 3 rows of wires.
            for (let i = 0; i < 3; i++) {
                //for each row
                for (let j = 0; j < wireCount; j++) {
                    const node = samples[index];
                    const color = node instanceof HTMLElement ? colors[node.style.color] : undefined;
                    if (!color) {
                        index += 1;
                        continue;
                    }
                    wireColor[color]?.push(j + 1);
                    index += 1;
                }
            }
            for (let i = 0; i < instructions.length; i++) {
                const line = instructions[i]?.trim().toLowerCase() ?? "";
                if (!line || line.length < 10) {
                    continue;
                }
                if (-1 !== line.indexOf("cut wire number")) {
                    const match = line.match(/cut wire number\s+(\d+)/);
                    const wireNumber = match?.[1];
                    if (wireNumber !== undefined)
                        wires.push(parseInt(wireNumber));
                }
                if (-1 !== line.indexOf("cut all wires colored")) {
                    const parts = line.split(/(colored\s*|\.)/);
                    const color = parts[2];
                    const matchingWires = color ? wireColor[color] : undefined;
                    if (!matchingWires) {
                        // should never happen.
                        continue;
                    }
                    matchingWires.forEach((num) => wires.push(num));
                }
            }
            // new Set() removes duplicate elements.
            state.game.data = [...new Set(wires)];
        },
        play: function (screen) {
            drainKeys();
        },
    },
];
export async function main(ns) {
    ns.ramOverride(1.6);
    const args = ns.flags([
        ["start", false],
        ["stop", false],
        ["internal-stop", false],
        ["resume", false],
        ["status", false],
        ["quiet", false],
        ["debug", false],
        ["single-key", false],
    ]);
    state.quiet = args["quiet"] === true && args["debug"] !== true;
    batchSize = args["single-key"] === true ? 1 : 8;
    function print(msg) {
        if (args["quiet"] !== true) {
            ns.tprint(`\n${msg}\n`);
        }
    }
    if (args["status"] === true) {
        if (wnd.tmrAutoInf || getAutomationTimerIds().length > 0) {
            print("Automated infiltration is active");
            print("Tracked keydown listeners: " +
                (doc.__bbInfKeyShim?.count() ?? 0));
        }
        else {
            print("Automated infiltration is inactive");
        }
        return;
    }
    stopAutomation(print);
    if (args["stop"] === true) {
        if (!args["internal-stop"])
            pauseForInspection();
        return;
    }
    if (args["resume"] || args["start"])
        resumeAfterInspection();
    print("Automated infiltration is enabled...\nWhen you visit the infiltration screen of any company, all tasks are completed automatically.");
    endInfiltration();
    wnd.bbInfPerformance = { version: "v3", batchSize, startedAt: null, elapsedMs: null, keys: 0, ticks: 0, maxTickGapMs: 0, phases: {} };
    // Monitor the current screen and start infiltration once a
    // valid screen is detected.
    wnd.tmrAutoInf = setInterval(infLoop, speed);
    getAutomationTimerIds().push(wnd.tmrAutoInf);
    // Modify the addEventListener logic.
    wrapEventListeners();
}
/**
 * The infiltration loop, which is called at a rapid interval
 */
function infLoop() {
    if (!state.started) {
        const now = Date.now();
        if (now - lastIdleScan < idleScanMs)
            return;
        lastIdleScan = now;
        waitForStart();
    }
    else {
        const p = wnd.bbInfPerformance, now = performance.now();
        if (p) {
            p.ticks++;
            if (p.lastTick != null)
                p.maxTickGapMs = Math.max(p.maxTickGapMs, Math.round(now - p.lastTick));
            p.lastTick = now;
        }
        playGame();
    }
}
/**
 * Returns a list of DOM elements from the main game
 * container.
 */
function getEl(parent, selector = "") {
    let prefix = ":scope";
    if ("string" === typeof parent) {
        selector = parent;
        parent = doc;
        prefix = ".MuiBox-root>.MuiBox-root>.MuiBox-root";
        if (!doc.querySelectorAll(prefix).length) {
            prefix = ".MuiBox-root>.MuiBox-root>.MuiGrid-root";
        }
        if (!doc.querySelectorAll(prefix).length) {
            prefix = ".MuiContainer-root>.MuiPaper-root";
        }
        if (!doc.querySelectorAll(prefix).length) {
            return [];
        }
    }
    const query = selector.split(",").map((item) => `${prefix} ${item}`).join(",");
    return parent ? Array.from(parent.querySelectorAll(query)) : [];
}
/**
 * Returns the first element with matching text content.
 */
function filterByText(elements, text) {
    text = text.toLowerCase();
    for (let i = 0; i < elements.length; i++) {
        const element = elements[i];
        if (!element)
            continue;
        const content = (element.textContent ?? "").toLowerCase();
        if (-1 !== content.indexOf(text)) {
            return element;
        }
    }
    return null;
}
/**
 * Returns an array with the text-contents of the given elements.
 *
 * @param {NodeList} elements
 * @returns {string[]}
 */
function getLines(elements) {
    const lines = [];
    elements.forEach((el) => lines.push(el.textContent ?? ""));
    return lines;
}
/**
 * Reset the state after infiltration is done.
 */
function endInfiltration() {
    finishPhase();
    const p = wnd.bbInfPerformance;
    if (state.started && p?.startedAt != null)
        p.elapsedMs = Math.max(0, Date.now() - p.startedAt);
    state.company = "";
    state.started = false;
    state.game = {};
    lastHospitalScan = -Infinity;
}
/**
 * Simulate a keyboard event (keydown + keyup).
 *
 * @param {string|int} keyOrCode A single letter (string) or key-code to send.
 */
function pressKey(keyOrCode) {
    let keyCode = 0;
    let key = "";
    if ("string" === typeof keyOrCode && keyOrCode.length > 0) {
        key = keyOrCode.toLowerCase().substr(0, 1);
        keyCode = key.charCodeAt(0);
    }
    else if ("number" === typeof keyOrCode) {
        keyCode = keyOrCode;
        key = String.fromCharCode(keyCode);
    }
    if (!keyCode || key.length !== 1) {
        return;
    }
    function sendEvent(event) {
        const keyboardEvent = new KeyboardEvent(event, {
            key,
            keyCode,
        });
        doc.dispatchEvent(keyboardEvent);
    }
    if (wnd.bbInfPerformance)
        wnd.bbInfPerformance.keys++;
    if (phase)
        phase.keys++;
    sendEvent("keydown");
}
/**
 * Infiltration monitor to start automatic infiltration.
 *
 * This function runs asynchronously, after the "main" function ended,
 * so we cannot use any "ns" function here!
 */
function waitForStart() {
    if (state.started) {
        return;
    }
    const h4 = getEl("h4");
    if (!h4.length) {
        return;
    }
    const heading = h4[0];
    if (!heading)
        return;
    const title = heading.textContent ?? "";
    if (0 !== title.indexOf("Infiltrating")) {
        return;
    }
    const btnStart = filterByText(getEl("button"), "Start");
    if (!(btnStart instanceof HTMLElement)) {
        return;
    }
    state.company = title.substr(13);
    state.started = true;
    if (wnd.bbInfPerformance)
        wnd.bbInfPerformance.startedAt = Date.now();
    wrapEventListeners();
    if (!state.quiet)
        devConsole("log", "Start automatic infiltration of", state.company);
    btnStart.click();
}
function normalizeGameTitle(title) {
    return title
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ")
        .replace(/\s*[!.()]+$/g, "")
        .trim();
}
/**
 * Identify the current infiltration game.
 */
function playGame() {
    const screens = Array.from(doc.querySelectorAll(".MuiContainer-root"));
    const now = Date.now();
    const scanHospital = now - lastHospitalScan >= 200;
    if (scanHospital)
        lastHospitalScan = now;
    const bodyText = scanHospital
        ? (doc.body?.textContent || "") : "";
    if (bodyText.includes("Infiltration was cancelled because you were hospitalized")) {
        if (!state.quiet)
            devConsole("error", "Infiltration failed: hospitalized during", state.company || "unknown target");
        endInfiltration();
        return;
    }
    const container = screens[0];
    if (!container) {
        endInfiltration();
        return;
    }
    if (container.children.length < 3) {
        const title = normalizeGameTitle(container.lastElementChild?.querySelector("h4")?.textContent ?? "");
        if (title === "infiltration successful") {
            endInfiltration();
            return;
        }
        if (title.startsWith("get ready") && state.game.current !== "get ready") {
            beginPhase("get ready");
            state.game = { current: "get ready" };
        }
        return;
    }
    const screen = container.children[2];
    if (!screen) {
        endInfiltration();
        return;
    }
    const h4 = getEl(screen, "h4");
    if (!h4.length) {
        endInfiltration();
        return;
    }
    const heading = h4[0];
    if (!heading) {
        endInfiltration();
        return;
    }
    const title = normalizeGameTitle(heading.textContent ?? "");
    if ("infiltration successful" === title) {
        endInfiltration();
        return;
    }
    if ("get ready" === title) {
        if (state.game.current !== title) {
            beginPhase(title);
            state.game = { current: title };
        }
        return;
    }
    const game = infiltrationGames.find((game) => title === game.name || title.startsWith(game.name));
    if (game) {
        if (state.game.current !== title) {
            beginPhase(title);
            state.game.current = title;
            game.init(screen);
        }
        game.play(screen);
    }
    else {
        if (!state.quiet)
            devConsole("error", "Unknown game:", title);
    }
}
/**
 * Wrap all event listeners with a custom function that injects
 * the "isTrusted" flag.
 *
 * Is this cheating? Or is it real hacking? Don't care, as long
 * as it's working :)
 */
function wrapEventListeners() {
    if (doc.__bbInfKeyShim)
        return;
    if (doc._addEventListener || doc._removeEventListener)
        unwrapEventListeners();
    const add = doc.addEventListener;
    const remove = doc.removeEventListener;
    const active = new Map();
    const captureOf = (o) => typeof o === "boolean" ? o : !!o?.capture;
    function forget(callback, capture, rec) {
        const row = active.get(callback);
        if (!row || row.get(capture) !== rec)
            return;
        row.delete(capture);
        if (!row.size)
            active.delete(callback);
        if (rec.abort && rec.signal)
            rec.signal.removeEventListener("abort", rec.abort);
    }
    function trusted(event) {
        if (event.isTrusted)
            return event;
        const copy = {};
        for (const key in event) {
            try {
                const v = Reflect.get(event, key);
                Object.defineProperty(copy, key, {
                    value: typeof v === "function"
                        ? v.bind(event) : v,
                    writable: true,
                    configurable: true
                });
            }
            catch (_) { }
        }
        for (const key of ["isTrusted", "key", "code", "keyCode"]) {
            Object.defineProperty(copy, key, {
                value: key === "isTrusted" ? true : Reflect.get(event, key),
                writable: true,
                configurable: true
            });
        }
        Object.setPrototypeOf(copy, KeyboardEvent.prototype);
        return copy;
    }
    doc.addEventListener = function (type, callback, options) {
        if (type !== "keydown" || callback === null)
            return;
        if (typeof callback !== "function" &&
            typeof callback.handleEvent !== "function")
            return add.call(this, type, callback, options);
        const capture = captureOf(options);
        const signal = typeof options === "object" ? options.signal : undefined;
        if (signal?.aborted)
            return;
        let row = active.get(callback);
        if (!row)
            active.set(callback, row = new Map());
        if (row.has(capture))
            return;
        const rec = {
            options,
            signal,
            abort: null,
            wrapper: () => { },
        };
        rec.wrapper = function (event) {
            if (typeof options === "object" && options.once)
                forget(callback, capture, rec);
            const e = trusted(event);
            if (typeof callback === "function")
                Reflect.apply(callback, this, [e]);
            else
                Reflect.apply(callback.handleEvent, callback, [e]);
        };
        row.set(capture, rec);
        try {
            add.call(this, type, rec.wrapper, options);
            if (signal) {
                rec.abort = () => forget(callback, capture, rec);
                signal.addEventListener("abort", rec.abort, { once: true });
            }
        }
        catch (e) {
            forget(callback, capture, rec);
            throw e;
        }
    };
    doc.removeEventListener = function (type, callback, options) {
        if (callback === null)
            return;
        const capture = captureOf(options);
        const rec = type === "keydown" &&
            callback ? active.get(callback)?.get(capture) : undefined;
        if (!rec)
            return remove.call(this, type, callback, options);
        remove.call(this, type, rec.wrapper, capture);
        forget(callback, capture, rec);
    };
    doc.__bbInfKeyShim = {
        count() {
            let n = 0;
            for (const row of active.values())
                n += row.size;
            return n;
        },
        restore() {
            for (const [callback, row] of active) {
                for (const [capture, rec] of row) {
                    remove.call(doc, "keydown", rec.wrapper, capture);
                    if (rec.abort && rec.signal)
                        rec.signal.removeEventListener("abort", rec.abort);
                    if (!rec.signal?.aborted)
                        add.call(doc, "keydown", callback, rec.options);
                }
            }
            active.clear();
            doc.addEventListener = add;
            doc.removeEventListener = remove;
            delete doc.__bbInfKeyShim;
        }
    };
}
function unwrapEventListeners() {
    if (doc.__bbInfKeyShim) {
        doc.__bbInfKeyShim.restore();
        return;
    }
    // Compatibility with the original solver.
    const add = doc._addEventListener;
    const remove = doc._removeEventListener;
    if (add && remove && doc.eventListeners) {
        for (const [type, entries] of Object.entries(doc.eventListeners)) {
            for (const entry of entries) {
                if (!entry.wrapped)
                    continue;
                remove.call(doc, type, entry.wrapped, entry.useCapture);
                add.call(doc, type, entry.listener, entry.useCapture);
            }
        }
    }
    if (add) {
        doc.addEventListener = add;
        delete doc._addEventListener;
    }
    if (remove) {
        doc.removeEventListener = remove;
        delete doc._removeEventListener;
    }
    delete doc.eventListeners;
}

import { getActiveBenchmarkFile } from './benchmark-policy.js';
import type { NS } from '@ns';

interface InfiltrationAttempt {
    event?: unknown;
    ts?: unknown;
    success?: unknown;
    company?: unknown;
    city?: unknown;
    runnerDurationMs?: unknown;
    durationMs?: unknown;
    reason?: unknown;
}

interface BenchmarkSource {
    rows: InfiltrationAttempt[];
    offset: number;
    length: number;
    tail: string;
    boundary: string;
}

function isInfiltrationAttempt(value: unknown): value is InfiltrationAttempt {
    return typeof value === 'object' && value !== null &&
        Reflect.get(value, 'event') === 'infiltration_attempt';
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

// Optional diagnostic overlay. No changes to infiltration, progression or benchmark data.
export async function main(ns: NS): Promise<void> {
    ns.disableLog("ALL");
    const win: Window = eval("window");
    const doc = win.document;
    const id = "bb-infiltration-speed-hud";
    if (doc.getElementById(id)) {
        ns.tprint("Infiltration speed HUD is already open.");
        return;
    }
    const root = doc.createElement("div");
    root.id = id;
    Object.assign(root.style, {
        position: "fixed", right: "12px", bottom: "12px", zIndex: "2147483000",
        width: "min(390px, 92vw)", maxHeight: "48vh", overflow: "auto",
        background: "#101710", color: "#c7e8c7", border: "1px solid #508050",
        borderRadius: "5px", padding: "8px", font: "12px/1.4 monospace",
        boxSizing: "border-box", boxShadow: "0 3px 12px #0008"
    });
    const header = doc.createElement("div");
    Object.assign(header.style, {display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap"});
    const title = doc.createElement("strong");
    title.textContent = "INFILTRATION SPEED";
    title.style.flex = "1";
    header.appendChild(title);
    function control(label: string, action: (element: HTMLAnchorElement) => void): HTMLAnchorElement {
        // Use links, not game-style buttons, to avoid matching reward-button queries.
        const el = doc.createElement("a");
        el.textContent = label;
        el.href = "#";
        Object.assign(el.style, {color: "#a8d9ff", cursor: "pointer", textDecoration: "underline"});
        el.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();
            action(el);
        });
        header.appendChild(el);
        return el;
    }
    const body = doc.createElement("pre");
    Object.assign(body.style, {margin: "7px 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere", userSelect: "text"});
    const status = doc.createElement("div");
    status.style.color = "#a0b8a0";
    let paused = false, closed = false, minimized = false;
    const sources = new Map<string, BenchmarkSource>();
    let all: InfiltrationAttempt[] = [], summary = "";
    const fmt = (n: unknown): string => isFiniteNumber(n) ? (n / 1000).toFixed(2) + "s" : "--";
    const median = (values: unknown[]): number | null => {
        if (!values.length) return null;
        const a = values.filter(isFiniteNumber).sort((x,y)=>x-y), m = Math.floor(values.length / 2);
        if (values.length % 2) return a[m] ?? null;
        const lower = a[m-1], upper = a[m];
        return lower !== undefined && upper !== undefined ? (lower + upper) / 2 : null;
    };
    function selectBody(text: string): void {
        body.textContent = text;
        body.style.display = "";
        minimized = false;
        minLink.textContent = "Hide";
        paused = true;
        pauseLink.textContent = "Resume";
        const range = doc.createRange();
        range.selectNodeContents(body);
        const selection = win.getSelection();
        if (!selection) return;
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent = "Selected: Ctrl+C to copy. Resume when ready.";
    }
    function copy(text: string): void {
        if (win.navigator.clipboard?.writeText) {
            win.navigator.clipboard.writeText(text).then(
                () => { status.textContent = "Copied."; },
                () => selectBody(text)
            );
        } else selectBody(text);
    }
    const pauseLink = control("Pause", el => {
        paused = !paused;
        el.textContent = paused ? "Resume" : "Pause";
        status.textContent = paused ? "Paused: text stays still." : "Live: refresh every 30s.";
        if (!paused) render();
    });
    control("Copy", () => copy(summary || body.textContent || ""));
    control("Copy raw", () => copy(all.map(r => JSON.stringify(r)).join("\n")));
    const minLink = control("Hide", el => {
        minimized = !minimized;
        body.style.display = minimized ? "none" : "";
        el.textContent = minimized ? "Show" : "Hide";
    });
    control("×", () => { closed = true; root.remove(); });
    root.append(header, status, body);
    doc.body.appendChild(root);
    ns.atExit(() => root.remove());

    // Read the old backup once. Parse only newly appended complete lines from the live log.
    function readFile(name: string): boolean {
        const text = ns.read(name);
        const prior = sources.get(name);
        if (prior && text.length === prior.length && text.slice(-128) === prior.tail) return false;
        const append = prior && text.length >= prior.offset &&
            text.slice(Math.max(0, prior.offset - 128), prior.offset) === prior.boundary;
        const rows = append && prior ? prior.rows : [];
        const previousCount = rows.length;
        const start = append ? prior.offset : 0;
        const end = text.lastIndexOf("\n") + 1;
        if (end > start) {
            for (const line of text.slice(start, end).split("\n")) {
                if (!line.includes("infiltration_attempt")) continue;
                try {
                    const row: unknown = JSON.parse(line);
                    if (isInfiltrationAttempt(row)) rows.push(row);
                } catch {}
            }
        }
        const offset = Math.max(0, end);
        sources.set(name, {rows, offset, length: text.length, tail: text.slice(-128),
            boundary: text.slice(Math.max(0, offset - 128), offset)});
        return !append || rows.length !== previousCount;
    }
    function render(): void {
        const seen = new Set();
        all = [...sources.values()].flatMap(s => s.rows).filter(r => {
            const key = JSON.stringify(r);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        }).sort((a,b)=>Number(a.ts)-Number(b.ts));
        const last = all.slice(-10);
        const latest = all.slice().reverse().find(r => r.success && isFiniteNumber(r.runnerDurationMs));
        const rows = latest ? all.filter(r => r.company === latest.company && r.city === latest.city) : [];
        const valid = rows.filter(r => r.success && isFiniteNumber(r.runnerDurationMs) && r.runnerDurationMs > 0);
        const recent = valid.slice(-10), earlier = valid.slice(0, -10);
        const a = median(recent.map(r => r.runnerDurationMs));
        const b = median(earlier.map(r => r.runnerDurationMs));
        const change = a != null && b != null && b > 0 ? ((a/b-1)*100).toFixed(1)+"%" : "--";
        summary = [
            "Attempts: "+all.length+" | success: "+all.filter(r=>r.success).length,
            latest ? "Latest site: "+latest.company+" / "+latest.city : "Waiting for completed runs...",
            "Runner median last "+recent.length+": "+fmt(a),
            "Earlier median ("+earlier.length+"): "+fmt(b)+" | change: "+change,
            "",
            "Recent runs (runner / total):",
            ...last.map(r => new Date(Number(r.ts)).toLocaleTimeString("en-GB") + " " +
                (r.success ? "OK " : "FAIL ") + (r.company || "?") + " " +
                fmt(r.runnerDurationMs) + " / " + fmt(r.durationMs) +
                (r.success ? "" : " ["+(r.reason || "?")+"]"))
        ].join("\n");
        if (!paused && body.textContent !== summary) body.textContent = summary;
    }
    let activeFile = getActiveBenchmarkFile(ns);
    if (activeFile) readFile(activeFile);
    render();
    status.textContent = "Live: refresh every 30s.";
    while (!closed && root.isConnected) {
        await ns.sleep(30000);
        if (paused || closed || !root.isConnected) continue;
        const currentFile = getActiveBenchmarkFile(ns);
        if (!currentFile) continue;
        if (currentFile !== activeFile) {
            sources.clear();
            activeFile = currentFile;
        }
        if (readFile(activeFile)) render();
    }
}

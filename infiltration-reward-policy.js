export const demandFile = "/Temp/infiltration-demand-v1.txt";
function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
}
function isDemandRecord(value) {
    return typeof value === "object" && value !== null &&
        "floors" in value && isFiniteNumber(value.floors) &&
        "at" in value && isFiniteNumber(value.at) &&
        "ratio" in value && isFiniteNumber(value.ratio) &&
        (!("nodeStart" in value) || isFiniteNumber(value.nodeStart));
}
// Bitburner 3.0.1: API quotes are unsaturated. Learn demand from the actual victory screen.
export function parseRewardQuote(text) {
    const match = String(text ?? "").trim().match(/^\$?([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?(?:[eE][+-]?\d+)?)\s*([kmbtqQsSon]?)$/);
    if (!match)
        return null;
    const numericPart = match[1];
    const suffix = match[2];
    if (numericPart === undefined || suffix === undefined)
        return null;
    const value = Number(numericPart.replaceAll(",", "")) * 1000 ** ["", "k", "m", "b", "t", "q", "Q", "s", "S", "o", "n"].indexOf(suffix);
    return Number.isFinite(value) && value >= 0 ? value : null;
}
export function demandMultiplier(floors) {
    return Math.max(0, Math.min(1, 1 - 0.001 * floors * floors));
}
export function decayFloors(floors, ms) {
    return Math.max(0, floors) * Math.exp(-0.00002 * Math.max(0, ms));
}
export function readDemand(ns, nodeStart, now = Date.now()) {
    try {
        const parsed = JSON.parse(ns.read(demandFile) || "null");
        if (isDemandRecord(parsed) && parsed.nodeStart === nodeStart && parsed.floors >= 0 &&
            parsed.at <= now && now - parsed.at <= 300000) {
            return decayFloors(parsed.floors, now - parsed.at);
        }
    }
    catch {
        // Malformed or inaccessible telemetry is treated as an absent observation.
    }
    return null;
}
export function observeDemand({ prior, base, quoted, clearance, start, now }) {
    if (![base, quoted, clearance, start, now].every(Number.isFinite) || base <= 0 || quoted < 0 ||
        quoted > base * 1.02 || clearance <= 0 || start > now)
        return null;
    const ratio = Math.min(1, quoted / base);
    const floors = ratio === 0 ? Math.max(Math.sqrt(1000), isFiniteNumber(prior) ? prior : 0) : Math.sqrt((1 - ratio) / 0.001);
    return { floors: floors + clearance, at: start, ratio };
}
export async function recordDemand(ns, nodeStart, location, result) {
    if (!result?.success)
        return null;
    const baseTradeRep = location?.reward?.["tradeRep"];
    const useRep = typeof baseTradeRep === "number" && baseTradeRep > 0 && Number.isFinite(result.quotedRep);
    const base = useRep ? baseTradeRep : location?.reward?.["sellCash"];
    const quoted = useRep ? result.quotedRep : result.quotedCash;
    const start = result.marketStart;
    const demand = observeDemand({
        prior: typeof start === "number" && Number.isFinite(start) ? readDemand(ns, nodeStart, start) : null,
        base: base ?? Number.NaN,
        quoted: quoted ?? Number.NaN,
        clearance: location?.maxClearanceLevel ?? Number.NaN,
        start: start ?? Number.NaN,
        now: Date.now(),
    });
    if (demand) {
        try {
            await ns.write(demandFile, JSON.stringify({ ...demand, nodeStart }), "w");
        }
        catch {
            // Telemetry writes are best-effort and must not interrupt the infiltration flow.
        }
    }
    return demand;
}
export function rankRewardPlan({ base, clearance, runMs, travelMs = 0, travelCost = 0, floors = null, remaining = Infinity, successRate = 1, }) {
    if (!isFiniteNumber(base) || base <= 0 || !isFiniteNumber(runMs) || runMs <= 0 ||
        !isFiniteNumber(clearance) || clearance <= 0)
        return null;
    const reliability = Number.isFinite(successRate) ? Math.max(0.2, Math.min(1, successRate)) : 1;
    if (Number.isFinite(remaining) && remaining <= 0)
        return null;
    let state = isFiniteNumber(floors) ? decayFloors(floors, travelMs) : null;
    let elapsed = travelMs;
    let total = 0;
    let runs = 0;
    let first = null;
    let lastRate = 0;
    let lastReward = 0;
    for (let index = 0; index < (Number.isFinite(remaining) ? 16 : 8); index++) {
        const need = Number.isFinite(remaining) ? Math.max(0, remaining + travelCost - total) : Infinity;
        if (need <= 0)
            break;
        const waits = state === null ? [0] : [0, 5000, 10000, 20000, 30000];
        const choices = waits.map((wait) => {
            const currentFloors = state === null ? null : decayFloors(state, wait);
            const reward = base * (currentFloors === null ? 1 : demandMultiplier(currentFloors)) * reliability;
            return {
                wait,
                reward,
                time: wait + runMs,
                floors: currentFloors,
                rate: Math.min(need, reward) / (wait + runMs),
                finishes: reward >= need,
            };
        });
        const completingChoice = choices.filter((choice) => choice.finishes).sort((a, b) => a.time - b.time)[0];
        const bestRateChoice = choices.sort((a, b) => b.rate - a.rate || a.wait - b.wait)[0];
        const choice = completingChoice ?? bestRateChoice;
        if (choice === undefined)
            return null;
        if (choice.reward <= 0) {
            if (first === null)
                first = { wait: 30000, reward: 0, floors: state, rate: 0, time: 30000, finishes: false };
            if (state !== null)
                state = decayFloors(state, 30000);
            elapsed += 30000;
            continue;
        }
        if (first === null)
            first = choice;
        total += choice.reward;
        elapsed += choice.time;
        runs++;
        lastRate = choice.reward / choice.time;
        lastReward = choice.reward;
        state = choice.floors === null ? null : decayFloors(choice.floors + clearance, runMs);
    }
    if (first === null)
        return null;
    // Even extreme saturation must remain a recovery plan, not a no-target/crime fallback.
    if (!lastRate) {
        return {
            waitMs: 30000,
            nextReward: 0,
            etaMs: Number.MAX_SAFE_INTEGER,
            rate: 0,
            runs: 1,
            demand: isFiniteNumber(first.floors) ? demandMultiplier(first.floors) : null,
            travelMs,
        };
    }
    const net = Math.max(0, total - travelCost);
    const tail = Number.isFinite(remaining) ? Math.max(0, remaining - net) : 0;
    return {
        waitMs: first.wait,
        nextReward: first.reward,
        etaMs: Number.isFinite(remaining) ? elapsed + tail / lastRate : null,
        rate: net / elapsed,
        runs: Math.max(1, Math.ceil(runs + tail / lastReward)),
        demand: first.floors === null ? null : demandMultiplier(first.floors),
        travelMs,
    };
}
export function chooseRewardLocation(locations, { mode, remaining = Infinity, currentCity, floors = null, runtime, successRate = () => 1 }) {
    const rows = locations.flatMap((location) => {
        const travel = location.location?.city !== currentCity;
        const plan = rankRewardPlan({
            base: location.reward?.[mode],
            clearance: location.maxClearanceLevel,
            runMs: runtime(location),
            travelMs: travel ? 30000 : 0,
            travelCost: travel && mode === "sellCash" ? 200000 : 0,
            floors,
            remaining,
            successRate: successRate(location),
        });
        return plan ? [{ ...location, marketPlan: plan }] : [];
    });
    return rows.sort((a, b) => (Number.isFinite(remaining) ? Number(a.marketPlan.etaMs) - Number(b.marketPlan.etaMs) : b.marketPlan.rate - a.marketPlan.rate) ||
        b.marketPlan.rate - a.marketPlan.rate || (a.difficulty ?? Number.POSITIVE_INFINITY) - (b.difficulty ?? Number.POSITIVE_INFINITY))[0] ?? null;
}
// Spare XP is allowed during preparation, but only after sustained idle time and no scheduling failure.
export function allowSpareXp({ xpOnly, hackOnly, failed, idleIterations, utilization, ceiling, topUpPending = false }) {
    return !xpOnly && !hackOnly && !failed && !topUpPending && idleIterations >= 10 && utilization < ceiling;
}
export function recoverSpareCeiling({ current, requested, quietMs }) {
    return quietMs >= 60000 ? Math.min(requested, current + 0.02) : current;
}
// Browser-local marker deliberately avoids Netscript calls in DOM handlers.
function isInspectionWindow(value) {
    return typeof value === 'object' && value !== null;
}
function inspectionWindow() {
    try {
        const value = eval('window');
        return isInspectionWindow(value) ? value : null;
    }
    catch {
        return null;
    }
}
export function inspectionPauseRemaining(now = Date.now()) {
    try {
        const until = Number(inspectionWindow()?.['bbInspectionPauseUntil']);
        return Number.isFinite(until) ? Math.max(0, until - now) : 0;
    }
    catch {
        return 0;
    }
}
export function pauseForInspection(now = Date.now()) {
    try {
        const target = inspectionWindow();
        if (target)
            target['bbInspectionPauseUntil'] = now + 300000;
    }
    catch { }
}
export function resumeAfterInspection() {
    try {
        const target = inspectionWindow();
        if (target)
            delete target['bbInspectionPauseUntil'];
    }
    catch { }
}
function hasClosest(target) {
    return target !== null && 'closest' in target && typeof target.closest === 'function';
}
export function isManualInfiltrationCancel(event) {
    if (!event.isTrusted)
        return false;
    const button = hasClosest(event.target) ? event.target.closest('button') : undefined;
    const label = button?.textContent?.trim();
    return label === 'Cancel Infiltration' || (label === 'Cancel' &&
        !!button?.closest('.MuiContainer-root')?.querySelector('h4')?.textContent?.startsWith('Infiltrating '));
}

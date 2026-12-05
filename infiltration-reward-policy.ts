import type { NS } from "@ns";

export const demandFile = "/Temp/infiltration-demand-v1.txt";

interface DemandRecord {
  floors: number;
  at: number;
  ratio: number;
  nodeStart?: number;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isDemandRecord(value: unknown): value is DemandRecord {
  return typeof value === "object" && value !== null &&
    "floors" in value && isFiniteNumber(value.floors) &&
    "at" in value && isFiniteNumber(value.at) &&
    "ratio" in value && isFiniteNumber(value.ratio) &&
    (! ("nodeStart" in value) || isFiniteNumber(value.nodeStart));
}

// Bitburner 3.0.1: API quotes are unsaturated. Learn demand from the actual victory screen.
export function parseRewardQuote(text: unknown): number | null {
  const match = String(text ?? "").trim().match(/^\$?([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?(?:[eE][+-]?\d+)?)\s*([kmbtqQsSon]?)$/);
  if (!match) return null;
  const numericPart = match[1];
  const suffix = match[2];
  if (numericPart === undefined || suffix === undefined) return null;
  const value = Number(numericPart.replaceAll(",", "")) * 1000 ** ["", "k", "m", "b", "t", "q", "Q", "s", "S", "o", "n"].indexOf(suffix);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function demandMultiplier(floors: number): number {
  return Math.max(0, Math.min(1, 1 - 0.001 * floors * floors));
}

export function decayFloors(floors: number, ms: number): number {
  return Math.max(0, floors) * Math.exp(-0.00002 * Math.max(0, ms));
}

export function readDemand(ns: Pick<NS, "read">, nodeStart: number, now = Date.now()): number | null {
  try {
    const parsed: unknown = JSON.parse(ns.read(demandFile) || "null");
    if (isDemandRecord(parsed) && parsed.nodeStart === nodeStart && parsed.floors >= 0 &&
      parsed.at <= now && now - parsed.at <= 300000) {
      return decayFloors(parsed.floors, now - parsed.at);
    }
  } catch {
    // Malformed or inaccessible telemetry is treated as an absent observation.
  }
  return null;
}

export interface ObserveDemandInput {
  prior?: number | null;
  base: number;
  quoted: number;
  clearance: number;
  start: number;
  now: number;
}

export function observeDemand({ prior, base, quoted, clearance, start, now }: ObserveDemandInput): DemandRecord | null {
  if (![base, quoted, clearance, start, now].every(Number.isFinite) || base <= 0 || quoted < 0 ||
    quoted > base * 1.02 || clearance <= 0 || start > now) return null;
  const ratio = Math.min(1, quoted / base);
  const floors = ratio === 0 ? Math.max(Math.sqrt(1000), isFiniteNumber(prior) ? prior : 0) : Math.sqrt((1 - ratio) / 0.001);
  return { floors: floors + clearance, at: start, ratio };
}

export interface RewardLocation {
  location?: { city?: string | null; name?: string | null } | null;
  reward?: Readonly<Record<string, number | null | undefined>> | null;
  maxClearanceLevel?: number | null;
  difficulty?: number | null;
}

export interface InfiltrationResult {
  success?: boolean;
  quotedRep?: number | null;
  quotedCash?: number | null;
  marketStart?: number;
}

export async function recordDemand(
  ns: Pick<NS, "read" | "write">,
  nodeStart: number,
  location: RewardLocation | null | undefined,
  result: InfiltrationResult | null | undefined,
): Promise<DemandRecord | null> {
  if (!result?.success) return null;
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
    } catch {
      // Telemetry writes are best-effort and must not interrupt the infiltration flow.
    }
  }
  return demand;
}

export interface RewardPlanInput {
  base: number | null | undefined;
  clearance: number | null | undefined;
  runMs: number | undefined;
  travelMs?: number;
  travelCost?: number;
  floors?: number | null;
  remaining?: number;
  successRate?: number;
}

export interface RewardPlan {
  waitMs: number;
  nextReward: number;
  etaMs: number | null;
  rate: number;
  runs: number;
  demand: number | null;
  travelMs: number;
}

interface RewardChoice {
  wait: number;
  reward: number;
  time: number;
  floors: number | null;
  rate: number;
  finishes: boolean;
}

export function rankRewardPlan({
  base,
  clearance,
  runMs,
  travelMs = 0,
  travelCost = 0,
  floors = null,
  remaining = Infinity,
  successRate = 1,
}: RewardPlanInput): RewardPlan | null {
  if (!isFiniteNumber(base) || base <= 0 || !isFiniteNumber(runMs) || runMs <= 0 ||
    !isFiniteNumber(clearance) || clearance <= 0) return null;
  const reliability = Number.isFinite(successRate) ? Math.max(0.2, Math.min(1, successRate)) : 1;
  if (Number.isFinite(remaining) && remaining <= 0) return null;
  let state = isFiniteNumber(floors) ? decayFloors(floors, travelMs) : null;
  let elapsed = travelMs;
  let total = 0;
  let runs = 0;
  let first: RewardChoice | null = null;
  let lastRate = 0;
  let lastReward = 0;

  for (let index = 0; index < (Number.isFinite(remaining) ? 16 : 8); index++) {
    const need = Number.isFinite(remaining) ? Math.max(0, remaining + travelCost - total) : Infinity;
    if (need <= 0) break;
    const waits = state === null ? [0] : [0, 5000, 10000, 20000, 30000];
    const choices = waits.map((wait): RewardChoice => {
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
    if (choice === undefined) return null;
    if (choice.reward <= 0) {
      if (first === null) first = { wait: 30000, reward: 0, floors: state, rate: 0, time: 30000, finishes: false };
      if (state !== null) state = decayFloors(state, 30000);
      elapsed += 30000;
      continue;
    }
    if (first === null) first = choice;
    total += choice.reward;
    elapsed += choice.time;
    runs++;
    lastRate = choice.reward / choice.time;
    lastReward = choice.reward;
    state = choice.floors === null ? null : decayFloors(choice.floors + clearance, runMs);
  }
  if (first === null) return null;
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

export interface ChooseRewardLocationInput<T extends RewardLocation> {
  mode: string;
  remaining?: number;
  currentCity: string;
  floors?: number | null;
  runtime: (location: T) => number;
  successRate?: (location: T) => number;
}

export function chooseRewardLocation<T extends RewardLocation>(
  locations: readonly T[],
  { mode, remaining = Infinity, currentCity, floors = null, runtime, successRate = () => 1 }: ChooseRewardLocationInput<T>,
): (T & { marketPlan: RewardPlan }) | null {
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
  return rows.sort((a, b) =>
    (Number.isFinite(remaining) ? Number(a.marketPlan.etaMs) - Number(b.marketPlan.etaMs) : b.marketPlan.rate - a.marketPlan.rate) ||
    b.marketPlan.rate - a.marketPlan.rate || (a.difficulty ?? Number.POSITIVE_INFINITY) - (b.difficulty ?? Number.POSITIVE_INFINITY))[0] ?? null;
}

export interface AllowSpareXpInput {
  xpOnly: boolean;
  hackOnly: boolean;
  failed: boolean | number;
  idleIterations: number;
  utilization: number;
  ceiling: number;
  topUpPending?: boolean;
}

// Spare XP is allowed during preparation, but only after sustained idle time and no scheduling failure.
export function allowSpareXp({ xpOnly, hackOnly, failed, idleIterations, utilization, ceiling, topUpPending = false }: AllowSpareXpInput): boolean {
  return !xpOnly && !hackOnly && !failed && !topUpPending && idleIterations >= 10 && utilization < ceiling;
}

export interface RecoverSpareCeilingInput {
  current: number;
  requested: number;
  quietMs: number;
}

export function recoverSpareCeiling({ current, requested, quietMs }: RecoverSpareCeilingInput): number {
  return quietMs >= 60000 ? Math.min(requested, current + 0.02) : current;
}

// Browser-local marker deliberately avoids Netscript calls in DOM handlers.
function isInspectionWindow(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function inspectionWindow(): Record<string, unknown> | null {
  try {
    const value: unknown = eval('window');
    return isInspectionWindow(value) ? value : null;
  } catch { return null; }
}
export function inspectionPauseRemaining(now = Date.now()): number {
  try {
    const until = Number(inspectionWindow()?.['bbInspectionPauseUntil']);
    return Number.isFinite(until) ? Math.max(0, until - now) : 0;
  } catch { return 0; }
}
export function pauseForInspection(now = Date.now()): void {
  try {
    const target = inspectionWindow();
    if (target) target['bbInspectionPauseUntil'] = now + 300000;
  } catch {}
}
export function resumeAfterInspection(): void {
  try {
    const target = inspectionWindow();
    if (target) delete target['bbInspectionPauseUntil'];
  } catch {}
}
function hasClosest(target: EventTarget | null): target is EventTarget & { closest(selector: string): Element | null } {
  return target !== null && 'closest' in target && typeof target.closest === 'function';
}
export function isManualInfiltrationCancel(event: Event): boolean {
  if (!event.isTrusted) return false;
  const button = hasClosest(event.target) ? event.target.closest('button') : undefined;
  const label = button?.textContent?.trim();
  return label === 'Cancel Infiltration' || (label === 'Cancel' &&
    !!button?.closest('.MuiContainer-root')?.querySelector('h4')?.textContent?.startsWith('Infiltrating '));
}

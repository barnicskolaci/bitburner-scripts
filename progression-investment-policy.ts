// Pure investment policies; initial heuristics pending live calibration.
export type CombatStat = "strength" | "defense" | "dexterity" | "agility";

export interface CombatSkills extends Partial<Record<CombatStat, number>> {
  intelligence?: number;
  charisma?: number;
}

export function infiltrationCombatFloor(skills: CombatSkills, security: number, cap: number): number | null {
  if (!Number.isFinite(security) || !Number.isFinite(cap)) return null;
  const stats: readonly CombatStat[] = ["strength", "defense", "dexterity", "agility"];
  const values = stats.map((stat) => Math.max(0, skills[stat] || 0));
  const required = Math.ceil(Math.pow(Math.max(0, (security - cap - (skills.intelligence || 0) / 1600) * 250), 1 / 0.9));
  const combatRequired = Math.max(0, required - (skills.charisma || 0));
  if (values.reduce((sum, value) => sum + value, 0) >= combatRequired) return 0;
  let low = 0;
  let high = Math.ceil(combatRequired);
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (values.reduce((sum, value) => sum + Math.max(middle, value), 0) >= combatRequired) high = middle;
    else low = middle + 1;
  }
  return low;
}

export interface CombatInvestmentCandidate {
  stat: CombatStat;
  target: number;
  etaMs: number;
}

export interface ChooseCombatInvestmentInput<T extends CombatInvestmentCandidate> {
  skills: CombatSkills;
  candidates: readonly T[];
  companyHold?: boolean;
  maxMs?: number;
}

export function chooseCombatInvestment<T extends CombatInvestmentCandidate>({
  skills,
  candidates,
  companyHold = false,
  maxMs = 180000,
}: ChooseCombatInvestmentInput<T>): T | null {
  if (companyHold) return null;
  const valid = candidates.filter((candidate) => Number.isFinite(candidate.etaMs) && candidate.etaMs > 0 &&
    candidate.etaMs <= maxMs && candidate.target > (skills[candidate.stat] || 0));
  const score = (candidate: T): number => (candidate.target - (skills[candidate.stat] || 0)) *
    (skills.defense !== undefined && candidate.stat === "defense" && skills.defense < 100 ? 2 : 1) /
    Math.max(1000, candidate.etaMs);
  return valid.sort((a, b) => score(b) - score(a) || a.etaMs - b.etaMs)[0] || null;
}

export interface HarvestCandidate {
  name: string;
  price: number;
  rep: number;
  requiredRep: number;
  prereqs: readonly string[];
  faction: string;
}

export interface ChooseHarvestCandidateInput<T extends HarvestCandidate> {
  offers: readonly T[];
  owned: readonly string[];
  cash: number;
  blocked?: readonly string[];
  /** When given, only these augmentation names (plus NeuroFlux) may be bought. */
  useful?: ReadonlySet<string> | null;
}

/** Names worth buying toward the goal: those with value, plus (transitively) their missing prerequisites. */
export function usefulHarvestNames(offers: readonly HarvestCandidate[], isValuable: (name: string) => boolean): Set<string> {
  const prereqs = new Map<string, readonly string[]>();
  for (const offer of offers) prereqs.set(offer.name, offer.prereqs);
  const useful = new Set<string>(), queue = [...prereqs.keys()].filter(isValuable);
  while (queue.length) {
    const name = queue.pop()!;
    if (useful.has(name)) continue;
    useful.add(name);
    queue.push(...(prereqs.get(name) ?? []));
  }
  return useful;
}

export function chooseHarvestCandidate<T extends HarvestCandidate>({
  offers,
  owned,
  cash,
  blocked = [],
  useful = null,
}: ChooseHarvestCandidateInput<T>): T | null {
  const have = new Set(owned);
  const failed = new Set(blocked);
  const eligible = offers.filter((offer) => !failed.has(`${offer.faction}|${offer.name}`) &&
    (!useful || offer.name === "NeuroFlux Governor" || useful.has(offer.name)) &&
    (offer.name === "NeuroFlux Governor" || !have.has(offer.name)) &&
    offer.prereqs.every((prerequisite) => have.has(prerequisite)) &&
    Number.isFinite(offer.price) && offer.price >= 0 && offer.price <= cash && offer.rep >= offer.requiredRep);
  return eligible.sort((a, b) => Number(a.name === "NeuroFlux Governor") - Number(b.name === "NeuroFlux Governor") ||
    b.price - a.price || a.name.localeCompare(b.name) || b.rep - a.rep)[0] || null;
}

export interface NearHarvestEtaInput {
  gap: number;
  repGain: number;
  elapsedMs: number;
  remainingMs: number;
}

export function nearHarvestEta({ gap, repGain, elapsedMs, remainingMs }: NearHarvestEtaInput): number | null {
  if (!Number.isFinite(gap) || gap <= 0 || repGain <= 0 || elapsedMs <= 0) return null;
  const eta = gap * elapsedMs / repGain;
  return Number.isFinite(eta) && eta <= 20000 && eta + 2000 <= remainingMs ? Math.ceil(eta) : null;
}

export interface CombatTarget {
  stat: CombatStat;
  target: number;
}

export function balancedCombatTargets(skills: CombatSkills, requirement: number | null = null): CombatTarget[] {
  const stats: readonly CombatStat[] = ["strength", "defense", "dexterity", "agility"];
  const minimum = Math.min(...stats.map((stat) => skills[stat] ?? 0));
  return stats.flatMap((stat) => {
    const current = skills[stat] ?? 0;
    const cap = requirement ?? Math.max(stat === "defense" ? 200 : 100, minimum + 25);
    const balanceCap = stat === "defense" && minimum >= 100 ? cap : Math.max(50, minimum + 25);
    // Reach the shared early milestones before progressing much further.
    const milestone = current < 50 ? 50 : current < 100 ? 100 : Infinity;
    const target = Math.min(cap, balanceCap, current + 25, milestone);
    return target > current ? [{ stat, target: Math.floor(target) }] : [];
  }).filter((candidate) => candidate.target > (skills[candidate.stat] ?? 0));
}

export interface BackgroundCombatPlan {
  augStart: number;
  gymStat: string;
  gym: string;
  deadline: number;
  target: number;
  stat: CombatStat;
}

export interface WorkObservation {
  type?: string;
  classType?: string;
  location?: string;
}

export interface BackgroundCombatStopInput {
  skills: CombatSkills;
  work: WorkObservation | null | undefined;
  now: number;
  augStart: number;
}

export function backgroundCombatStopReason(
  plan: BackgroundCombatPlan | null | undefined,
  { skills, work, now, augStart }: BackgroundCombatStopInput,
): "stale-plan" | "work-changed" | "invalid-plan" | "target-reached" | "block-expired" | null {
  if (!plan || plan.augStart !== augStart) return "stale-plan";
  if (work?.type !== "CLASS" || work.classType !== plan.gymStat || work.location !== plan.gym) return "work-changed";
  if (!Number.isFinite(plan.deadline) || !Number.isFinite(plan.target)) return "invalid-plan";
  if ((skills[plan.stat] ?? 0) >= plan.target) return "target-reached";
  if (now >= plan.deadline) return "block-expired";
  return null;
}

export interface BackgroundCombatOptions {
  "bounded-background-combat"?: boolean;
  "parallel-progression"?: boolean;
  "crime-focus"?: boolean;
  "invites-only"?: boolean;
  "prioritize-invites"?: boolean;
  "get-invited-to-every-faction"?: boolean;
}

// Explicit opt-in is independent of the company/crime priority mode. Keep manual
// legacy modes and specialised nodes unchanged.
export function boundedBackgroundCombatEnabled(
  options: BackgroundCombatOptions | null | undefined,
  ordinary: boolean,
): boolean {
  return !!ordinary && (!!options?.["bounded-background-combat"] ||
    (!!options?.["parallel-progression"] && !options["crime-focus"] && !options["invites-only"] &&
      !options["prioritize-invites"] && !options["get-invited-to-every-faction"]));
}

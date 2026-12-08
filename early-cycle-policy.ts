// Timed non-NeuroFlux batch floors for ordinary early augmentation cycles.
export type EarlyCycleResult =
  | { decision: "normal"; minUnique: null; graceUntilMs: null }
  | { decision: "wait" | "install"; minUnique: number; graceUntilMs: number };

export function evaluateEarlyCycle({
  eligible,
  installedUnique,
  pendingUnique,
  ageMs,
  nearTarget = false,
}: {
  eligible: boolean;
  installedUnique: number;
  pendingUnique: number;
  ageMs: number;
  nearTarget?: boolean;
}): EarlyCycleResult {
  const minute = 60000;
  if (!eligible || !Number.isInteger(installedUnique) || installedUnique < 0 || installedUnique >= 12 ||
    !Number.isInteger(pendingUnique) || pendingUnique < 0 || !Number.isFinite(ageMs) || ageMs < 0) {
    return { decision: "normal", minUnique: null, graceUntilMs: null };
  }

  const tiers: readonly (readonly [number, number])[] = [[10, 4], [20, 3], [35, 2]];
  const due = tiers.filter(([minutes, count]) => ageMs >= minutes * minute && pendingUnique >= count);
  if (due.length === 0) return { decision: "normal", minUnique: null, graceUntilMs: null };

  const firstDue = due[0];
  const lastDue = due[due.length - 1];
  if (firstDue === undefined || lastDue === undefined) {
    return { decision: "normal", minUnique: null, graceUntilMs: null };
  }
  const minUnique = lastDue[1];
  const graceUntilMs = (firstDue[0] + 5) * minute;
  return { decision: nearTarget && ageMs < graceUntilMs ? "wait" : "install", minUnique, graceUntilMs };
}

const economicMinute = 60000;
export function favorAfterInstall(favor: number, rep: number): number | null {
  if (!Number.isFinite(favor) || favor < 0 || !Number.isFinite(rep) || rep < 0) return null;
  const k = .019802627296179712;
  return Math.min(35331, Math.log1p(Math.expm1(k * favor) + rep / 25000) / k);
}
export interface EconomicCycleState {
  nodeStart: number; augStart: number; anchorTs: number; anchorWealth: number;
  rate: number | null; rateAt: number | null; joinedAt: Record<string, number>;
  /** Carried through by faction-manager across observations. */
  companies?: Record<string, { rep: number; favor: number }>; companySampleAt?: number; nearGraceDeadline?: number;
}
export function observeEconomicCycle(prior: EconomicCycleState | null | undefined,
  { nodeStart, augStart, now, wealth, joined }: { nodeStart: number; augStart: number; now: number; wealth: number; joined: readonly string[] }): EconomicCycleState {
  const valid = prior?.nodeStart === nodeStart && prior?.augStart === augStart &&
    Number.isFinite(prior.anchorTs) && prior.anchorTs <= now && Number.isFinite(prior.anchorWealth);
  const s: EconomicCycleState = valid ? { ...prior, joinedAt: { ...prior.joinedAt } } :
    { nodeStart, augStart, anchorTs: now, anchorWealth: wealth, rate: null, rateAt: null, joinedAt: {} };
  for (const name of joined) if (s.joinedAt[name] == null) s.joinedAt[name] = now;
  if (now - s.anchorTs >= 120000) {
    const rate = Math.max(0, (wealth - s.anchorWealth) * 1000 / (now - s.anchorTs));
    s.rate = Number.isFinite(rate) ? rate : null; s.rateAt = now; s.anchorTs = now; s.anchorWealth = wealth;
  }
  return s;
}
// Gross cash income per second since the last install, from ns.getMoneySources().sinceInstall.
// The 2-minute net-wealth window in observeEconomicCycle drops to ~0 while augmentations are
// bought or infiltration runs for rep, so it badly understates how fast a gap can be funded.
// One-off casino winnings and the precomputed total are excluded; expenses are negative and ignored.
export function grossIncomeRate(sinceInstall: unknown, ageMs: number): number | null {
  if (!sinceInstall || typeof sinceInstall !== 'object' || !Number.isFinite(ageMs) || ageMs < 60000) return null;
  let sum = 0;
  for (const [key, value] of Object.entries(sinceInstall as Record<string, unknown>))
    if (key !== 'total' && key !== 'casino' && typeof value === 'number' && Number.isFinite(value) && value > 0) sum += value;
  return sum * 1000 / ageMs;
}
export interface MarginalAugInput {
  name: string; price: number; totalCost: number; batchCost: number; budget: number; rate: number;
  repEtaMs: number | null; queueMultiplier: number; queued: number; postResetRepEtaMs?: number | null;
  rejoinMs?: number | null; gain?: number; postResetDonation?: number;
}
export function estimateMarginalAug({ name, price, totalCost, batchCost, budget, rate, repEtaMs, queueMultiplier, queued,
  postResetRepEtaMs = null, rejoinMs = null, gain = 1, postResetDonation = 0 }: MarginalAugInput) {
  const extraCost = Math.max(0, totalCost - batchCost), gap = Math.max(0, totalCost - budget);
  const fundingMs = gap === 0 ? 0 : Number.isFinite(rate) && rate > 0 ? 1000 * gap / rate : null;
  const waitMs = repEtaMs !== null && Number.isFinite(repEtaMs) && repEtaMs >= 0 && fundingMs !== null ? Math.max(repEtaMs, fundingMs) : null;
  const freshPrice = price / Math.max(1, queueMultiplier) ** Math.max(0, queued);
  const premium = Math.max(0, extraCost - freshPrice);
  const postFundingMs = rate > 0 ? 1000 * (freshPrice + postResetDonation) / (rate * Math.max(1, gain)) : null;
  const afterResetMs = rejoinMs !== null && postResetRepEtaMs !== null && Number.isFinite(rejoinMs) && Number.isFinite(postResetRepEtaMs) && postFundingMs !== null ? rejoinMs + Math.max(postResetRepEtaMs, postFundingMs) : null;
  return { name, extraCost, gap, fundingMs, repEtaMs, waitMs, freshPrice, premium, afterResetMs };
}
export type MarginalAug = ReturnType<typeof estimateMarginalAug> & { postResetMethod?: string };
export interface EconomicResetInput {
  eligible: boolean; ageMs: number; ready: number; gain: number; candidates?: MarginalAug[];
  companyMilestone?: unknown; favorMilestone?: unknown; nextActiveEtaMs?: number | null; queued?: number; allowNearWait?: boolean;
}
export function evaluateEconomicReset({ eligible, ageMs, ready, gain, candidates = [], companyMilestone = null, favorMilestone = null,
  nextActiveEtaMs = null, queued = 0, allowNearWait = true }: EconomicResetInput) {
  const recoveryMs = Math.min(30 * economicMinute, Math.max(5 * economicMinute, ageMs / 6));
  const known = candidates.filter((c): c is MarginalAug & { waitMs: number } => c.waitMs !== null && Number.isFinite(c.waitMs)).sort((a, b) => a.waitMs - b.waitMs);
  const next = known[0] ?? null;
  const milestone = companyMilestone || favorMilestone;
  const out = { eligible, ageMs, ready, gain, queued, recoveryMs, next, companyMilestone, favorMilestone,
    install: false, waitNear: false, reason: 'continue collecting value' };
  if (!eligible || ready < 1) return { ...out, reason: 'no eligible useful batch' };
  if (ageMs < 5 * economicMinute) return { ...out, reason: 'minimum recovery window' };
  if (allowNearWait && next && next.waitMs > 0 && next.waitMs <= 5 * economicMinute && ageMs < 60 * economicMinute)
    return { ...out, waitNear: true, reason: 'another useful augmentation within five minutes' };
  if (next && next.waitMs > 0 && next.afterResetMs !== null && next.waitMs >= 1.25 * (recoveryMs + next.afterResetMs))
    return { ...out, install: true, reason: 'next augmentation cheaper in wall-clock time after reset' };
  if (milestone && ageMs >= 10 * economicMinute && (!allowNearWait || !next || next.waitMs >= 5 * economicMinute) &&
    (gain >= 1.03 || ready >= 2 || favorMilestone))
    return { ...out, install: true, reason: companyMilestone ? 'bank completed company unlock and useful augmentations' : 'bank donation favour and useful augmentations' };
  const wait = next?.waitMs ?? nextActiveEtaMs;
  const breakEvenMs = gain > 1 ? recoveryMs / (gain - 1) : null;
  if (ageMs >= 15 * economicMinute && wait !== null && Number.isFinite(wait) && breakEvenMs !== null && wait >= breakEvenMs && gain >= 1.05)
    return { ...out, install: true, breakEvenMs, reason: 'next useful augmentation wait exceeds reset break-even' };
  if (ageMs >= 20 * economicMinute && next && next.fundingMs !== null && next.fundingMs >= Math.max(10 * economicMinute, recoveryMs) && next.premium > 0 && gain >= 1.05)
    return { ...out, install: true, reason: 'price-inflated next augmentation blocks productive batch' };
  if (ageMs >= 35 * economicMinute && ready >= 2 && gain >= 1.05 && (!next || next.waitMs > 5 * economicMinute))
    return { ...out, install: true, reason: 'useful batch with no imminent addition' };
  if (ageMs >= 90 * economicMinute && ready >= 1 && gain >= 1.03 && (!next || next.waitMs > 5 * economicMinute))
    return { ...out, install: true, reason: 'long cycle with useful available gain' };
  return out;
}

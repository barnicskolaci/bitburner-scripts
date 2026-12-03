// Bitburner v3.0.1 favour formula, source commit 3162fd2.
const favorK = 0.019802627296179712;

export function reputationForFavor(currentFavor: number, targetFavor: number): number {
  if (currentFavor >= targetFavor) return 0;
  return Math.max(0, Math.ceil(25000 *
    (Math.expm1(favorK * targetFavor) - Math.expm1(favorK * currentFavor))) + 1);
}

export type FavorResetReason =
  | "donation-ineligible-or-unlocked"
  | "target-reached"
  | "favor-milestone-not-reached"
  | "insufficient-rate-evidence"
  | "invalid-eta"
  | "estimated-saving-at-least-20-percent"
  | "grind-faster-or-margin-too-small";

export interface FavorResetInput {
  rep: number;
  favor: number;
  threshold: number;
  targetRep: number;
  repRate: number;
  rejoinMs: number;
  netMoneyRate: number;
  donationMultiplier: number;
  price: number;
  donationPermitted: boolean;
}

export interface FavorResetResult {
  requiredRep: number;
  grindMs: number | null;
  resetMs: number | null;
  fundingMs: number | null;
  rebuildMs: number | null;
  postResetDonation: number | null;
  decision: "grind" | "reset";
  reason: FavorResetReason | null;
}

// Compare time from NOW to purchase, excluding the final installation shared by both routes.
// Reset loses cash and reputation. No credit for current wealth, hoped-for aug boosts, or
// earning money concurrently during rejoin. Missing inputs => keep working.
export function evaluateFavorReset({
  rep,
  favor,
  threshold,
  targetRep,
  repRate,
  rejoinMs,
  netMoneyRate,
  donationMultiplier,
  price,
  donationPermitted,
}: FavorResetInput): FavorResetResult {
  const requiredRep = reputationForFavor(favor, threshold);
  const out: FavorResetResult = {
    requiredRep,
    grindMs: null,
    resetMs: null,
    fundingMs: null,
    rebuildMs: null,
    postResetDonation: null,
    decision: "grind",
    reason: null,
  };
  if (!donationPermitted || favor >= threshold) {
    out.reason = "donation-ineligible-or-unlocked";
    return out;
  }
  if (!(rep < targetRep)) {
    out.reason = "target-reached";
    return out;
  }
  if (rep < requiredRep) {
    out.reason = "favor-milestone-not-reached";
    return out;
  }
  if (!(Number.isFinite(repRate) && repRate > 0 && Number.isFinite(rejoinMs) && rejoinMs > 0 &&
    Number.isFinite(netMoneyRate) && netMoneyRate > 0 &&
    Number.isFinite(donationMultiplier) && donationMultiplier > 0 &&
    Number.isFinite(price) && price >= 0)) {
    out.reason = "insufficient-rate-evidence";
    return out;
  }

  const grindMs = 1000 * (targetRep - rep) / repRate;
  const postResetDonation = Math.ceil(1e6 * targetRep / donationMultiplier);
  const rebuildMs = 120000 + 1.25 * rejoinMs;
  const fundingMs = 1000 * Math.max(100e9, postResetDonation + price) / (0.75 * netMoneyRate);
  out.grindMs = grindMs;
  out.postResetDonation = postResetDonation;
  out.rebuildMs = rebuildMs;
  out.fundingMs = fundingMs;
  out.resetMs = rebuildMs + fundingMs;
  if (!Number.isFinite(out.resetMs) || !Number.isFinite(grindMs)) {
    out.reason = "invalid-eta";
    return out;
  }
  if (out.resetMs <= 0.8 * grindMs) {
    out.decision = "reset";
    out.reason = "estimated-saving-at-least-20-percent";
  } else {
    out.reason = "grind-faster-or-margin-too-small";
  }
  return out;
}

export interface FavorCycleObservation {
  nodeStart: number;
  augStart: number;
  firstTs: number;
  firstWealth: number;
  joinedAt: number | null;
  repAnchor: number | null;
  repAnchorTs: number | null;
  repRate: number | null;
  repRateAt: number | null;
  netMoneyRate: number | null;
}

export interface FavorCycleInput {
  nodeStart: number;
  augStart: number;
  now: number;
  rep: number;
  wealth: number;
  joined: boolean;
}

// Compact current-cycle observations, no parsing of benchmark.txt. Rate estimates
// are net wealth growth since first observation and reputation gain across >=60s windows.
export function observeFavorCycle(
  prior: FavorCycleObservation | null | undefined,
  input: FavorCycleInput,
): FavorCycleObservation {
  const { nodeStart, augStart, now, rep, wealth, joined } = input;
  const same = prior !== null && prior !== undefined && prior.nodeStart === nodeStart && prior.augStart === augStart &&
    Number.isFinite(prior.firstTs) && prior.firstTs <= now && Number.isFinite(prior.firstWealth);
  const s: FavorCycleObservation = same && prior !== null && prior !== undefined
    ? { ...prior }
    : {
      nodeStart,
      augStart,
      firstTs: now,
      firstWealth: wealth,
      joinedAt: null,
      repAnchor: null,
      repAnchorTs: null,
      repRate: null,
      repRateAt: null,
      netMoneyRate: null,
    };
  if (joined && s.joinedAt == null) s.joinedAt = now;
  if (joined && Number.isFinite(rep)) {
    if (s.repAnchorTs == null || rep < (s.repAnchor ?? 0)) {
      s.repAnchor = rep;
      s.repAnchorTs = now;
      s.repRate = null;
      s.repRateAt = null;
    } else if (s.repAnchorTs != null && now - s.repAnchorTs >= 60000) {
      s.repRate = Math.max(0, rep - (s.repAnchor ?? 0)) * 1000 / (now - s.repAnchorTs);
      s.repRateAt = now;
      s.repAnchor = rep;
      s.repAnchorTs = now;
    }
  }
  const elapsed = now - s.firstTs;
  s.netMoneyRate = elapsed >= 120000 ? Math.max(0, wealth - s.firstWealth) * 1000 / elapsed : null;
  return s;
}

export interface AdaptiveResetInput {
  ageMs: number;
  queued: number;
  ready: number;
  gain: number;
  nextEtaMs: number | null;
  eligible: boolean;
}

export type AdaptiveResetReason =
  | "no eligible useful batch"
  | "another budget-plausible useful augmentation estimated within five minutes"
  | "estimated wait exceeds heuristic reset break-even"
  | "three queued useful augmentations after 90 minutes"
  | "useful three-augmentation batch after two hours"
  | "useful queued augmentation after three hours"
  | "continue collecting value";

export interface AdaptiveResetDecision extends AdaptiveResetInput {
  recoveryMs: number;
  breakEvenMs: number | null;
  install: boolean;
  waitNear: boolean;
  reason: AdaptiveResetReason;
}

export function adaptiveResetDecision({ ageMs, queued, ready, gain, nextEtaMs, eligible }: AdaptiveResetInput): AdaptiveResetDecision {
  const recoveryMs = Math.min(1800000, Math.max(300000, ageMs / 6));
  const result: AdaptiveResetDecision = {
    eligible,
    ageMs,
    queued,
    ready,
    gain,
    nextEtaMs,
    recoveryMs,
    breakEvenMs: gain > 1 ? recoveryMs / (gain - 1) : null,
    install: false,
    waitNear: false,
    reason: "continue collecting value",
  };
  if (!eligible || ready < 1) return { ...result, reason: "no eligible useful batch" };
  if (nextEtaMs !== null && Number.isFinite(nextEtaMs) && nextEtaMs >= 0 && nextEtaMs <= 300000 && ageMs < 7200000)
    return { ...result, waitNear: true, reason: "another budget-plausible useful augmentation estimated within five minutes" };
  if (ageMs >= 1800000 && result.breakEvenMs !== null && nextEtaMs !== null && Number.isFinite(nextEtaMs) && nextEtaMs >= result.breakEvenMs && gain >= 1.1)
    return { ...result, install: true, reason: "estimated wait exceeds heuristic reset break-even" };
  if (ageMs >= 5400000 && queued >= 3)
    return { ...result, install: true, reason: "three queued useful augmentations after 90 minutes" };
  if (ageMs >= 7200000 && ready >= 3 && gain >= 1.1)
    return { ...result, install: true, reason: "useful three-augmentation batch after two hours" };
  if (ageMs >= 10800000 && queued >= 1 && gain >= 1.05)
    return { ...result, install: true, reason: "useful queued augmentation after three hours" };
  return { ...result, reason: "continue collecting value" };
}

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

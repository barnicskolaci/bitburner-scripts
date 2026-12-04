export interface InviteCrimeStats {
  time: number;
  kills: number;
  karma: number;
}

export function getFactionInviteBudgetMs(
  node: number,
  configuredMinutes: number,
  explicitlyPrioritized: boolean,
  maxCombatInviteTrainingEtaMs: number,
): number {
  if (Number.isFinite(configuredMinutes) && configuredMinutes > 0) return configuredMinutes * 60000;
  return node === 10 && !explicitlyPrioritized ? 60 * 60000 : maxCombatInviteTrainingEtaMs;
}

export function estimateInviteCrimeMs(
  kills: number,
  karma: number,
  stats: InviteCrimeStats | null | undefined,
  chance: number,
): number | null {
  if (!(kills > 0 || karma > 0)) return 0;
  if (stats == null || !(stats.time > 0) || !Number.isFinite(chance)) return null;
  if (chance <= 0) return Number.POSITIVE_INFINITY;
  const successes = Math.max(
    kills > 0 ? (stats.kills > 0 ? kills / stats.kills : Number.POSITIVE_INFINITY) : 0,
    karma > 0 ? (Math.abs(stats.karma) > 0 ? karma / Math.abs(stats.karma) : Number.POSITIVE_INFINITY) : 0,
  );
  return Math.ceil(successes) * stats.time / Math.min(1, chance);
}

export interface MandatoryInviteInput {
  combatMs: number;
  crimeMs: number | null | undefined;
  hackBlocked: boolean;
  crimeBlocked: boolean;
  budgetMs: number;
}

export type MandatoryInviteReason =
  | "required crime disabled"
  | "combat training exceeds budget"
  | "hacking requirement currently impractical"
  | "estimated focus time exceeds budget"
  | "within assessed focus budget";

export interface MandatoryInviteAssessment {
  defer: boolean;
  reason: MandatoryInviteReason;
}

export function assessMandatoryInvite({ combatMs, crimeMs, hackBlocked, crimeBlocked, budgetMs }: MandatoryInviteInput): MandatoryInviteAssessment {
  if (crimeBlocked) return { defer: true, reason: "required crime disabled" };
  if (!Number.isFinite(combatMs) || combatMs > budgetMs)
    return { defer: true, reason: "combat training exceeds budget" };
  if (hackBlocked) return { defer: true, reason: "hacking requirement currently impractical" };
  if (crimeMs != null && (!Number.isFinite(crimeMs) || combatMs + crimeMs > budgetMs))
    return { defer: true, reason: "estimated focus time exceeds budget" };
  return { defer: false, reason: "within assessed focus budget" };
}

export function shouldDeferOptionalCombatTraining(
  factionName: string,
  requiredFactions: readonly string[],
  sequentialEtaMs: number,
  maxOptionalCombatTrainingEtaMs: number,
): boolean {
  if (!requiredFactions.includes(factionName)) return false;
  return !Number.isFinite(sequentialEtaMs) || sequentialEtaMs > maxOptionalCombatTrainingEtaMs;
}

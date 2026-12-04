export interface GymTrainingEstimateInput {
  currentSkill: number;
  requirement: number;
  skillMultiplier: number;
  currentExp: number | null | undefined;
  expRatePerSecond: number;
}

export interface GymTrainingStep {
  stat: string;
  gymStat: string;
  current: number;
  etaMs: number;
}

export interface GymTrainingPlan<T extends GymTrainingStep = GymTrainingStep> {
  stats: T[];
  sequentialEtaMs: number;
  hypotheticalParallelEtaMs: number;
}

export function calculateExpForSkill(skill: number, multiplier = 1): number {
  const value = Math.exp((skill / multiplier + 200) / 32) - 534.6;
  return Math.max(0, value);
}

export function estimateGymTrainingMs({
  currentSkill,
  requirement,
  skillMultiplier,
  currentExp,
  expRatePerSecond,
}: GymTrainingEstimateInput): number {
  if ((currentSkill || 0) >= requirement) return 0;
  const estimatedCurrentExp = currentExp ?? calculateExpForSkill(currentSkill || 1, skillMultiplier);
  const requiredExp = calculateExpForSkill(requirement, skillMultiplier);
  const expGap = Math.max(0, requiredExp - estimatedCurrentExp);
  return expRatePerSecond > 0 ? expGap / expRatePerSecond * 1000 : Number.POSITIVE_INFINITY;
}

export function buildGymTrainingPlan<T extends GymTrainingStep>(stats: readonly T[]): GymTrainingPlan<T> {
  const orderedStats = [...stats].sort((a, b) => b.etaMs - a.etaMs);
  return {
    stats: orderedStats,
    sequentialEtaMs: orderedStats.reduce((sum, plan) => sum + plan.etaMs, 0),
    hypotheticalParallelEtaMs: Math.max(0, ...orderedStats.map((plan) => plan.etaMs)),
  };
}

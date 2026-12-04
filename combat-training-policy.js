export function calculateExpForSkill(skill, multiplier = 1) {
    const value = Math.exp((skill / multiplier + 200) / 32) - 534.6;
    return Math.max(0, value);
}
export function estimateGymTrainingMs({ currentSkill, requirement, skillMultiplier, currentExp, expRatePerSecond, }) {
    if ((currentSkill || 0) >= requirement)
        return 0;
    const estimatedCurrentExp = currentExp ?? calculateExpForSkill(currentSkill || 1, skillMultiplier);
    const requiredExp = calculateExpForSkill(requirement, skillMultiplier);
    const expGap = Math.max(0, requiredExp - estimatedCurrentExp);
    return expRatePerSecond > 0 ? expGap / expRatePerSecond * 1000 : Number.POSITIVE_INFINITY;
}

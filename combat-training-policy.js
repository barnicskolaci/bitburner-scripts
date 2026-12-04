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
export function buildGymTrainingPlan(stats) {
    const orderedStats = [...stats].sort((a, b) => b.etaMs - a.etaMs);
    return {
        stats: orderedStats,
        sequentialEtaMs: orderedStats.reduce((sum, plan) => sum + plan.etaMs, 0),
        hypotheticalParallelEtaMs: Math.max(0, ...orderedStats.map((plan) => plan.etaMs)),
    };
}
export function chooseTrainingGym({ candidateGyms, affordableGyms, currentCityGym, defaultGym, estimateEta, }) {
    const candidates = affordableGyms.length > 0 ? affordableGyms : candidateGyms;
    return candidates.map((gymName) => ({ gymName, etaMs: estimateEta(gymName) }))
        .sort((a, b) => a.etaMs - b.etaMs)[0]?.gymName || currentCityGym || defaultGym;
}
export function requiredTrainingFunds({ playerCity, gymCity, finalCity, cityTravelCost, trainingThreshold, bn8CashReserve, isBn8, }) {
    const travelSpend = (playerCity === gymCity ? 0 : cityTravelCost) +
        (finalCity && finalCity !== gymCity ? cityTravelCost : 0);
    const thresholdWithTravel = trainingThreshold + travelSpend;
    return isBn8 ? Math.max(thresholdWithTravel, bn8CashReserve + travelSpend) : thresholdWithTravel;
}

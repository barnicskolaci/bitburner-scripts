export function observeInfiltrationRun(state, result) {
    if (!result || !Number.isFinite(result.durationMs) || result.durationMs <= 0)
        return null;
    const updateReliability = result.success ||
        ["hospitalized", "timeout", "reward-click-failed"].includes(result.reason ?? "");
    if (!updateReliability)
        return null;
    const reliability = state.reliability * 0.75 + (result.success ? 0.25 : 0);
    if (!result.success)
        return { reliability, runtimeMs: state.runtimeMs, updateReliability: true, updateRuntime: false };
    const runtimeMs = Number.isFinite(state.runtimeMs) && state.runtimeMs !== undefined && state.runtimeMs > 0
        ? state.runtimeMs * 0.6 + result.durationMs * 0.4
        : result.durationMs;
    return { reliability, runtimeMs, updateReliability: true, updateRuntime: true };
}
export function estimateInfiltrationRunTimeMs(maxClearanceLevel, difficulty, observedMs) {
    if (typeof observedMs === "number" && Number.isFinite(observedMs) && observedMs > 0)
        return observedMs;
    const maxLevel = maxClearanceLevel || 1;
    const adjustedDifficulty = difficulty || 0;
    return 4000 * maxLevel + 2000 * adjustedDifficulty;
}
export function estimateRepInfiltrationEtaMs(infiltration, remainingRep, travelNeeded, estimateRunTime, trainingTimeMs = 0) {
    const marketPlanEta = infiltration?.marketPlan?.etaMs;
    if (!trainingTimeMs && typeof marketPlanEta === "number" && Number.isFinite(marketPlanEta))
        return marketPlanEta;
    const repPerRun = Math.max(1, infiltration?.reward?.tradeRep || 0);
    const runsNeeded = Math.max(1, Math.ceil(remainingRep / repPerRun));
    const travelTimeMs = travelNeeded ? 30000 : 0;
    return trainingTimeMs + travelTimeMs + runsNeeded * estimateRunTime(infiltration);
}
export function getRepInfiltrationTargetStats(infiltration, remainingRep, currentCity, estimateRunTime) {
    const tradeRep = infiltration?.reward?.tradeRep || 0;
    const difficulty = infiltration?.difficulty ?? Number.POSITIVE_INFINITY;
    const runCount = tradeRep > 0 ? Math.ceil(remainingRep / tradeRep) : Number.POSITIVE_INFINITY;
    const overshoot = tradeRep > 0 ? Math.max(0, tradeRep * runCount - remainingRep) : Number.POSITIVE_INFINITY;
    const travelPenalty = infiltration?.location?.city == currentCity ? 0 : 1;
    const etaMs = estimateRepInfiltrationEtaMs(infiltration, remainingRep, travelPenalty > 0, estimateRunTime);
    return { tradeRep, difficulty, runCount, overshoot, travelPenalty, etaMs };
}
export function compareRepInfiltrationTargets(a, b, remainingRep, currentCity, estimateRunTime) {
    const aStats = getRepInfiltrationTargetStats(a, remainingRep, currentCity, estimateRunTime);
    const bStats = getRepInfiltrationTargetStats(b, remainingRep, currentCity, estimateRunTime);
    if (aStats.runCount == 1 && bStats.runCount == 1) {
        return aStats.etaMs - bStats.etaMs ||
            aStats.difficulty - bStats.difficulty ||
            aStats.travelPenalty - bStats.travelPenalty ||
            aStats.overshoot - bStats.overshoot ||
            bStats.tradeRep - aStats.tradeRep;
    }
    return bStats.tradeRep - aStats.tradeRep ||
        aStats.difficulty - bStats.difficulty ||
        aStats.travelPenalty - bStats.travelPenalty ||
        aStats.runCount - bStats.runCount ||
        aStats.overshoot - bStats.overshoot;
}
export function estimateBlendedTrainingInfiltrationEtaMs(currentBestLocation, trainingCandidate, remainingRep, playerCity, estimateRunTime) {
    const currentRunTimeMs = estimateRunTime(currentBestLocation);
    const currentRepPerRun = Math.max(1, currentBestLocation.marketPlan?.nextReward ?? currentBestLocation.reward?.tradeRep ?? 0);
    const runsDuringTraining = Math.max(0, Math.floor(trainingCandidate.trainingTimeMs / currentRunTimeMs));
    const repEarnedDuringTraining = runsDuringTraining * currentRepPerRun;
    const remainingAfterTraining = Math.max(0, remainingRep - repEarnedDuringTraining);
    if (remainingAfterTraining <= 0)
        return trainingCandidate.trainingTimeMs;
    return trainingCandidate.trainingTimeMs + estimateRepInfiltrationEtaMs(trainingCandidate.location, remainingAfterTraining, trainingCandidate.location.location?.city != playerCity, estimateRunTime);
}
export function rankInfiltrationTrainingCandidates(candidates, currentBestEtaMs) {
    return candidates.filter((candidate) => candidate.blendedEtaMs < currentBestEtaMs)
        .sort((a, b) => a.blendedEtaMs - b.blendedEtaMs ||
        b.location.reward.tradeRep - a.location.reward.tradeRep ||
        a.requiredCombatStat - b.requiredCombatStat);
}
export function canHandleRepInfiltrationDifficulty(difficulty, startingSecurityLevel, getRequiredCombatStat, targetDifficultyCap) {
    if ((difficulty ?? Number.POSITIVE_INFINITY) < targetDifficultyCap)
        return true;
    return Number.isFinite(startingSecurityLevel) && getRequiredCombatStat() === 0;
}

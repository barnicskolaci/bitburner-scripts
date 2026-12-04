export function getFactionInviteBudgetMs(node, configuredMinutes, explicitlyPrioritized, maxCombatInviteTrainingEtaMs) {
    if (Number.isFinite(configuredMinutes) && configuredMinutes > 0)
        return configuredMinutes * 60000;
    return node === 10 && !explicitlyPrioritized ? 60 * 60000 : maxCombatInviteTrainingEtaMs;
}
export function estimateInviteCrimeMs(kills, karma, stats, chance) {
    if (!(kills > 0 || karma > 0))
        return 0;
    if (stats == null || !(stats.time > 0) || !Number.isFinite(chance))
        return null;
    if (chance <= 0)
        return Number.POSITIVE_INFINITY;
    const successes = Math.max(kills > 0 ? (stats.kills > 0 ? kills / stats.kills : Number.POSITIVE_INFINITY) : 0, karma > 0 ? (Math.abs(stats.karma) > 0 ? karma / Math.abs(stats.karma) : Number.POSITIVE_INFINITY) : 0);
    return Math.ceil(successes) * stats.time / Math.min(1, chance);
}
export function assessMandatoryInvite({ combatMs, crimeMs, hackBlocked, crimeBlocked, budgetMs }) {
    if (crimeBlocked)
        return { defer: true, reason: "required crime disabled" };
    if (!Number.isFinite(combatMs) || combatMs > budgetMs)
        return { defer: true, reason: "combat training exceeds budget" };
    if (hackBlocked)
        return { defer: true, reason: "hacking requirement currently impractical" };
    if (crimeMs != null && (!Number.isFinite(crimeMs) || combatMs + crimeMs > budgetMs))
        return { defer: true, reason: "estimated focus time exceeds budget" };
    return { defer: false, reason: "within assessed focus budget" };
}
export function shouldDeferOptionalCombatTraining(factionName, requiredFactions, sequentialEtaMs, maxOptionalCombatTrainingEtaMs) {
    if (!requiredFactions.includes(factionName))
        return false;
    return !Number.isFinite(sequentialEtaMs) || sequentialEtaMs > maxOptionalCombatTrainingEtaMs;
}

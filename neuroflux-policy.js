// Source v3.0.1: base reputation 500; level scales reputation by 1.14.
// The installed list contains NFG once, while the queued list contains each new level.
export function inferNeuroFluxLevels(nextRep, repMultiplier, installed, owned) {
    const queued = countQueuedNeuroFlux(installed, owned);
    const ratio = nextRep / (500 * repMultiplier);
    const inferred = Math.log(ratio) / Math.log(1.14);
    const level = Number.isFinite(inferred) && inferred >= -1e-6 &&
        Math.abs(inferred - Math.round(inferred)) < 0.01 ? Math.round(inferred) : null;
    return {installed:level === null ? null : Math.max(0,level-queued),queued};
}

export function countQueuedNeuroFlux(installed, owned) {
    return Math.max(0, owned.filter(a => a === "NeuroFlux Governor").length -
        installed.filter(a => a === "NeuroFlux Governor").length);
}

export function queuedAugmentationPriceMultiplier(sf11Level) {
    return 1.9 * [1, 0.96, 0.94, 0.93][sf11Level ?? 0];
}

// Price already includes all queued augs. Each additional level raises both the
// NeuroFlux level multiplier and the generic queued augmentation multiplier.
export function quoteNeuroFluxLevels({ budget, price, repRequired, supplierRep, queuePriceMultiplier }) {
    let levels = 0, cost = 0;
    if (![budget, price, repRequired, supplierRep, queuePriceMultiplier].every(Number.isFinite) ||
        price <= 0 || repRequired <= 0 || queuePriceMultiplier <= 1) return { levels, cost };
    while (price <= budget - cost && repRequired <= supplierRep) {
        cost += price;
        levels++;
        price *= 1.14 * queuePriceMultiplier;
        repRequired *= 1.14;
    }
    return { levels, cost };
}

export function evaluateNeuroFluxReset({ ageMs, nextEtaMs, queued, levelGain, ...quote }) {
    const recoveryMs = Math.min(30 * 60000, Math.max(5 * 60000, ageMs / 6));
    // Use one observed cycle length (up to six hours) as the fallback horizon.
    // An earlier concrete target shortens the window in which a reset can pay off.
    const horizonMs = Math.min(ageMs, 6 * 3600000, nextEtaMs ?? Infinity);
    const { levels, cost } = quoteNeuroFluxLevels(quote);
    const result = { queued, affordable: levels, cost, recoveryMs, horizonMs, minimumLevels: null, install: false };
    if (ageMs < 30 * 60000 || !(horizonMs > 0) || !Number.isFinite(levelGain) || levelGain <= 1) return result;
    const minimumLevels = Math.ceil(Math.log1p(recoveryMs / horizonMs) / Math.log(levelGain));
    return { ...result, minimumLevels, install: queued + levels >= minimumLevels };
}
export function isNeuroFluxLeftoverPolicy(node) {
    return Number.isInteger(node) && node > 0 && ![3,6,7,8,10].includes(node);
}
export function meetsInstallCount({leftoverOnly, unique, total, uniqueThreshold, totalThreshold}) {
    return unique >= uniqueThreshold || (!leftoverOnly && total >= totalThreshold);
}

// NeuroFlux is a leftover purchase, not a reason to reset ordinary hacking nodes.
// Source v3.0.1: base reputation 500; level scales reputation by 1.14.
// The installed list contains NFG once, while the queued list contains each new level.
export function inferNeuroFluxLevels(nextRep, repMultiplier, installed, owned) {
    const queued = Math.max(0, owned.filter(a=>a==="NeuroFlux Governor").length -
        installed.filter(a=>a==="NeuroFlux Governor").length);
    const ratio = nextRep / (500 * repMultiplier);
    const inferred = Math.log(ratio) / Math.log(1.14);
    const level = Number.isFinite(inferred) && inferred >= -1e-6 &&
        Math.abs(inferred - Math.round(inferred)) < 0.01 ? Math.round(inferred) : null;
    return {installed:level === null ? null : Math.max(0,level-queued),queued};
}
export function isNeuroFluxLeftoverPolicy(node) {
    return Number.isInteger(node) && node > 0 && ![3,6,7,8,10].includes(node);
}
export function meetsInstallCount({leftoverOnly, unique, total, uniqueThreshold, totalThreshold}) {
    return unique >= uniqueThreshold || (!leftoverOnly && total >= totalThreshold);
}

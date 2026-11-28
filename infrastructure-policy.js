// Infrastructure ROI v1. Pure estimate, deliberately conservative; not a measured causal return.
export const infrastructureSnapshotFile = "/Temp/infrastructure-roi.txt";
export const infrastructurePurchaseFile = "/Temp/infrastructure-last-purchase.txt";
export const infrastructureGoalFile = "/Temp/infrastructure-progression-goal.txt";
export function evaluateInfrastructure({kind, snapshot:s, reset, now, lastPurchase, cost, addedRam, cash, reserve, homeRam, networkRam}) {
    const result = {allow:false, reason:null, estimatedExtraIncome:null, paybackMs:null,
        horizonMs:kind === "home" ? 3600000 : 1200000};
    const deny = reason => ({...result, reason});
    if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(addedRam) || addedRam <= 0)
        return deny("invalid-upgrade");
    if (!Number.isFinite(cash) || cash - Math.max(0,reserve || 0) < cost) return deny("reserved-cash");
    // Home capacity needed to run the suite is not a speculative investment.
    if (kind === "home" && homeRam < 8192) return {...result,allow:true,reason:"home-bootstrap"};
    if (!s || s.nodeStart !== reset.lastNodeReset || s.augStart !== reset.lastAugReset ||
        !Number.isFinite(s.ts) || now - s.ts > 150000 || now < s.ts)
        return deny("missing-or-stale-scheduler");
    if (lastPurchase?.augStart === reset.lastAugReset && now - lastPurchase.ts < 120000)
        return deny("observing-previous-upgrade");
    if (s.mode === "xp") return deny("xp-only-no-money-roi");
    if (s.homeRam !== homeRam || (Number.isFinite(networkRam) && networkRam > 1.01 * s.networkRam))
        return deny("capacity-changed");
    if (!(s.networkRam > 0 && s.availableRam >= 0)) return deny("invalid-capacity");
    const utilization = 1 - s.availableRam / s.networkRam;
    if (utilization < 0.85 || !s.pressure || !s.priorPressure) return deny("no-sustained-capacity-pressure");
    if (!(Number.isFinite(s.incomeRate) && s.incomeRate > 0)) return deny("no-observed-hacking-income");
    // Scale at most 25% of the existing network, discount the linear assumption by half.
    // Extra RAM may not translate to income if target saturation or timing is the bottleneck.
    result.estimatedExtraIncome = 0.5 * s.incomeRate * Math.min(addedRam / s.networkRam,0.25);
    result.paybackMs = 1000 * cost / result.estimatedExtraIncome;
    if (cost > (kind === "home" ? 0.15 : 0.10) * Math.max(0,cash - Math.max(0,reserve || 0)))
        return deny("cash-fraction-limit");
    if (result.paybackMs > result.horizonMs) return deny("payback-too-long");
    return {...result,allow:true,reason:"estimated-payback-acceptable"};
}
export function observeInfrastructure(previous,s) {
    const comparable = previous?.augStart === s.augStart && previous?.nodeStart === s.nodeStart &&
        previous?.mode === s.mode && previous?.pid === s.pid &&
        previous?.homeRam === s.homeRam && previous?.networkRam === s.networkRam &&
        s.ts - previous.ts >= 45000 && s.ts - previous.ts <= 150000;
    return {...s, priorPressure:!!(comparable && previous.pressure),
        incomeRate:comparable && Number.isFinite(s.hackingIncome) && Number.isFinite(previous.hackingIncome)
            ? Math.max(0,s.hackingIncome - previous.hackingIncome)*1000/(s.ts-previous.ts) : null};
}
function readJson(ns,file) { try {return JSON.parse(ns.read(file)||"null")} catch {return null} }
export function progressionReserve({existing, install, goal, reset, now}) {
    const batch = install?.lastAugReset === reset.lastAugReset ? Number(install.reservedPurchase) || 0 : 0;
    const victory = goal?.augStart === reset.lastAugReset && goal?.nodeStart === reset.lastNodeReset &&
        Number.isFinite(goal.ts) && now >= goal.ts && now - goal.ts <= 180000 ? Number(goal.cashRequired) || 0 : 0;
    // A cash-only conservative reserve; do not write global reserve.txt (the purchaser must be able to use it).
    return Math.max(0, Number(existing) || 0, batch, victory);
}
export function checkInfrastructure(ns,inputs) {
    const reset = ns.getResetInfo();
    const now = Date.now();
    const reserve = progressionReserve({existing:inputs.reserve,
        install:readJson(ns,"/Temp/faction-manager-install-state.txt"),
        goal:readJson(ns,infrastructureGoalFile),reset,now});
    return {...evaluateInfrastructure({...inputs, reserve, reset, now,
        snapshot:readJson(ns,infrastructureSnapshotFile), lastPurchase:readJson(ns,infrastructurePurchaseFile)}),
        progressionReserve:reserve};
}
export function markInfrastructurePurchase(ns,kind,cost) {
    ns.write(infrastructurePurchaseFile,JSON.stringify({ts:Date.now(),augStart:ns.getResetInfo().lastAugReset,kind,cost}),"w");
}

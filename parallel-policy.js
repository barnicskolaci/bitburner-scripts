export function chooseParallelRepTarget(rows) {
    return rows
        .filter((row) => Number.isFinite(row.currentRep) && Number.isFinite(row.targetRep) && row.targetRep > row.currentRep)
        .sort((a, b) => Number(!!b.victory) - Number(!!a.victory) ||
        (a.targetRep - a.currentRep) - (b.targetRep - b.currentRep) || a.order - b.order)[0] ?? null;
}
export function prioritizeCompanyContinuity(order, active) {
    return active && order.includes(active) ? [active, ...order.filter((company) => company !== active)] : order;
}
export function parallelWorkCompatible(type) {
    return !type || type === "CLASS" || type === "COMPANY";
}

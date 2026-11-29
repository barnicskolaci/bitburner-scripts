// Parallel progression: make decisions only at safe boundaries between infiltrations.
export function chooseParallelRepTarget(rows) {
    return rows.filter(r=>Number.isFinite(r.currentRep)&&Number.isFinite(r.targetRep)&&r.targetRep>r.currentRep)
        .sort((a,b)=>Number(!!b.victory)-Number(!!a.victory)||
            (a.targetRep-a.currentRep)-(b.targetRep-b.currentRep)||a.order-b.order)[0]??null;
}
export function prioritizeCompanyContinuity(order,active) {
    return active&&order.includes(active)?[active,...order.filter(f=>f!==active)]:order;
}
export function parallelWorkCompatible(type) {
    return !type||type==="CLASS"||type==="COMPANY";
}

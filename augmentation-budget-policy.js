export function getAugmentationPurchaseTotalCost(orderedAugmentations, augmentationCountMultiplier) {
    return orderedAugmentations.reduce((total, aug, index) => total + aug.price * augmentationCountMultiplier ** index, 0);
}
export function getAffordablePrefixByPurchaseOrder(sortedAugs, budget, augmentationCountMultiplier) {
    const affordable = [];
    let total = 0;
    for (const aug of sortedAugs) {
        const nextCost = aug.price * augmentationCountMultiplier ** affordable.length;
        if (total + nextCost > budget)
            break;
        affordable.push(aug);
        total += nextCost;
    }
    return affordable;
}
/** Greedy budget trimming can drop a cheap augmentation while expensive ones are still in the order, and never
 * reconsider it once they are gone. Re-add candidates (cheapest resulting total first) while the full order,
 * priced by `totalCost`, still fits the budget and their prerequisites are owned or planned. */
export function refillDroppedWithinBudget(planned, candidates, totalCost, budget, owned = []) {
    const ownedNames = new Set(owned);
    let result = planned.slice();
    for (;;) {
        const names = new Set(result.map(aug => aug.name));
        let best = null;
        for (const aug of candidates) {
            if (names.has(aug.name) || !aug.prereqs.every(prereq => ownedNames.has(prereq) || names.has(prereq)))
                continue;
            const order = [...result, aug];
            const cost = totalCost(order);
            if (cost <= budget && (!best || cost < best.cost))
                best = { order, cost };
        }
        if (!best)
            return result;
        result = best.order;
    }
}

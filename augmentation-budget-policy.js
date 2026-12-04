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

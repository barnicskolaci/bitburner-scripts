function compareNormalPriority(a, b, neuroFluxName) {
    return (a.name === neuroFluxName && b.name === neuroFluxName ? a.price - b.price : 0) ||
        (a.name === neuroFluxName ? 1 : b.name === neuroFluxName ? -1 : 0) ||
        (b.reputation - a.reputation) || (b.price - a.price) ||
        (b.desired !== a.desired ? (a.desired ? -1 : 1) : a.name.localeCompare(b.name));
}
function compareBn8Priority(a, b, neuroFluxName) {
    return (a.name === neuroFluxName && b.name === neuroFluxName ? a.price - b.price : 0) ||
        (a.price - b.price) || (a.reputation - b.reputation) ||
        (b.desired !== a.desired ? (a.desired ? -1 : 1) : a.name.localeCompare(b.name));
}
export function sortAugmentationsInPurchaseOrder(augmentations, bitNode, neuroFluxName, ownedAugmentationNames) {
    const remaining = augmentations.slice().sort((a, b) => bitNode === 8 ? compareBn8Priority(a, b, neuroFluxName) : compareNormalPriority(a, b, neuroFluxName));
    const sorted = [];
    const ownedOrSorted = new Set(ownedAugmentationNames);
    let unresolved = [];
    while (remaining.length > 0) {
        const nextIndex = remaining.findIndex((aug) => aug.prereqs.every((prereq) => ownedOrSorted.has(prereq)));
        if (nextIndex === -1) {
            unresolved = remaining.slice();
            sorted.push(...remaining);
            break;
        }
        const nextAug = remaining[nextIndex];
        if (nextAug === undefined)
            break;
        remaining.splice(nextIndex, 1);
        sorted.push(nextAug);
        ownedOrSorted.add(nextAug.name);
    }
    augmentations.splice(0, augmentations.length, ...sorted);
    return { augmentations, unresolved };
}

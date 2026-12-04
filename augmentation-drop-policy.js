export function shouldDemoteRedPillBudgetPriority(input) {
    if (input.bitNode !== 3 || input.redPillInstalled || !input.daedalusJoined || !input.redPill ||
        !input.plannedAugmentations.some((aug) => aug.name === input.redPillName))
        return false;
    const redPill = input.redPill;
    return input.plannedAugmentations.some((aug) => input.isDaedalusBatchTarget(aug) && aug.name !== input.redPillName &&
        (aug.reputation > redPill.reputation || aug.price > redPill.price));
}
export function getAugmentationBudgetDropCandidate(augmentations, protectedPriorityNames, neuroFluxName) {
    const neuroFlux = augmentations.filter((aug) => aug.name === neuroFluxName)
        .slice().sort((a, b) => b.price - a.price)[0];
    if (neuroFlux)
        return neuroFlux;
    const unprotected = augmentations.filter((aug) => !protectedPriorityNames.includes(aug.name));
    const plannedPrereqs = new Set(augmentations.flatMap((aug) => aug.prereqs || []));
    const unprotectedLeafAugs = unprotected.filter((aug) => !plannedPrereqs.has(aug.name));
    const dropCandidates = unprotectedLeafAugs.length > 0 ? unprotectedLeafAugs : unprotected;
    if (dropCandidates.length > 0) {
        return dropCandidates.slice().sort((a, b) => (a.reputation - b.reputation) || (a.price - b.price) || b.name.localeCompare(a.name))[0] ?? null;
    }
    const prioritizedInOrder = protectedPriorityNames.filter((name) => augmentations.some((aug) => aug.name === name));
    const lastPriority = prioritizedInOrder[prioritizedInOrder.length - 1];
    return lastPriority === undefined ? null : augmentations.find((aug) => aug.name === lastPriority) ?? null;
}

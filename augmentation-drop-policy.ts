export interface BudgetDropAugmentation {
  name: string;
  price: number;
  reputation: number;
  prereqs?: readonly string[] | null;
}

export function getAugmentationBudgetDropCandidate<T extends BudgetDropAugmentation>(
  augmentations: readonly T[],
  protectedPriorityNames: readonly string[],
  neuroFluxName: string,
): T | null {
  const neuroFlux = augmentations.filter((aug) => aug.name === neuroFluxName)
    .slice().sort((a, b) => b.price - a.price)[0];
  if (neuroFlux) return neuroFlux;

  const unprotected = augmentations.filter((aug) => !protectedPriorityNames.includes(aug.name));
  const plannedPrereqs = new Set(augmentations.flatMap((aug) => aug.prereqs || []));
  const unprotectedLeafAugs = unprotected.filter((aug) => !plannedPrereqs.has(aug.name));
  const dropCandidates = unprotectedLeafAugs.length > 0 ? unprotectedLeafAugs : unprotected;
  if (dropCandidates.length > 0) {
    return dropCandidates.slice().sort((a, b) =>
      (a.reputation - b.reputation) || (a.price - b.price) || b.name.localeCompare(a.name))[0] ?? null;
  }

  const prioritizedInOrder = protectedPriorityNames.filter((name) => augmentations.some((aug) => aug.name === name));
  const lastPriority = prioritizedInOrder[prioritizedInOrder.length - 1];
  return lastPriority === undefined ? null : augmentations.find((aug) => aug.name === lastPriority) ?? null;
}

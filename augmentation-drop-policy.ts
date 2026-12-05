export interface BudgetDropAugmentation {
  name: string;
  price: number;
  reputation: number;
  prereqs?: readonly string[] | null;
}

export interface RedPillBudgetPriorityInput<T extends BudgetDropAugmentation> {
  bitNode: number;
  redPillInstalled: boolean;
  daedalusJoined: boolean;
  redPillName: string;
  redPill: Pick<BudgetDropAugmentation, "price" | "reputation"> | null | undefined;
  plannedAugmentations: readonly T[];
  isDaedalusBatchTarget: (augmentation: T) => boolean;
}

export function shouldDemoteRedPillBudgetPriority<T extends BudgetDropAugmentation>(
  input: RedPillBudgetPriorityInput<T>,
): boolean {
  if (input.bitNode !== 3 || input.redPillInstalled || !input.daedalusJoined || !input.redPill ||
      !input.plannedAugmentations.some((aug) => aug.name === input.redPillName)) return false;
  const redPill = input.redPill;
  return input.plannedAugmentations.some((aug) => input.isDaedalusBatchTarget(aug) && aug.name !== input.redPillName &&
    (aug.reputation > redPill.reputation || aug.price > redPill.price));
}

export function getAugmentationBudgetDropCandidate<T extends BudgetDropAugmentation>(
  augmentations: readonly T[],
  protectedPriorityNames: readonly string[],
  neuroFluxName: string,
  /** Optional value score; lower values are dropped first (ties fall back to reputation/price/name). */
  dropScore: ((augmentation: T) => number) | null = null,
): T | null {
  const neuroFlux = augmentations.filter((aug) => aug.name === neuroFluxName)
    .slice().sort((a, b) => b.price - a.price)[0];
  if (neuroFlux) return neuroFlux;

  const unprotected = augmentations.filter((aug) => !protectedPriorityNames.includes(aug.name));
  const plannedPrereqs = new Set(augmentations.flatMap((aug) => aug.prereqs || []));
  const unprotectedLeafAugs = unprotected.filter((aug) => !plannedPrereqs.has(aug.name));
  const dropCandidates = unprotectedLeafAugs.length > 0 ? unprotectedLeafAugs : unprotected;
  if (dropCandidates.length > 0) {
    return dropCandidates.slice().sort((a, b) => (dropScore ? dropScore(a) - dropScore(b) : 0) ||
      (a.reputation - b.reputation) || (a.price - b.price) || b.name.localeCompare(a.name))[0] ?? null;
  }

  const prioritizedInOrder = protectedPriorityNames.filter((name) => augmentations.some((aug) => aug.name === name));
  const lastPriority = prioritizedInOrder[prioritizedInOrder.length - 1];
  return lastPriority === undefined ? null : augmentations.find((aug) => aug.name === lastPriority) ?? null;
}

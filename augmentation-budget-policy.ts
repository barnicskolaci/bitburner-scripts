export interface PricedAugmentation {
  price: number;
}

export function getAugmentationPurchaseTotalCost<T extends PricedAugmentation>(
  orderedAugmentations: readonly T[],
  augmentationCountMultiplier: number,
): number {
  return orderedAugmentations.reduce(
    (total, aug, index) => total + aug.price * augmentationCountMultiplier ** index,
    0,
  );
}

export function getAffordablePrefixByPurchaseOrder<T extends PricedAugmentation>(
  sortedAugs: readonly T[],
  budget: number,
  augmentationCountMultiplier: number,
): T[] {
  const affordable: T[] = [];
  let total = 0;
  for (const aug of sortedAugs) {
    const nextCost = aug.price * augmentationCountMultiplier ** affordable.length;
    if (total + nextCost > budget) break;
    affordable.push(aug);
    total += nextCost;
  }
  return affordable;
}

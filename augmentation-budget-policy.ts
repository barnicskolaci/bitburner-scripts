export interface PricedAugmentation {
  price: number;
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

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

export interface RefillAugmentation {
  name: string;
  prereqs: readonly string[];
}

/** Greedy budget trimming can drop a cheap augmentation while expensive ones are still in the order, and never
 * reconsider it once they are gone. Re-add candidates (cheapest resulting total first) while the full order,
 * priced by `totalCost`, still fits the budget and their prerequisites are owned or planned. */
export function refillDroppedWithinBudget<T extends RefillAugmentation>(
  planned: readonly T[],
  candidates: readonly T[],
  totalCost: (order: T[]) => number,
  budget: number,
  owned: Iterable<string> = [],
): T[] {
  const ownedNames = new Set(owned);
  let result = planned.slice();
  for (;;) {
    const names = new Set(result.map(aug => aug.name));
    let best: { order: T[]; cost: number } | null = null;
    for (const aug of candidates) {
      if (names.has(aug.name) || !aug.prereqs.every(prereq => ownedNames.has(prereq) || names.has(prereq))) continue;
      const order = [...result, aug];
      const cost = totalCost(order);
      if (cost <= budget && (!best || cost < best.cost)) best = { order, cost };
    }
    if (!best) return result;
    result = best.order;
  }
}

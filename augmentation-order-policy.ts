export interface PurchaseOrderAugmentation {
  name: string;
  price: number;
  reputation: number;
  desired: boolean;
  prereqs: readonly string[];
}

export interface PurchaseOrderSortResult<T extends PurchaseOrderAugmentation> {
  augmentations: T[];
  unresolved: T[];
}

function compareNormalPriority<T extends PurchaseOrderAugmentation>(a: T, b: T, neuroFluxName: string): number {
  return (a.name === neuroFluxName && b.name === neuroFluxName ? a.price - b.price : 0) ||
    (a.name === neuroFluxName ? 1 : b.name === neuroFluxName ? -1 : 0) ||
    (b.reputation - a.reputation) || (b.price - a.price) ||
    (b.desired !== a.desired ? (a.desired ? -1 : 1) : a.name.localeCompare(b.name));
}

function compareBn8Priority<T extends PurchaseOrderAugmentation>(a: T, b: T, neuroFluxName: string): number {
  return (a.name === neuroFluxName && b.name === neuroFluxName ? a.price - b.price : 0) ||
    (a.price - b.price) || (a.reputation - b.reputation) ||
    (b.desired !== a.desired ? (a.desired ? -1 : 1) : a.name.localeCompare(b.name));
}

export function sortAugmentationsInPurchaseOrder<T extends PurchaseOrderAugmentation>(
  augmentations: T[],
  bitNode: number,
  neuroFluxName: string,
  ownedAugmentationNames: readonly string[],
): PurchaseOrderSortResult<T> {
  const remaining = augmentations.slice().sort((a, b) =>
    bitNode === 8 ? compareBn8Priority(a, b, neuroFluxName) : compareNormalPriority(a, b, neuroFluxName));
  const sorted: T[] = [];
  const ownedOrSorted = new Set(ownedAugmentationNames);
  let unresolved: T[] = [];

  while (remaining.length > 0) {
    const nextIndex = remaining.findIndex((aug) => aug.prereqs.every((prereq) => ownedOrSorted.has(prereq)));
    if (nextIndex === -1) {
      unresolved = remaining.slice();
      sorted.push(...remaining);
      break;
    }
    const nextAug = remaining[nextIndex];
    if (nextAug === undefined) break;
    remaining.splice(nextIndex, 1);
    sorted.push(nextAug);
    ownedOrSorted.add(nextAug.name);
  }

  augmentations.splice(0, augmentations.length, ...sorted);
  return { augmentations, unresolved };
}

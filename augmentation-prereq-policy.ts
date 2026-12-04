export interface PrerequisiteAugmentation {
  name: string;
  prereqs?: readonly string[] | null;
}

export interface PurchaseOrderPrereqIssue<T extends PrerequisiteAugmentation> {
  aug: T;
  missingPrereqs: string[];
}

export function findPurchaseOrderPrereqIssues<T extends PrerequisiteAugmentation>(
  augmentations: readonly T[],
  ownedNames: readonly string[],
  neuroFluxName: string,
): PurchaseOrderPrereqIssue<T>[] {
  const ownedOrEarlier = new Set(ownedNames.filter((name) => name !== neuroFluxName));
  const issues: PurchaseOrderPrereqIssue<T>[] = [];
  for (const aug of augmentations) {
    const missingPrereqs = (aug.prereqs || []).filter((prereq) => !ownedOrEarlier.has(prereq));
    if (missingPrereqs.length > 0) issues.push({ aug, missingPrereqs });
    ownedOrEarlier.add(aug.name);
  }
  return issues;
}

export function formatPurchaseOrderPrereqIssues<T extends PrerequisiteAugmentation>(
  issues: readonly PurchaseOrderPrereqIssue<T>[],
  limit = 5,
): string {
  return issues.slice(0, limit)
    .map((issue) => `"${issue.aug.name}" missing ${issue.missingPrereqs.map((prereq) => `"${prereq}"`).join(", ")}`)
    .join("; ") + (issues.length > limit ? `; ... ${issues.length - limit} more` : "");
}

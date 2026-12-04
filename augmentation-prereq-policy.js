export function findPurchaseOrderPrereqIssues(augmentations, ownedNames, neuroFluxName) {
    const ownedOrEarlier = new Set(ownedNames.filter((name) => name !== neuroFluxName));
    const issues = [];
    for (const aug of augmentations) {
        const missingPrereqs = (aug.prereqs || []).filter((prereq) => !ownedOrEarlier.has(prereq));
        if (missingPrereqs.length > 0)
            issues.push({ aug, missingPrereqs });
        ownedOrEarlier.add(aug.name);
    }
    return issues;
}
export function formatPurchaseOrderPrereqIssues(issues, limit = 5) {
    return issues.slice(0, limit)
        .map((issue) => `"${issue.aug.name}" missing ${issue.missingPrereqs.map((prereq) => `"${prereq}"`).join(", ")}`)
        .join("; ") + (issues.length > limit ? `; ... ${issues.length - limit} more` : "");
}

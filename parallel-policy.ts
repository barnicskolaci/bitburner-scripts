// Parallel progression: make decisions only at safe boundaries between infiltrations.
export interface ParallelRepTarget {
  currentRep: number;
  targetRep: number;
  victory?: boolean;
  order: number;
}

export function chooseParallelRepTarget<T extends ParallelRepTarget>(rows: readonly T[]): T | null {
  return rows
    .filter((row) => Number.isFinite(row.currentRep) && Number.isFinite(row.targetRep) && row.targetRep > row.currentRep)
    .sort((a, b) => Number(!!b.victory) - Number(!!a.victory) ||
      (a.targetRep - a.currentRep) - (b.targetRep - b.currentRep) || a.order - b.order)[0] ?? null;
}

export function prioritizeCompanyContinuity(
  order: readonly string[],
  active: string | null | undefined,
): readonly string[] {
  return active && order.includes(active) ? [active, ...order.filter((company) => company !== active)] : order;
}

export function parallelWorkCompatible(type: string | null | undefined): boolean {
  return !type || type === "CLASS" || type === "COMPANY";
}

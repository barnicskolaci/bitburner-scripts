// Source v3.0.1: base reputation 500; level scales reputation by 1.14.
// The installed list contains NFG once, while the queued list contains each new level.
export interface InferredNeuroFluxLevels {
  installed: number | null;
  queued: number;
}

export function inferNeuroFluxLevels(
  nextRep: number,
  repMultiplier: number,
  installed: readonly string[],
  owned: readonly string[],
): InferredNeuroFluxLevels {
  const queued = countQueuedNeuroFlux(installed, owned);
  const ratio = nextRep / (500 * repMultiplier);
  const inferred = Math.log(ratio) / Math.log(1.14);
  const level = Number.isFinite(inferred) && inferred >= -1e-6 &&
    Math.abs(inferred - Math.round(inferred)) < 0.01 ? Math.round(inferred) : null;
  return { installed: level === null ? null : Math.max(0, level - queued), queued };
}

export function countQueuedNeuroFlux(installed: readonly string[], owned: readonly string[]): number {
  return Math.max(0, owned.filter((augmentation) => augmentation === "NeuroFlux Governor").length -
    installed.filter((augmentation) => augmentation === "NeuroFlux Governor").length);
}

export function queuedAugmentationPriceMultiplier(sf11Level: number | null | undefined): number {
  const multipliers: readonly number[] = [1, 0.96, 0.94, 0.93];
  return 1.9 * (multipliers[sf11Level ?? 0] ?? Number.NaN);
}

export interface QuoteNeuroFluxLevelsInput {
  budget: number;
  price: number;
  repRequired: number;
  supplierRep: number;
  queuePriceMultiplier: number;
}

export interface NeuroFluxQuote {
  levels: number;
  cost: number;
}

export function quoteNeuroFluxLevels({
  budget,
  price,
  repRequired,
  supplierRep,
  queuePriceMultiplier,
}: QuoteNeuroFluxLevelsInput): NeuroFluxQuote {
  let levels = 0;
  let cost = 0;
  if (![budget, price, repRequired, supplierRep, queuePriceMultiplier].every(Number.isFinite) ||
    price <= 0 || repRequired <= 0 || queuePriceMultiplier <= 1) return { levels, cost };
  while (price <= budget - cost && repRequired <= supplierRep) {
    cost += price;
    levels++;
    price *= 1.14 * queuePriceMultiplier;
    repRequired *= 1.14;
  }
  return { levels, cost };
}

export interface EvaluateNeuroFluxResetInput extends QuoteNeuroFluxLevelsInput {
  ageMs: number;
  nextEtaMs?: number | null;
  queued: number;
  levelGain: number;
}

export interface NeuroFluxResetResult {
  queued: number;
  affordable: number;
  cost: number;
  recoveryMs: number;
  horizonMs: number;
  minimumLevels: number | null;
  install: boolean;
}

export function evaluateNeuroFluxReset({
  ageMs,
  nextEtaMs,
  queued,
  levelGain,
  ...quote
}: EvaluateNeuroFluxResetInput): NeuroFluxResetResult {
  const recoveryMs = Math.min(30 * 60000, Math.max(5 * 60000, ageMs / 6));
  // Use one observed cycle length (up to six hours) as the fallback horizon.
  // An earlier concrete target shortens the window in which a reset can pay off.
  const horizonMs = Math.min(ageMs, 6 * 3600000, nextEtaMs ?? Infinity);
  const { levels, cost } = quoteNeuroFluxLevels(quote);
  const result: NeuroFluxResetResult = {
    queued,
    affordable: levels,
    cost,
    recoveryMs,
    horizonMs,
    minimumLevels: null,
    install: false,
  };
  if (ageMs < 30 * 60000 || !(horizonMs > 0) || !Number.isFinite(levelGain) || levelGain <= 1) return result;
  const minimumLevels = Math.ceil(Math.log1p(recoveryMs / horizonMs) / Math.log(levelGain));
  return { ...result, minimumLevels, install: queued + levels >= minimumLevels };
}

export function isNeuroFluxLeftoverPolicy(node: number): boolean {
  return Number.isInteger(node) && node > 0 && ![3, 6, 7, 8, 10].includes(node);
}

export interface MeetsInstallCountInput {
  leftoverOnly: boolean;
  unique: number;
  total: number;
  uniqueThreshold: number;
  totalThreshold: number;
}

export function meetsInstallCount({ leftoverOnly, unique, total, uniqueThreshold, totalThreshold }: MeetsInstallCountInput): boolean {
  return unique >= uniqueThreshold || (!leftoverOnly && total >= totalThreshold);
}

export const soaNames: readonly string[] = [
  "SoA - Beauty of Aphrodite",
  "SoA - Might of Ares",
  "SoA - Wisdom of Athena",
  "SoA - Trickery of Hermes",
  "SoA - Chaos of Dionysus",
  "SoA - Flood of Poseidon",
  "SoA - Hunt of Artemis",
  "SoA - Knowledge of Apollo",
];

export interface SurplusSoaBudgetInput {
  cash: number;
  pillPrice: number;
  donationReserve: number;
  externalReserve: number;
  spent?: number;
  initialBudget?: number;
}

export function surplusSoaBudget({
  cash,
  pillPrice,
  donationReserve,
  externalReserve,
  spent = 0,
  initialBudget = Infinity,
}: SurplusSoaBudgetInput): number {
  if (![cash, pillPrice, donationReserve, externalReserve, spent].every((value) => Number.isFinite(value) && value >= 0)) return 0;
  return Math.max(0, Math.min(cash - Math.max(externalReserve, 100e9 + pillPrice + donationReserve), initialBudget - spent));
}

export interface SoaOffer {
  name: string;
  price: number;
  rep: number;
  requiredRep: number;
  prereqs: readonly string[];
}

export interface ChooseSoaOfferInput<T extends SoaOffer> {
  offers: readonly T[];
  owned: readonly string[];
  budget: number;
}

export function chooseSoaOffer<T extends SoaOffer>({ offers, owned, budget }: ChooseSoaOfferInput<T>): T | null {
  if (!Number.isFinite(budget) || budget < 0) return null;
  return offers
    .filter((offer) => soaNames.includes(offer.name) && !owned.includes(offer.name) &&
      Number.isFinite(offer.price) && offer.price >= 0 && offer.price <= budget &&
      Number.isFinite(offer.rep) && Number.isFinite(offer.requiredRep) && offer.rep >= offer.requiredRep &&
      offer.prereqs.every((prerequisite) => owned.includes(prerequisite)))
    .sort((a, b) => a.price - b.price || soaNames.indexOf(a.name) - soaNames.indexOf(b.name))[0] || null;
}

type WireColor = "red" | "yellow" | "blue" | "white";

export function wireCutsFromLabels(
  instructions: readonly unknown[],
  headers: readonly unknown[],
  cells: readonly unknown[],
): number[] | null {
  const n = headers.length;
  if (n < 1 || n > 9 || headers.some((header, index) => String(header).trim() !== String(index + 1)) || cells.length !== 11 * n) {
    return null;
  }
  const colors: readonly WireColor[] = ["red", "yellow", "blue", "white"];
  const wireColors = Array.from({ length: n }, (_, column): WireColor[] | null => {
    let label = "";
    for (let row = 0; row < 11; row++) {
      const match = String(cells[row * n + column]).trim().match(/^\|([A-Z])\|$/i);
      const letter = match?.[1];
      if (letter === undefined) return null;
      label += letter.toLowerCase();
    }
    const matches = colors.filter((color) => label.includes(color));
    return matches.length > 0 ? matches : null;
  });
  if (wireColors.some((wire) => wire === null)) return null;

  const result = new Set<number>();
  for (const instruction of instructions) {
    const normalized = String(instruction).trim().toLowerCase();
    const numberInstruction = normalized.match(/^cut wire number\s+(\d+)\.?$/);
    const colorInstruction = normalized.match(/^cut all wires colored\s+(red|yellow|blue|white)\.?$/);
    if (numberInstruction) {
      const capturedNumber = numberInstruction[1];
      if (capturedNumber === undefined) return null;
      const value = Number(capturedNumber);
      if (value < 1 || value > n) return null;
      result.add(value);
    } else if (colorInstruction) {
      const capturedColor = colorInstruction[1];
      if (capturedColor === undefined) return null;
      const wireColor = colors.find((color) => color === capturedColor);
      if (wireColor === undefined) return null;
      wireColors.forEach((wire, index) => {
        if (wire?.includes(wireColor)) result.add(index + 1);
      });
    } else if (normalized.startsWith("cut ")) {
      return null;
    }
  }
  return result.size > 0 ? [...result] : null;
}

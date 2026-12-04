export interface DonationFaction {
  name: string;
  joined?: boolean;
  favor?: number;
}

export interface DonationAugmentation {
  name: string;
  desired?: boolean;
}

export interface FactionDonationCost {
  factionName: string;
  amount: number;
}

export interface FactionDonationCostSummary {
  costByFaction: Record<string, number>;
  totalCost: number;
}

export function aggregateMaxFactionDonationCosts(
  donations: readonly FactionDonationCost[],
): FactionDonationCostSummary {
  const costByFaction: Record<string, number> = {};
  for (const donation of donations) {
    if (donation.amount > 0) {
      costByFaction[donation.factionName] = Math.max(costByFaction[donation.factionName] || 0, donation.amount);
    }
  }
  const totalCost = Object.values(costByFaction).reduce((total, cost) => total + cost, 0);
  return { costByFaction, totalCost };
}

export interface AugmentationDonationGateInput<T extends DonationAugmentation> {
  bitNode: number;
  augmentation: T | null | undefined;
  neuroFluxName: string;
  redPillName: string;
  ownedAugmentations: readonly string[];
  deferRedPill: () => boolean;
}

export function getFactionDonationFavorThreshold(favorMultiplier: number): number {
  return Math.floor(150 * favorMultiplier);
}

export function canDonateToFaction<T extends DonationFaction>(
  faction: T | null | undefined,
  favorThreshold: number,
  excludedFactionNames: readonly string[],
): boolean | undefined {
  return faction?.joined && faction.favor !== undefined && faction.favor >= favorThreshold &&
    !excludedFactionNames.includes(faction.name);
}

export function getReputationDonationCost(
  reputation: number,
  playerFactionReputationMultiplier: number,
  bitNodeFactionWorkReputationMultiplier: number,
): number {
  return Math.ceil(1e6 * reputation / playerFactionReputationMultiplier / bitNodeFactionWorkReputationMultiplier);
}

export function getRequiredReputationDonation(
  reputationNeeded: number,
  currentFactionReputation: number,
  playerFactionReputationMultiplier: number,
  bitNodeFactionWorkReputationMultiplier: number,
): number {
  return getReputationDonationCost(
    Math.max(0, reputationNeeded - currentFactionReputation),
    playerFactionReputationMultiplier,
    bitNodeFactionWorkReputationMultiplier,
  );
}

export function shouldAllowAugmentationDonation<T extends DonationAugmentation>(
  input: AugmentationDonationGateInput<T>,
): boolean {
  const aug = input.augmentation;
  if (![3, 8, 10].includes(input.bitNode) && aug?.desired && aug.name !== input.neuroFluxName &&
      aug.name !== input.redPillName && !input.ownedAugmentations.includes(aug.name)) return true;
  return aug?.name === input.redPillName && !input.ownedAugmentations.includes(input.redPillName) && !input.deferRedPill();
}

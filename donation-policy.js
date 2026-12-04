export function getFactionDonationFavorThreshold(favorMultiplier) {
    return Math.floor(150 * favorMultiplier);
}
export function canDonateToFaction(faction, favorThreshold, excludedFactionNames) {
    return faction?.joined && faction.favor !== undefined && faction.favor >= favorThreshold &&
        !excludedFactionNames.includes(faction.name);
}
export function getReputationDonationCost(reputation, playerFactionReputationMultiplier, bitNodeFactionWorkReputationMultiplier) {
    return Math.ceil(1e6 * reputation / playerFactionReputationMultiplier / bitNodeFactionWorkReputationMultiplier);
}
export function getRequiredReputationDonation(reputationNeeded, currentFactionReputation, playerFactionReputationMultiplier, bitNodeFactionWorkReputationMultiplier) {
    return getReputationDonationCost(Math.max(0, reputationNeeded - currentFactionReputation), playerFactionReputationMultiplier, bitNodeFactionWorkReputationMultiplier);
}
export function shouldAllowAugmentationDonation(input) {
    const aug = input.augmentation;
    if (![3, 8, 10].includes(input.bitNode) && aug?.desired && aug.name !== input.neuroFluxName &&
        aug.name !== input.redPillName && !input.ownedAugmentations.includes(aug.name))
        return true;
    return aug?.name === input.redPillName && !input.ownedAugmentations.includes(input.redPillName) && !input.deferRedPill();
}

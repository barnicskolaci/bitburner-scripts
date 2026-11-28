// Shared policy for the ordinary hacking victory path. Preserve specialised
// BN3 economy, BN6/7 Bladeburner, BN8 stock, BN10 sleeve policies.
export function usesDaedalusVictoryPriority(node) {
    return Number.isInteger(node) && node > 0 && ![3, 6, 7, 8, 10].includes(node);
}

export function shouldPrioritizeDaedalus(node, factions, redPillOwned) {
    return usesDaedalusVictoryPriority(node) && !redPillOwned && factions.includes("Daedalus");
}

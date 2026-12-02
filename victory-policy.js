// Shared policy for the ordinary hacking victory path. Preserve specialised
// BN3 corporation runs alongside ordinary hacking victory; preserve BN6/7,
// BN8 stock, and BN10 sleeve specializations.
export function usesDaedalusVictoryPriority(node) {
    return Number.isInteger(node) && node > 0 && ![6, 7, 8, 10].includes(node);
}

// BN10 shares the pre-Pill goal but retains its separate post-victory sleeve economy.
export function usesRedPillPriority(node) {
    return node===10||usesDaedalusVictoryPriority(node);
}
export function shouldPrioritizeDaedalus(node, factions, redPillOwned) {
    return usesRedPillPriority(node) && !redPillOwned && factions.includes("Daedalus");
}

// Never start another graft in the pre-Pill Daedalus phase, nor spend BN10's
// post-Pill cash on grafts instead of sleeve infrastructure.
export function graftVictoryBlocked(node,factions,pillOwned){
    return shouldPrioritizeDaedalus(node,factions,pillOwned)||(node===10&&pillOwned);
}

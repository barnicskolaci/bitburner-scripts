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

// Smallest home RAM tier that can support the required home-side scripts and
// helper reserve. This is a capacity floor, never a reason to suspend progression.
export function progressionHomeRamFloor(scriptRam, reserve=0){
    const required=scriptRam.reduce((n,v)=>n+(Number.isFinite(v)&&v>0?v:0),0)+
        (Number.isFinite(reserve)&&reserve>0?reserve:0);
    return Math.max(32,2**Math.ceil(Math.log2(Math.max(1,required))));
}

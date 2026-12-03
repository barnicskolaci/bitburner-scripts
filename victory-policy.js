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

// Once BN3's count gate is met, ordinary resets must accelerate hacking victory.
export function bn3VictoryPreparation(node, installed, required=30){
    return node===3&&Number.isFinite(required)&&required>0&&installed>=required;
}
export function bn3ProgressionGain(stats){
    const weights={hacking:.30,hacking_exp:.35,hacking_speed:.15,hacking_money:.06,hacking_grow:.04,hacking_chance:.02,faction_rep:.18};
    let log=0;
    for(const [key,weight] of Object.entries(weights)){
        const value=Number(stats?.[key]??1);
        if(Number.isFinite(value)&&value>0)log+=weight*Math.log(value);
    }
    return Math.exp(log);
}
export function bn3ResetValue({gain,ageMs,wealth,cost,hacking,queued}){
    if(hacking>=2500||wealth>=85e9&&hacking>=2000)return {allow:false,reason:"protect Daedalus cash and hacking gate"};
    if(queued>0&&ageMs>=3600000&&cost===0)return {allow:true,reason:"already purchased batch; avoid stranding queued augs"};
    if(ageMs<1800000||gain<1.04)return {allow:false,reason:"insufficient progression gain or cycle age"};
    const recoveryMs=Math.min(1200000,Math.max(300000,ageMs/8));
    const breakEvenMs=recoveryMs/(gain-1);
    const cashLimit=Math.min(wealth*.25,Math.max(0,wealth-5e9));
    return {allow:cost<=cashLimit&&breakEvenMs<=5400000,reason:cost>cashLimit?"protect cash accumulation":"weighted gain / recovery break-even",gain,breakEvenMs,cashLimit};
}
export function bn3EarlyIpo({round,profit,funds,reserve,offerFunds,ownership,stableMs,backlog}){
    const dividendPerSec=profit*.1*ownership; // pre-tax estimate; actual payout is lower with tribute.
    const ready=round>=3&&round<=4&&stableMs>=300000&&!backlog&&profit>0&&funds>=reserve+10e9&&
        funds>=reserve+Math.max(0,offerFunds)&&dividendPerSec>=25e6&&offerFunds<=profit*1800;
    return {ready,dividendPerSec,reason:ready?"profitable, funded, remaining offer small relative to earnings":"retain private growth capital"};
}

export function bn3AugmentationBudget(wealth){
    return Math.max(0,Math.min(wealth*.25,wealth-5e9));
}
export function bn3GangBudget(sources,cash){
    if(!sources||typeof sources!=="object"||!Number.isFinite(cash))return 0;
    const income=Object.values(sources).reduce((sum,n)=>sum+(Number.isFinite(n)&&n>0?n:0),0);
    const spent=Math.max(0,-(Number(sources.gang_expenses)||0));
    return Math.max(0,Math.min(cash*.05,Math.max(income*.02,cash*.01)-spent));
}

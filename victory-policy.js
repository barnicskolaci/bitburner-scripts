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
// The hacking runner is the core income/XP engine. When it is not running and
// cannot fit beside what home already holds plus the helper reserve, that is a
// measured orchestration shortfall: ask for the next home RAM tier.
export function hackRunnerHomeRamFloor({running, homeMaxRam, homeUsedRam, hackRam, reserve=0}){
    if(running||![homeMaxRam,homeUsedRam,hackRam].every(Number.isFinite)||hackRam<=0||homeMaxRam<=0)return 0;
    const keep=Number.isFinite(reserve)&&reserve>0?reserve:0;
    if(homeMaxRam-homeUsedRam-hackRam>=keep)return 0;
    return progressionHomeRamFloor([homeUsedRam,hackRam],keep);
}

// hack.js fills home up to the helper burst reserve with XP workers, and
// work-for-factions.js may not use that reserve, so a late (re)launch can stall
// for a long time. When home is large, keep a constant slot for it beside the reserve.
// Constant while enabled, so hack.js args (restartOnArgsChange) do not flip.
export function workForFactionsHomeSlot({enabled, homeMaxRam, reserve=0, wffRam, hackRam}){
    if(!enabled||![homeMaxRam,wffRam,hackRam].every(Number.isFinite)||wffRam<=0||homeMaxRam<=0)return 0;
    const keep=Number.isFinite(reserve)&&reserve>0?reserve:0;
    return homeMaxRam>=2*(keep+wffRam+Math.max(0,hackRam))?wffRam:0;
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
export function bn3RequiredXp(level,mult){
    return Number.isFinite(mult)&&mult>0?Math.max(0,Math.exp((level/mult+200)/32)-534.6):Infinity;
}
// Compare both routes from the actual XP curve, not a generic weighted ROI.
// Cash does not survive installation; casino bootstrap and subsequent income
// are separate from current liquid wealth. Rates are projections, not guarantees.
export function bn3ResetValue({ageMs,wealth,cost,hacking,queued,xp,mult,xpRate,levelGain=1,expGain=1,
    moneyRate,skillReady=false,joined=false,target=2500}){
    const cashLimit=bn3AugmentationBudget(wealth);
    const result={allow:false,cashLimit,levelGain,expGain,xpRate,moneyRate};
    if(joined||skillReady||hacking>=target)return {...result,reason:"protect Daedalus invitation / Red Pill"};
    if(!(levelGain>1||expGain>1))return {...result,reason:"no hacking level or XP gain"};
    if(ageMs<900000)return {...result,reason:"allow measured post-reset recovery"};
    if(cost>cashLimit)return {...result,reason:"batch exceeds spending ceiling"};
    if(![xp,mult,xpRate].every(Number.isFinite)||mult<=0||xpRate<=0)return {...result,reason:"waiting for fresh measured hacking XP"};
    const currentXp=bn3RequiredXp(target,mult),nextXp=bn3RequiredXp(target,mult*levelGain);
    // Assume only half the measured late-cycle rate is recoverable on average,
    // until we obtain real post-install recovery measurements.
    const afterRate=xpRate*.5*expGain;
    const currentSkillMs=1000*Math.max(0,currentXp-xp)/xpRate;
    const nextSkillMs=1200000+1000*nextXp/afterRate;
    const rate=Number.isFinite(moneyRate)&&moneyRate>0?moneyRate:0;
    const nowCashMs=wealth>=100e9?0:rate?1000*(100e9-wealth)/rate:Infinity;
    const afterCashMs=rate?1200000+1000*90e9/rate:Infinity;
    const currentMs=Math.max(currentSkillMs,nowCashMs),afterMs=Math.max(nextSkillMs,afterCashMs);
    // Even when the full gate is very distant, install meaningful multipliers
    // if they also recover current progress reasonably soon.
    const recoveryMs=1200000+1000*bn3RequiredXp(hacking,mult*levelGain)/afterRate;
    const allow=Number.isFinite(afterMs)&&afterMs<currentMs*.8&&recoveryMs<6*3600000;
    return {...result,allow,currentSkillMs,nextSkillMs,currentMs,afterMs,recoveryMs,
        reason:allow?"hacking ETA improves after reset":"reset does not yet improve measured victory ETA"};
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
    const income=Object.entries(sources).reduce((sum,[k,n])=>sum+(k!=="total"&&Number.isFinite(n)&&n>0?n:0),0);
    const spent=Math.max(0,-(Number(sources.gang_expenses)||0));
    return Math.max(0,Math.min(cash*.01,income*.005-spent));
}


/** After the Pill, compare hacking XP to the actual World Daemon requirement.
 * The Pill survives a reset; no new Daedalus cash/invitation gate is required.
 * Recovery discount is a conservative projection until live post-install rates are known. */
export function worldDaemonResetValue({target,hacking,xp,mult,xpRate,ageMs,levelGain=1,expGain=1}){
    const out={allow:false,target,hacking,xp,mult,xpRate,levelGain,expGain};
    if(![target,hacking,xp,mult,xpRate,ageMs,levelGain,expGain].every(Number.isFinite)||
        !(target>hacking&&mult>0&&xpRate>0&&xp>=0&&levelGain>=1&&expGain>=1))
        return {...out,reason:"no-live-world-daemon-estimate"};
    const currentSeconds=Math.max(0,bn3RequiredXp(target,mult)-xp)/xpRate;
    if(ageMs<900000)return {...out,currentSeconds,reason:"observe-post-install-recovery"};
    if(!(levelGain>1||expGain>1))return {...out,currentSeconds,reason:"no-hacking-multiplier-gain"};
    const resetSeconds=1200+bn3RequiredXp(target,mult*levelGain)/(xpRate*.5*expGain);
    // Do not restart a cycle that's already nearly finished. A useful multiplier
    // must beat the current route even with a substantial recovery discount.
    const allow=Number.isFinite(resetSeconds)&&resetSeconds<currentSeconds*.8;
    return {...out,allow,currentSeconds,resetSeconds,reason:allow?"world-daemon-eta-improved":"keep-current-world-daemon-cycle"};
}

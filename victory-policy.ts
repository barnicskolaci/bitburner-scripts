// Shared policy for the ordinary hacking victory path. Preserve specialised
// BN3 corporation runs alongside ordinary hacking victory; preserve BN6/7, BN8 stock, and BN10 sleeve specializations.

export function usesDaedalusVictoryPriority(node: number): boolean {
  return Number.isInteger(node) && node > 0 && ![6, 7, 8, 10].includes(node);
}

export function usesRedPillPriority(node: number): boolean {
  return node === 10 || usesDaedalusVictoryPriority(node);
}

// BN15 gives The Red Pill only from the darknet labyrinth. Each labyrinth tier unlocks once the previous relic is
// INSTALLED (game checks player.augmentations): W1ngs -> B00ts -> H4mmer -> St4ff -> Red Pill. A relic that is only
// queued keeps the same tier, so re-solving it gives nothing (BN15.1 2026-12-09: St4ff queued 20:24, uber lab
// re-solved 21:03, no install for 2h because the batch wanted 8 augs).
export const labyrinthRelics = ["The W1ngs of Icarus", "The B00ts of Perseus", "The H4mmer of Daedalus", "The St4ff of Asclepius"];
export function labyrinthRelicAwaitingInstall(node: number, installed: readonly string[], awaiting: readonly string[]): string | null {
  if (node !== 15 || installed.includes("The Red Pill")) return null;
  return labyrinthRelics.find(relic => awaiting.includes(relic) && !installed.includes(relic)) ?? null;
}

export function shouldPrioritizeDaedalus(
  node: number,
  factions: readonly string[],
  redPillOwned: boolean,
): boolean {
  return usesRedPillPriority(node) && !redPillOwned && factions.includes("Daedalus");
}

export function graftVictoryBlocked(node: number, factions: readonly string[], pillOwned: boolean): boolean {
  return shouldPrioritizeDaedalus(node, factions, pillOwned) || (node === 10 && pillOwned);
}
export function progressionHomeRamFloor(scriptRam: readonly number[], reserve = 0): number {
  const required = scriptRam.reduce((n, v) => n + (Number.isFinite(v) && v > 0 ? v : 0), 0) +
    (Number.isFinite(reserve) && reserve > 0 ? reserve : 0);
  return Math.max(32, 2 ** Math.ceil(Math.log2(Math.max(1, required))));
}
export function hackRunnerHomeRamFloor({running, homeMaxRam, homeUsedRam, hackRam, reserve=0}: {running: boolean; homeMaxRam: number; homeUsedRam: number; hackRam: number; reserve?: number}): number {
    if(running||![homeMaxRam,homeUsedRam,hackRam].every(Number.isFinite)||hackRam<=0||homeMaxRam<=0)return 0;
    const keep=Number.isFinite(reserve)&&reserve>0?reserve:0;
    if(homeMaxRam-homeUsedRam-hackRam>=keep)return 0;
    return progressionHomeRamFloor([homeUsedRam,hackRam],keep);
}
export function workForFactionsHomeSlot({enabled, homeMaxRam, reserve=0, wffRam, hackRam}: {enabled: boolean; homeMaxRam: number; reserve?: number; wffRam: number; hackRam: number}): number {
    if(!enabled||![homeMaxRam,wffRam,hackRam].every(Number.isFinite)||wffRam<=0||homeMaxRam<=0)return 0;
    const keep=Number.isFinite(reserve)&&reserve>0?reserve:0;
    return homeMaxRam>=2*(keep+wffRam+Math.max(0,hackRam))?wffRam:0;
}
export function bn3VictoryPreparation(node: number, installed: number, required = 30): boolean {
  return node === 3 && Number.isFinite(required) && required > 0 && installed >= required;
}
export function bn3ProgressionGain(stats: Readonly<Record<string, number | undefined>> | null | undefined): number {
  const weights: Readonly<Record<string, number>> = { hacking: .30, hacking_exp: .35, hacking_speed: .15, hacking_money: .06, hacking_grow: .04, hacking_chance: .02, faction_rep: .18 };
  let log = 0;
  for (const [key, weight] of Object.entries(weights)) {
    const value = Number(stats?.[key] ?? 1);
    if (Number.isFinite(value) && value > 0) log += weight * Math.log(value);
  }
  return Math.exp(log);
}
export function bn3RequiredXp(level: number,mult: number){
    return Number.isFinite(mult)&&mult>0?Math.max(0,Math.exp((level/mult+200)/32)-534.6):Infinity;
}
// Compare both routes from the actual XP curve, not a generic weighted ROI.
// Cash does not survive installation; casino bootstrap and subsequent income
// are separate from current liquid wealth. Rates are projections, not guarantees.
export function bn3ResetValue({ageMs,wealth,cost,hacking,queued,xp,mult,xpRate,levelGain=1,expGain=1,
    moneyRate,skillReady=false,joined=false,target=2500}: {ageMs: number; wealth: number; cost: number; hacking: number; queued: number; xp: number; mult: number; xpRate: number; levelGain?: number; expGain?: number; moneyRate: number; skillReady?: boolean; joined?: boolean; target?: number}){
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
export function bn3EarlyIpo({round,profit,funds,reserve,offerFunds,ownership,stableMs,backlog}: {round: number; profit: number; funds: number; reserve: number; offerFunds: number; ownership: number; stableMs: number; backlog: boolean}){
    const dividendPerSec=profit*.1*ownership; // pre-tax estimate; actual payout is lower with tribute.
    const ready=round>=3&&round<=4&&stableMs>=300000&&!backlog&&profit>0&&funds>=reserve+10e9&&
        funds>=reserve+Math.max(0,offerFunds)&&dividendPerSec>=25e6&&offerFunds<=profit*1800;
    return {ready,dividendPerSec,reason:ready?"profitable, funded, remaining offer small relative to earnings":"retain private growth capital"};
}

export function bn3AugmentationBudget(wealth: number){
    return Math.max(0,Math.min(wealth*.25,wealth-5e9));
}
export function bn3GangBudget(sources: unknown,cash: number){
    if(!sources||typeof sources!=="object"||!Number.isFinite(cash))return 0;
    const entries: [string, unknown][]=Object.entries(sources);
    const income=entries.reduce((sum: number,[k,n])=>sum+(k!=="total"&&typeof n==="number"&&Number.isFinite(n)&&n>0?n:0),0);
    const spent=Math.max(0,-(Number(entries.find(([k])=>k==="gang_expenses")?.[1])||0));
    return Math.max(0,Math.min(cash*.01,income*.005-spent));
}
/** Outside gang-centric nodes the gang buys respect, not money. Its cumulative
 * spending since install may use 10% of all income, or twice the gang's own
 * income when that is larger. Unknown sources keep the old uncapped budget. */
export function gangSpendBudget(sources: unknown){
    if(!sources||typeof sources!=="object")return Number.POSITIVE_INFINITY;
    const entries: [string, unknown][]=Object.entries(sources);
    const num=(k: string)=>{const n=Number(entries.find(([key])=>key===k)?.[1]);return Number.isFinite(n)?n:0;};
    const income=entries.reduce((sum: number,[k,n])=>sum+(k!=="total"&&typeof n==="number"&&Number.isFinite(n)&&n>0?n:0),0);
    const spent=Math.max(0,-num("gang_expenses"));
    return Math.max(0,Math.max(income*.10,Math.max(0,num("gang"))*2)-spent);
}


/** After the Pill, compare hacking XP to the actual World Daemon requirement.
 * The Pill survives a reset; no new Daedalus cash/invitation gate is required.
 * Recovery discount is a conservative projection until live post-install rates are known. */
export interface WorldDaemonResetPlan {
    allow: boolean; target: number; hacking: number; xp: number; mult: number; xpRate: number; levelGain: number; expGain: number;
    reason: string; currentSeconds?: number; resetSeconds?: number;
}
export const worldDaemonRecoveryFactor = 0.9;
export function worldDaemonResetValue({target,hacking,xp,mult,xpRate,ageMs,levelGain=1,expGain=1}: {target: number; hacking: number; xp: number; mult: number; xpRate: number; ageMs: number; levelGain?: number; expGain?: number}): WorldDaemonResetPlan {
    const out={allow:false,target,hacking,xp,mult,xpRate,levelGain,expGain};
    if(![target,hacking,xp,mult,xpRate,ageMs,levelGain,expGain].every(Number.isFinite)||
        !(target>hacking&&mult>0&&xpRate>0&&xp>=0&&levelGain>=1&&expGain>=1))
        return {...out,reason:"no-live-world-daemon-estimate"};
    const currentSeconds=Math.max(0,bn3RequiredXp(target,mult)-xp)/xpRate;
    if(ageMs<900000)return {...out,currentSeconds,reason:"observe-post-install-recovery"};
    if(!(levelGain>1||expGain>1))return {...out,currentSeconds,reason:"no-hacking-multiplier-gain"};
    // Post-install recovery was measured on 2026-12-05: 2,814 hacking within 8 min of the 15:00Z install, i.e. ~30k XP/s
    // against a late-cycle 22k XP/s. The old 0.5 discount blocked every hacking-XP install while the direct ETA was years.
    const resetSeconds=1200+bn3RequiredXp(target,mult*levelGain)/(xpRate*worldDaemonRecoveryFactor*expGain);
    // Do not restart a cycle that's already nearly finished. A useful multiplier
    // must beat the current route even with a substantial recovery discount.
    const allow=Number.isFinite(resetSeconds)&&resetSeconds<currentSeconds*.8;
    return {...out,allow,currentSeconds,resetSeconds,reason:allow?"world-daemon-eta-improved":"keep-current-world-daemon-cycle"};
}

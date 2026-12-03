// Bounded company-faction reset hold. Pure policy; all inputs are current-cycle observations.
import { companyFavorAfterReset } from './company-policy.js';

export interface CompanyResetHold {
    company: string;
    faction: string;
    startedAt: number;
    deadline: number;
    closed: boolean;
}

export interface CompanyResetResult {
    decision: 'reset' | 'hold';
    reason: string;
    hold: CompanyResetHold | null;
    remainingRep?: number;
    fraction?: number;
    favorAfter?: number;
    etaMs?: number | null;
    rebuildMs?: number | null;
    heldMs?: number;
}

export interface EvaluateCompanyResetInput {
    now: number;
    prior?: CompanyResetHold | null;
    company?: string | null;
    faction?: string | null;
    rep: number;
    target: number;
    favor: number;
    repPerSec: number;
    exclusive?: number;
    eligible?: boolean;
    joined?: boolean;
    critical?: boolean;
}

export const companyResetMaxMs = 10 * 60000;
export const corporateFactions: Readonly<Record<string, string>> = {
    "ECorp":"ECorp", "MegaCorp":"MegaCorp", "Bachman & Associates":"Bachman & Associates",
    "Blade Industries":"Blade Industries", "NWO":"NWO", "Clarke Incorporated":"Clarke Incorporated",
    "OmniTek Incorporated":"OmniTek Incorporated", "Four Sigma":"Four Sigma",
    "KuaiGong International":"KuaiGong International", "Fulcrum Technologies":"Fulcrum Secret Technologies"
};
export function evaluateCompanyReset({now,prior=null,company=null,faction=null,rep,target,favor,repPerSec,
    exclusive=0,eligible=false,joined=false,critical=false}: EvaluateCompanyResetInput): CompanyResetResult {
    const finish=(reason: string,extra: Partial<Omit<CompanyResetResult, 'decision' | 'reason' | 'hold'>> = {}): CompanyResetResult => ({decision:"reset",reason,...extra,
        hold:prior?{...prior,closed:true}:null});
    if (critical) return finish("priority-reset");
    if (prior?.closed) return finish("hold-already-used");
    if (prior && now>=prior.deadline) return finish("deadline-reached");
    if (prior && joined) return finish("faction-joined",{heldMs:now-prior.startedAt});
    if (prior && (prior.company!==company||prior.faction!==faction)) return finish("company-changed");
    if (!eligible||joined||!company||!faction||exclusive<1) return finish("no-useful-active-unlock");
    if (![rep,target,favor].every(Number.isFinite)||rep<0||target<=0||favor<0) return finish("unknown-reputation");
    const remainingRep=Math.max(0,target-rep), fraction=rep/target;
    const favorAfter=companyFavorAfterReset(favor,rep);
    if (fraction<0.8) return finish("too-far-from-unlock",{remainingRep,fraction,favorAfter});
    // Rates are native current-job estimates, not measured future rates.
    // Give resetting a deliberately generous 2x extra rate improvement, on top of its new favour.
    const etaMs=remainingRep===0?0:repPerSec>0&&Number.isFinite(repPerSec)?1000*remainingRep/repPerSec:Infinity;
    const rebuildRate=repPerSec*2*(1+favorAfter/100)/(1+favor/100);
    const rebuildMs=rebuildRate>0&&Number.isFinite(rebuildRate)?1000*target/rebuildRate:null;
    const details: Pick<CompanyResetResult, 'remainingRep' | 'fraction' | 'favorAfter' | 'etaMs' | 'rebuildMs'> = {remainingRep,fraction,favorAfter,etaMs:Number.isFinite(etaMs)?etaMs:null,rebuildMs};
    const deadline=prior?.deadline??now+companyResetMaxMs;
    // Allow up to one minute for the invitation and membership to be observed, within the same cap.
    if (etaMs+60000>deadline-now) return finish("unlock-outside-hold-budget",details);
    if (remainingRep>0&&(rebuildMs===null||rebuildMs<2*etaMs+120000))
        return finish("reset-rebuild-competitive",details);
    return {decision:"hold",reason:remainingRep===0?"awaiting-invite-or-join":"near-useful-company-unlock",...details,
        hold:prior??{company,faction,startedAt:now,deadline,closed:false}};
}

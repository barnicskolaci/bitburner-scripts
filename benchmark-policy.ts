// Schema 1 remains backward compatible. New revision identifies the optimized suite.
import type { NS } from '@ns';

export interface BenchmarkFields {
    event: string;
    pid?: number;
    ts?: number;
    node?: number | null;
    nodeStart?: number | null;
    augStart?: number | null;
    [field: string]: unknown;
}

export interface BenchmarkRecord extends BenchmarkFields {
    decision?: string;
    installCountdown?: boolean;
    affordableUnique?: number;
    awaitingUnique?: number;
    installedUnique?: number;
    cores?: number;
    allow?: boolean;
    reason?: unknown;
    phase?: string;
    currentRam?: number;
    nextRam?: number;
    affordableByBudget?: boolean;
    adaptivePriority?: boolean;
    priorityTarget?: number | string | null;
    kind?: string;
    purchased?: boolean;
    roi?: { reason?: string; allow?: boolean } | null;
    addedRam?: number;
    bought?: readonly unknown[];
    workerStarted?: boolean;
    completed?: boolean;
    launch?: { reason?: string } | null;
    company?: string | null;
    faction?: string | null;
    takeCash?: boolean;
    favor?: number;
    waitMs?: number;
    stat?: string;
    target?: number;
    gym?: string;
    previousWork?: string;
    action?: string;
    installed?: number;
    required?: number;
    skillReady?: boolean;
    cashReady?: boolean;
    worthReady?: boolean;
    ready?: boolean;
    queued?: number;
    targetRep?: number;
    threshold?: number;
    have4sApi?: boolean;
    haveTixApi?: boolean;
    homePriorityTarget?: number;
    hacknetEnabled?: boolean;
    hackingInvestmentEnabled?: boolean;
    detail?: unknown;
    type?: string;
    key?: string;
    wealth?: number;
    donationCost?: number;
    augCostEstimate?: number;
    directWork?: string;
    infiltrationLocation?: string;
    directRate?: number;
    infiltrationRate?: number;
    selected?: string | null;
    candidates?: readonly { company?: string | null; faction?: string | null }[];
    trainingFaction?: string | null;
    benchmarkOverhead?: BenchmarkProfile;
}

export interface BenchmarkGate {
    ms: number;
    key: readonly unknown[];
}

export interface BenchmarkMarker {
    revision: string;
    nodeStart: number | null;
    augStart: number | null;
    ts: number;
    key: string;
}

interface GateCacheEntry {
    nodeStart: number | null;
    augStart: number | null;
    checked: number;
    prior: BenchmarkMarker | null;
}

export interface BenchmarkProfile {
    calls: number;
    written: number;
    suppressed: number;
    errors: number;
    gateReads: number;
    gateWrites: number;
    appendWrites: number;
    recordChars: number;
    totalMs: number;
    gateMs: number;
    appendMs: number;
    maxMs: number;
    lastWriteMs: number | null;
}

export interface BenchmarkResetInfo {
    currentNode?: number | null;
    lastNodeReset?: number | null;
    lastAugReset?: number | null;
}

export const benchmarkRevision = "optimized-v2";
export function benchmarkClock() {
    try { return typeof performance !== "undefined" ? performance.now() : Date.now(); }
    catch { return Date.now(); }
}
// Per-script state: short-lived managers still read persistent gates on their first call.
const gateCache = new Map<string, GateCacheEntry>(), profiles = new Map<string, BenchmarkProfile>(), lastProfileAt = new Map<string, number>();
const cacheLimit=128, cacheRefreshMs=30000;
function getProfile(source: string, pid: number): BenchmarkProfile {
    const key=source+"|"+pid;
    const existing = profiles.get(key);
    if (existing) return existing;
    const profile: BenchmarkProfile = {calls:0,written:0,suppressed:0,errors:0,gateReads:0,
        gateWrites:0,appendWrites:0,recordChars:0,totalMs:0,gateMs:0,appendMs:0,maxMs:0,lastWriteMs:null};
    profiles.set(key, profile);
    return profile;
}
function parseMarker(raw: string): BenchmarkMarker | null {
    try {
        const value: unknown = JSON.parse(raw || "null");
        if (typeof value !== "object" || value === null) return null;
        if (!("revision" in value) || typeof value.revision !== "string" ||
            !("nodeStart" in value) || !(typeof value.nodeStart === "number" || value.nodeStart === null) ||
            !("augStart" in value) || !(typeof value.augStart === "number" || value.augStart === null) ||
            !("ts" in value) || typeof value.ts !== "number" ||
            !("key" in value) || typeof value.key !== "string") return null;
        return { revision: value.revision, nodeStart: value.nodeStart, augStart: value.augStart, ts: value.ts, key: value.key };
    } catch {
        return null;
    }
}
function cachedGate(ns: Pick<NS, 'read'>, file: string, record: BenchmarkRecord & { ts: number; nodeStart: number | null; augStart: number | null }, p: BenchmarkProfile): BenchmarkMarker | null {
    const entry=gateCache.get(file);
    if(entry&&entry.nodeStart===record.nodeStart&&entry.augStart===record.augStart&&
        record.ts>=entry.checked&&record.ts-entry.checked<cacheRefreshMs)return entry.prior;
    p.gateReads++;
    const prior = parseMarker(ns.read(file));
    storeGate(file,record,prior);
    return prior;
}
function storeGate(file: string, record: BenchmarkRecord & { ts: number; nodeStart: number | null; augStart: number | null }, prior: BenchmarkMarker | null): void {
    if(gateCache.size>=cacheLimit&&!gateCache.has(file)) {
        const oldest = gateCache.keys().next();
        if (!oldest.done) gateCache.delete(oldest.value);
    }
    gateCache.set(file,{nodeStart:record.nodeStart,augStart:record.augStart,checked:record.ts,prior});
}
const normalizedReason = (s: unknown): string => String(s??"").slice(0,2000)
    .replace(/\$[\d.,]+(?:[a-z]+)?/gi,"$#").replace(/\b\d[\d.,]*(?:[a-z]+)?/gi,"#");
export function benchmarkGate(r: BenchmarkRecord): BenchmarkGate | null {
    const event=r.event;
    switch(event) {
        case "reset_evaluation": return {ms:120000,key:[normalizedReason(r.decision),!!r.installCountdown,r.affordableUnique,r.awaitingUnique,r.installedUnique]};
        case "home_core_evaluation": return {ms:120000,key:[r.cores,r.allow,r.reason,r.phase]};
        case "home_ram_evaluation": return {ms:180000,key:[r.currentRam,r.nextRam,r.affordableByBudget,r.adaptivePriority,r.priorityTarget]};
        case "infrastructure_roi_evaluation": return {ms:180000,key:[r.kind,r.currentRam,r.nextRam,r.allow,r.reason]};
        case "cloud_evaluation": return r.purchased?null:{ms:180000,key:[r.roi?.reason??normalizedReason(r.reason),r.roi?.allow,r.addedRam]};
        case "soa_surplus_evaluation": return r.bought?.length?null:{ms:120000,key:[r.reason,r.workerStarted,r.completed,r.launch?.reason]};
        case "infiltration_reward_wait": return {ms:120000,key:[r.company,r.faction,r.takeCash,r.waitMs]};
        case "adaptive_combat_training": return {ms:120000,key:[r.stat,r.target,r.gym,r.previousWork]};
        case "daedalus_eligibility_evaluation": return {ms:120000,key:[r.action,r.installed,r.required,r.skillReady,r.cashReady,r.worthReady]};
        case "daedalus_victory_evaluation": return {ms:120000,key:[r.ready,r.queued,r.targetRep]};
        case "company_reset_evaluation": return {ms:120000,key:[r.company,r.faction,r.decision,r.reason]};
        case "favor_reset_evaluation": return {ms:120000,key:[r.decision,r.reason,r.threshold]};
        case "spending_snapshot": return {ms:120000,key:[r.have4sApi,r.haveTixApi,r.homePriorityTarget,r.hacknetEnabled,r.hackingInvestmentEnabled]};
        case "faction_idle": return {ms:120000,key:[r.reason,normalizedReason(r.detail)]};
        case "faction_invite_deferred": return {ms:120000,key:[r.faction,normalizedReason(r.reason)]};
        case "focus_transition": return {ms:60000,key:[r.type,r.key]};
        case "donation_evaluation": return {ms:120000,key:[r.faction,r.target,r.favor,
            typeof r.wealth === "number" && Number.isFinite(r.wealth) && typeof r.donationCost === "number" && Number.isFinite(r.donationCost) && r.wealth>=r.donationCost+(r.augCostEstimate||0)]};
        case "faction_method_comparison": return {ms:120000,key:[r.faction,r.target,r.directWork,r.infiltrationLocation,
            Number(r.directRate)>1.1*Number(r.infiltrationRate)]};
        case "company_unlock_evaluation": return {ms:120000,key:[r.selected,r.candidates?.map(c=>c.company??c.faction??null)]};
        case "parallel_progression": return r.phase==="no-infiltration"?{ms:120000,key:[r.phase,r.trainingFaction,r.reason]}:null;
        default:return null; // Never suppress purchases, reset requests, completions or attempts.
    }
}
export function benchmarkShouldWrite(prior: BenchmarkMarker | null | undefined,record: BenchmarkRecord & { ts: number; nodeStart: number | null; augStart: number | null },gate: BenchmarkGate | null): boolean {
    if(!gate)return true;
    return !prior||prior.nodeStart!==record.nodeStart||prior.augStart!==record.augStart||
        prior.revision!==benchmarkRevision||prior.key!==JSON.stringify(gate.key)||
        record.ts<prior.ts||record.ts-prior.ts>=gate.ms;
}
export function writeBenchmark(ns: NS, fields: BenchmarkFields, source: string, reset: BenchmarkResetInfo | null = null): boolean {
    const start=benchmarkClock();
    let p: BenchmarkProfile | null = null, accepted=false;
    try {
        const now=Date.now(),pid=fields.pid??ns.pid;
        p=getProfile(source,pid);
        // Cumulative counters cover ALL earlier calls, including suppressed evaluations.
        // Current append cannot measure itself in its own record.
        const r: BenchmarkRecord & { schema: number; benchmarkRevision: string; source: string; pid: number; ts: number; node: number | null; nodeStart: number | null; augStart: number | null; previousBenchmarkWriteMs: number | null } = {...fields,schema:1,benchmarkRevision,source,pid,
            ts:fields.ts??now,node:fields.node??reset?.currentNode??null,
            nodeStart:fields.nodeStart??reset?.lastNodeReset??null,augStart:fields.augStart??reset?.lastAugReset??null,
            previousBenchmarkWriteMs:p.lastWriteMs};
        const gateStart=benchmarkClock(),gate=benchmarkGate(r);
        const file=gate?"/Temp/benchmark-gate-"+source.replace(/[^a-z0-9_-]/gi,"-")+"-"+r.event+".txt":null;
        if(gate && file){
            const prior=cachedGate(ns,file,r,p);
            if(!benchmarkShouldWrite(prior,r,gate)){
                p.gateMs+=Math.max(0,benchmarkClock()-gateStart);
                p.suppressed++;
                return false;
            }
        }
        p.gateMs+=Math.max(0,benchmarkClock()-gateStart);
        // Report counters on the first accepted call after any prior work, then once per minute.
        // Critical outcomes also report them, even near process exit.
        const profileKey=source+"|"+pid, priorProfile=lastProfileAt.get(profileKey);
        const critical=["node_complete","install_requested","daedalus_favor_reset_requested",
            "intelligence_harvest_end","augmentation_purchase_batch"].includes(r.event);
        const includeProfile=p.calls>0&&(critical||priorProfile==null||r.ts<priorProfile||r.ts-priorProfile>=60000);
        if(includeProfile)r.benchmarkOverhead={...p};
        const line=JSON.stringify(r)+"\n",appendStart=benchmarkClock();
        try{ns.write("benchmark.txt",line,"a");}
        finally{p.appendMs+=Math.max(0,benchmarkClock()-appendStart);}
        p.appendWrites++;p.recordChars+=line.length;p.written++;accepted=true;
        if(includeProfile)lastProfileAt.set(profileKey,r.ts);
        if(gate && file){
            const marker={revision:benchmarkRevision,nodeStart:r.nodeStart,augStart:r.augStart,ts:r.ts,key:JSON.stringify(gate.key)};
            try{ns.write(file,JSON.stringify(marker),"w");p.gateWrites++;storeGate(file,r,marker);}
            catch{p.errors++;gateCache.delete(file);}
        }
        return true;
    }catch{if(p)p.errors++;return accepted;}
    finally{
        if(p){
            const elapsed=Math.max(0,benchmarkClock()-start);
            p.calls++;p.totalMs+=elapsed;p.maxMs=Math.max(p.maxMs,elapsed);
            if(accepted)p.lastWriteMs=elapsed;
        }
    }
}

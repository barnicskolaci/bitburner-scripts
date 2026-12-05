// Schema 1 remains backward compatible. New revision identifies the optimized suite.
import type { NS } from '@ns';
import type { BenchmarkFields, BenchmarkGate, BenchmarkMarker, BenchmarkProfile, BenchmarkRecord, BenchmarkResetInfo } from './types/Telemetry.js';
export type { BenchmarkFields, BenchmarkGate, BenchmarkMarker, BenchmarkProfile, BenchmarkRecord, BenchmarkResetInfo } from './types/Telemetry.js';

interface GateCacheEntry {
    nodeStart: number | null;
    augStart: number | null;
    checked: number;
    prior: BenchmarkMarker | null;
}

export const benchmarkRevision = "segmented-v1";
export const benchmarkSegmentLimit = 1_000_000;
const benchmarkActiveFile = "/Temp/benchmark-active.txt";
// Persistent fallback survives cleanup of temporary metadata on augmentation resets.
const benchmarkPersistentActiveFile = "benchmark-active-state.txt";
const benchmarkSegmentPattern = /^(benchmark-(?:bn\d+-\d+|unscoped))-(\d+)\.txt$/;

export function getActiveBenchmarkFile(ns: Pick<NS, 'read'>): string | null {
    const name = ns.read(benchmarkActiveFile).trim();
    if (benchmarkSegmentPattern.test(name)) return name;
    const persistent = ns.read(benchmarkPersistentActiveFile).trim();
    return benchmarkSegmentPattern.test(persistent) ? persistent : null;
}

// Steam/Electron 3.0.1 opens a native Save As dialog for anchor downloads.
// The exposed electronBridge provides no silent arbitrary-file export.
// Never request a desktop/file-protocol download. On the web, opt in only
// after configuring the browser to save without asking.
function requestBenchmarkDownload(ns: Pick<NS, 'read' | 'print'>, file: string): boolean {
    try {
        if (!benchmarkSegmentPattern.test(file)) return false;
        const win = eval("window");
        const protocol = win.location?.protocol;
        if (win.electronBridge || /\bElectron\//i.test(win.navigator?.userAgent || "") ||
            (protocol !== "https:" && protocol !== "http:")) return false;
        if (ns.read("benchmark-auto-download.txt").trim().toLowerCase() !== "enabled") return false;
        const content = ns.read(file);
        if (!content) return false;
        const doc = eval("document");
        const url = win.URL.createObjectURL(new win.Blob([content], {type:"text/plain"}));
        try {
            const anchor = doc.createElement("a");
            anchor.href = url;
            anchor.download = file;
            anchor.click();
        } finally {
            win.setTimeout(() => win.URL.revokeObjectURL(url), 0);
        }
        return true;
    } catch (error) {
        try { ns.print("WARN: Automatic benchmark download request failed for " + file +
            ". Retained in-game; use download " + file + ". " + String(error)); } catch {}
        return false;
    }
}

let persistentMarkerChecked: string | null = null;
function appendBenchmark(ns: Pick<NS, 'read' | 'write' | 'print'>, record: { node?: unknown; nodeStart?: unknown }, line: string): void {
    const active = getActiveBenchmarkFile(ns);
    const previous = active?.match(benchmarkSegmentPattern);
    const scoped = typeof record.node === "number" && Number.isSafeInteger(record.node) && record.node > 0 &&
        typeof record.nodeStart === "number" && Number.isSafeInteger(record.nodeStart) && record.nodeStart > 0;
    const prefix = scoped ? `benchmark-bn${record.node}-${record.nodeStart}` : previous?.[1] ?? "benchmark-unscoped";
    let part = previous?.[1] === prefix ? Number(previous[2]) : 1;
    let file = `${prefix}-${part}.txt`;
    for (;;) {
        const length = ns.read(file).length;
        if (length === 0 || length + line.length <= benchmarkSegmentLimit) break;
        file = `${prefix}-${++part}.txt`;
    }
    ns.write(file, line, "a");
    if (file !== active) {
        // Advance both markers BEFORE requesting export: later writers see the new segment
        // and won't request the same completed segment again.
        ns.write(benchmarkActiveFile, file, "w");
        ns.write(benchmarkPersistentActiveFile, file, "w");
        persistentMarkerChecked = file;
        if (active) requestBenchmarkDownload(ns, active);
    } else if (persistentMarkerChecked !== file) {
        // Migrate an existing active segment without exporting it.
        if (ns.read(benchmarkPersistentActiveFile).trim() !== file)
            ns.write(benchmarkPersistentActiveFile, file, "w");
        if (ns.read(benchmarkActiveFile).trim() !== file)
            ns.write(benchmarkActiveFile, file, "w");
        persistentMarkerChecked = file;
    }
}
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
        case "adaptive_reset_evaluation": return {ms:120000,key:[r.batch??"economic",r.install,r.waitNear,r.reason,r.ready,r.queued,
            r.companyMilestone?.company,r.favorMilestone?.faction,r.next?.name]};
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
        try{appendBenchmark(ns,r,line);}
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

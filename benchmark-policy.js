// Schema 1 remains backward compatible. New revision identifies the optimized suite.
export const benchmarkRevision = "optimized-v1";
let lastWriteMs = null;
const normalizedReason = s => String(s??"").slice(0,2000)
    .replace(/\$[\d.,]+(?:[a-z]+)?/gi,"$#").replace(/\b\d[\d.,]*(?:[a-z]+)?/gi,"#");
export function benchmarkGate(r) {
    const event=r.event;
    switch(event) {
        case "reset_evaluation": return {ms:120000,key:[normalizedReason(r.decision),!!r.installCountdown,r.affordableUnique,r.awaitingUnique,r.installedUnique]};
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
        case "parallel_progression": return r.phase==="no-infiltration"?{ms:120000,key:[r.phase,r.trainingFaction,r.reason]}:null;
        default:return null; // Never suppress purchases, reset requests, completions or attempts.
    }
}
export function benchmarkShouldWrite(prior,record,gate) {
    if(!gate)return true;
    return !prior||prior.nodeStart!==record.nodeStart||prior.augStart!==record.augStart||
        prior.revision!==benchmarkRevision||prior.key!==JSON.stringify(gate.key)||
        record.ts<prior.ts||record.ts-prior.ts>=gate.ms;
}
export function writeBenchmark(ns,fields,source,reset=null) {
    try {
        const start=Date.now();
        const r={...fields,schema:1,benchmarkRevision,source,pid:fields.pid??ns.pid,
            ts:fields.ts??start,node:fields.node??reset?.currentNode??null,
            nodeStart:fields.nodeStart??reset?.lastNodeReset??null,augStart:fields.augStart??reset?.lastAugReset??null,
            previousBenchmarkWriteMs:lastWriteMs};
        const gate=benchmarkGate(r);
        const file=gate?"/Temp/benchmark-gate-"+source.replace(/[^a-z0-9_-]/gi,"-")+"-"+r.event+".txt":null;
        if(gate){
            let prior=null;try{prior=JSON.parse(ns.read(file)||"null");}catch{}
            if(!benchmarkShouldWrite(prior,r,gate))return false;
        }
        ns.write("benchmark.txt",JSON.stringify(r)+"\n","a");
        if(gate)ns.write(file,JSON.stringify({revision:benchmarkRevision,nodeStart:r.nodeStart,augStart:r.augStart,ts:r.ts,key:JSON.stringify(gate.key)}),"w");
        lastWriteMs=Date.now()-start;
        return true;
    }catch{return false;} // Telemetry is never authoritative for gameplay.
}

// Infrastructure ROI v2. Money-batch pressure, not total RAM occupancy, is the investment signal.
export const infrastructureSnapshotFile = "/Temp/infrastructure-roi.txt";
export const infrastructurePurchaseFile = "/Temp/infrastructure-last-purchase.txt";
export const infrastructureGoalFile = "/Temp/infrastructure-progression-goal.txt";
export function classifyInfrastructureWorker(p) {
    const name=String(p.filename??"").replace(/^\//,"");
    if(!/(^|\/)Remote\/(weak|grow|hack|manualhack)-target\.js$/.test(name))return null;
    const tag=String(p.args?.[3]??"");
    if(["FarmXP","weakenForXp","growForXp"].includes(tag))return "xp";
    if(tag==="prep"||tag.startsWith("Batch "))return "money";
    return null;
}
export function measureInfrastructureUsage(hosts,costs) {
    let networkRam=0, productiveRam=0,xpRam=0,actualUsedRam=0,homeProductiveRam=0,homeCapacity=0;
    for(const h of hosts){
        const capacity=Math.max(0,h.capacity),used=Math.max(0,h.used);
        let productive=0,xp=0;
        for(const p of h.processes){
            const kind=classifyInfrastructureWorker(p);
            const name=String(p.filename).split("/").pop();
            const cost=costs[name];
            if(!kind||!Number.isFinite(cost)||cost<=0||!Number.isFinite(p.threads)||p.threads<=0)continue;
            if(kind==="money")productive+=cost*p.threads;else xp+=cost*p.threads;
        }
        productive=Math.min(capacity,used,productive);
        xp=Math.min(Math.max(0,used-productive),xp);
        networkRam+=capacity;productiveRam+=productive;xpRam+=xp;actualUsedRam+=used;
        if(h.name==="home"){homeProductiveRam=productive;homeCapacity=capacity;}
    }
    return {networkRam,productiveRam,xpRam,actualUsedRam,homeProductiveRam,homeCapacity,
        productiveUtilization:networkRam>0?productiveRam/networkRam:0};
}
export function evaluateInfrastructure({kind, snapshot:s, reset, now, lastPurchase, cost, addedRam, cash, reserve, homeRam, networkRam}) {
    const result={allow:false,reason:null,estimatedExtraIncome:null,paybackMs:null,
        horizonMs:kind==="home"?3600000:1200000,productiveUtilization:s?.productiveUtilization??null,
        incomeRate:s?.conservativeIncomeRate??null,returnDiscount:0.5};
    const deny=reason=>({...result,reason});
    if(!Number.isFinite(cost)||cost<=0||!Number.isFinite(addedRam)||addedRam<=0)return deny("invalid-upgrade");
    const surplus=Number.isFinite(cash)?cash-Math.max(0,reserve||0):0;
    if(surplus<cost)return deny("reserved-cash");
    // Preserve the explicitly configured 8 TB permanent bootstrap, not an unlimited exemption.
    if(kind==="home"&&homeRam<8192)return {...result,allow:true,reason:"home-bootstrap"};
    if(!s||s.nodeStart!==reset.lastNodeReset||s.augStart!==reset.lastAugReset||
        !Number.isFinite(s.ts)||now-s.ts>150000||now<s.ts)return deny("missing-or-stale-scheduler");
    if(lastPurchase?.augStart===reset.lastAugReset&&now>=lastPurchase.ts&&now-lastPurchase.ts<120000)
        return deny("observing-previous-upgrade");
    if(s.mode==="xp")return deny("xp-only-no-money-roi");
    if(s.homeRam!==homeRam||(Number.isFinite(networkRam)&&Number.isFinite(s.physicalRam)&&Math.abs(networkRam-s.physicalRam)>0.01*s.physicalRam))
        return deny("capacity-changed");
    if(!(s.networkRam>0&&Number.isFinite(s.productiveUtilization)))return deny("missing-productive-usage");
    if(s.productiveUtilization<0.85||!s.pressure||!s.priorPressure)return deny("no-sustained-productive-pressure");
    if(!(Number.isFinite(s.conservativeIncomeRate)&&s.conservativeIncomeRate>0))return deny("no-stable-hacking-income");
    // Discount further if the previous expansion has shown weak observed uplift. Never treat uplift as causal proof.
    if(lastPurchase?.augStart===reset.lastAugReset&&lastPurchase.nodeStart===reset.lastNodeReset&&
        Number.isFinite(lastPurchase.baselineIncome)&&lastPurchase.baselineIncome>0&&
        Number.isFinite(lastPurchase.estimatedExtraIncome)&&lastPurchase.estimatedExtraIncome>0&&
        now-lastPurchase.ts>=180000&&now-lastPurchase.ts<=600000&&s.ts-lastPurchase.ts>=120000&&
        s.networkRam>lastPurchase.networkRam){
        result.observedUplift=s.conservativeIncomeRate-lastPurchase.baselineIncome;
        result.returnDiscount=0.5*Math.max(0.25,Math.min(1,result.observedUplift/lastPurchase.estimatedExtraIncome));
    }
    result.estimatedExtraIncome=result.returnDiscount*s.conservativeIncomeRate*Math.min(addedRam/s.networkRam,0.25);
    result.paybackMs=1000*cost/result.estimatedExtraIncome;
    if(cost>(kind==="home"?0.15:0.10)*surplus)return deny("cash-fraction-limit");
    if(result.paybackMs>result.horizonMs)return deny("payback-too-long");
    return {...result,allow:true,reason:"estimated-payback-acceptable"};
}
export function observeInfrastructure(previous,s) {
    const comparable=previous?.augStart===s.augStart&&previous?.nodeStart===s.nodeStart&&
        previous?.mode===s.mode&&previous?.pid===s.pid&&previous?.homeRam===s.homeRam&&
        previous?.networkRam===s.networkRam&&s.ts-previous.ts>=45000&&s.ts-previous.ts<=150000;
    const incomeRate=comparable&&Number.isFinite(s.hackingIncome)&&Number.isFinite(previous.hackingIncome)&&
        s.hackingIncome>=previous.hackingIncome?(s.hackingIncome-previous.hackingIncome)*1000/(s.ts-previous.ts):null;
    const conservativeIncomeRate=Number.isFinite(incomeRate)&&comparable&&Number.isFinite(previous.incomeRate)?
        Math.min(incomeRate,previous.incomeRate):null;
    return {...s,priorPressure:!!(comparable&&previous.pressure),incomeRate,conservativeIncomeRate};
}
function readJson(ns,file) { try {return JSON.parse(ns.read(file)||"null")} catch {return null} }
export function progressionReserve({existing, install, goal, reset, now}) {
    const batch = install?.lastAugReset === reset.lastAugReset ? Number(install.reservedPurchase) || 0 : 0;
    const victory = goal?.augStart === reset.lastAugReset && goal?.nodeStart === reset.lastNodeReset &&
        Number.isFinite(goal.ts) && now >= goal.ts && now - goal.ts <= 180000 ? Number(goal.cashRequired) || 0 : 0;
    // A cash-only conservative reserve; do not write global reserve.txt (the purchaser must be able to use it).
    return Math.max(0, Number(existing) || 0, batch, victory);
}
export function checkInfrastructure(ns,inputs) {
    const reset = ns.getResetInfo();
    const now = Date.now();
    const reserve = progressionReserve({existing:inputs.reserve,
        install:readJson(ns,"/Temp/faction-manager-install-state.txt"),
        goal:readJson(ns,infrastructureGoalFile),reset,now});
    return {...evaluateInfrastructure({...inputs, reserve, reset, now,
        snapshot:readJson(ns,infrastructureSnapshotFile), lastPurchase:readJson(ns,infrastructurePurchaseFile)}),
        progressionReserve:reserve};
}
export async function markInfrastructurePurchase(ns,kind,cost,roi=null) {
    const reset=ns.getResetInfo(),s=readJson(ns,infrastructureSnapshotFile);
    await ns.write(infrastructurePurchaseFile,JSON.stringify({ts:Date.now(),nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,kind,cost,
        baselineIncome:roi?.incomeRate??null,estimatedExtraIncome:roi?.estimatedExtraIncome??null,networkRam:s?.networkRam??null}),"w");
}

const infrastructureLeaseFile="/Temp/infrastructure-purchase-lease.txt";
export async function claimInfrastructurePurchase(ns) {
    const reset=ns.getResetInfo(), now=Date.now(), prior=readJson(ns,infrastructureLeaseFile);
    if(prior?.augStart===reset.lastAugReset&&prior.nodeStart===reset.lastNodeReset&&prior.until>now)return false;
    const lease={pid:ns.pid,nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,until:now+120000};
    await ns.write(infrastructureLeaseFile,JSON.stringify(lease),"w");
    return readJson(ns,infrastructureLeaseFile)?.pid===ns.pid;
}
export function releaseInfrastructurePurchase(ns){
    if(readJson(ns,infrastructureLeaseFile)?.pid===ns.pid)ns.rm(infrastructureLeaseFile);
}
// Bitburner 3.0.1 production formulas. Cash valuation excludes speculative hash uses.
export function hacknetProduction({level,ram,cores,ramUsed=0},hashServers,multiplier){
    if(![level,ram,cores,ramUsed,multiplier].every(Number.isFinite)||level<1||ram<1||cores<1||multiplier<=0)return 0;
    return hashServers?
        .001*level*1.07**Math.log2(ram)*(1+(cores-1)/5)*Math.max(0,1-ramUsed/ram)*multiplier:
        1.5*level*1.035**(ram-1)*(cores+5)/6*multiplier;
}
export function chooseHacknetInvestment({offers,cash,cap,hashServers,horizonSeconds}){
    if(!Number.isFinite(cash)||cash<=0||!(cap>0)||!(horizonSeconds>0))return null;
    return offers.flatMap(o=>{
        if(!Number.isFinite(o.cost)||o.cost<=0||o.cost>Math.min(cash,cap)||!Number.isFinite(o.production)||o.production<=0)return [];
        const income=o.production*(hashServers?250000:1),payoffSeconds=o.cost/income;
        return payoffSeconds<=horizonSeconds?[{...o,income,payoffSeconds}]:[];
    }).sort((a,b)=>a.payoffSeconds-b.payoffSeconds||a.cost-b.cost)[0]??null;
}

// At a committed reset, protect the selected concrete batch first. Evaluate a single
// permanent RAM doubling against the cash held BEFORE the batch, not its NF leftovers.
export function evaluateResetHomeRam({cash,protectedCost=0,cost,homeRam,reset,snapshot,lastPurchase,now}) {
    if(![cash,protectedCost,cost,homeRam].every(Number.isFinite)||protectedCost<0||cost<=0||homeRam<=0||homeRam>=2**30)
        return {allow:false,reason:"invalid-reset-ram-quote"};
    if(cash-protectedCost<cost)return {allow:false,reason:"protected-batch"};
    if(lastPurchase?.nodeStart===reset.lastNodeReset&&lastPurchase?.augStart===reset.lastAugReset&&
        now>=lastPurchase.ts&&now-lastPurchase.ts<120000)return {allow:false,reason:"recent-expansion"};
    return evaluateInfrastructure({kind:"home",snapshot,reset,now,lastPurchase,cost,addedRam:homeRam,cash,reserve:0,homeRam});
}
export function checkResetHomeRam(ns,inputs) {
    return evaluateResetHomeRam({...inputs,reset:ns.getResetInfo(),now:Date.now(),
        snapshot:readJson(ns,infrastructureSnapshotFile),lastPurchase:readJson(ns,infrastructurePurchaseFile)});
}

// Pure investment policies; initial heuristics pending live calibration.
export function infiltrationCombatFloor(skills,security,cap) {
    if(!Number.isFinite(security)||!Number.isFinite(cap))return null;
    const stats=["strength","defense","dexterity","agility"].map(k=>Math.max(0,skills[k]||0));
    const required=Math.ceil(Math.pow(Math.max(0,(security-cap-(skills.intelligence||0)/1600)*250),1/0.9));
    const combatRequired=Math.max(0,required-(skills.charisma||0));
    if(stats.reduce((a,b)=>a+b,0)>=combatRequired)return 0;
    let lo=0,hi=Math.ceil(combatRequired);
    while(lo<hi){const mid=Math.floor((lo+hi)/2);
        if(stats.reduce((sum,s)=>sum+Math.max(mid,s),0)>=combatRequired)hi=mid;else lo=mid+1;}
    return lo;
}

export function chooseCombatInvestment({skills,candidates,companyHold=false,maxMs=180000}) {
    if(companyHold)return null;
    const valid=candidates.filter(c=>Number.isFinite(c.etaMs)&&c.etaMs>0&&c.etaMs<=maxMs&&c.target>(skills[c.stat]||0));
    const score=c=>(c.target-(skills[c.stat]||0))*(c.stat==="defense"&&skills.defense<100?2:1)/Math.max(1000,c.etaMs);
    return valid.sort((a,b)=>score(b)-score(a)||a.etaMs-b.etaMs)[0]||null;
}

export function chooseHarvestCandidate({offers,owned,cash,blocked=[]}) {
    const have=new Set(owned),failed=new Set(blocked);
    const eligible=offers.filter(o=>!failed.has(o.faction+"|"+o.name)&&
        (o.name==="NeuroFlux Governor"||!have.has(o.name))&&
        o.prereqs.every(p=>have.has(p))&&Number.isFinite(o.price)&&o.price>=0&&o.price<=cash&&o.rep>=o.requiredRep);
    return eligible.sort((a,b)=>Number(a.name==="NeuroFlux Governor")-Number(b.name==="NeuroFlux Governor")||
        a.price-b.price||a.name.localeCompare(b.name)||b.rep-a.rep)[0]||null;
}

export function nearHarvestEta({gap,repGain,elapsedMs,remainingMs}) {
    if(!Number.isFinite(gap)||gap<=0||repGain<=0||elapsedMs<=0)return null;
    const eta=gap*elapsedMs/repGain;
    return Number.isFinite(eta)&&eta<=20000&&eta+2000<=remainingMs?Math.ceil(eta):null;
}

// Optional gym work is a bounded investment, never an open-ended single-stat job.
// Prefer a balanced floor; defense receives the higher long-term cap for HP.
export function balancedCombatTargets(skills, requirement=null){
    const stats=["strength","defense","dexterity","agility"];
    const minimum=Math.min(...stats.map(k=>skills[k]??0));
    return stats.flatMap(stat=>{
        const current=skills[stat]??0;
        // Background gym time overlaps infiltration. Raise the balanced floor as skills grow,
        // rather than treating the first early-game milestone as a permanent cap.
        const cap=requirement??Math.max(stat==="defense"?200:100,minimum+25);
        const balanceCap=stat==="defense"&&minimum>=100?cap:Math.max(50,minimum+25);
        // Reach the shared early milestones before progressing much further.
        const milestone=current<50?50:current<100?100:Infinity;
        const target=Math.min(cap,balanceCap,current+25,milestone);
        return target>current?[{stat,target:Math.floor(target)}]:[];
    }).filter(x=>x.target>(skills[x.stat]??0));
}
export function backgroundCombatStopReason(plan,{skills,work,now,augStart}){
    if(!plan||plan.augStart!==augStart)return "stale-plan";
    if(work?.type!=="CLASS"||work.classType!==plan.gymStat||work.location!==plan.gym)return "work-changed";
    if(!Number.isFinite(plan.deadline)||!Number.isFinite(plan.target))return "invalid-plan";
    if((skills[plan.stat]??0)>=plan.target)return "target-reached";
    if(now>=plan.deadline)return "block-expired";
    return null;
}

 // Explicit opt-in is independent of the company/crime priority mode. Keep manual
 // legacy modes and specialised nodes unchanged.
export function boundedBackgroundCombatEnabled(options,ordinary){
    return !!ordinary && (!!options?.["bounded-background-combat"] ||
        (!!options?.["parallel-progression"]&&!options["crime-focus"]&&!options["invites-only"]&&
         !options["prioritize-invites"]&&!options["get-invited-to-every-faction"]));
}

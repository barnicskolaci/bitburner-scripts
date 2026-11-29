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

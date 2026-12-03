// Bitburner 3.0.1: API quotes are unsaturated. Learn demand from the actual victory screen.
export const demandFile="/Temp/infiltration-demand-v1.txt";
export function parseRewardQuote(text){
    const m=String(text??"").trim().match(/^\$?([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?(?:[eE][+-]?\d+)?)\s*([kmbtqQsSon]?)$/);
    if(!m)return null;
    const v=Number(m[1].replaceAll(",",""))*1000**["","k","m","b","t","q","Q","s","S","o","n"].indexOf(m[2]);
    return Number.isFinite(v)&&v>=0?v:null;
}
export function demandMultiplier(floors){return Math.max(0,Math.min(1,1-.001*floors*floors));}
export function decayFloors(floors,ms){return Math.max(0,floors)*Math.exp(-.00002*Math.max(0,ms));}
export function readDemand(ns,nodeStart,now=Date.now()){
    try{const d=JSON.parse(ns.read(demandFile)||"null");
        if(d?.nodeStart===nodeStart&&Number.isFinite(d.floors)&&d.floors>=0&&Number.isFinite(d.at)&&d.at<=now&&now-d.at<=300000)
            return decayFloors(d.floors,now-d.at);
    }catch{}return null;
}
export function observeDemand({prior,base,quoted,clearance,start,now}){
    if(![base,quoted,clearance,start,now].every(Number.isFinite)||base<=0||quoted<0||quoted>base*1.02||clearance<=0||start>now)return null;
    const ratio=Math.min(1,quoted/base);
    const floors=ratio===0?Math.max(Math.sqrt(1000),Number.isFinite(prior)?prior:0):Math.sqrt((1-ratio)/.001);
    return {floors:floors+clearance,at:start,ratio};
}
export async function recordDemand(ns,nodeStart,location,result){
    if(!result?.success)return null;
    const useRep=location?.reward?.tradeRep>0&&Number.isFinite(result.quotedRep);
    const base=useRep?location.reward.tradeRep:location?.reward?.sellCash;
    const quoted=useRep?result.quotedRep:result.quotedCash,start=result.marketStart;
    const d=observeDemand({prior:Number.isFinite(start)?readDemand(ns,nodeStart,start):null,base,quoted,clearance:location?.maxClearanceLevel,start,now:Date.now()});
    if(d)try{await ns.write(demandFile,JSON.stringify({...d,nodeStart}),"w");}catch{}
    return d;
}
export function rankRewardPlan({base,clearance,runMs,travelMs=0,travelCost=0,floors=null,remaining=Infinity,successRate=1}){
    if(!Number.isFinite(base)||base<=0||!Number.isFinite(runMs)||runMs<=0||!Number.isFinite(clearance)||clearance<=0)return null;
    const reliability=Number.isFinite(successRate)?Math.max(.2,Math.min(1,successRate)):1;
    if(Number.isFinite(remaining)&&remaining<=0)return null;
    let state=Number.isFinite(floors)?decayFloors(floors,travelMs):null;
    let elapsed=travelMs,total=0,runs=0,first=null,lastRate=0,lastReward=0;
    for(let i=0;i<(Number.isFinite(remaining)?16:8);i++){
        const need=Number.isFinite(remaining)?Math.max(0,remaining+travelCost-total):Infinity;
        if(need<=0)break;
        const choices=(state===null?[0]:[0,5000,10000,20000,30000]).map(wait=>{
            const f=state===null?null:decayFloors(state,wait);
            const reward=base*(f===null?1:demandMultiplier(f))*reliability;
            return {wait,reward,time:wait+runMs,f,rate:Math.min(need,reward)/(wait+runMs),finishes:reward>=need};
        });
        const c=choices.filter(c=>c.finishes).sort((a,b)=>a.time-b.time)[0]??choices.sort((a,b)=>b.rate-a.rate||a.wait-b.wait)[0];
        if(c.reward<=0){
            if(!first)first={wait:30000,reward:0,f:state};
            state=decayFloors(state,30000);elapsed+=30000;continue;
        }
        if(!first)first=c;
        total+=c.reward;elapsed+=c.time;runs++;lastRate=c.reward/c.time;lastReward=c.reward;
        state=c.f===null?null:decayFloors(c.f+clearance,runMs);
    }
    if(!first)return null;
    // Even extreme saturation must remain a recovery plan, not a no-target/crime fallback.
    if(!lastRate)return {waitMs:30000,nextReward:0,etaMs:Number.MAX_SAFE_INTEGER,rate:0,runs:1,
        demand:Number.isFinite(first.f)?demandMultiplier(first.f):null,travelMs};
    const net=Math.max(0,total-travelCost),tail=Number.isFinite(remaining)?Math.max(0,remaining-net):0;
    return {waitMs:first.wait,nextReward:first.reward,etaMs:Number.isFinite(remaining)?elapsed+tail/lastRate:null,rate:net/elapsed,
        runs:Math.max(1,Math.ceil(runs+tail/lastReward)),demand:first.f===null?null:demandMultiplier(first.f),travelMs};
}
export function chooseRewardLocation(locations,{mode,remaining=Infinity,currentCity,floors=null,runtime,successRate=()=>1}){
    const rows=locations.flatMap(i=>{
        const travel=i.location?.city!==currentCity;
        const p=rankRewardPlan({base:i.reward?.[mode],clearance:i.maxClearanceLevel,runMs:runtime(i),travelMs:travel?30000:0,
            travelCost:travel&&mode==="sellCash"?200000:0,floors,remaining,successRate:successRate(i)});
        return p?[{...i,marketPlan:p}]:[];
    });
    return rows.sort((a,b)=>(Number.isFinite(remaining)?a.marketPlan.etaMs-b.marketPlan.etaMs:b.marketPlan.rate-a.marketPlan.rate)||
        b.marketPlan.rate-a.marketPlan.rate||a.difficulty-b.difficulty)[0]??null;
}
// Spare XP is allowed during preparation, but only after sustained idle time and no scheduling failure.
export function allowSpareXp({xpOnly,hackOnly,failed,idleIterations,utilization,ceiling,topUpPending=false}){
    return !xpOnly&&!hackOnly&&!failed&&!topUpPending&&idleIterations>=10&&utilization<ceiling;
}
export function recoverSpareCeiling({current,requested,quietMs}){
    return quietMs>=60000?Math.min(requested,current+.02):current;
}

// A trusted manual stop is a request to inspect the game, not a progression failure.
// Browser-local marker deliberately avoids Netscript calls in DOM handlers.
export function inspectionPauseRemaining(now=Date.now()){
    try{
        const until=Number(eval("window").bbInspectionPauseUntil);
        return Number.isFinite(until)?Math.max(0,until-now):0;
    }catch{return 0;}
}
export function pauseForInspection(now=Date.now()){
    try{eval("window").bbInspectionPauseUntil=now+300000;}catch{}
}
export function resumeAfterInspection(){
    try{delete eval("window").bbInspectionPauseUntil;}catch{}
}
export function isManualInfiltrationCancel(event){
    if(!event.isTrusted)return false;
    const button=event.target?.closest?.("button");
    const label=button?.textContent?.trim();
    return label==="Cancel Infiltration"||(label==="Cancel"&&
        !!button.closest(".MuiContainer-root")?.querySelector("h4")?.textContent?.startsWith("Infiltrating "));
}

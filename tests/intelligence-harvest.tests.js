import { main } from "../intelligence-harvest.js";
async function simulate({victory=true,failA=false,expired=false,phase="final",pillQueued=true,node=5,exclusions={},augStart=456,daedalusMet=true}={}) {
    let cash=100,joined=["F"],owned=phase==="pre-pill"&&pillQueued?["The Red Pill"]:[],attempts=[],writes={};
    const initialOwned=owned.length;
    const prices={A:5,B:15,C:10,"NeuroFlux Governor":1};
    const installedList=Array.from({length:daedalusMet?30:3},(_,i)=>"X"+i);
    const ns={args:[Date.now()+(expired?-1:30000),123,phase,augStart,JSON.stringify(exclusions)],getResetInfo:()=>({lastNodeReset:123,lastAugReset:456,currentNode:node}),
        serverExists:()=>true,hasRootAccess:()=>true,getServerRequiredHackingLevel:()=>2500,
        getPlayer:()=>({skills:{hacking:victory?2600:100},factions:joined,money:cash}),
        sleep:async()=>{},write:(p,v)=>{if(p.startsWith("/Temp/intelligence-harvest-result"))writes[p]=JSON.parse(v);},read:()=>"",print:()=>{},pid:1,
        singularity:{
        checkFactionInvitations:()=>["G"],joinFaction:f=>(joined.push(f),true),
        getFactionRep:()=>100,getAugmentationsFromFaction:f=>f==="F"?["A","B","C","NeuroFlux Governor"]:["B"],
        getAugmentationPrereq:n=>n==="C"?["A"]:[],getAugmentationStats:n=>({A:{hacking_exp:1.2},B:{hacking:1.05}})[n]??{strength:1.5},getAugmentationRepReq:()=>100,
        getAugmentationPrice:n=>prices[n]*2**(owned.length-initialOwned),getOwnedAugmentations:(queued)=>queued?[...owned]:installedList,
        getCurrentWork:()=>null,purchaseAugmentation:(f,n)=>{attempts.push(f+"|"+n);if(failA&&n==="A")return false;
            const cost=prices[n]*2**(owned.length-initialOwned);if(cost>cash)throw Error("overbudget");cash-=cost;owned.push(n);return true;}
    }};
    await main(ns);return {owned,attempts,joined,cash,result:writes["/Temp/intelligence-harvest-result.txt"]};
}
export async function runTests() {
    const a=await simulate(),b=await simulate({failA:true}),c=await simulate({victory:false}),d=await simulate({expired:true}),
        e=await simulate({phase:"pre-pill",victory:false}),f=await simulate({phase:"pre-pill",pillQueued:false,victory:false});
    if(a.owned[0]!=="B"||a.owned[1]!=="A"||a.owned[2]!=="C"||!a.owned.includes("NeuroFlux Governor")||
        a.result.estimatedIntelligenceXp!==15*a.owned.length+7.5)throw Error("purchase integration "+JSON.stringify(a));
    if(b.owned.includes("A")||b.owned.includes("C")||b.attempts.filter(x=>x==="F|A").length!==1||!b.owned.includes("B"))
        throw Error("failure integration "+JSON.stringify(b));
    if(c.attempts.length||c.joined.length!==1)throw Error("victory gate");
    if(d.attempts.length||d.joined.length!==1)throw Error("deadline gate");
    if(e.owned[0]!=="The Red Pill"||!e.owned.includes("A")||e.result.phase!=="pre-pill")throw Error("pre-pill purchase gate");
    if(f.attempts.length||f.joined.length!==1)throw Error("missing pill gate");
    const g=await simulate({phase:"pre-reset",victory:false});
    if(!g.owned.includes("A")||g.owned.includes("C")||!g.result.completed||g.result.phase!=="pre-reset")throw Error("ordinary reset sweep");
    const k=await simulate({phase:"pre-reset",victory:false,daedalusMet:false});
    if(!k.owned.includes("C"))throw Error("filler augs before Daedalus count "+JSON.stringify(k.owned));
    const h=await simulate({phase:"pre-reset",node:8});
    if(h.attempts.length||h.result.reason!=="specialized-route")throw Error("specialized reset gate");
    const i=await simulate({phase:"pre-reset",exclusions:{augs:["A","NeuroFlux Governor"],factions:["G"]}});
    if(i.owned.join()!=="B"||i.joined.includes("G"))throw Error("explicit exclusions/prereq");
    const j=await simulate({phase:"pre-reset",augStart:1});
    if(j.attempts.length||j.result.reason!=="augmentation-cycle-mismatch")throw Error("cycle guard");
    return 10;
}
console.log(await runTests()+" intelligence worker tests passed");

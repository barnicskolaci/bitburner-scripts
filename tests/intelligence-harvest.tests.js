import { main } from "../intelligence-harvest.js";
async function simulate({victory=true,failA=false,expired=false,phase="final",pillQueued=true}={}) {
    let cash=100,joined=["F"],owned=phase==="pre-pill"&&pillQueued?["The Red Pill"]:[],attempts=[],writes={};
    const initialOwned=owned.length;
    const prices={A:5,B:15,C:10,"NeuroFlux Governor":1};
    const ns={args:[Date.now()+(expired?-1:30000),123,phase,456],getResetInfo:()=>({lastNodeReset:123,lastAugReset:456,currentNode:5}),
        serverExists:()=>true,hasRootAccess:()=>true,getServerRequiredHackingLevel:()=>2500,
        getPlayer:()=>({skills:{hacking:victory?2600:100},factions:joined,money:cash}),
        sleep:async()=>{},write:(p,v)=>{if(p.startsWith("/Temp/intelligence-harvest-result"))writes[p]=JSON.parse(v);},read:()=>"",print:()=>{},pid:1,
        singularity:{
        checkFactionInvitations:()=>["G"],joinFaction:f=>(joined.push(f),true),
        getFactionRep:()=>100,getAugmentationsFromFaction:f=>f==="F"?["A","B","C","NeuroFlux Governor"]:["B"],
        getAugmentationPrereq:n=>n==="C"?["A"]:[],getAugmentationRepReq:()=>100,
        getAugmentationPrice:n=>prices[n]*2**(owned.length-initialOwned),getOwnedAugmentations:(queued)=>queued?[...owned]:[],
        getCurrentWork:()=>null,purchaseAugmentation:(f,n)=>{attempts.push(f+"|"+n);if(failA&&n==="A")return false;
            const cost=prices[n]*2**(owned.length-initialOwned);if(cost>cash)throw Error("overbudget");cash-=cost;owned.push(n);return true;}
    }};
    await main(ns);return {owned,attempts,joined,cash,result:writes["/Temp/intelligence-harvest-result.txt"]};
}
export async function runTests() {
    const a=await simulate(),b=await simulate({failA:true}),c=await simulate({victory:false}),d=await simulate({expired:true}),
        e=await simulate({phase:"pre-pill",victory:false}),f=await simulate({phase:"pre-pill",pillQueued:false,victory:false});
    if(a.owned[0]!=="A"||a.owned[1]!=="C"||!a.owned.includes("NeuroFlux Governor")||
        a.result.estimatedIntelligenceXp!==15*a.owned.length+7.5)throw Error("purchase integration "+JSON.stringify(a));
    if(b.owned.includes("A")||b.owned.includes("C")||b.attempts.filter(x=>x==="F|A").length!==1||!b.owned.includes("B"))
        throw Error("failure integration "+JSON.stringify(b));
    if(c.attempts.length||c.joined.length!==1)throw Error("victory gate");
    if(d.attempts.length||d.joined.length!==1)throw Error("deadline gate");
    if(e.owned[0]!=="The Red Pill"||!e.owned.includes("A")||e.result.phase!=="pre-pill")throw Error("pre-pill purchase gate");
    if(f.attempts.length||f.joined.length!==1)throw Error("missing pill gate");
    return 6;
}
console.log(await runTests()+" intelligence worker tests passed");

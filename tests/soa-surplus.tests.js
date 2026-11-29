import { main } from "../soa-surplus.js";
import { soaNames } from "../soa-policy.js";
async function simulate({cash=391e9,rep=1e6,pill=false,fail=false,node=5,donation=0,external=0,expired=false,stockFailure=false}={}) {
    const owned=["SoA - phyzical WKS harmonizer",...(pill?["The Red Pill"]:[])];
    let attempts=0,result=null,spend=0;
    const count=()=>owned.filter(a=>a.startsWith("SoA - ")).length;
    const price=()=>1e6*7**count(), required=()=>1e4*1.3**count();
    const ns={args:[123,456,donation,external,Date.now()+(expired?-100:5000)],
        getResetInfo:()=>({currentNode:node,lastNodeReset:123,lastAugReset:456}),
        getPlayer:()=>({money:cash,skills:{intelligence:58},factions:["Daedalus","Shadows of Anarchy"]}),
        read:()=>"",sleep:async()=>{},write:async(p,v)=>{if(p==="/Temp/soa-surplus-result.txt")result=JSON.parse(v);},
        pid:1,singularity:{
            getOwnedAugmentations:()=>[...owned],getAugmentationPrice:n=>n==="The Red Pill"?0:price(),
            getFactionRep:()=>rep,getAugmentationsFromFaction:()=>[...soaNames,"The Red Pill"],
            getAugmentationRepReq:()=>required(),getAugmentationPrereq:()=>[],
            purchaseAugmentation:(f,n)=>{attempts++;if(fail)return false;
                if(cash<price()||rep<required()||owned.includes(n))throw Error("invalid simulated purchase");
                cash-=price();spend+=price();owned.push(n);return true;}
        }};
    let settlements=0;
    await main(ns,async()=>{settlements++;return {ok:!stockFailure,reason:stockFailure?"positions-remain":"liquidated"};});
    return {owned,attempts,result,cash,spend,settlements};
}
export async function runTests(){
    const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
    const a=await simulate();
    assert(a.attempts===5&&a.spend===19607000000&&a.result.estimatedIntelligenceXp===75,"scaling and 10% cap");
    const b=await simulate({rep:15000});
    assert(b.attempts===1,"rep changes on next purchase");
    const c=await simulate({cash:100e9+6e6});
    assert(c.attempts===0,"cash floor");
    const d=await simulate({cash:150e9,donation:50e9});
    assert(d.attempts===0,"donation floor");
    const e=await simulate({external:391e9});
    assert(e.attempts===0,"external reserve");
    const f=await simulate({pill:true});
    assert(f.attempts===0,"pill already secured");
    const g=await simulate({fail:true});
    assert(g.attempts===1&&g.result.bought.length===0,"purchase failure stops");
    const h=await simulate({node:8}), i=await simulate({expired:true});
    assert(h.attempts===0&&i.attempts===0,"special node and expired guards");
    const j=await simulate({stockFailure:true});
    assert(j.attempts===0&&j.settlements===1&&!j.result.completed,"stock failure prevents purchase");
    assert(a.settlements===1&&c.settlements===0,"settle once and only for ready offer");
    return 11;
}
console.log(await runTests()+" SoA worker tests passed");

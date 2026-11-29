import { harvestReclaimable, launchHarvestWorker, runHarvestPass } from "../harvest-launch.js";
function mock({missing=[],ram=20,free=10,fail=0,processes=[],result=null,max=100,throws=false}={}){
    let n=0,killed=[],writes={},alive=false;
    const ns={getServerMaxRam:()=>max,getServerUsedRam:()=>max-free,fileExists:p=>!missing.includes(p),getScriptRam:()=>ram,
        ps:()=>processes.filter(p=>!killed.includes(p.pid)),kill:p=>{killed.push(p);free+=15;alive=false;return true;},
        run:()=>{n++;if(throws)throw Error("run error");if(n<=fail||free<ram)return 0;alive=true;return 99;},
        sleep:async()=>{if(alive){alive=false;if(result)writes.result=JSON.stringify(result);}},isRunning:()=>alive,
        write:async(p,v)=>{writes[p]=v;},read:p=>writes[p]??""};
    return {ns,killed,attempts:()=>n};
}
export async function runTests(){
    let n=0;const ok=(v,m)=>{if(!v)throw Error(m);n++;};
    const args={script:"worker.js",dependencies:["dep.js"],args:[],deadline:Date.now()+10000};
    const xp={filename:"Remote/weak-target.js",args:[0,0,0,"weakenForXp"],pid:1};
    const money={filename:"/Remote/hack-target.js",args:[],pid:2};
    const unrelated={filename:"custom.js",args:[0,0,0,"weakenForXp"],pid:3};
    ok(harvestReclaimable(xp)&&!harvestReclaimable(money)&&!harvestReclaimable(unrelated,true),"reclaim rules");
    let m=mock({missing:["dep.js"]});let a=await launchHarvestWorker(m.ns,args);ok(a.reason==="missing-files"&&m.attempts()===0,"missing dependency");
    m=mock({ram:0});a=await launchHarvestWorker(m.ns,args);ok(a.reason==="compile-or-ram-lookup-failed","compile");
    m=mock({ram:101});a=await launchHarvestWorker(m.ns,args);ok(a.reason==="worker-exceeds-home-capacity","capacity");
    m=mock({processes:[money,xp,unrelated]});a=await launchHarvestWorker(m.ns,args);ok(a.pid===99&&m.killed.join()==="1","safe XP reclaim");
    m=mock({processes:[money,unrelated]});a=await launchHarvestWorker(m.ns,args);ok(!a.pid&&m.killed.length===0&&a.reason==="insufficient-free-ram","no ordinary reclaim before pill");
    m=mock({processes:[money,unrelated]});a=await launchHarvestWorker(m.ns,{...args,final:true});ok(a.pid===99&&m.killed.join()==="2","final reclaim");
    m=mock({free:50,fail:2});a=await launchHarvestWorker(m.ns,args);ok(a.pid===99&&a.attempts===3,"retry");
    m=mock({free:50,throws:true});a=await launchHarvestWorker(m.ns,args);ok(!a.pid&&a.error.includes("run error"),"run exception");
    m=mock();a=await launchHarvestWorker(m.ns,{...args,deadline:Date.now()-1});ok(a.attempts===0&&a.reason==="deadline-before-launch","deadline");
    m=mock({free:50,result:{nodeStart:1,phase:"final",completed:true,reason:"exhausted-ready-offers",bought:[{name:"A"}]}});
    let p=await runHarvestPass(m.ns,{...args,resultFile:"result",expected:{nodeStart:1,phase:"final"}});ok(p.completed&&p.result.bought.length===1,"completed");
    m=mock({free:50,result:{nodeStart:2,completed:true}});p=await runHarvestPass(m.ns,{...args,resultFile:"result",expected:{nodeStart:1}});ok(!p.completed&&p.reason==="worker-exited-without-result","stale result");
    m=mock({free:50,result:{nodeStart:1,completed:false,reason:"pill-not-purchased"}});p=await runHarvestPass(m.ns,{...args,resultFile:"result",expected:{nodeStart:1}});ok(!p.completed&&p.reason==="pill-not-purchased","worker rejected");
    return n;
}
console.log(await runTests()+" harvest launch tests passed");

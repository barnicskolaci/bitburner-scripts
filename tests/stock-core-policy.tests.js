import {parseStockPositions,stockDirection,stockTargetBoost,choosePromotion} from "../stock-influence-policy.js";
import {homeWeakThreads,evaluateHomeCore,measureInfrastructureUsage,tryUpgradeHomeCore} from "../infrastructure-policy.js";
let n=0;function ok(v,m){if(!v)throw Error(m);n++;}
const raw={lastUpdate:1000,positions:{A:{server:"alpha",position:"long",shares:100,value:1000,forecast:.8},B:{server:"beta",position:"short",shares:100,value:2000,forecast:.2},C:{server:"gamma",position:"none",shares:0,value:0},D:{server:null,position:"long",shares:100,value:3000,forecast:.6}}};
const p=parseStockPositions(raw,1001);
ok(p.length===3,"actual positions including unmapped");ok(stockDirection(p,"alpha","grow")&&!stockDirection(p,"alpha","hack"),"long direction");
ok(stockDirection(p,"beta","hack")&&!stockDirection(p,"beta","grow"),"short direction");
ok(!stockDirection(p,"gamma","grow"),"no position");
ok(!stockDirection([{...p[0],forecast:.1}],"alpha","grow"),"adverse forecast");
ok(parseStockPositions(raw,31001).length===0,"stale");ok(parseStockPositions({...raw,paused:true},1001).length===0,"paused");
ok(parseStockPositions("invalid",1001).length===0,"invalid");ok(stockTargetBoost(p,"beta")>stockTargetBoost(p,"alpha")&&stockTargetBoost(p,"beta")<=1.25,"bounded priority");
ok(choosePromotion(p).symbol==="B","largest aligned exposure");ok(choosePromotion([{...p[0],forecast:.51}])===null,"neutral volatility avoided");
ok(homeWeakThreads(17,2)===16,"core factor");ok(homeWeakThreads(1,8)===1,"minimum thread");ok(homeWeakThreads(100,1)===100,"one core");
for(let cores=1;cores<=8;cores++)for(let t=1;t<=500;t++)ok(homeWeakThreads(t,cores)*(1+(cores-1)/16)>=t,"no underweaken");
const reset={lastNodeReset:1,lastAugReset:2},s={nodeStart:1,augStart:2,ts:1000,homeCores:1,homeWeakenRam:1000,homeGrowRam:1000,networkRam:10000,mode:"normal",conservativeIncomeRate:1e9};
const a={cash:1e12,cost:1e9,cores:1,snapshot:s,reset,now:1001};
ok(evaluateHomeCore(a).allow,"payback");ok(evaluateHomeCore({...a,protectedCost:1e12}).reason==="protected-cash","core protects batch");
ok(evaluateHomeCore({...a,snapshot:{...s,homeWeakenRam:0}}).reason==="no-measured-home-weaken-work","no use");
ok(evaluateHomeCore({...a,cores:2}).reason==="stale-or-mismatched-sample","new count");
ok(evaluateHomeCore({...a,now:200000}).reason==="stale-or-mismatched-sample","old snapshot");
ok(evaluateHomeCore({...a,lastCore:{nodeStart:1,augStart:2,ts:1000}}).reason==="recent-core-upgrade","cooldown");
const highIncome={...a,snapshot:{...s,conservativeIncomeRate:1e11}};
ok(evaluateHomeCore({...highIncome,cost:1e11}).allow,"10% surplus permitted");
ok(evaluateHomeCore({...highIncome,cost:3e11}).allow,"30% boundary permitted");
ok(evaluateHomeCore({...highIncome,cost:3e11+1}).reason==="cash-fraction-limit","above 30% rejected");
ok(evaluateHomeCore({...highIncome,protectedCost:5e11,cost:15e10}).allow,"30% after protected batch");
ok(evaluateHomeCore({...highIncome,protectedCost:5e11,cost:15e10+1}).reason==="cash-fraction-limit","cap applies to surplus not total");
ok(evaluateHomeCore({...a,cost:1e11}).reason==="payback-too-long","payback still enforced");
const usage=measureInfrastructureUsage([{name:"home",capacity:100,used:90,processes:[{filename:"Remote/weak-target.js",threads:10,args:[0,0,0,"Batch 1"]},{filename:"Remote/weak-target.js",threads:20,args:[0,0,0,"weakenForXp"]},{filename:"Remote/grow-target.js",threads:10,args:[0,0,0,"prep"]}]}],{"weak-target.js":2,"grow-target.js":2});
ok(usage.homeWeakenRam===20&&usage.homeGrowRam===20,"exclude XP");
// Exercise real purchase helper with mock game state and shared lease.
const now=Date.now(),files={"/Temp/infrastructure-roi.txt":JSON.stringify({...s,ts:now})},events=[];
let cash=1e12,cores=1,purchases=0;
const ns={pid:9,getResetInfo:()=>reset,getServerMoneyAvailable:()=>cash,read:f=>files[f]??"",
    write:async(f,v)=>{files[f]=v;},rm:f=>{delete files[f];}};
const query=async(ns,code,file,args)=>{
    if(!args){
        ok(file==="/Temp/home-core-upgrade-quote-v1.txt","immutable core quote filename");
        return [cores,1e9];
    }
    ok(file==="/Temp/home-core-upgrade-purchase-v1.txt","distinct immutable purchase filename");
    if(cores!==args[0]||cash-args[2]<args[1])return false;
    cores++;cash-=args[1];purchases++;return true;
};
ok(await tryUpgradeHomeCore(ns,query,{protectedCost:9e11,resetMode:true,record:(event,fields)=>events.push({event,...fields})}),"actual purchase path");
ok(cores===2&&purchases===1&&events.some(e=>e.event==="home_core_upgrade"&&e.previousCores===1&&e.cores===2),"confirmed core log");
ok(!await tryUpgradeHomeCore(ns,query,{resetMode:true}),"duplicate purchase prevented");
ok(!files["/Temp/infrastructure-purchase-lease.txt"],"lease released");
console.log(n+" stock/core assertions passed");

import { liquidateAugmentationStocks } from "../helpers.js";
import { evaluateResetHomeRam } from "../infrastructure-policy.js";
let n=0;
const ok=(b,m)=>{if(!b)throw Error(m);n++;};
const reset={lastNodeReset:1,lastAugReset:2};
const s={nodeStart:1,augStart:2,ts:100000,homeRam:8192,networkRam:32768,mode:"normal",productiveUtilization:.92,pressure:true,priorPressure:true,conservativeIncomeRate:1e9};
const a={cash:1e12,protectedCost:8e11,cost:25e9,homeRam:8192,reset,snapshot:s,now:100000};
ok(evaluateResetHomeRam(a).allow,"affordable positive ROI before optional spend");
ok(evaluateResetHomeRam({...a,protectedCost:98e10}).reason==="protected-batch","protect core batch");
ok(evaluateResetHomeRam({...a,snapshot:{...s,productiveUtilization:.3}}).reason==="no-sustained-productive-pressure","no unproductive upgrade");
ok(evaluateResetHomeRam({...a,snapshot:null}).reason==="missing-or-stale-scheduler","no fresh sample");
ok(evaluateResetHomeRam({...a,homeRam:4096,snapshot:null}).reason==="missing-or-stale-scheduler","no ROI waiver at reset without a measured target");
ok(evaluateResetHomeRam({...a,lastPurchase:{nodeStart:1,augStart:2,ts:99000}}).reason==="recent-expansion","one upgrade");
ok(evaluateResetHomeRam({...a,cost:2e11,protectedCost:7e11}).reason==="cash-fraction-limit","cash cap");
// 2026-12-07 BN9 WD reset: $1.6T after liquidation, $7.5b batch, 4->8TB $158.6b, hybrid lane not saturated.
const wd={...a,cash:1606e9,protectedCost:7.5e9,cost:158.6e9,homeRam:4096,snapshot:{...s,homeRam:4096,productiveUtilization:.48}};
ok(evaluateResetHomeRam(wd).reason==="reset-surplus-permanent-ram","permanent RAM within 10% of swept surplus");
ok(evaluateResetHomeRam({...wd,cash:1400e9}).reason==="no-sustained-productive-pressure","over 10% still needs ROI");
ok(evaluateResetHomeRam({...wd,lastPurchase:{nodeStart:1,augStart:2,ts:99000}}).reason==="recent-expansion","waiver keeps one-upgrade guard");
function mock({positions=[2,0],pid=1,throws=false,expired=false}={}){
    let p=0,launches=0,alive=false,files={};
    const ns={pid:8,read:f=>files[f]??"",write:async(f,v)=>{files[f]=v;},run:()=>{launches++;alive=!!pid;return pid;},
        isRunning:()=>alive,kill:()=>{alive=false;},sleep:async()=>{alive=false;}};
    return {ns,count:async()=>{if(throws)throw Error("query");return positions[Math.min(p++,positions.length-1)];},
        launches:()=>launches,deadline:Date.now()+(expired?-1:30000),files};
}
for(const [opts,expected,launches] of [[{},"liquidated",1],[{positions:[0]},"no-positions",0],
    [{positions:[2,1]},"positions-remain-or-unverified",1],[{pid:0},"liquidator-launch-failed",1],
    [{positions:[null]},"positions-unverified",0],[{throws:true},"liquidation-error",0],[{expired:true},"deadline",0]]){
    const m=mock(opts),v=await liquidateAugmentationStocks(m.ns,m.deadline,m.count);
    ok(v.reason===expected&&m.launches()===launches,expected);
    ok(v.ok===["liquidated","no-positions"].includes(expected),"settlement confirmation");
}
console.log(n+" reset spending policy checks passed");

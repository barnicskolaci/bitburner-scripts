import { grossIncomeRate, estimateMarginalAug, evaluateEconomicReset } from "../early-cycle-policy.js";

const fail=(m)=>{throw new Error(m);};
// Excludes total and casino, ignores expenses, needs at least a minute of data.
const src={total:60e9,casino:10e9,infiltration:47e9,darknet:3e9,class:-1e6,hospitalization:-2e6,hacking:0};
const r=grossIncomeRate(src,372000);
if(Math.abs(r-50e9*1000/372000)>1)fail("gross rate "+r);
if(grossIncomeRate(src,30000)!==null)fail("short window must be null");
if(grossIncomeRate(null,372000)!==null)fail("null sources must be null");

// BN11.2 2026-12-08 07:52:24: 1-aug install after 6 min because the net-wealth rate was $55k/s
// while infiltration was earning ~$47b per cash run. Same inputs, gross rate: keep collecting.
const base={name:"Neural Accelerator",price:44080868971,totalCost:46830868971,batchCost:2750000000,
  budget:40757624911,repEtaMs:0,queueMultiplier:1.9,queued:4,postResetRepEtaMs:0,rejoinMs:120000,gain:1.036};
const at=(rate)=>evaluateEconomicReset({eligible:true,ageMs:373028,ready:1,gain:1.036,
  candidates:[estimateMarginalAug({...base,rate})]});
if(!at(55163).install)fail("net-rate replay should reproduce the install");
const g=at(r);
if(g.install)fail("gross-rate replay should not install: "+g.reason);
console.log("4 economic funding-rate tests passed");

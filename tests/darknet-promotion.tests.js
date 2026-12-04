import {inspectPromotionInputs,freshPromotionStatus,choosePromotion} from "../stock-influence-policy.js";
import {launchStockHelper} from "../darknet.js";
let n=0;const ok=(x,m)=>{if(!x)throw Error(m);n++;};
const raw={lastUpdate:1000,positions:{A:{position:"long",shares:10,value:100,forecast:.7}}};
ok(inspectPromotionInputs("",1001).reason==="positions-missing","missing");
ok(inspectPromotionInputs("bad",1001).reason==="positions-invalid","invalid");
ok(inspectPromotionInputs(raw,32000).reason==="positions-stale","stale");
ok(inspectPromotionInputs({...raw,paused:true},1001).reason==="positions-paused","paused");
ok(inspectPromotionInputs({...raw,positions:{}},1001).reason==="no-held-positions","empty");
ok(choosePromotion(inspectPromotionInputs(raw,1001).positions).symbol==="A","eligible");
ok(!choosePromotion(inspectPromotionInputs({...raw,positions:{A:{...raw.positions.A,forecast:.6}}},1001).positions),"neutral");
ok(freshPromotionStatus({pid:4,ts:1000},4,1001)?.pid===4,"fresh");
ok(!freshPromotionStatus({pid:4,ts:1000},5,1001),"old worker");
ok(!freshPromotionStatus({pid:4,ts:1000},4,200000),"stale worker");
function fixture({free=32,ram=4,pid=9,old=null,missing=false}={}){
  let killed=0,launched=[];
  const ns={fileExists:()=>!missing,ps:()=>old&&killed===0?[old]:[],kill:()=>{killed++;return true;},
    getScriptRam:()=>ram,getServerMaxRam:()=>free,getServerUsedRam:()=>0,
    exec:(...a)=>{launched.push(a);return pid;},print:()=>{}};
  return {ns,launched,killed:()=>killed};
}
const options={"stock-promotion-interval":60000};
for(const [o,copy,reason] of [[{missing:true},true,"missing-home-file"],[{},false,"copy-failed"],[{free:2},true,"insufficient-ram"],[{ram:0},true,"invalid-script-ram"],[{pid:0},true,"exec-rejected"],[{},true,"started"]]){
 const f=fixture(o),v=await launchStockHelper(f.ns,options,"darkweb","darknet-stock.js",copy,{});
 ok(v.reason===reason,reason);
}
const old={filename:"darknet-stock.js",pid:2,args:[],threads:1};
const f=fixture({old,free:1000});let v=await launchStockHelper(f.ns,options,"darkweb","darknet-stock.js",true,{});
ok(f.killed()===1&&v.threads===1&&f.launched[0].includes("--promotion-v2"),"upgrade remote worker, single thread");
const g=fixture({old:{...old,args:["--promotion-v2"]}});v=await launchStockHelper(g.ns,options,"darkweb","darknet-stock.js",true,{});
ok(v.reason==="running"&&!g.killed()&&!g.launched.length,"retain current worker");
const reserved=fixture({free:8,ram:4});
v=await launchStockHelper(reserved.ns,options,"darkweb","darknet-stock.js",true,{},6);
ok(v.reason==="insufficient-ram"&&!reserved.launched.length,"preserve crawler launch RAM");
const disabled=fixture();
v=await launchStockHelper(disabled.ns,{"disable-stock-promotion":true},"darkweb","darknet-stock.js",true,{});
ok(v.reason==="disabled"&&!disabled.launched.length,"disabled option");
console.log(n+" Darknet promotion diagnostic checks passed");

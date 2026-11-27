
/** @param {NS} ns */
const MIN_EXPOSURE=1000000000;
const MIN_EDGE=0.075;
export async function main(ns) {
  ns.disableLog('ALL');
  while(true) {
    try {
      if(!ns.stock.hasTixApiAccess() || !ns.stock.has4SDataTixApi()) {
        await ns.sleep(20000);continue;
      }
      const ranked=[];
      for(const sym of ns.stock.getSymbols()) {
        const p=ns.stock.getPosition(sym);
        const total=p[0]+p[2];
        if(total<=0)continue;
        const f=ns.stock.getForecast(sym);
        if(p[0]>0 && f<0.5+MIN_EDGE)continue;
        if(p[2]>0 && f>0.5-MIN_EDGE)continue;
        const exposure=total*ns.stock.getPrice(sym);
        if(exposure<MIN_EXPOSURE)continue;
        ranked.push({sym,score:exposure*Math.abs(f-0.5)*ns.stock.getVolatility(sym)});
      }
      ranked.sort((a,b)=>b.score-a.score);
      if(ranked.length) {
        const r=await ns.dnet.promoteStock(ranked[0].sym);
        if(r?.success)await ns.writePort(19,JSON.stringify({kind:'promotion',from:ns.getHostname(),sym:ranked[0].sym,at:Date.now()}));
      }else await ns.sleep(12000);
    }catch {await ns.sleep(15000);}
  }
}


/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  while(true) {
    try {
      const r=await ns.dnet.phishingAttack();
      if(r?.success)await ns.writePort(19,JSON.stringify({kind:'phish',from:ns.getHostname(),at:Date.now(),message:String(r.message||'').slice(0,160)}));
    }catch {await ns.sleep(5000);}
  }
}


/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  const host=ns.getHostname();
  try {
    const used=ns.dnet.getStasisLinkedServers();
    if(used.includes(host)||used.length>=ns.dnet.getStasisLinkLimit())return;
    const r=ns.dnet.setStasisLink(true);
    if(r?.success||r===true)await ns.writePort(19,JSON.stringify({kind:'stasis',host,from:host,at:Date.now()}));
  }catch{}
}


export async function main(ns) {
  const target = String(ns.args[0]);
  const finish = Number(ns.args[1]);
  const duration = ns.getHackTime(target);
  await ns.hack(target, {
    additionalMsec: Math.max(0, finish - Date.now() - duration),
    stock: ns.args[4] === true
  });
}
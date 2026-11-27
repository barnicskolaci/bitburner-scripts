
export async function main(ns) {
  const target = String(ns.args[0]);
  const finish = Number(ns.args[1]);
  const duration = ns.getWeakenTime(target);
  await ns.weaken(target, {
    additionalMsec: Math.max(0, finish - Date.now() - duration),
    stock: ns.args[4] === true
  });
}
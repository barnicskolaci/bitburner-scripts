
export async function main(ns) {
  ns.disableLog("ALL");

  const target = String(ns.args[0]);
  const action = String(ns.args[1]);
  const influence = ns.args[2] === true;

  if (action === "hack") {
    await ns.hack(target, { stock: influence });
  } else if (action === "grow") {
    await ns.grow(target, { stock: influence });
  } else if (action === "weaken") {
    await ns.weaken(target);
  }
}

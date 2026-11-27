
/** @param {NS} ns */
export async function main(ns) {
  const MAX_PAYBACK = 30 * 60;
  const CASH_RESERVE = 100_000;
  const CHECK_EVERY = 5_000;

  ns.disableLog("ALL");
  ns.tprint("Hacknet auto-buyer started.");

  while (true) {
    const budget = ns.getServerMoneyAvailable("home") - CASH_RESERVE;
    let best = null;

    function consider(label, cost, extraIncome, buy) {
      if (!Number.isFinite(cost) || cost <= 0 || extraIncome <= 0) return;

      const payback = cost / extraIncome;

      if (cost > budget || payback > MAX_PAYBACK) return;

      if (!best || payback < best.payback) {
        best = { label, cost, payback, buy };
      }
    }

    for (let i = 0; i < ns.hacknet.numNodes(); i++) {
      const stats = ns.hacknet.getNodeStats(i);
      const prod = stats.production;

      consider(
        `Node ${i}: level`,
        ns.hacknet.getLevelUpgradeCost(i, 1),
        prod / stats.level,
        () => ns.hacknet.upgradeLevel(i, 1)
      );

      consider(
        `Node ${i}: RAM`,
        ns.hacknet.getRamUpgradeCost(i, 1),
        prod * (Math.pow(1.035, stats.ram) - 1),
        () => ns.hacknet.upgradeRam(i, 1)
      );

      consider(
        `Node ${i}: core`,
        ns.hacknet.getCoreUpgradeCost(i, 1),
        prod / (stats.cores + 5),
        () => ns.hacknet.upgradeCore(i, 1)
      );
    }

    if (ns.hacknet.numNodes() < ns.hacknet.maxNumNodes()) {
      let freshIncome = 1.5 * ns.getHacknetMultipliers().production;

      if (ns.hacknet.numNodes() > 0) {
        const sample = ns.hacknet.getNodeStats(0);

        freshIncome = sample.production /
          (sample.level *
          Math.pow(1.035, sample.ram - 1) *
          ((sample.cores + 5) / 6));
      }

      consider(
        "New Hacknet node",
        ns.hacknet.getPurchaseNodeCost(),
        freshIncome,
        () => ns.hacknet.purchaseNode() !== -1
      );
    }

    if (best && best.buy()) {
      ns.tprint(
        `Bought ${best.label} for $${Math.round(best.cost).toLocaleString()}` +
        ` (payback ~${(best.payback / 60).toFixed(1)} min)`
      );
    }

    await ns.sleep(CHECK_EVERY);
  }
}

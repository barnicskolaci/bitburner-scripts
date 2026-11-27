
/** @param {NS} ns */
export async function main(ns) {
  const RESERVE = 1_000_000;
  const START_RAM = 64;
  const CHECK_INTERVAL = 30_000;

  ns.disableLog("ALL");
  ns.tprint("Cloud server manager started.");

  while (true) {
    const servers = ns.cloud.getServerNames();
    const limit = ns.cloud.getServerLimit();
    const maxRam = ns.cloud.getRamLimit();
    const budget =
      ns.getServerMoneyAvailable("home") - RESERVE;

    let purchased = false;

    if (budget > 0) {
      // Buy new servers until reaching the limit.
      if (servers.length < limit) {
        const ram = Math.min(START_RAM, maxRam);
        const cost = ns.cloud.getServerCost(ram);

        if (cost <= budget) {
          const host = ns.cloud.purchaseServer(
            "cloud-auto", ram
          );

          if (host) {
            ns.tprint(`Purchased ${host}: ${ram} GB`);
            purchased = true;
          }
        }
      }

      // Otherwise, upgrade the smallest servers first.
      if (!purchased) {
        const candidates = servers
          .map(host => ({
            host,
            ram: ns.getServerMaxRam(host)
          }))
          .filter(s => s.ram < maxRam)
          .sort((a, b) => a.ram - b.ram);

        for (const { host, ram } of candidates) {
          const nextRam = Math.min(ram * 2, maxRam);
          const cost =
            ns.cloud.getServerUpgradeCost(host, nextRam);

          if (cost <= 0 || cost > budget) continue;

          if (ns.cloud.upgradeServer(host, nextRam)) {
            ns.tprint(
              `Upgraded ${host}: ${ram} -> ${nextRam} GB`
            );
            break;
          }
        }
      }
    }

    await ns.sleep(CHECK_INTERVAL);
  }
}


/** @param {NS} ns */
export async function main(ns) {
  const RESERVE = 1_000_000;
  const START_RAM = 64;
  const CHECK_INTERVAL = 5_000;

  ns.disableLog("ALL");
  ns.tprint("Cloud server manager started.");

  const availableMoney = () =>
    Math.max(0, ns.getServerMoneyAvailable("home") - RESERVE);

  while (true) {
    const servers = ns.cloud.getServerNames();
    const limit = ns.cloud.getServerLimit();
    const maxRam = ns.cloud.getRamLimit();
    const startRam = Math.min(START_RAM, maxRam);

    let purchased = 0;
    let upgradeLevels = 0;
    const upgraded = new Map();

    // Buy as many new servers as affordable.
    while (servers.length < limit) {
      const cost = ns.cloud.getServerCost(startRam);

      if (!Number.isFinite(cost) ||
          cost <= 0 ||
          cost > availableMoney()) break;

      const host = ns.cloud.purchaseServer(
        "cloud-auto", startRam
      );

      if (!host) break;

      servers.push(host);
      purchased++;

      ns.print(`Purchased ${host}: ${startRam} GB`);
    }

    // Upgrade all eligible servers in rounds.
    // Each round doubles RAM once per affordable server.
    // Repeat until no more upgrades can be afforded.
    let changed = true;

    while (changed) {
      changed = false;

      const candidates = servers
        .map(host => ({
          host,
          ram: ns.getServerMaxRam(host)
        }))
        .filter(s => s.ram > 0 && s.ram < maxRam)
        .sort((a, b) => a.ram - b.ram);

      for (const { host, ram } of candidates) {
        const nextRam = Math.min(ram * 2, maxRam);

        if (nextRam <= ram) continue;

        const cost = ns.cloud.getServerUpgradeCost(
          host, nextRam
        );

        if (!Number.isFinite(cost) ||
            cost <= 0 ||
            cost > availableMoney()) continue;

        if (ns.cloud.upgradeServer(host, nextRam)) {
          const record = upgraded.get(host) || {
            from: ram,
            to: ram
          };

          record.to = nextRam;
          upgraded.set(host, record);

          upgradeLevels++;
          changed = true;
        }
      }
    }

    // Report only when something changes.
    if (purchased || upgradeLevels) {
      for (const [host, result] of upgraded) {
        ns.print(
          `Upgraded ${host}: ` +
          `${ns.format.ram(result.from)} -> ` +
          `${ns.format.ram(result.to)}`
        );
      }

      ns.tprint(
        `CLOUD: +${purchased} servers, ` +
        `${upgraded.size} upgraded, ` +
        `${upgradeLevels} RAM levels, ` +
        `cash reserve >= $${ns.format.number(RESERVE)}`
      );
    }

    await ns.sleep(CHECK_INTERVAL);
  }
}

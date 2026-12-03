
/**
 * share-home.js
 * Bitburner 3.x | Dynamic home RAM reputation sharing
 *
 * Run: run share-home.js
 */

const CFG = {
  maxHomeUsage: 0.80,
  reserveGB: 128,
  checkEveryMs: 30000,
  growthThreshold: 0.15,
};

const WORKER = "share-home-worker.js";

export async function main(ns: NS): Promise<void> {
  ns.disableLog("ALL");

  if (ns.getHostname() !== "home") {
    ns.tprint("Run this on home.");
    return;
  }

  const copies = ns.ps("home").filter(
    p => p.filename === ns.getScriptName()
  );

  if (copies.length > 1) {
    ns.tprint("Share manager already running.");
    return;
  }

  await ns.write(
    WORKER,
    `export async function main(ns) {
      ns.disableLog("ALL");
      while (true) {
        await ns.share();
      }
    }`,
    "w"
  );

  const workerRam = ns.getScriptRam(WORKER, "home");

  ns.tprint("HOME REPUTATION SHARING ONLINE");

  while (true) {
    const total = ns.getServerMaxRam("home");
    const used = ns.getServerUsedRam("home");

    const workers = ns.ps("home").filter(
      p => p.filename === WORKER
    );

    const currentThreads = workers.reduce(
      (sum, p) => sum + p.threads, 0
    );

    const otherUsed = Math.max(
      0,
      used - currentThreads * workerRam
    );

    const ceiling = Math.max(
      0,
      Math.min(
        total * CFG.maxHomeUsage,
        total - CFG.reserveGB
      )
    );

    const wanted = Math.max(
      0,
      Math.floor(
        (ceiling - otherUsed) / workerRam
      )
    );

    const shouldResize =
      wanted < currentThreads ||
      (currentThreads === 0 && wanted > 0) ||
      (
        wanted > currentThreads * (1 + CFG.growthThreshold) &&
        wanted - currentThreads >= 64
      );

    if (shouldResize) {
      for (const p of workers) {
        ns.kill(p.pid);
      }

      if (wanted > 0) {
        const actualFree =
          ns.getServerMaxRam("home") -
          ns.getServerUsedRam("home");

        const threads = Math.max(
          0,
          Math.min(
            wanted,
            Math.floor(
              Math.max(
                0,
                actualFree - CFG.reserveGB
              ) / workerRam
            )
          )
        );

        if (threads > 0) {
          const pid = ns.run(WORKER, threads);

          if (pid > 0) {
            ns.print(
              "Sharing with " +
              threads.toLocaleString() +
              " threads"
            );
          }
        }
      }
    }

    ns.clearLog();
    ns.print("=== HOME REP SHARING ===");
    ns.print(
      "Home RAM: " + (total / 1024).toFixed(2) +
      " TB"
    );
    ns.print(
      "Used RAM: " +
      (
        100 * ns.getServerUsedRam("home") /
        Math.max(1, total)
      ).toFixed(1) + "%"
    );
    ns.print(
      "Share threads: " + wanted.toLocaleString()
    );
    ns.print(
      "Share power: " +
      ns.getSharePower().toFixed(4) + "x"
    );

    await ns.sleep(CFG.checkEveryMs);
  }
}
import type { NS } from '@ns';


/**
 * stocks.js v3 - coordinated with controller-v4-stock.js
 * Bitburner 3.x: Autonomous stock trading and manipulation.
 * Run on home: run stocks.js
 */

const C = {
  cashReserve: 1e9,
  maxPortfolio: 0.75,
  maxPerStock: 0.18,
  maxPositions: 7,
  minTrade: 100e6,

  allowShorts: true,
  longEntry: 0.56,
  shortEntry: 0.44,
  longExit: 0.52,
  shortExit: 0.48,
  stopLoss: 0.12,
  minHoldTicks: 5,
  cooldownTicks: 5,
  expectedHoldTicks: 12,

  hackFraction: 0.35,
  moneyTarget: 0.98,
  securityTolerance: 1,
  maxWaveGB: 128 * 1024,
  hostReserveFraction: 0.12,

  // Stock manipulator may use the slice ABOVE the controller's 50%.
  totalRamCeiling: 0.85,
  stockRamCeiling: 0.35,
  minCoreUsageForManipulation: 0.48,
  maxExtraRamFractionPerTick: 0.25,
  // Up to one low-priority hacking target leased for dedicated manipulation.
  // The other stock positions are influenced inside normal v4 HWGW batches.
  maxDedicatedTargets: 1,
  leaseBottomRankFraction: 0.40,
  minLeaseExposure: 10e9,
  controlTimeoutMs: 20000,

  reportEveryTicks: 5,
};

const WORKER = "sm-op.js";
const LEDGER = "sm-ledger.txt";
const COORD = "sm-coordination.txt";
const HEARTBEAT = "b4-coordination.txt";

const WORKER_SOURCE = `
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
`;

function fmt(ns, n) {
  return ns.format.number(n, 3);
}

function scanNetwork(ns) {
  const seen = new Set(["home"]);
  const result = ["home"];

  for (let i = 0; i < result.length; i++) {
    for (const host of ns.scan(result[i])) {
      if (!seen.has(host)) {
        seen.add(host);
        result.push(host);
      }
    }
  }

  return result;
}

function mapServers(ns, symbols, hosts) {
  const organizations = new Map();

  for (const host of hosts) {
    if (!ns.hasRootAccess(host)) continue;
    if (ns.getServerMaxMoney(host) <= 0) continue;
    if (
      ns.getServerRequiredHackingLevel(host) >
      ns.getHackingLevel()
    ) continue;

    const org = ns.getServer(host).organizationName;

    if (org && !organizations.has(org)) {
      organizations.set(org, host);
    }
  }

  const result = new Map();

  for (const sym of symbols) {
    const org = ns.stock.getOrganization(sym);

    if (organizations.has(org)) {
      result.set(sym, organizations.get(org));
    }
  }

  return result;
}

function getPositions(ns, symbols) {
  return symbols.map(sym => {
    const [long, longPrice, short, shortPrice] =
      ns.stock.getPosition(sym);

    const ask = ns.stock.getAskPrice(sym);
    const bid = ns.stock.getBidPrice(sym);

    return {
      sym,
      long,
      longPrice,
      short,
      shortPrice,
      ask,
      bid,
      mid: ns.stock.getPrice(sym),
      exposure: (long + short) * ((ask + bid) / 2),
    };
  });
}

function portfolioNAV(ns, positions) {
  let nav = ns.getServerMoneyAvailable("home");

  for (const p of positions) {
    if (p.long > 0) {
      nav += ns.stock.getSaleGain(p.sym, p.long, "L");
    }

    if (p.short > 0) {
      nav += ns.stock.getSaleGain(p.sym, p.short, "S");
    }
  }

  return nav;
}

function getSignal(ns, sym, history, has4S) {
  const price = ns.stock.getPrice(sym);

  const h = history[sym] || [];
  h.push(price);
  if (h.length > 65) h.shift();
  history[sym] = h;

  if (has4S) {
    return {
      forecast: ns.stock.getForecast(sym),
      volatility: ns.stock.getVolatility(sym),
      ready: true,
    };
  }

  if (h.length < 35) {
    return {
      forecast: 0.5,
      volatility: 0,
      ready: false,
    };
  }

  let up = 0;
  let down = 0;
  let movement = 0;

  for (let i = h.length - 30; i < h.length; i++) {
    const delta = h[i] / h[i - 1] - 1;
    if (delta > 0) up++;
    if (delta < 0) down++;
    movement += Math.abs(delta);
  }

  return {
    forecast: Math.max(
      0.05,
      Math.min(0.95, 0.5 + (up - down) / 75)
    ),
    volatility: movement / 30,
    ready: true,
  };
}

function loadLedger(ns) {
  const base = {
    realized: 0,
    closed: 0,
    wins: 0,
    buys: 0,
    fees: 0,
  };

  try {
    const raw = ns.read(LEDGER);
    return raw ? {...base, ...JSON.parse(raw)} : base;
  } catch {
    return base;
  }
}

async function saveLedger(ns, ledger) {
  await ns.write(LEDGER, JSON.stringify(ledger), "w");
}

function inspectWorkers(ns, hosts, mapped, workerRam) {
  const busy = new Set();
  const blocked = new Set();
  const jobs = [];
  const targets = new Set(mapped.values());
  let stockRam = 0;
  let totalRam = 0;
  let usedRam = 0;

  for (const host of hosts) {
    if (!ns.hasRootAccess(host)) continue;
    const max = ns.getServerMaxRam(host);
    if (max <= 0) continue;
    totalRam += max;
    usedRam += ns.getServerUsedRam(host);

    for (const p of ns.ps(host)) {
      if (p.filename === WORKER) {
        stockRam += p.threads * workerRam;
        const sym = String(p.args[3]);
        busy.add(sym);
        jobs.push({host, pid: p.pid, sym,
          target: String(p.args[0]), threads: p.threads});
      }
      // Protect old, current and next-generation HWGW workers.
      if ([
        "b4-hack.js", "b4-grow.js", "b4-weaken.js",
        "b3-hack.js", "b3-grow.js", "b3-weaken.js",
        "b2-hack.js", "b2-grow.js", "b2-weaken.js",
        "ctl-hack.js", "ctl-grow.js", "ctl-weaken.js"
      ].includes(p.filename)) {
        const target = String(p.args[0]);
        if (targets.has(target)) blocked.add(target);
      }
    }
  }
  return {busy, blocked, jobs, stockRam, totalRam, usedRam};
}

function coordinatedController(ns) {
  try {
    const h = JSON.parse(ns.read(HEARTBEAT) || "{}");
    if (h.version !== 1 ||
        !Number.isFinite(h.time) ||
        Date.now() - h.time < 0 ||
        Date.now() - h.time > C.controlTimeoutMs ||
        !ns.isRunning(h.pid, "home")) return null;
    return h;
  } catch {return null;}
}

function chooseLeases(ns, ps, mapped, signals, hosts) {
  if (C.maxDedicatedTargets < 1) return [];
  // Use only bottom-ranked hacking prospects for extra stock waves.
  const ranking = hosts.filter(h =>
    ns.hasRootAccess(h) && ns.getServerMaxMoney(h) > 0 &&
    ns.getServerRequiredHackingLevel(h) <= ns.getHackingLevel() &&
    !ns.getServer(h).purchasedByPlayer
  ).map(host => ({host, score:
      ns.getServerMaxMoney(host) *
      ns.hackAnalyzeChance(host) /
      Math.max(1, ns.getWeakenTime(host))
  })).sort((a, b) => b.score - a.score);

  const bottom = new Set(ranking.slice(
    Math.floor(ranking.length * (1 - C.leaseBottomRankFraction))
  ).map(r => r.host));

  return ps.filter(p => mapped.has(p.sym) && bottom.has(mapped.get(p.sym)) &&
      p.exposure >= C.minLeaseExposure &&
      (p.long > 0 || p.short > 0) &&
      signals[p.sym].ready &&
      Math.abs(signals[p.sym].forecast - 0.5) >= 0.08
    ).sort((a,b) => b.exposure - a.exposure)
    .slice(0, C.maxDedicatedTargets)
    .map(p => mapped.get(p.sym));
}

async function publishSignals(ns, ps, mapped, signals, hosts, controller) {
  const directions = {};
  for (const p of ps) {
    if (!mapped.has(p.sym)) continue;
    if (p.long > 0) directions[mapped.get(p.sym)] = "L";
    else if (p.short > 0) directions[mapped.get(p.sym)] = "S";
  }
  const leases = controller ? chooseLeases(ns, ps, mapped, signals, hosts) : [];
  const time = Date.now();
  const signature = JSON.stringify({directions, leases});
  let revision = time;
  try {
    const prior = JSON.parse(ns.read(COORD) || "{}");
    if (prior.signature === signature && Number.isFinite(prior.revision)) {
      revision = prior.revision;
    }
  } catch {}
  await ns.write(COORD, JSON.stringify({version: 1, time,
    revision, signature, directions, leases}), "w");
  return {directions, leases, time, revision};
}

function chooseOperation(ns, target) {
  const max = ns.getServerMaxMoney(target);
  if (max <= 0) return null;

  const money = ns.getServerMoneyAvailable(target);
  const sec = ns.getServerSecurityLevel(target);
  const minSec = ns.getServerMinSecurityLevel(target);

  if (sec > minSec + C.securityTolerance) {
    return "weaken";
  }

  if (money < max * C.moneyTarget) {
    return "grow";
  }

  if (ns.hackAnalyzeChance(target) < 0.7) {
    return null;
  }

  return "hack";
}

function threadsNeeded(ns, target, action) {
  const max = ns.getServerMaxMoney(target);
  const money = ns.getServerMoneyAvailable(target);

  try {
    if (action === "weaken") {
      return Math.ceil(
        Math.max(
          0,
          ns.getServerSecurityLevel(target) -
          ns.getServerMinSecurityLevel(target)
        ) / ns.weakenAnalyze(1)
      );
    }

    if (action === "hack") {
      const desired = Math.min(
        money * 0.90,
        max * C.hackFraction
      );

      return Math.ceil(
        ns.hackAnalyzeThreads(target, desired)
      );
    }

    if (action === "grow") {
      if (money >= max * 0.999) return 0;

      return Math.ceil(
        ns.growthAnalyze(
          target,
          max / Math.max(1, money)
        ) * 1.08
      );
    }
  } catch {
    return 0;
  }

  return 0;
}

async function launchWave(
  ns, hosts, target, sym, direction, workerRam, budgetGB
) {
  const action = chooseOperation(ns, target);
  if (!action) return 0;

  let needed = threadsNeeded(ns, target, action);

  if (!Number.isFinite(needed) || needed <= 0) {
    return 0;
  }

  needed = Math.min(
    needed,
    Math.floor(C.maxWaveGB / workerRam),
    Math.floor(Math.max(0, budgetGB) / workerRam)
  );
  if (needed < 1) return 0;

  const stockInfluence =
    (direction === "L" && action === "grow") ||
    (direction === "S" && action === "hack");

  const available = hosts.map(host => {
    const max = ns.getServerMaxRam(host);
    const used = ns.getServerUsedRam(host);

    return {
      host,
      free: Math.max(
        0,
        max - used -
        Math.max(32, max * C.hostReserveFraction)
      ),
    };
  }).sort((a, b) => b.free - a.free);

  let launched = 0;

  for (const item of available) {
    if (needed <= 0) break;

    const capacity = Math.floor(
      (item.free - 0.01) / workerRam
    );

    const threads = Math.min(
      needed,
      Math.max(0, capacity)
    );

    if (threads < 1) continue;

    if (!ns.fileExists(WORKER, item.host)) {
      const ok = await ns.scp(
        WORKER, item.host, "home"
      );
      if (!ok) continue;
    }

    const pid = ns.exec(
      WORKER,
      item.host,
      threads,
      target,
      action,
      stockInfluence,
      sym
    );

    if (pid > 0) {
      launched += threads;
      needed -= threads;
    }
  }

  if (launched > 0) {
    ns.print(
      "WAVE " + sym +
      " " + action +
      " threads=" + fmt(ns, launched) +
      " influence=" + stockInfluence
    );
  }

  return launched;
}

export async function main(ns) {
  ns.disableLog("ALL");

  if (ns.getHostname() !== "home") {
    ns.tprint("Run on home.");
    return;
  }

  if (!ns.stock.hasTixApiAccess()) {
    ns.tprint("TIX API required.");
    return;
  }

  const duplicates = ns.ps("home").filter(
    p => p.filename === ns.getScriptName()
  );

  if (duplicates.length > 1) {
    ns.tprint("Another stock trader is running.");
    return;
  }

  await ns.write(WORKER, WORKER_SOURCE, "w");

  const workerRam = ns.getScriptRam(WORKER, "home");

  if (workerRam <= 0) {
    ns.tprint("Could not determine worker RAM.");
    return;
  }

  const symbols = ns.stock.getSymbols();
  const history = {};
  const ages = {};
  const cooldowns = {};
  const ledger = loadLedger(ns);

  const fee =
    ns.stock.getConstants().StockMarketCommission;

  let tick = 0;
  let shortAllowed = C.allowShorts;
  let cumulativeThreads = 0;
  let totalStockManipGB = 0;

  ns.ui.openTail();

  ns.tprint(
    "STOCKS V2 ONLINE | " +
    symbols.length + " symbols | 4S=" +
    ns.stock.has4SDataTixApi()
  );

  while (true) {
    await ns.stock.nextUpdate();
    tick++;

    const has4S = ns.stock.has4SDataTixApi();
    const hosts = scanNetwork(ns);
    const cloud = ns.cloud.getServerNames();
    const mapped = mapServers(ns, symbols, hosts);

    const signals = {};

    for (const sym of symbols) {
      signals[sym] = getSignal(
        ns, sym, history, has4S
      );
    }

    // =====================================
    // SELL POSITIONS
    // =====================================

    let ps = getPositions(ns, symbols);

    for (const p of ps) {
      const type =
        p.long > 0 ? "L" :
        p.short > 0 ? "S" : null;

      if (!type) {
        ages[p.sym] = 0;
        continue;
      }

      ages[p.sym] = (ages[p.sym] || 0) + 1;

      const s = signals[p.sym];
      if (!s.ready) continue;

      const isLong = type === "L";
      const entry = isLong
        ? p.longPrice : p.shortPrice;

      const price = isLong ? p.bid : p.ask;
      const change = isLong
        ? price / entry - 1
        : (entry - price) / entry;

      const reverse = isLong
        ? s.forecast < 0.48
        : s.forecast > 0.52;

      const normalExit = isLong
        ? s.forecast < C.longExit
        : s.forecast > C.shortExit;

      const shouldSell =
        change < -C.stopLoss ||
        reverse ||
        (
          ages[p.sym] >= C.minHoldTicks &&
          normalExit
        );

      if (!shouldSell) continue;

      const shares = isLong ? p.long : p.short;
      let fill = 0;

      try {
        fill = isLong
          ? ns.stock.sellStock(p.sym, shares)
          : ns.stock.sellShort(p.sym, shares);
      } catch (e) {
        ns.print("SELL ERROR: " + String(e));
        continue;
      }

      if (fill <= 0) continue;

      const profit = isLong
        ? (fill - entry) * shares - 2 * fee
        : (entry - fill) * shares - 2 * fee;

      ledger.realized += profit;
      ledger.closed++;
      ledger.fees += fee;

      if (profit > 0) ledger.wins++;

      ages[p.sym] = 0;
      cooldowns[p.sym] = tick + C.cooldownTicks;

      ns.print(
        "CLOSE " + p.sym +
        " P/L=$" + fmt(ns, profit)
      );

      await saveLedger(ns, ledger);
    }

    // =====================================
    // RANK ALL STOCKS, NOT JUST MAPPED ONES
    // =====================================

    ps = getPositions(ns, symbols);

    const nav = portfolioNAV(ns, ps);

    let exposure = ps.reduce(
      (sum, p) => sum + p.exposure, 0
    );

    let active = ps.filter(
      p => p.long > 0 || p.short > 0
    ).length;

    const candidates = [];
    let positiveSignals = 0;
    let rejectedCosts = 0;

    for (const p of ps) {
      if (p.long > 0 || p.short > 0) continue;
      if ((cooldowns[p.sym] || 0) > tick) continue;

      const s = signals[p.sym];
      if (!s.ready) continue;

      let type = null;

      if (s.forecast >= C.longEntry) {
        type = "L";
        positiveSignals++;
      } else if (
        shortAllowed &&
        s.forecast <= C.shortEntry
      ) {
        type = "S";
      }

      if (!type) continue;

      const spread =
        (p.ask - p.bid) / Math.max(1, p.mid);

      // Forecast-weighted expected movement
      // over the configured holding horizon.
      const edge =
        Math.abs(2 * s.forecast - 1) *
        s.volatility *
        C.expectedHoldTicks;

      const estimatedBudget = Math.max(
        C.minTrade,
        nav * C.maxPerStock * 0.65
      );

      const friction =
        spread +
        2 * fee / estimatedBudget +
        0.002;

      if (edge <= friction) {
        rejectedCosts++;
        continue;
      }

      candidates.push({
        sym: p.sym,
        type,
        forecast: s.forecast,
        score: edge - friction,
        price: type === "L" ? p.ask : p.bid,
      });
    }

    candidates.sort((a, b) => b.score - a.score);

    // =====================================
    // PURCHASE POSITIONS
    // =====================================

    let opened = 0;

    for (const c of candidates) {
      if (active >= C.maxPositions) break;
      if (c.type === "S" && !shortAllowed) continue;

      const cash =
        ns.getServerMoneyAvailable("home");

      const strength = Math.min(
        1,
        Math.max(
          0,
          (Math.abs(c.forecast - 0.5) - 0.05) / 0.20
        )
      );

      const desiredAllocation =
        nav * C.maxPerStock *
        (0.45 + 0.55 * strength);

      const budget = Math.min(
        cash - C.cashReserve,
        nav * C.maxPortfolio - exposure,
        desiredAllocation
      );

      if (budget < C.minTrade) continue;

      const pos = ns.stock.getPosition(c.sym);

      const maxShares = Math.max(
        0,
        ns.stock.getMaxShares(c.sym) -
        pos[0] - pos[2]
      );

      let shares = Math.floor(
        Math.min(
          maxShares,
          (budget - fee) / c.price
        )
      );

      if (shares < 1) continue;

      try {
        // Adjust for actual spread, price impact
        // and commissions.
        while (
          shares > 0 &&
          ns.stock.getPurchaseCost(
            c.sym, shares, c.type
          ) > budget
        ) {
          shares = Math.floor(shares * 0.9);
        }
      } catch (e) {
        ns.print(
          "COST ERROR " + c.sym + ": " + String(e)
        );
        continue;
      }

      if (
        shares < 1 ||
        shares * c.price < C.minTrade
      ) continue;

      let fill = 0;

      try {
        fill = c.type === "L"
          ? ns.stock.buyStock(c.sym, shares)
          : ns.stock.buyShort(c.sym, shares);
      } catch (e) {
        if (c.type === "S") {
          shortAllowed = false;
          ns.print(
            "Shorts locked; continuing long-only."
          );
        } else {
          ns.print(
            "BUY ERROR " + c.sym + ": " + String(e)
          );
        }
        continue;
      }

      if (fill <= 0) continue;

      opened++;
      active++;
      exposure += fill * shares;

      ages[c.sym] = 0;
      ledger.buys++;
      ledger.fees += fee;

      ns.print(
        "BUY " + c.sym +
        " " + c.type +
        " $" + fmt(ns, fill * shares) +
        " forecast=" + c.forecast.toFixed(3) +
        " target=" +
        (mapped.get(c.sym) || "unmapped")
      );

      await saveLedger(ns, ledger);
    }

    // =====================================
    // STOCK MANIPULATION
    // =====================================

    ps = getPositions(ns, symbols);

    const info = inspectWorkers(
      ns, hosts, mapped, workerRam
    );

    const owned = new Map();

    for (const p of ps) {
      const type =
        p.long > 0 ? "L" :
        p.short > 0 ? "S" : null;

      if (type) owned.set(p.sym, type);
    }

    const controller = coordinatedController(ns);
    const message = await publishSignals(
      ns, ps, mapped, signals, hosts, controller
    );
    const leased = new Set(message.leases);
    const acknowledged = controller &&
      controller.signalTime === message.revision &&
      Array.isArray(controller.acceptedLeases);
    // The controller acknowledges this message on its next scheduler pass,
    // so a new lease begins no earlier than the next stock tick.
    const accepted = acknowledged
      ? new Set(controller.acceptedLeases)
      : new Set();

    // Kill only obsolete workers belonging
    // to our stock manipulation system.
    for (const job of info.jobs) {
      if (!owned.has(job.sym) || !leased.has(job.target)) {
        ns.kill(job.pid);
        info.busy.delete(job.sym);
      }
    }

    const priorities = ps
      .filter(p => owned.has(p.sym) && mapped.has(p.sym) &&
        leased.has(mapped.get(p.sym)))
      .sort((a, b) => b.exposure - a.exposure);

    let waves = 0;
    let waveThreads = 0;
    let blockedCount = 0;
    let waitingForLease = 0;
    const coreUsedGB = Math.max(0, info.usedRam - info.stockRam);
    let spareGB = controller &&
        coreUsedGB >= C.minCoreUsageForManipulation * info.totalRam
      ? Math.max(0, Math.min(
          (info.totalRam - info.usedRam) * C.maxExtraRamFractionPerTick,
          info.totalRam * C.totalRamCeiling - info.usedRam,
          info.totalRam * C.stockRamCeiling - info.stockRam
        )) : 0;

    for (const p of priorities) {
      const target = mapped.get(p.sym);

      if (info.busy.has(p.sym)) continue;
      if (!accepted.has(target)) {
        waitingForLease++;
        continue;
      }
      if (spareGB < workerRam) break;

      if (info.blocked.has(target)) {
        blockedCount++;
        continue;
      }

      const launched = await launchWave(
        ns,
        cloud,
        target,
        p.sym,
        owned.get(p.sym),
        workerRam,
        spareGB
      );

      if (launched > 0) {
        spareGB -= launched * workerRam;
        totalStockManipGB += launched * workerRam;
        info.busy.add(p.sym);
        waves++;
        waveThreads += launched;
        cumulativeThreads += launched;
      }
    }

    // =====================================
    // DIAGNOSTICS
    // =====================================

    if (tick % C.reportEveryTicks === 0) {
      const current = getPositions(ns, symbols);

      const portfolio = portfolioNAV(ns, current);
      const held = current.filter(
        p => p.long > 0 || p.short > 0
      );

      let unrealized = 0;

      for (const p of held) {
        if (p.long > 0) {
          unrealized +=
            ns.stock.getSaleGain(p.sym, p.long, "L") -
            p.longPrice * p.long - fee;
        }

        if (p.short > 0) {
          unrealized +=
            (p.shortPrice - p.ask) * p.short -
            2 * fee;
        }
      }

      let totalRam = 0;
      let usedRam = 0;

      for (const host of cloud) {
        totalRam += ns.getServerMaxRam(host);
        usedRam += ns.getServerUsedRam(host);
      }

      const topLongs = [...symbols]
        .sort(
          (a, b) =>
            signals[b].forecast - signals[a].forecast
        )
        .slice(0, 5)
        .map(sym =>
          sym + ":" +
          signals[sym].forecast.toFixed(3)
        )
        .join(" ");

      ns.print("========== STOCKS V2 ==========");
      ns.print("Tick: " + tick);
      ns.print("4S: " + has4S);
      ns.print("v4-stock aware: " + Boolean(controller));
      ns.print("Core RAM: " + (info.totalRam ?
        (100 * (info.usedRam - info.stockRam) / info.totalRam).toFixed(1)
        : "0.0") + "% | total RAM: " +
        (info.totalRam ? (100 * info.usedRam / info.totalRam).toFixed(1) : "0.0") + "%");
      ns.print("Extra RAM cap: " + (C.totalRamCeiling*100).toFixed(0) +
        "% | Stock worker RAM: " + (info.stockRam/1024).toFixed(1) + " TB");
      ns.print("Dedicated leases: " + message.leases.join(", ") +
        " | Waiting for acknowledgement: " + waitingForLease);
      ns.print("Shorts enabled: " + shortAllowed);
      ns.print("Trade universe: " + symbols.length);
      ns.print("Manipulation targets: " + mapped.size);
      ns.print("Positions: " + held.length);
      ns.print("NAV: $" + fmt(ns, portfolio));
      ns.print(
        "Realized P/L: $" + fmt(ns, ledger.realized)
      );
      ns.print(
        "Unrealized P/L: $" + fmt(ns, unrealized)
      );
      ns.print(
        "Trades closed: " + ledger.closed
      );
      ns.print(
        "Positive long signals: " + positiveSignals
      );
      ns.print(
        "Rejected on costs: " + rejectedCosts
      );
      ns.print(
        "Qualified candidates: " + candidates.length
      );
      ns.print("Opened this tick: " + opened);
      ns.print("Top forecasts: " + topLongs);
      ns.print(
        "Active manip jobs: " + info.jobs.length
      );
      ns.print(
        "New manipulation waves: " + waves
      );
      ns.print(
        "Wave threads launched: " + waveThreads
      );
      ns.print(
        "Total threads launched: " + cumulativeThreads
      );
      ns.print(
        "Blocked by active HWGW: " + blockedCount
      );
      ns.print(
        "Cloud utilisation: " +
        (totalRam > 0
          ? usedRam / totalRam * 100
          : 0
        ).toFixed(1) + "%"
      );

      for (const p of held) {
        ns.print(
          (p.long > 0 ? "LONG " : "SHORT ") +
          p.sym +
          " $" + fmt(ns, p.exposure) +
          " F=" + signals[p.sym].forecast.toFixed(3) +
          " target=" + (mapped.get(p.sym) || "none")
        );
      }

      ns.print("================================");
    }
  }
}

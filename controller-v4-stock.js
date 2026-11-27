/**
 * controller-v4-stock.js | Bitburner 3.x
 * RAM ramp: use at most 25% of currently free network RAM per pass,
 * stopping at 50% total network utilisation.
 * Money batches first, preemptible hacking-XP backfill second.
 * Coordinates stock direction/target leases with stocks-v3.js.
 * Does not count sm-op.js workers towards its own 50% slice.
 * ONLY one controller instance should run.
 * Generates its own b4-* workers. Never kills other controllers' workers.
 *
 * Run on home: run controller-v4.js
 */

/** @param {NS} ns */
export async function main(ns) {
  const CFG = {
    targetUsage: 0.95,
    freePerPass: 0.25,
    steal: 0.15,
    gap: 120,
    spacing: 520,
    scheduleAhead: 120000,
    launchLead: 2000,
    scanEvery: 30000,
    conflictScanEvery: 5000,
    tick: 500,
    homeReserve: 16,
    maxBatchesPerPass: 32,
    maxPrepPerPass: 25,
    xpBackfill: false,
    xpChunkGB: 32768,
    maxXPJobsPerPass: 64,
    xpStartDelayMs: 15000,
    reportEvery: 10000,
    stockCoordFile: "sm-coordination.txt",
    stockHeartbeatFile: "b4-coordination.txt",
    stockSignalTTL: 30000
  };

  if (ns.getHostname() !== 'home') {
    ns.tprint('Run controller-v4.js on home.');
    return;
  }

  const controllerNames = new Set([
    'controller.js', 'controller-v2.js',
    'controller-v3.js', 'controller-v4.js',
    'controller-v4-stock.js'
  ]);
  const otherControllers = ns.ps('home').filter(
    p => controllerNames.has(p.filename) && p.pid !== ns.pid
  );
  if (otherControllers.length) {
    ns.tprint('STOP OTHER CONTROLLERS FIRST: ' +
      otherControllers.map(p => `${p.filename} PID ${p.pid}`).join(', '));
    return;
  }

  ns.disableLog('ALL');
  const files = {
    hack: 'b4-hack.js',
    grow: 'b4-grow.js',
    weaken: 'b4-weaken.js',
    xp: 'b4-xp.js'
  };
  for (const op of ['hack', 'grow', 'weaken']) {
    const timeFn = {
      hack: 'getHackTime', grow: 'getGrowTime', weaken: 'getWeakenTime'
    }[op];
    await ns.write(files[op], `
export async function main(ns) {
  const target = String(ns.args[0]);
  const finish = Number(ns.args[1]);
  const duration = ns.${timeFn}(target);
  await ns.${op}(target, {
    additionalMsec: Math.max(0, finish - Date.now() - duration),
    stock: ns.args[4] === true
  });
}`, 'w');
  }
  await ns.write(files.xp, `
export async function main(ns) {
  await ns.weaken(String(ns.args[0]));
}`, 'w');

  const ram = Object.fromEntries(
    Object.entries(files).map(([op, file]) => [op, ns.getScriptRam(file, 'home')])
  );
  if (Object.values(ram).some(n => !(n > 0))) {
    ns.tprint('Could not calculate worker RAM.');
    return;
  }

  const programs = [
    ['BruteSSH.exe', h => ns.brutessh(h)],
    ['FTPCrack.exe', h => ns.ftpcrack(h)],
    ['relaySMTP.exe', h => ns.relaysmtp(h)],
    ['HTTPWorm.exe', h => ns.httpworm(h)],
    ['SQLInject.exe', h => ns.sqlinject(h)]
  ];

  let pool = [];
  let targets = [];
  let xpTarget = null;
  let conflicts = new Set();
  let stockWorkerRam = 0;
  let stockOwnedRAM = 0;
  let coord = {directions: new Map(), leases: new Set(), stamp: 0};
  let previousLeases = new Set();
  let nextHeartbeat = 0;
  let serial = 0;
  let batchCount = 0;
  let prepCount = 0;
  let xpCount = 0;
  let nextScan = 0;
  let nextConflicts = 0;
  let nextXPPrune = 0;
  let lastReport = 0;
  const startedAt = Date.now();
  const ready = new Set(['home']);
  const states = new Map();
  const xpJobs = new Map();

  function getState(host) {
    if (!states.has(host)) states.set(host, {
      phase: 'prepare', prepUntil: 0, nextHackEnd: 0,
      pending: [], badSince: 0
    });
    return states.get(host);
  }

  function snapshot() {
    let total = 0, used = 0;
    const slots = [];
    for (const host of pool) {
      const maximum = ns.getServerMaxRam(host);
      const busy = ns.getServerUsedRam(host);
      total += maximum;
      used += busy;
      if (!ready.has(host)) continue;
      slots.push({
        host,
        free: Math.max(0, maximum - busy -
          (host === 'home' ? CFG.homeReserve : 0))
      });
    }
    slots.sort((a, b) => b.free - a.free);
    // Stock workers are outside the controller's 50% logical slice.
    // Actual free RAM and launch capacity still use physical used RAM.
    const effectiveUsed = Math.max(0, used - stockOwnedRAM);
    const allowance = Math.max(0, Math.min(
      (total - used) * CFG.freePerPass,
      total * CFG.targetUsage - effectiveUsed
    ));
    return {total, used, effectiveUsed, slots, allowance};
  }

  // A batch is an all-or-nothing reservation. If any exec fails,
  // stop only workers launched by this particular reservation.
  function launch(target, jobs, slots, budget) {
    const cost = jobs.reduce((n, j) => n + j.threads * ram[j.op], 0);
    if (!Number.isFinite(cost) || cost <= 0) return {ok: false, reason: 'invalid'};
    if (cost > budget + 0.0001) return {ok: false, reason: 'budget', cost};

    const available = slots.map(s => ({host: s.host, free: s.free}));
    const plan = [];
    for (const job of jobs) {
      let left = Math.ceil(job.threads);
      if (!Number.isFinite(left) || left < 1) return {ok: false, reason: 'invalid'};
      available.sort((a, b) => b.free - a.free);
      for (const slot of available) {
        if (left < 1) break;
        const threads = Math.min(left, Math.floor(slot.free / ram[job.op]));
        if (threads < 1) continue;
        plan.push({host: slot.host, op: job.op, threads, finish: job.finish, stock: job.stock === true});
        slot.free -= threads * ram[job.op];
        left -= threads;
      }
      if (left > 0) return {ok: false, reason: 'capacity'};
    }

    const started = [];
    for (const job of plan) {
      const pid = ns.exec(files[job.op], job.host, job.threads,
        target, job.finish, ns.pid, serial++, job.stock);
      if (pid === 0) {
        for (const old of started) ns.kill(old);
        return {ok: false, reason: 'exec'};
      }
      started.push(pid);
    }
    for (let i = 0; i < slots.length; i++) slots[i].free = available.find(s => s.host === slots[i].host).free;
    return {ok: true, cost};
  }

  async function discover() {
    const seen = new Set(['home']);
    const hosts = ['home'];
    for (let i = 0; i < hosts.length; i++) {
      for (const host of ns.scan(hosts[i])) {
        if (!seen.has(host)) {seen.add(host); hosts.push(host);}
      }
    }
    const openers = programs.filter(([name]) => ns.fileExists(name, 'home'));
    for (const host of hosts) {
      if (host === 'home' || ns.hasRootAccess(host)) continue;
      try {
        if (ns.getServerNumPortsRequired(host) > openers.length) continue;
        for (const [, open] of openers) {try {open(host);} catch {}}
        ns.nuke(host);
      } catch {}
    }
    pool = hosts.filter(h => ns.hasRootAccess(h) && ns.getServerMaxRam(h) > 0);
    for (const host of pool) {
      if (host === 'home') {ready.add(host); continue;}
      try {
        const ok = await ns.scp(Object.values(files), host, 'home');
        if (ok) ready.add(host); else ready.delete(host);
      } catch {ready.delete(host);}
    }

    const ranked = [];
    for (const host of hosts) {
      if (host === 'home' || !ns.hasRootAccess(host)) continue;
      const s = ns.getServer(host);
      if (s.purchasedByPlayer || s.moneyMax <= 0 ||
          s.requiredHackingSkill > ns.getHackingLevel()) continue;
      try {
        const pct = ns.hackAnalyze(host);
        const chance = ns.hackAnalyzeChance(host);
        if (!(pct > 0 && chance > 0)) continue;
        const ht = Math.max(1, Math.floor(CFG.steal / pct));
        const fraction = ht * pct;
        if (fraction >= 0.8) continue;
        const gt = Math.ceil(ns.growthAnalyze(host, 1 / (1 - fraction)) * 1.12);
        if (!(Number.isFinite(gt) && gt > 0)) continue;
        const w1 = Math.ceil(ht * 0.002 / ns.weakenAnalyze(1)) + 1;
        const w2 = Math.ceil(gt * 0.004 / ns.weakenAnalyze(1)) + 1;
        const cost = ht * ram.hack + gt * ram.grow + (w1 + w2) * ram.weaken;
        const score = s.moneyMax * fraction * chance /
          Math.max(1, cost * ns.getWeakenTime(host));
        if (Number.isFinite(score) && score > 0) ranked.push({host, score});
      } catch {}
    }
    ranked.sort((a, b) => b.score - a.score);
    targets = ranked.map(x => x.host);

    const avoid = new Set(targets);
    let best = null;
    for (const host of hosts) {
      if (!ns.hasRootAccess(host) || avoid.has(host) || host === 'home' ||
          ns.getServer(host).purchasedByPlayer) continue;
      if (ns.getServerRequiredHackingLevel(host) > ns.getHackingLevel()) continue;
      const time = ns.getWeakenTime(host);
      if (!Number.isFinite(time) || time <= 0) continue;
      const score = (3 + 0.3 * ns.getServerBaseSecurityLevel(host)) / time;
      if (!best || score > best.score) best = {host, score};
    }
    xpTarget = best?.host ?? targets[targets.length - 1] ?? null;
  }

  function readCoordination() {
    let next = {directions: new Map(), leases: new Set(), stamp: 0};
    try {
      const payload = JSON.parse(ns.read(CFG.stockCoordFile) || '{}');
      if (Number.isFinite(payload.time) &&
          Date.now() - payload.time >= 0 &&
          Date.now() - payload.time <= CFG.stockSignalTTL) {
        for (const [host, direction] of Object.entries(payload.directions || {})) {
          if (direction === 'L' || direction === 'S') next.directions.set(host, direction);
        }
        for (const host of payload.leases || []) {
          if (typeof host === 'string' && next.directions.has(host)) next.leases.add(host);
        }
        next.stamp = Number.isFinite(payload.revision) ? payload.revision : payload.time;
      }
    } catch {}
    for (const host of previousLeases) {
      if (!next.leases.has(host)) {
        const st = getState(host);
        // Do not drop the timestamps of batches launched before the lease.
        // Drain them, then perform a fresh prepare before resuming HWGW.
        st.phase = 'drain'; st.prepUntil = 0;
        st.nextHackEnd = 0; st.badSince = 0;
      }
    }
    previousLeases = new Set(next.leases);
    coord = next;
  }

  function stockInfluence(target, op) {
    const direction = coord.directions.get(target);
    return (direction === 'L' && op === 'grow') ||
           (direction === 'S' && op === 'hack');
  }

  function updateConflicts() {
    const foreign = new Set();
    stockOwnedRAM = 0;
    stockWorkerRam = ns.getScriptRam('sm-op.js', 'home') || 0;
    const otherWorkerNames = new Set([
      'b3-hack.js', 'b3-grow.js', 'b3-weaken.js',
      'b2-hack.js', 'b2-grow.js', 'b2-weaken.js',
      'ctl-hack.js', 'ctl-grow.js', 'ctl-weaken.js', 'sm-op.js'
    ]);
    for (const host of pool) {
      for (const p of ns.ps(host)) {
        if (p.filename === 'sm-op.js') stockOwnedRAM += p.threads * stockWorkerRam;
        if (otherWorkerNames.has(p.filename) && typeof p.args[0] === 'string') {
          foreign.add(p.args[0]);
        }
        // Workers from a previous b4 run must drain before rescheduling.
        if (['b4-hack.js', 'b4-grow.js', 'b4-weaken.js'].includes(p.filename) &&
            Number(p.args[2]) !== ns.pid) foreign.add(String(p.args[0]));
      }
    }
    conflicts = foreign;
  }

  function batchSpec(target) {
    try {
      const pct = ns.hackAnalyze(target);
      if (!(pct > 0)) return null;
      const ht = Math.max(1, Math.floor(CFG.steal / pct));
      const fraction = ht * pct;
      if (fraction >= 0.8) return null;
      const gt = Math.ceil(ns.growthAnalyze(target, 1 / (1 - fraction)) * 1.12);
      if (!Number.isFinite(gt) || gt <= 0) return null;
      const w1 = Math.ceil(ht * 0.002 / ns.weakenAnalyze(1)) + 1;
      const w2 = Math.ceil(gt * 0.004 / ns.weakenAnalyze(1)) + 1;
      return {ht, gt, w1, w2};
    } catch {return null;}
  }

  function schedule(now, slots, allowance, limit) {
    let spent = 0, batches = 0, preps = 0;
    let needsBudget = Infinity;
    const available = () => Math.max(0, allowance - spent);
    const hosts = targets.filter(h => !conflicts.has(h) && !coord.leases.has(h));
    // Always update completion state, even when the RAM budget is zero.
    for (const target of targets) {
      const st = getState(target);
      st.pending = st.pending.filter(end => end > now);
      if (st.phase === 'drain' && !st.pending.length) {
        st.phase = 'prepare';
        st.nextHackEnd = 0;
        st.badSince = 0;
      }
    }

    // Prep first, using partial operations when necessary.
    for (const target of hosts) {
      if (preps >= CFG.maxPrepPerPass) break;
      if (available() < Math.min(ram.grow, ram.weaken)) {
        needsBudget = Math.min(needsBudget, Math.min(ram.grow, ram.weaken));
        break;
      }
      const st = getState(target);
      if (st.phase !== 'prepare' || now < st.prepUntil) continue;
      const s = ns.getServer(target);
      let op = null, needed = 0;
      if (s.hackDifficulty > s.minDifficulty + 0.1) {
        op = 'weaken';
        needed = Math.ceil((s.hackDifficulty - s.minDifficulty) / ns.weakenAnalyze(1)) + 1;
      } else if (s.moneyAvailable < s.moneyMax * 0.98) {
        op = 'grow';
        try {needed = Math.ceil(ns.growthAnalyze(target,
          s.moneyMax / Math.max(1, s.moneyAvailable)));}
        catch {needed = 0;}
        if (!(Number.isFinite(needed) && needed > 0)) {
          // Extremely depleted targets can overflow growthAnalyze.
          needed = Math.ceil(ns.growthAnalyze(target, 1e6));
        }
      } else {
        st.phase = 'batch'; st.nextHackEnd = 0;
        continue;
      }
      const capacity = Math.floor(available() / ram[op]);
      const threads = Math.min(needed, capacity);
      if (threads < 1 || !Number.isFinite(threads)) {
        needsBudget = Math.min(needsBudget, ram[op]);
        continue;
      }
      const duration = op === 'grow' ? ns.getGrowTime(target) : ns.getWeakenTime(target);
      const finish = now + duration + CFG.launchLead;
      const result = launch(target, [{op, threads, finish, stock: stockInfluence(target, op)}], slots, available());
      if (result.ok) {
        spent += result.cost; preps++; prepCount++;
        st.prepUntil = finish + 500;
      }
    }

    // Greedy but fair: at most one new batch per target per round.
    // Repeated rounds deepen the schedule ahead rather than stopping
    // after the fixed ~2-batch horizon used by the old controller.
    for (let round = 0; batches < limit; round++) {
      let any = false;
      for (const target of hosts) {
        if (batches >= limit) break;
        const st = getState(target);
        if (st.phase !== 'batch') continue;
        const s = ns.getServer(target);
        if (s.moneyAvailable < s.moneyMax * 0.55 ||
            s.hackDifficulty > s.minDifficulty + 3) {
          if (!st.badSince) st.badSince = now;
          if (now - st.badSince > 10000) st.phase = 'drain';
          continue;
        }
        st.badSince = 0;
        const weakTime = ns.getWeakenTime(target);
        const earliest = now + weakTime + CFG.launchLead + CFG.gap * 2;
        const finish = Math.max(earliest, st.nextHackEnd);
        if (finish > earliest + CFG.scheduleAhead) continue;
        const b = batchSpec(target);
        if (!b) continue;
        const jobs = [
          {op: 'hack', threads: b.ht, finish, stock: stockInfluence(target, 'hack')},
          {op: 'weaken', threads: b.w1, finish: finish + CFG.gap},
          {op: 'grow', threads: b.gt, finish: finish + 2 * CFG.gap, stock: stockInfluence(target, 'grow')},
          {op: 'weaken', threads: b.w2, finish: finish + 3 * CFG.gap}
        ];
        const result = launch(target, jobs, slots, available());
        if (!result.ok) {
          if (result.reason === 'budget') needsBudget = Math.min(needsBudget, result.cost);
          continue;
        }
        spent += result.cost;
        batches++; batchCount++; any = true;
        st.pending.push(finish + 3 * CFG.gap + 1000);
        st.nextHackEnd = finish + CFG.spacing;
      }
      if (!any) break;
    }
    return {spent, batches, preps, needsBudget};
  }

  function reclaimXP(needed) {
    let reclaimed = 0;
    for (const [pid, job] of xpJobs) {
      if (!ns.isRunning(pid, job.host)) {
        xpJobs.delete(pid);
        continue;
      }
      if (ns.kill(pid)) {
        reclaimed += job.ram;
        xpJobs.delete(pid);
      }
      if (reclaimed >= needed) break;
    }
    return reclaimed;
  }

  function fillXP(slots, allowance) {
    if (!CFG.xpBackfill || !xpTarget) return {spent: 0, jobs: 0};
    let spent = 0, jobs = 0;
    const available = slots.filter(s => s.host !== 'home');
    available.sort((a, b) => b.free - a.free);
    for (const slot of available) {
      while (jobs < CFG.maxXPJobsPerPass && allowance - spent >= ram.xp && slot.free >= ram.xp) {
        const space = Math.min(CFG.xpChunkGB, allowance - spent, slot.free);
        const threads = Math.floor(space / ram.xp);
        if (threads < 1) break;
        const cost = threads * ram.xp;
        const pid = ns.exec(files.xp, slot.host, threads, xpTarget, ns.pid, serial++);
        if (pid === 0) break;
        xpJobs.set(pid, {host: slot.host, ram: cost});
        spent += cost; jobs++; xpCount++;
        slot.free -= cost;
      }
      if (jobs >= CFG.maxXPJobsPerPass) break;
    }
    return {spent, jobs};
  }

  ns.tprint('Controller v4-STOCK online | 50% core + up to 35% stock RAM.');
  ns.ui.openTail();

  while (true) {
    const now = Date.now();
    if (now >= nextScan) {
      await discover();
      nextScan = Date.now() + CFG.scanEvery;
    }
    if (now >= nextConflicts) {
      updateConflicts();
      nextConflicts = Date.now() + CFG.conflictScanEvery;
    }

    if (now >= nextXPPrune) {
      nextXPPrune = Date.now() + 5000;
      for (const [pid, job] of xpJobs) {
        if (!ns.isRunning(pid, job.host)) xpJobs.delete(pid);
      }
    }

    readCoordination();
    // Acknowledge leases, so stocks.js waits for our scheduler before
    // starting workers on a previously batched target.
    if (now >= nextHeartbeat) {
      nextHeartbeat = now + 1000;
      await ns.write(CFG.stockHeartbeatFile, JSON.stringify({
        time: Date.now(), pid: ns.pid, signalTime: coord.stamp,
        acceptedLeases: [...coord.leases], version: 1
      }), 'w');
    }

    let snap = snapshot();
    const first = schedule(now, snap.slots, snap.allowance, CFG.maxBatchesPerPass);
    let moneyBatches = first.batches;
    let prepOps = first.preps;
    let moneySpent = first.spent;

    // XP RAM is expendable. Recover it only if a full money batch or
    // prep operation was denied by the RAM budget.
    if (Number.isFinite(first.needsBudget) &&
        first.needsBudget > snap.allowance - first.spent &&
        moneyBatches < CFG.maxBatchesPerPass && xpJobs.size > 0) {
      if (reclaimXP(Math.max(first.needsBudget, CFG.xpChunkGB)) > 0) {
        snap = snapshot();
        const retry = schedule(now, snap.slots, snap.allowance,
          CFG.maxBatchesPerPass - moneyBatches);
        moneyBatches += retry.batches;
        prepOps += retry.preps;
        moneySpent += retry.spent;
        snap.allowance -= retry.spent;
      } else {
        snap = snapshot();
      }
    } else {
      snap.allowance -= first.spent;
    }

    const xp = Date.now() - startedAt >= CFG.xpStartDelayMs
      ? fillXP(snap.slots, Math.max(0, snap.allowance))
      : {spent: 0, jobs: 0};

    if (now - lastReport >= CFG.reportEvery) {
      lastReport = now;
      const status = snapshot();
      const percent = status.total > 0 ? 100 * status.used / status.total : 0;
      const pending = [...states.values()].reduce((n, s) =>
        n + s.pending.filter(t => t > now).length, 0);
      const corePct = status.total ? status.effectiveUsed / status.total * 100 : 0;
      ns.print(`Total RAM ${percent.toFixed(1)}% | Core ${corePct.toFixed(1)}% / 50% | Stock workers ${(stockOwnedRAM / 1024).toFixed(1)} TB`);
      ns.print(`${(status.used / 1024).toFixed(1)} / ${(status.total / 1024).toFixed(1)} TB | Stock leases ${coord.leases.size} | Stock signals ${coord.directions.size}`);
      ns.print(`Targets ${targets.length} | Hosts ${pool.length} | ` +
        `Batches pending ${pending} | Total batches ${batchCount}`);
      ns.print(`This pass: ${moneyBatches} new HWGW, ${prepOps} prep, ${xp.jobs} XP fill`);
      ns.print(`Total prep ${prepCount} | Total XP jobs ${xpCount} | ` +
        `Foreign targets ${conflicts.size}`);
      ns.print(`XP backfill ${CFG.xpBackfill ? 'ON' : 'OFF'} | ` +
        `Target ${xpTarget ?? 'none'}`);
    }
    await ns.sleep(CFG.tick);
  }
}

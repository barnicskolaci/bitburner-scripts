/**
 * bootstrap.js | Bitburner 3.x
 * One-command recovery after augmentations. Does not require Singularity.
 *
 * Usage:
 *   run bootstrap.js                 One startup pass (recommended)
 *   run bootstrap.js --watch         Keep services alive (30 second checks)
 *   run bootstrap.js --dry-run       Show planned actions, change nothing
 *   run bootstrap.js --backdoor      Include terminal-UI backdoor automation
 *   run bootstrap.js --infiltration  Include infiltration watcher (opt-in)
 *
 * No forced kills, no duplicate launches, no file deletions.
 */

/** @param {NS} ns */
export async function main(ns) {
  if (ns.getHostname() !== 'home') {
    ns.tprint('BOOTSTRAP: Run on home.');
    return;
  }

  ns.disableLog('ALL');
  const flags = new Set(ns.args.map(String));
  const dryRun = flags.has('--dry-run');
  const watch = flags.has('--watch');
  const backdoor = flags.has('--backdoor');
  const infiltration = flags.has('--infiltration');
  const intervalMs = 30000;
  const retryMs = 120000;

  const core = [
    {file: 'controller-v4-stock.js', description: 'Hacking + XP + stock-aware scheduler'},
    {file: 'auto-contract.js', description: 'Coding contracts'},
    {file: 'hacknet-auto.js', description: 'Hacknet investments'},
    {file: 'cloud-auto.js', description: 'Cloud server expansion'},
    {file: 'stocks.js', description: 'Stock trader / manipulator'},
  ];
  if (backdoor) core.push({file: 'auto-backdoor.js', description: 'UI backdoors (owns terminal)'});
  if (infiltration) core.push({file: 'infiltration-watch.js', description: 'Infiltration UI watcher'});

  // Keep minimum retry interval for services that exit immediately,
  // for example when TIX access is unavailable after a reset.
  const lastAttempt = new Map();
  const lastNotice = new Map();
  let cycle = 0;

  function logThrottled(key, message) {
    const now = Date.now();
    if (cycle === 1 || now - (lastNotice.get(key) || 0) >= retryMs) {
      ns.tprint(message);
      lastNotice.set(key, now);
    }
  }

  function activeFiles() {
    const seen = new Set(['home']);
    const servers = ['home'];
    for (let i = 0; i < servers.length; i++) {
      try {
        for (const host of ns.scan(servers[i])) {
          if (!seen.has(host)) {
            seen.add(host);
            servers.push(host);
          }
        }
      } catch {}
    }

    const active = new Set();
    for (const host of servers) {
      try {
        for (const p of ns.ps(host)) active.add(p.filename);
      } catch {}
    }
    return active;
  }

  const olderControllers = ['controller.js', 'controller-v2.js', 'controller-v3.js', 'controller-v4.js'];
  do {
    cycle++;
    const active = activeFiles();
    const oldActive = olderControllers.filter(name => active.has(name));
    let started = 0, already = 0, missing = 0, blocked = 0;

    for (const service of core) {
      if (!ns.fileExists(service.file, 'home')) {
        missing++;
        logThrottled('missing:' + service.file,
          `BOOTSTRAP: Missing ${service.file}, skipped (${service.description}).`);
        continue;
      }
      if (active.has(service.file)) {
        already++;
        if (dryRun) ns.tprint(`ALREADY RUNNING: ${service.file}`);
        continue;
      }
      if (service.file === 'controller-v4-stock.js' && oldActive.length) {
        blocked++;
        logThrottled('controller-conflict',
          `BOOTSTRAP: Old controller active (${oldActive.join(', ')}). Stop it before starting v4-stock.`);
        continue;
      }
      if (dryRun) {
        ns.tprint(`WOULD START: ${service.file} (${service.description})`);
        continue;
      }
      const now = Date.now();
      if (now - (lastAttempt.get(service.file) || 0) < retryMs) continue;
      lastAttempt.set(service.file, now);
      const pid = ns.run(service.file, 1);
      if (pid > 0) {
        started++;
        active.add(service.file);
        ns.tprint(`BOOTSTRAP: Started ${service.file} (PID ${pid}).`);
      } else {
        logThrottled('launch:' + service.file,
          `BOOTSTRAP: Could not start ${service.file}; check home RAM and script logs.`);
      }
      // Give the new service a moment to initialise before starting the next.
      await ns.sleep(250);
    }
    ns.tprint(`BOOTSTRAP: ${dryRun ? 'Preview' : 'Pass'} ${cycle}: ` +
      `${started} started, ${already} running, ${missing} missing, ${blocked} blocked.`);
    if (!watch || dryRun) return;
    await ns.sleep(intervalMs);
  } while (true);
}

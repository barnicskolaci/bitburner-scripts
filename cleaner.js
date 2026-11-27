/**
 * cleaner.js | Bitburner 3.x | Unused script-file cleaner (NOT a process killer)
 *
 * Copy to home and run:
 *   run cleaner.js                     AUDIT .js files, delete nothing
 *   run cleaner.js --delete            BACK UP then delete unprotected idle .js
 *   run cleaner.js --restore           Restore from latest cleaner backup
 *   run cleaner.js --restore <name>    Restore a named cleaner-backup-*.txt
 *   run cleaner.js --known-only        Limit candidates to known old versions
 *
 * Protects current suite, generated workers, running scripts on reachable
 * hosts and files statically referenced by protected scripts. Backs up source
 * code to home before deletion. Doesn't modify .txt data, ledgers, or saves.
 *
 * IMPORTANT: Script use cannot be proven from filenames alone. Dynamic imports,
 * external schedulers, or manual one-off programs may not be discoverable.
 * Inspect the preview before using --delete. Only 'home' is cleaned.
 */

const KEEP = new Set([
  // Management and current suite
  'bootstrap.js', 'cleaner.js',
  'controller-v4-stock.js', 'stocks.js', 'stocks-v3.js',
  'contracts-auto.js', 'auto-contract.js',
  'hacknet-auto.js', 'cloud-auto.js',
  'darknet-auto.js', 'backdoor-auto.js', 'auto-backdoor.js',
  'ipvgo-lite.js', 'go-choose-move.js',
  'jobs-dom.js', 'autoinfiltrate.js', 'autoinfiltrate-farm.js',
  // Essential generated workers, including stock, controller and darknet
  'b4-hack.js', 'b4-grow.js', 'b4-weaken.js', 'b4-xp.js',
  'sm-op.js',
  'dn-agent.js', 'dn-phish.js', 'dn-promote.js', 'dn-stasis.js',
]);

// Older revisions known from prior controller experiments; adjust as needed.
const LEGACY = new Set([
  'controller.js', 'controller-v2.js', 'controller-v3.js',
  'controller-v4.js', 'controller-v4-old.js',
  'stocks-v1.js', 'stocks-v2.js',
  'b2-hack.js', 'b2-grow.js', 'b2-weaken.js',
  'b3-hack.js', 'b3-grow.js', 'b3-weaken.js',
  'ctl-hack.js', 'ctl-grow.js', 'ctl-weaken.js',
]);

const BACKUP_INDEX = 'cleaner-last-backup.txt';
const strip = f => String(f).replace(/^\/+/, '');

function networkHosts(ns) {
  const seen = new Set(['home']);
  const hosts = ['home'];
  for (let i = 0; i < hosts.length; i++) {
    try {
      for (const host of ns.scan(hosts[i])) {
        if (!seen.has(host)) { seen.add(host); hosts.push(host); }
      }
    } catch { /* Skip inaccessible network nodes. */ }
  }
  return hosts;
}

function referencedScripts(content) {
  // Overprotection is intentional: even references in comments stay safe.
  return String(content).match(/[\w./-]+\.js\b/g) || [];
}

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  if (ns.getHostname() !== 'home') {
    ns.tprint('[CLEAN] Run on home.');
    return;
  }
  const argv = ns.args.map(String);
  const flags = new Set(argv);
  const remove = flags.has('--delete');
  const legacyOnly = flags.has('--known-only');
  const restore = flags.has('--restore');
  const log = (msg) => {
    ns.print('[CLEAN] ' + msg);
    ns.tprint('[CLEAN] ' + msg);
  };

  if (restore) {
    const at = argv.indexOf('--restore');
    const explicit = argv[at + 1];
    const sourceFile = explicit && !explicit.startsWith('--')
      ? explicit : ns.read(BACKUP_INDEX).trim();
    if (!sourceFile || !ns.fileExists(sourceFile, 'home')) {
      log('No backup found. Give --restore cleaner-backup-....txt');
      return;
    }
    let backup;
    try { backup = JSON.parse(ns.read(sourceFile)); }
    catch (e) { log('Invalid backup: ' + e); return; }
    if (!backup || backup.version !== 1 || !Array.isArray(backup.files)) {
      log('Unrecognized backup format; refusing to restore.');
      return;
    }
    let count = 0, skipped = 0;
    for (const row of backup.files) {
      if (!row || !/^[\w./-]+\.js$/.test(row.name) ||
          typeof row.source !== 'string') continue;
      if (ns.fileExists(row.name, 'home')) { skipped++; continue; }
      await ns.write(row.name, row.source, 'w');
      count++;
      log('RESTORED ' + row.name);
    }
    log(`Restored ${count} scripts; ${skipped} existing scripts left untouched.`);
    return;
  }

  const all = ns.ls('home', '.js').filter(f => f.endsWith('.js')).sort();
  const installed = new Set(all.map(strip));
  const running = new Set();
  const hosts = networkHosts(ns);
  for (const host of hosts) {
    try { for (const p of ns.ps(host)) running.add(strip(p.filename)); }
    catch { /* Skip inaccessible hosts. */ }
  }

  // Protect known files and anything active; then protect transitively
  // referenced .js files found in their source on home.
  const protectedNames = new Set([...KEEP, ...running, strip(ns.getScriptName())]);
  let changed;
  do {
    changed = false;
    for (const name of [...protectedNames]) {
      if (!installed.has(name)) continue;
      for (const ref of referencedScripts(ns.read(name))) {
        const normalized = strip(ref);
        if (!installed.has(normalized) || protectedNames.has(normalized)) continue;
        protectedNames.add(normalized);
        changed = true;
      }
    }
  } while (changed);

  const candidates = all.filter(f =>
    !protectedNames.has(strip(f)) &&
    (!legacyOnly || LEGACY.has(strip(f)))
  );
  log(`${all.length} .js files on home; ` +
      `${running.size} running script names across ${hosts.length} hosts.`);
  log(`Protected ${all.length - candidates.length} scripts; ` +
      `${candidates.length} candidate(s) for deletion.`);
  for (const f of candidates) log('CANDIDATE ' + f);

  if (!remove) {
    log('AUDIT ONLY. Review candidates, then run cleaner.js --delete.');
    log('Use --known-only to restrict to known old controller/worker revisions.');
    return;
  }
  if (candidates.length === 0) {
    log('Nothing to delete.');
    return;
  }

  const backupFile = 'cleaner-backup-' + Date.now() + '.txt';
  const backup = {
    version: 1,
    createdAt: new Date().toISOString(),
    files: candidates.map(name => ({name, source: ns.read(name)})),
  };
  // Refuse to delete if backup failed, or if content read looks empty.
  if (backup.files.some(row => typeof row.source !== 'string' || !row.source.length)) {
    log('ERROR: Could not read a candidate script. Deleting nothing.');
    return;
  }
  try {
    await ns.write(backupFile, JSON.stringify(backup), 'w');
    if (!ns.fileExists(backupFile, 'home')) throw new Error('Backup not found');
    await ns.write(BACKUP_INDEX, backupFile, 'w');
  } catch (e) {
    log('ERROR: Could not create backup, deleting nothing: ' + String(e));
    return;
  }
  log('BACKUP created: ' + backupFile);

  // Recheck liveness immediately before removing each file.
  let deleted = 0, retained = 0;
  const nowActive = new Set();
  for (const host of networkHosts(ns)) {
    try { for (const p of ns.ps(host)) nowActive.add(strip(p.filename)); }
    catch { /* host unavailable */ }
  }
  for (const file of candidates) {
    if (nowActive.has(strip(file))) {
      retained++;
      log('SKIPPED running ' + file);
      continue;
    }
    if (ns.rm(file, 'home')) {
      deleted++;
      log('DELETED ' + file);
    } else {
      retained++;
      log('COULD NOT DELETE ' + file);
    }
  }
  log(`Finished: ${deleted} deleted, ${retained} skipped/failed.`);
  log('Undo with: run cleaner.js --restore');
}

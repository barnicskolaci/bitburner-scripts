// Only files explicitly retired from the maintained repository may be deleted.
// Do not infer that unfamiliar or idle scripts are unused.
const LEGACY = new Set([
    "auto-cloud.js",
    "auto-contract.js",
    "b4-grow.js",
    "b4-hack.js",
    "b4-weaken.js",
    "b4-xp.js",
    "bootstrap.js",
    "cloud-auto.js",
    "company-rep-55k-coop-fixed.js",
    "controller-v4-stock.js",
    "darknet-auto.js",
    "dn-agent.js",
    "dn-phish.js",
    "dn-promote.js",
    "dn-stasis.js",
    "hacknet-auto.js",
    "ipvgo-lite-controller.js",
    "optimize-stanek.js.og.js",
    "patch-66ton99.js",
    "patch-autopilot.js",
    "patch-charisma.js",
    "patch-darknet-early.js",
    "patch-darknet-hud.js",
    "patch-darknet-start.js",
    "patch-hud.js",
    "patch-infiltration-perf.js",
    "patch-infiltration.js",
    "patch-infrastructure.js",
    "patch-liquidation.js",
    "patch-manager-launch.js",
    "patch-programs.js",
    "patch-quiet.js",
    "patch-reset.js",
    "patch-tor.js",
    "rep-to-55k.js",
    "sm-op.js",
    "stocks.js",
    "test.js"
]);
const BACKUP_INDEX = 'cleaner-last-backup.txt';
function strip(file) {
    return String(file).replace(/^\/+/, '');
}
function networkHosts(ns) {
    const seen = new Set(['home']);
    const hosts = ['home'];
    for (let i = 0; i < hosts.length; i++) {
        const host = hosts[i];
        if (host === undefined)
            continue;
        try {
            for (const neighbor of ns.scan(host)) {
                if (!seen.has(neighbor)) {
                    seen.add(neighbor);
                    hosts.push(neighbor);
                }
            }
        }
        catch { /* Skip inaccessible network nodes. */ }
    }
    return hosts;
}
function referencedScripts(content) {
    // Overprotection is intentional: even references in comments stay safe.
    return String(content).match(/[\w./-]+\.js\b/g) || [];
}
function isRecord(value) {
    return typeof value === 'object' && value !== null;
}
function isBackup(value) {
    return isRecord(value) && value['version'] === 1 && Array.isArray(value['files']);
}
/**
 * cleaner.js | Bitburner 3.x | Unused script-file cleaner (NOT a process killer)
 *
 * Copy to home and run:
 *   run cleaner.js                     AUDIT .js files, delete nothing
 *   run cleaner.js --delete            BACK UP then delete idle, explicitly retired .js
 *   run cleaner.js --restore           Restore from latest cleaner backup
 *   run cleaner.js --restore <name>    Restore a named cleaner-backup-*.txt
 *   run cleaner.js --known-only        Compatibility alias; always known-only now
 *
 * Protects every non-retired script, running scripts on reachable hosts, and
 * runtime references from retained scripts. Backs up retired sources on home
 * before deletion. Doesn't modify .txt data, ledgers, or saves.
 *
 * IMPORTANT: Script use cannot be proven from filenames alone. Dynamic imports,
 * external schedulers, or manual one-off programs may not be discoverable.
 * Inspect the preview before using --delete. Only 'home' is cleaned.
 */
export async function main(ns) {
    ns.disableLog('ALL');
    if (ns.getHostname() !== 'home') {
        ns.tprint('[CLEAN] Run on home.');
        return;
    }
    const argv = ns.args.map(String);
    const flags = new Set(argv);
    const remove = flags.has('--delete');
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
        let parsed;
        try {
            parsed = JSON.parse(ns.read(sourceFile));
        }
        catch (error) {
            log('Invalid backup: ' + String(error));
            return;
        }
        if (!isBackup(parsed)) {
            log('Unrecognized backup format; refusing to restore.');
            return;
        }
        let count = 0, skipped = 0;
        for (const row of parsed.files) {
            if (!isRecord(row))
                continue;
            const name = row['name'];
            const source = row['source'];
            if (typeof name !== 'string' || !/^[\w./-]+\.js$/.test(name) || typeof source !== 'string')
                continue;
            if (ns.fileExists(name, 'home')) {
                skipped++;
                continue;
            }
            await ns.write(name, source, 'w');
            count++;
            log('RESTORED ' + name);
        }
        log(`Restored ${count} scripts; ${skipped} existing scripts left untouched.`);
        return;
    }
    const all = ns.ls('home', '.js').filter(file => file.endsWith('.js')).sort();
    const installed = new Set(all.map(strip));
    const running = new Set();
    const hosts = networkHosts(ns);
    for (const host of hosts) {
        try {
            for (const process of ns.ps(host))
                running.add(strip(process.filename));
        }
        catch { /* Skip inaccessible hosts. */ }
    }
    // Protect known files and anything active; then protect transitively
    // referenced .js files found in their source on home.
    const protectedNames = new Set([
        ...all.map(strip).filter(file => !LEGACY.has(file)),
        ...running,
        strip(ns.getScriptName()),
    ]);
    let changed;
    do {
        changed = false;
        for (const name of [...protectedNames]) {
            if (!installed.has(name) || name === strip(ns.getScriptName()))
                continue;
            for (const reference of referencedScripts(ns.read(name))) {
                const normalized = strip(reference);
                if (!installed.has(normalized) || protectedNames.has(normalized))
                    continue;
                protectedNames.add(normalized);
                changed = true;
            }
        }
    } while (changed);
    const candidates = all.filter(file => !protectedNames.has(strip(file)) &&
        LEGACY.has(strip(file)));
    log(`${all.length} .js files on home; ` +
        `${running.size} running script names across ${hosts.length} hosts.`);
    log(`Protected ${all.length - candidates.length} scripts; ` +
        `${candidates.length} candidate(s) for deletion.`);
    for (const file of candidates)
        log('CANDIDATE ' + file);
    if (!remove) {
        log('AUDIT ONLY. Review candidates, then run cleaner.js --delete.');
        log('Only explicitly retired repository files are eligible.');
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
        files: candidates.map(name => ({ name, source: ns.read(name) })),
    };
    // Refuse to delete if backup failed, or if content read looks empty.
    if (backup.files.some(row => typeof row.source !== 'string' || !row.source.length)) {
        log('ERROR: Could not read a candidate script. Deleting nothing.');
        return;
    }
    try {
        await ns.write(backupFile, JSON.stringify(backup), 'w');
        if (!ns.fileExists(backupFile, 'home'))
            throw new Error('Backup not found');
        await ns.write(BACKUP_INDEX, backupFile, 'w');
    }
    catch (error) {
        log('ERROR: Could not create backup, deleting nothing: ' + String(error));
        return;
    }
    log('BACKUP created: ' + backupFile);
    // Recheck liveness immediately before removing each file.
    let deleted = 0, retained = 0;
    const nowActive = new Set();
    for (const host of networkHosts(ns)) {
        try {
            for (const process of ns.ps(host))
                nowActive.add(strip(process.filename));
        }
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
        }
        else {
            retained++;
            log('COULD NOT DELETE ' + file);
        }
    }
    log(`Finished: ${deleted} deleted, ${retained} skipped/failed.`);
    log('Undo with: run cleaner.js --restore');
}

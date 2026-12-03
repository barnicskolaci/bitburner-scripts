import type { NS } from '@ns';

type StringRecord = Record<string, string>;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function patchedFiles(raw: string): StringRecord {
    const backup: unknown = JSON.parse(raw);
    if (!isRecord(backup)) throw new TypeError('Invalid backup record');
    const value = backup['patched'];
    if (typeof value === 'string') return { 'infiltrate.js': value };
    if (!isRecord(value)) throw new TypeError('Invalid patched file map');

    const files: StringRecord = {};
    for (const [path, content] of Object.entries(value)) {
        if (typeof content !== 'string') throw new TypeError('Invalid patched file content');
        files[path] = content;
    }
    return files;
}

/** Reports local patch markers, backups, and runtime status without changing the game. */
export async function main(ns: NS): Promise<void> {
    const checks: [string, string][] = [
        ["faction-manager.js", "66TON99-PROGRESSION-V2"],
        ["infiltrate.js", "INFILTRATION-PERFORMANCE-V2"],
        ["work-for-factions.js", "INFILTRATION-CHARISMA-V1"],
        ["daemon.js", "INFRASTRUCTURE-ECONOMY-V1"],
        ["Tasks/darknet-manager.js", "INFRASTRUCTURE-ECONOMY-V1"],
        ["Tasks/program-manager.js", "INFRASTRUCTURE-ECONOMY-V1"],
        ["Tasks/ram-manager.js", "INFRASTRUCTURE-ECONOMY-V1"],
        ["stockmaster.js", "INFRASTRUCTURE-ECONOMY-V1"]
    ];

    ns.tprint("===== PATCH AUDIT =====");

    for (const [file, marker] of checks) {
        const src = ns.read(file);
        const status = !src ? "FILE MISSING" :
            src.includes(marker) ? "PATCH PRESENT" :
            "PATCH MISSING";

        ns.tprint(`${status}: ${file} | ${marker}`);
    }

    ns.tprint("===== BACKUP VERIFICATION =====");

    for (const file of [
        "infrastructure-economy-backup.txt",
        "infiltrate-pre-performance.txt"
    ]) {
        try {
            const patched = patchedFiles(ns.read(file));
            for (const [path, expected] of Object.entries(patched)) {
                ns.tprint(`${ns.read(path) === expected ? "EXACT MATCH" : "DIFFERS"}: ${path}`);
            }
        } catch {
            ns.tprint(`Backup unavailable: ${file}`);
        }
    }

    ns.tprint("===== DARKNET =====");

    ns.tprint("TOR: " + ns.scan("home").includes("darkweb"));
    ns.tprint("Navigator: " + ns.fileExists("DarkscapeNavigator.exe", "home"));
    ns.tprint("Formulas: " + ns.fileExists("Formulas.exe", "home"));

    for (const file of [
        "Tasks/darknet-manager.js",
        "darknet.js",
        "darknet-worker.js",
        "Tasks/program-manager.js"
    ]) {
        ns.tprint(`${file}: ${ns.getScriptRam(file)} GB`);
    }

    ns.tprint("===== HOME RAM =====");

    const max = ns.getServerMaxRam("home");
    const used = ns.getServerUsedRam("home");

    ns.tprint(`Total: ${max} GB`);
    ns.tprint(`Used: ${used} GB`);
    ns.tprint(`Free: ${max - used} GB`);

    ns.tprint("===== HOME MANAGERS =====");

    for (const process of ns.ps("home")) {
        if (/darknet|daemon|autopilot|faction|stockmaster|ram-manager|program-manager|^hack\.js/.test(process.filename))
            ns.tprint(`${process.pid}: ${process.filename} ${JSON.stringify(process.args)}`);
    }

    ns.tprint("===== DARKWEB PROCESSES =====");

    try {
        for (const process of ns.ps("darkweb"))
            ns.tprint(`${process.pid}: ${process.filename} x${process.threads}`);
    } catch {
        ns.tprint("Cannot inspect darkweb processes.");
    }

    ns.tprint("===== RAM PURCHASE TARGET =====");
    ns.tprint(ns.read("/Temp/home-ram-priority.txt") || "None");

    ns.tprint("===== AUDIT COMPLETE =====");
}

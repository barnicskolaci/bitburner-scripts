/** @param {NS} ns */
export async function main(ns) {
    const checks = [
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
            const backup = JSON.parse(ns.read(file));
            const patched = typeof backup.patched === "string"
                ? {"infiltrate.js": backup.patched}
                : backup.patched;

            for (const [path, expected] of Object.entries(patched)) {
                ns.tprint(
                    `${ns.read(path) === expected ?
                        "EXACT MATCH" : "DIFFERS"}: ${path}`
                );
            }
        } catch {
            ns.tprint(`Backup unavailable: ${file}`);
        }
    }

    ns.tprint("===== DARKNET =====");

    ns.tprint("TOR: " + ns.scan("home").includes("darkweb"));
    ns.tprint("Navigator: " +
        ns.fileExists("DarkscapeNavigator.exe", "home"));
    ns.tprint("Formulas: " +
        ns.fileExists("Formulas.exe", "home"));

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

    for (const p of ns.ps("home")) {
        if (/darknet|daemon|autopilot|faction|stockmaster|ram-manager|program-manager|^hack\.js/.test(p.filename))
            ns.tprint(`${p.pid}: ${p.filename} ${JSON.stringify(p.args)}`);
    }

    ns.tprint("===== DARKWEB PROCESSES =====");

    try {
        for (const p of ns.ps("darkweb"))
            ns.tprint(`${p.pid}: ${p.filename} x${p.threads}`);
    } catch {
        ns.tprint("Cannot inspect darkweb processes.");
    }

    ns.tprint("===== RAM PURCHASE TARGET =====");
    ns.tprint(ns.read("/Temp/home-ram-priority.txt") || "None");

    ns.tprint("===== AUDIT COMPLETE =====");
}
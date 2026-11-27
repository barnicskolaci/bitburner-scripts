
/** @param {NS} ns */
export async function main(ns) {
    const changes = [
        ["daemon.js", 1, 1],
        ["Tasks/tor-manager.js", 1, 0],
        ["Tasks/darknet-manager.js", 1, 0]
    ];

    const backup = {};
    const patched = {};

    const oldScan = 'ns.scan("home").includes("darkweb")';
    const oldHosts = 'allHostNames.includes("darkweb")';
    const replacement = 'ns.hasTorRouter()';

    for (const [file, scans, hosts] of changes) {
        const src = ns.read(file);

        if (!src) {
            ns.tprint("ERROR: Missing " + file);
            return;
        }

        if (src.split(oldScan).length - 1 !== scans ||
            src.split(oldHosts).length - 1 !== hosts) {
            ns.tprint("ERROR: Source mismatch: " + file);
            return;
        }

        backup[file] = src;
        patched[file] = src
            .replaceAll(oldScan, replacement)
            .replaceAll(oldHosts, replacement);
    }

    if (ns.args.includes("--dry-run")) {
        ns.tprint("SUCCESS: All four replacements verified.");
        return;
    }

    await ns.write(
        "tor-fix-backup.txt",
        JSON.stringify(backup),
        "w"
    );

    for (const [file, src] of Object.entries(patched)) {
        await ns.write(file, src, "w");
        ns.tprint("FIXED: " + file);
    }

    ns.tprint("SUCCESS: TOR compatibility patch installed.");
    ns.tprint("TOR ownership: " + ns.hasTorRouter());
}

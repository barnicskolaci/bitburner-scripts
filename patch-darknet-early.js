
/** @param {NS} ns */
export async function main(ns) {
    const file = "daemon.js";
    const original = ns.read(file);
    const backup = "darknet-early-backup.txt";
    const marker = "// DARKNET-EARLY-START-V1";

    let src = original;

    function replace(from, to) {
        if (src.split(from).length !== 2)
            throw Error("Source mismatch: " + from);

        src = src.replace(from, to);
    }

    try {
        if (src.includes(marker)) {
            ns.tprint("Already patched.");
            return;
        }

        if (!src.includes("function darknetPendingHomeRam("))
            throw Error("Infrastructure patch is missing.");

        // Replace only the Darknet helper definition.

        const anchor = 'name: "Tasks/darknet-manager.js",';
        const pos = src.indexOf(anchor);

        if (pos < 0)
            throw Error("Darknet helper not found.");

        const start = src.lastIndexOf(
            "\n                {", pos
        );

        const end = src.indexOf(
            "\n                },", pos
        );

        if (start < 0 || end < pos)
            throw Error("Darknet helper source mismatch.");

        const block = src.slice(
            start, end + "\n                },".length
        );

        replace(block, `
                {
                    ${marker}
                    name: "Tasks/darknet-manager.js",
                    args: () => [
                        "--home-reserve", 8,
                        ...(!openTailWindows ?
                            ["--no-tail-windows"] : [])
                    ],
                    shouldRun: () =>
                        !options["disable-darknet"] &&
                        ns.fileExists(
                            "DarkscapeNavigator.exe", "home"
                        ) &&
                        ns.getServerMaxRam("home") -
                        ns.getServerUsedRam("home") >=
                            darknetPendingHomeRam(ns) + 8,
                    cooldownMs: 5000,
                    relaunchIfExited: true,
                    ignoreReservedRam: true,
                },`);

        // Move Darknet ahead of all other startup helpers.

        replace(
            "        // Add any additional scripts to be run provided by --run-script arguments",
            `        const earlyDarknetIndex =
            asynchronousHelpers.findIndex(tool =>
                tool.name.endsWith("darknet-manager.js"));

        if (earlyDarknetIndex >= 0)
            asynchronousHelpers.unshift(
                ...asynchronousHelpers.splice(
                    earlyDarknetIndex, 1
                )
            );

        // Add any additional scripts to be run provided by --run-script arguments`
        );

        // Darknet manager must execute on home,
        // even when the daemon uses its low-RAM path.

        replace(
            "const runResult = lowHomeRam ?",
            `const runResult =
            scriptBaseName(tool.name) === "darknet-manager.js" ?
                await exec(ns, tool.name, "home",
                    tool.runOptions, ...args) :
            lowHomeRam ?`
        );

        if (ns.args.includes("--dry-run")) {
            ns.tprint("SUCCESS: All changes compatible.");
            ns.tprint("No files modified.");
            return;
        }

        if (ns.fileExists(backup, "home"))
            throw Error("Backup already exists.");

        await ns.write(backup, original, "w");

        if (ns.read(backup) !== original)
            throw Error("Backup verification failed.");

        await ns.write(file, src, "w");

        if (ns.read(file) !== src) {
            await ns.write(file, original, "w");
            throw Error("Write failed. Restored original.");
        }

        ns.tprint("SUCCESS: Early Darknet startup enabled.");
        ns.tprint("Darknet precedes faction and hacking helpers.");
        ns.tprint("Dynamic RAM requirement + 8 GB headroom.");

    } catch (error) {
        ns.tprint("ERROR: " + String(error));
    }
}


/** @param {NS} ns */
export async function main(ns) {
    const D = "daemon.js";
    const T = "Tasks/tor-manager.js";
    const M = "Tasks/darknet-manager.js";

    const files = [D, T, M];
    const marker = "// MANAGER-LAUNCH-FIX-V1";

    const original = Object.fromEntries(
        files.map(f => [f, ns.read(f)])
    );

    const src = { ...original };

    function replace(pattern, replacement) {
        if ([...src[D].matchAll(pattern)].length !== 1)
            throw Error("Source mismatch: " + pattern);

        src[D] = src[D].replace(pattern, replacement);
    }

    try {
        if (src[D].includes(marker))
            return ns.tprint("Already patched.");

        // TOR manager
        replace(
            /\{\s*interval:\s*\d+,\s*name:\s*"\/?Tasks\/tor-manager\.js",[\s\S]*?\},/g,
            `{
                interval: 5000,
                name: "/Tasks/tor-manager.js",
                ignoreReservedRam: true,
                shouldRun: () =>
                    hasSingularityAccess() &&
                    !ns.hasTorRouter()
            },`
        );

        // Program manager
        replace(
            /\{\s*interval:\s*\d+,\s*name:\s*"\/?Tasks\/program-manager\.js",[\s\S]*?\},/g,
            `{
                interval: 26000,
                name: "/Tasks/program-manager.js",
                ignoreReservedRam: true,
                shouldRun: () =>
                    hasSingularityAccess() &&
                    ns.hasTorRouter() &&
                    [
                        "BruteSSH.exe",
                        "FTPCrack.exe",
                        "relaySMTP.exe",
                        "HTTPWorm.exe",
                        "SQLInject.exe",
                        "DarkscapeNavigator.exe",
                        "ServerProfiler.exe",
                        "DeepscanV1.exe",
                        "DeepscanV2.exe",
                        "AutoLink.exe",
                        "Formulas.exe"
                    ].some(p => !ns.fileExists(p, "home"))
            },`
        );

        // Darknet manager
        replace(
            /\{\s*(?:\/\/[^\n]*\n\s*)?name: "Tasks\/darknet-manager\.js",[\s\S]*?\n                \},/g,
            `{
                    ${marker}
                    name: "Tasks/darknet-manager.js",
                    args: () => [
                        "--interval", 5000,
                        ...(!openTailWindows ?
                            ["--no-tail-windows"] : [])
                    ],
                    shouldRun: () =>
                        options["casino-complete"] &&
                        !options["disable-darknet"] &&
                        homeServer.ramAvailable(true) >=
                            ns.getScriptRam(
                                getFilePath("Tasks/darknet-manager.js"),
                                "home"
                            ),
                    cooldownMs: 5000,
                    relaunchIfExited: true,
                    ignoreReservedRam: true,
                },`
        );

        // Start Darknet before hacking consumes RAM.
        replace(
            /\/\/ Add any additional scripts to be run provided by --run-script arguments/g,
            `asynchronousHelpers.sort((a, b) =>
            Number(b.name.endsWith("darknet-manager.js")) -
            Number(a.name.endsWith("darknet-manager.js"))
        );

        // Add any additional scripts to be run provided by --run-script arguments`
        );

        // Infrastructure managers belong on home.
        replace(
            /const runResult =/g,
            `const runResult = [
            "tor-manager.js",
            "program-manager.js",
            "darknet-manager.js"
        ].includes(scriptBaseName(tool.name)) ?
            await exec(ns, tool.name, "home",
                tool.runOptions, ...args) :`
        );

        // Correct TOR detection in both managers.
        for (const file of [T, M]) {
            src[file] = src[file].replaceAll(
                'ns.scan("home").includes("darkweb")',
                "ns.hasTorRouter()"
            );
        }

        if (ns.args.includes("--dry-run"))
            return ns.tprint("SUCCESS: Compatible.");

        const backup = "manager-launch-backup.txt";

        if (ns.fileExists(backup, "home"))
            throw Error("Backup already exists.");

        await ns.write(backup,
            JSON.stringify(original), "w");

        try {
            for (const file of files) {
                await ns.write(file, src[file], "w");

                if (ns.read(file) !== src[file])
                    throw Error("Write failed: " + file);
            }
        } catch (error) {
            for (const file of files)
                await ns.write(file, original[file], "w");

            throw error;
        }

        ns.tprint("SUCCESS: Manager scheduling fixed.");
        ns.tprint("TOR: automatic.");
        ns.tprint("Programs: automatic.");
        ns.tprint("Darknet: automatic after casino.");

    } catch (error) {
        ns.tprint("ERROR: " + String(error));
    }
}

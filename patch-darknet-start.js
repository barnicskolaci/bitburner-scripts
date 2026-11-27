
/** @param {NS} ns */
export async function main(ns) {
    const file = "daemon.js";
    const original = ns.read(file);
    let src = original;

    const pos = src.indexOf(
        'name: "Tasks/darknet-manager.js",'
    );

    const start = src.lastIndexOf(
        "\n                {", pos
    );

    const end = src.indexOf(
        "\n                },", pos
    );

    if (pos < 0 || start < 0 || end < pos)
        return ns.tprint("ERROR: Source mismatch.");

    const supportsReserve = ns.read(
        "Tasks/darknet-manager.js"
    ).includes('"home-reserve"');

    src = src.slice(0, start) + `
                {
                    name: "Tasks/darknet-manager.js",
                    args: () => [
                        ${supportsReserve ? '"--home-reserve", 8,' : ''}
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
                            ) +
                            ns.getScriptRam(
                                getFilePath("darknet.js"),
                                "home"
                            ) + 8,
                    cooldownMs: 5000,
                    relaunchIfExited: true,
                    ignoreReservedRam: true,
                },` + src.slice(end + "\n                },".length);

    // Ensure Darknet executes on home.
    const anchor = "const runResult = lowHomeRam ?";

    if (src.includes(anchor))
        src = src.replace(anchor,
            `const runResult =
            scriptBaseName(tool.name) === "darknet-manager.js" ?
                await exec(ns, tool.name, "home",
                    tool.runOptions, ...args) :
            lowHomeRam ?`
        );

    if (ns.args.includes("--dry-run"))
        return ns.tprint("SUCCESS: Compatible.");

    await ns.write(
        "daemon-pre-darknet-start.txt", original, "w"
    );

    await ns.write(file, src, "w");

    if (ns.read(file) !== src) {
        await ns.write(file, original, "w");
        return ns.tprint("ERROR: Restored original.");
    }

    ns.tprint("SUCCESS: Darknet scheduled after casino.");
}

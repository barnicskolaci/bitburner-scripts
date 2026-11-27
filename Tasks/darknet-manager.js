// INFRASTRUCTURE-ECONOMY-V1
/** @param {NS} ns */
export async function main(ns) {
    const options = ns.flags([
        ["interval", 30000],
        ["home-reserve", 0],
        ["no-tail-windows", false],
        ["verbose-terminal", false],
        ["help", false],
    ]);

    if (options.help) {
        ns.tprint([
            "Keeps Bitburner 3.0 darknet automation unlocked and running.",
            `Usage: run ${ns.getScriptName()} [--interval 30000] [--no-tail-windows] [--verbose-terminal]`,
            "This manager is intentionally quiet by default so autopilot logs stay readable.",
        ].join("\n"));
        return;
    }

    if (options["no-tail-windows"]) ns.disableLog("ALL");
    const interval = Math.max(1000, Number(options.interval) || 30000);

    while (true) {
        try {
            await ensureDarknetAutomation(ns, options);
        } catch (error) {
            ns.print(`WARN: Darknet manager failed: ${formatError(error)}`);
        }
        await ns.sleep(interval);
    }
}

async function ensureDarknetAutomation(ns, options) {
    if (!ns.fileExists("darknet.js", "home") || !ns.fileExists("darknet-worker.js", "home")) {
        ns.print("INFO: Waiting for darknet.js and darknet-worker.js to exist on home.");
        return;
    }

    if (!ns.fileExists("DarkscapeNavigator.exe", "home")) {
        if (!ns.hasTorRouter())
            runOnce(ns, "Tasks/tor-manager.js", ["-c"]);
        else
            runOnce(ns, "Tasks/program-manager.js", ["-c"]);
        return;
    }

    if (isRunning(ns, "darknet.js")) return;
    const args = [];
    if (options["no-tail-windows"]) args.push("--no-tail-windows");
    if (options["verbose-terminal"]) args.push("--verbose-terminal");
    runOnce(ns, "darknet.js", args, options["home-reserve"]);
}

function runOnce(ns, script, args = [], reserve = 0) {
    if (isRunning(ns, script)) return 0;
    const ram = ns.getScriptRam(script, "home");
    const free = ns.getServerMaxRam("home") -
        ns.getServerUsedRam("home");

    if (!(ram > 0) ||
        free < ram + Math.max(0, Number(reserve) || 0))
        return 0;

    const pid = ns.run(script, 1, ...args);
    if (pid > 0) ns.print(`INFO: Launched ${script} (pid ${pid}) with args: [${args.join(", ")}].`);
    else ns.print(`WARN: Failed to launch ${script} with args: [${args.join(", ")}].`);
    return pid;
}

function isRunning(ns, script) {
    return ns.ps("home").some(process => process.filename === script || process.filename.endsWith(`/${script}`));
}

function formatError(error) {
    if (typeof error === "string") return error;
    return error?.message ?? JSON.stringify(error);
}

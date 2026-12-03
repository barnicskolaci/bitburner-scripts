import type { NS } from '../types/NetscriptDefinitions.js';

interface DarknetManagerOptions {
    interval: number;
    "home-reserve": number;
    "no-tail-windows": boolean;
    "verbose-terminal": boolean;
}

// INFRASTRUCTURE-ECONOMY-V1
/** @param {NS} ns */
export async function main(ns: NS): Promise<void> {
    const rawOptions = ns.flags([
        ["interval", 30000],
        ["home-reserve", 0],
        ["no-tail-windows", false],
        ["verbose-terminal", false],
        ["help", false],
    ]);

    if (rawOptions["help"]) {
        ns.tprint([
            "Keeps Bitburner 3.0 darknet automation unlocked and running.",
            `Usage: run ${ns.getScriptName()} [--interval 30000] [--no-tail-windows] [--verbose-terminal]`,
            "This manager is intentionally quiet by default so autopilot logs stay readable.",
        ].join("\n"));
        return;
    }

    const options: DarknetManagerOptions = {
        interval: Math.max(1000, Number(rawOptions["interval"]) || 30000),
        "home-reserve": Number(rawOptions["home-reserve"]) || 0,
        "no-tail-windows": Boolean(rawOptions["no-tail-windows"]),
        "verbose-terminal": Boolean(rawOptions["verbose-terminal"]),
    };
    if (options["no-tail-windows"]) ns.disableLog("ALL");
    const interval = options.interval;

    while (true) {
        try {
            await ensureDarknetAutomation(ns, options);
        } catch (error) {
            ns.print(`WARN: Darknet manager failed: ${formatError(error)}`);
        }
        await ns.sleep(interval);
    }
}

async function ensureDarknetAutomation(ns: NS, options: DarknetManagerOptions): Promise<void> {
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

function runOnce(ns: NS, script: string, args: string[] = [], reserve = 0): number {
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

function isRunning(ns: NS, script: string): boolean {
    return ns.ps("home").some(process => process.filename === script || process.filename.endsWith(`/${script}`));
}

function formatError(error: unknown): string {
    if (typeof error === "string") return error;
    if (typeof error === "object" && error !== null && "message" in error && error.message != null)
        return String(error.message);
    return JSON.stringify(error) ?? String(error);
}

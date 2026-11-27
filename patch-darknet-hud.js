
/** @param {NS} ns */
export async function main(ns) {
    const file = "stats.js";
    const original = ns.read(file);
    const marker = "// DARKNET-HUD-V1";
    const anchor = "        hudData.push(val1, val2, val3)\n    }";

    if (original.includes(marker))
        return ns.tprint("Already patched.");

    if (original.split(anchor).length !== 2)
        return ns.tprint("ERROR: HUD source mismatch.");

    const src = original.replace(anchor,
        anchor + "\n\n    hudData.push(...await darknetHud(ns));"
    ) + `

${marker}

let dnHosts = new Set(["darkweb"]);
let dnLogs = new Map();
let dnSamples = [];
let dnXp = 0;
let dnLast = 0;
let dnMax = 0;
let dnUsed = 0;
let dnActive = 0;
let dnError = false;

async function darknetHud(ns) {
    if (!ns.fileExists("DarkscapeNavigator.exe", "home"))
        return [
            ["DN RAM", true, "Locked", "Requires DarkscapeNavigator.exe"],
            ["DN Inc", false],
            ["DN XP", false]
        ];

    const now = Date.now();

    if (now - dnLast >= 5000) {
        dnLast = now;

        try {
            const topology = JSON.parse(
                ns.read("/Temp/darknet-topology.txt") || "{}"
            );

            for (const [host, parent] of
                Object.entries(topology.parents || {})) {
                dnHosts.add(host);
                dnHosts.add(parent);
            }

            for (const [host, children] of
                Object.entries(topology.children || {})) {
                dnHosts.add(host);
                for (const child of children)
                    dnHosts.add(child);
            }
        } catch {}

        try {
            const data = await getNsDataThroughFile(
                ns, \`(() => {
                    const result = {
                        money: ns.getMoneySources().sinceInstall.darknet || 0,
                        max: 0, used: 0, active: 0, logs: []
                    };

                    for (const host of JSON.parse(ns.args[0])) {
                        if (!ns.dnet.isDarknetServer(host)) continue;

                        try {
                            const processes = ns.ps(host);
                            const workers = processes.filter(p =>
                                /(^|\\\\/)darknet[^/]*\\\\.js$/.test(p.filename)
                            );

                            if (!workers.length) continue;

                            result.active++;
                            result.max += ns.getServerMaxRam(host);
                            result.used += ns.getServerUsedRam(host);

                            for (const p of workers)
                                result.logs.push([
                                    p.pid, ns.getScriptLogs(p.pid)
                                ]);
                        } catch {}
                    }

                    return result;
                })()\`,
                "/Temp/darknet-hud-sample.txt",
                [JSON.stringify([...dnHosts])],
                false, 1, 50, true
            );

            dnError = false;
            dnMax = data.max;
            dnUsed = data.used;
            dnActive = data.active;

            const nextLogs = new Map();

            for (const [pid, logs] of data.logs) {
                nextLogs.set(pid, logs);

                const old = dnLogs.get(pid);
                if (!old) continue;

                // Find overlap with previous log snapshot.
                let overlap = Math.min(old.length, logs.length);

                while (overlap > 0 &&
                    !old.slice(-overlap).every(
                        (line, i) => line === logs[i]
                    ))
                    overlap--;

                for (const line of logs.slice(overlap)) {
                    // Avoid duplicate worker-generated messages.
                    if (line.includes("SUCCESS:")) continue;

                    const match = line.match(
                        /Gained ([0-9.,]+)([kmbtqQ]?) cha xp/i
                    );

                    if (!match) continue;

                    const powers = {
                        k: 1e3, m: 1e6, b: 1e9,
                        t: 1e12, q: 1e15, Q: 1e18
                    };

                    const xp = Number(
                        match[1].replaceAll(",", "")
                    ) * (powers[match[2]] || 1);

                    if (Number.isFinite(xp))
                        dnXp += xp;
                }
            }

            dnLogs = nextLogs;

            if (dnSamples.length &&
                data.money < dnSamples.at(-1).money)
                dnSamples = [];

            dnSamples.push({
                time: Date.now(),
                money: data.money,
                xp: dnXp
            });

            while (dnSamples.length > 1 &&
                Date.now() - dnSamples[0].time > 60000)
                dnSamples.shift();

        } catch {
            dnError = true;
        }
    }

    const first = dnSamples[0];
    const last = dnSamples.at(-1);

    const seconds = first && last ?
        (last.time - first.time) / 1000 : 0;

    const ready = seconds >= 10;

    const income = ready ?
        (last.money - first.money) / seconds : 0;

    const xpRate = ready ?
        (last.xp - first.xp) / seconds : 0;

    const ramText = dnMax > 0 ?
        formatRam(dnMax) + " " +
        (100 * dnUsed / dnMax).toFixed(1) + "%" :
        "Idle";

    return [
        ["DN RAM", true,
            dnError ? "Unavailable" : ramText,
            dnActive + " observed active Darknet servers. " +
            formatRam(dnUsed) + " used of " +
            formatRam(dnMax)],

        ["DN Inc", true,
            dnError ? "Stale" : ready ?
            formatMoney(income, 3, 2) + "/sec" : "Measuring",
            "Darknet income over the last minute"],

        ["DN XP", true,
            dnError ? "Stale" : ready ?
            "~" + formatNumberShort(xpRate, 3, 2) + "/sec" :
            "Measuring",
            "Estimated Darknet charisma XP/sec from reward logs. " +
            "Excludes gym and university training."]
    ];
}
`;

    if (ns.args.includes("--dry-run"))
        return ns.tprint("SUCCESS: Darknet HUD compatible.");

    await ns.write("stats-pre-darknet-hud.txt", original, "w");
    await ns.write(file, src, "w");

    if (ns.read(file) !== src) {
        await ns.write(file, original, "w");
        return ns.tprint("ERROR: Write failed. Restored.");
    }

    ns.tprint("SUCCESS: Darknet HUD installed.");
}

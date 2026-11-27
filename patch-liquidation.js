/** @param {NS} ns */
export async function main(ns) {
    const file = "autopilot.js";
    let src = ns.read(file);

    const changes = [
        [
            "if (disableStockmasterForDaedalus) daemonArgs.push",
            "if (disableStockmasterForDaedalus && !forceStockLiquidation) daemonArgs.push"
        ],
        [
            'log(ns, "INFO: Temporarily liquidating stocks to earn an invite to Daedalus...", true, \'info\');',
            'log_once(ns, "INFO: Temporarily liquidating stocks to earn an invite to Daedalus...");'
        ],
        [
            "return writeReserveForTarget(ns, 100E9, stocksValue);",
            "return writeReserveForTarget(ns, 100E9, 0);"
        ]
    ];

    for (const [from, to] of changes) {
        if (src.split(from).length !== 2) {
            ns.tprint("ERROR: Source mismatch: " + from);
            return;
        }
    }

    await ns.write("autopilot-pre-liquidation.txt", src, "w");

    for (const [from, to] of changes)
        src = src.replace(from, to);

    await ns.write(file, src, "w");
    ns.tprint("SUCCESS: Daedalus liquidation fixed.");
}
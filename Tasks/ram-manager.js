import { writeBenchmark } from '../benchmark-policy.js';
// INFRASTRUCTURE-ECONOMY-V1
import { formatMoney, formatRam, getConfiguration, getNsDataThroughFile, getStocksValue, log, optionalNumberOption } from '../helpers.js';
import { checkInfrastructure, markInfrastructurePurchase, claimInfrastructurePurchase, releaseInfrastructurePurchase, tryUpgradeHomeCore, readSleeveFunding, corePurchaseFile } from '../infrastructure-policy.js';
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}
const max_ram = 2 ** 30;
function parseNumberResult(value) {
    if (typeof value !== 'number')
        throw new TypeError('Expected a number from the game API.');
    return value;
}
function parseBooleanResult(value) {
    if (typeof value !== 'boolean')
        throw new TypeError('Expected a boolean from the game API.');
    return value;
}
function queryNumber(ns, command, args = []) {
    return getNsDataThroughFile(ns, command, null, args, false, 5, 50, false, parseNumberResult);
}
function queryBoolean(ns, command) {
    return getNsDataThroughFile(ns, command, null, [], false, 5, 50, false, parseBooleanResult);
}
export async function liquidateForHomeRam(ns) {
    const pid = ns.run("stockmaster.js", 1, "--liquidate", "--keep-trader", "--liquidation-pause-ms", 60000);
    if (!pid)
        return false;
    const deadline = Date.now() + 30000;
    while (ns.isRunning(pid) && Date.now() < deadline)
        await ns.sleep(100);
    if (ns.isRunning(pid)) {
        ns.kill(pid);
        return false;
    }
    return true;
}
export async function requestHomeRamLiquidity(ns, homeRam, cost, reserve) {
    const trader = ns.ps("home").some(p => p.filename.split('/').pop() === "stockmaster.js" && !p.args.includes("--liquidate"));
    if (!trader)
        return false;
    const cycle = ns.getResetInfo();
    await ns.write("/Temp/home-ram-priority.txt", JSON.stringify({ homeRam, cost, reserve: Math.max(0, reserve), updated: Date.now(),
        nodeStart: cycle.lastNodeReset, augStart: cycle.lastAugReset }), "w");
    return true;
}
const argsSchema = [
    ['priority-target', 0],
    ['adaptive-upgrades', false],
    ['cash-fraction', 0], // Allow small automatic purchases without speculative ROI.
    ['wealth-policy', false], // Allow home RAM purchases within ten percent of cash plus stocks.
    ['roi-gate', false], // Enabled by daemon for ordinary hacking nodes; manual and reset spending unchanged.
    ['budget', 0.2], // Spend up to this much of current cash on ram upgrades per tick (Default is high, because these are permanent for the rest of the BN)
    optionalNumberOption('reserve'), // Reserve this much cash before determining spending budgets (defaults to contents of reserve.txt if not specified)
];
export function autocomplete(data, _args) {
    data.flags(argsSchema);
    return [];
}
/** @param {NS} ns **/
export async function main(ns) {
    const options = getConfiguration(ns, argsSchema);
    if (!options)
        return; // Invalid options, or ran in --help mode.
    const reserve = (options['reserve'] != null ? options['reserve'] : Number(ns.read("reserve.txt") || 0));
    const money = ns.getServerMoneyAvailable("home");
    // BENCHMARK-V2: capture purchase gates, not only successful purchases.
    let observedCoreCost = null, observedHomeUsed = null, adaptivePriority = false;
    const record = (event, fields) => {
        try {
            writeBenchmark(ns, {
                schema: 1, event, ts: Date.now(), cashAtStart: money, reserve, ...fields
            }, "Tasks/ram-manager", ns.getResetInfo());
        }
        catch { }
    };
    // Persist the final decision and surface changes without spamming the terminal.
    const explain = (decision, cost, ram) => {
        try {
            const file = "/Temp/home-ram-decision.txt", now = Date.now();
            let parsed = null;
            try {
                parsed = JSON.parse(ns.read(file) || "null");
            }
            catch { }
            const prior = isRecord(parsed) ? parsed : null;
            const status = { ...decision, cost, ram, ts: now, cash: ns.getServerMoneyAvailable("home") };
            const changed = prior?.['reason'] !== status.reason || prior?.['ram'] !== ram || prior?.['allow'] !== status.allow;
            const report = changed || now - (Number(prior?.['reportedAt']) || 0) >= 300000;
            status.reportedAt = report ? now : prior?.['reportedAt'];
            ns.write(file, JSON.stringify(status), "w");
            if (report) {
                const payoff = isFiniteNumber(status.paybackMs) ? " | payback " + Math.ceil(status.paybackMs / 60000) + "m" : "";
                const eta = isFiniteNumber(status.beforeSeconds) && isFiniteNumber(status.afterSeconds) ?
                    " | funding ETA " + Math.ceil(status.beforeSeconds / 60) + "m -> " + Math.ceil(status.afterSeconds / 60) + "m" : "";
                ns.tprint("INFO: Home RAM " + formatRam(ram) + " -> " + formatRam(ram * 2) + ": " +
                    (status.allow ? "approved" : "deferred") + " (" + String(status.reason) + "), " + formatMoney(cost) + payoff + eta);
            }
        }
        catch { }
    };
    const sleeveGoal = options['roi-gate'] ? readSleeveFunding(ns) : null;
    const cashFraction = Math.max(0, Math.min(1, Number(options['cash-fraction']) || 0));
    let spendable = sleeveGoal ? money * .25 : Math.min(money - reserve, money * options.budget);
    if (isNaN(spendable))
        return log(ns, `ERROR: One of the arguments could not be parsed as a number: ${JSON.stringify(options)}`, true, 'error');
    // ECONOMY-SAFE-V1: save for permanent upgrades only when the machine is busy
    // and cash is already close to the price. Never reserve speculative future earnings.
    if (options['adaptive-upgrades'] && !options['roi-gate'] && cashFraction === 0 && options['priority-target'] <= 0) {
        const homeRam = ns.getServerMaxRam("home");
        const used = await queryNumber(ns, 'ns.getServerUsedRam("home")');
        observedHomeUsed = used;
        const cost = await queryNumber(ns, 'ns.singularity.getUpgradeHomeRamCost()');
        const freeCash = Math.max(0, money - reserve);
        if (homeRam < max_ram && used / homeRam >= 0.85 &&
            Number.isFinite(cost) && cost > 0 && freeCash >= 0.75 * cost) {
            await ns.write("/Temp/home-ram-priority.txt", JSON.stringify({
                homeRam, cost, reserve, updated: Date.now()
            }), "w");
            adaptivePriority = true;
            spendable = freeCash;
        }
        else {
            ns.rm("/Temp/home-ram-priority.txt");
            // A core helps grow/weaken on home; buy only from genuine surplus.
            const coreCost = await queryNumber(ns, 'ns.singularity.getUpgradeHomeCoresCost()');
            observedCoreCost = coreCost;
            if (used / homeRam >= 0.85 && Number.isFinite(coreCost) && coreCost > 0 &&
                coreCost <= 0.1 * freeCash && coreCost <= spendable &&
                await queryBoolean(ns, 'ns.singularity.upgradeHomeCores()')) {
                spendable -= coreCost;
                // Share the ROI path's cooldown so both purchase paths cannot double-buy (port of b4f57c9).
                try {
                    const r = ns.getResetInfo();
                    ns.write(corePurchaseFile, JSON.stringify({ ts: Date.now(), nodeStart: r.lastNodeReset, augStart: r.lastAugReset, cost: coreCost }), "w");
                }
                catch { }
                try {
                    writeBenchmark(ns, {
                        schema: 1, event: "home_core_upgrade", ts: Date.now(), cost: coreCost
                    }, "Tasks/ram-manager", ns.getResetInfo());
                }
                catch { }
            }
        }
    }
    // Evaluate core ROI at any RAM tier once the orchestration floor is met.
    // Explicit cheap-purchase settings retain their own budget.
    if (cashFraction > 0) {
        for (let i = 0; i < 7; i++) {
            if (!await tryUpgradeHomeCore(ns, getNsDataThroughFile, { reserve, record, cashFraction, cashOnly: true }))
                break;
            await ns.sleep(100);
        }
    }
    if (options['roi-gate'] && ns.getServerMaxRam("home") >= options['priority-target'] &&
        await tryUpgradeHomeCore(ns, getNsDataThroughFile, { reserve, record, cashFraction: 0 }))
        return;
    let stocks = 0;
    // Quickly buy as many upgrades as we can within the budget
    do {
        if (options['wealth-policy']) {
            try {
                const value = await getStocksValue(ns);
                stocks = Number.isFinite(value) ? Math.max(0, value) : 0;
            }
            catch {
                stocks = 0;
            }
        }
        const cost = await queryNumber(ns, `ns.singularity.getUpgradeHomeRamCost()`);
        let currentRam = await queryNumber(ns, `ns.getServerMaxRam(ns.args[0])`, ["home"]);
        if (cost >= Number.MAX_VALUE || currentRam == max_ram)
            return log(ns, `INFO: We're at max home RAM (${formatRam(currentRam)})`);
        if ((options['wealth-policy'] || currentRam >= options['priority-target']) && !adaptivePriority)
            ns.rm('/Temp/home-ram-priority.txt');
        if (!options['wealth-policy'] && currentRam < options['priority-target'] &&
            Number.isFinite(cost) && cost > 0) {
            // Publish the protected batch/victory reserve as well as the RAM quote.
            const protectedReserve = options['roi-gate'] ?
                checkInfrastructure(ns, { kind: "home", cost, addedRam: currentRam, cash: ns.getServerMoneyAvailable("home"),
                    reserve, homeRam: currentRam, homeRamTarget: options['priority-target'] }).progressionReserve : reserve;
            const cycle = ns.getResetInfo();
            await ns.write("/Temp/home-ram-priority.txt", JSON.stringify({
                homeRam: currentRam,
                cost,
                reserve: Math.max(0, Number(protectedReserve) || 0),
                updated: Date.now(),
                nodeStart: cycle.lastNodeReset, augStart: cycle.lastAugReset
            }), "w");
        }
        const nextRam = currentRam * 2;
        let roi = null;
        if (options['roi-gate'] || cashFraction > 0 || options['wealth-policy']) {
            if (currentRam >= 8192)
                ns.rm("/Temp/home-ram-priority.txt");
            roi = checkInfrastructure(ns, { kind: "home", cost, addedRam: currentRam, cash: ns.getServerMoneyAvailable("home"), reserve, homeRam: currentRam, cashFraction, homeRamTarget: options['priority-target'], ...(options['wealth-policy'] ? { homeWealth: { stocks } } : {}) });
            if (roi.reason === "home-wealth-liquidation-needed") {
                if (await requestHomeRamLiquidity(ns, currentRam, cost, roi.progressionReserve || 0)) {
                    return log(ns, "INFO: Home RAM upgrade is within the wealth limit; requesting stock liquidity.");
                }
                if (!await claimInfrastructurePurchase(ns))
                    return log(ns, "INFO: Another infrastructure purchase is in progress.");
                try {
                    const currentCost = await queryNumber(ns, 'ns.singularity.getUpgradeHomeRamCost()');
                    if (currentCost !== cost || ns.getServerMaxRam("home") !== currentRam)
                        return;
                    if (!await liquidateForHomeRam(ns))
                        return log(ns, "INFO: Home RAM purchase deferred; stock liquidation did not complete.");
                    try {
                        const value = await getStocksValue(ns);
                        stocks = Number.isFinite(value) ? Math.max(0, value) : 0;
                    }
                    catch {
                        stocks = 0;
                    }
                    roi = checkInfrastructure(ns, { kind: "home", cost, addedRam: currentRam, cash: ns.getServerMoneyAvailable("home"), reserve, homeRam: currentRam, cashFraction, homeRamTarget: options['priority-target'], homeWealth: { stocks } });
                }
                finally {
                    releaseInfrastructurePurchase(ns);
                }
            }
            record("infrastructure_roi_evaluation", { kind: "home", currentRam, nextRam, cost, ...roi });
            if (!roi.allow && (options['roi-gate'] || options['wealth-policy'] || roi.reason === 'sleeve-purchase-fundable')) {
                explain(roi, cost, currentRam);
                return log(ns, `INFO: Home RAM ROI gate: ${roi.reason}`);
            }
        }
        record("home_ram_evaluation", {
            currentRam, nextRam, cost, spendable,
            homeUsed: observedHomeUsed, coreCost: observedCoreCost,
            priorityTarget: options['priority-target'], adaptivePriority,
            adaptiveEnabled: options['adaptive-upgrades'], budgetFraction: options.budget,
            affordableByBudget: spendable >= cost
        });
        const upgradeDesc = `home RAM from ${formatRam(currentRam)} to ${formatRam(nextRam)} (cost: ${formatMoney(cost)})`;
        // An approved ROI decision already enforces its own live budget and reserve.
        // Do not reapply a stale startup budget to a progression-ETA exception.
        const etaApproved = roi?.allow && roi.reason === "red-pill-home-eta-improved";
        if (spendable < cost && !["cash-fraction-purchase", "home-wealth-purchase"].includes(roi?.reason ?? "") && !etaApproved) {
            explain({ ...roi, allow: false, reason: "manager-budget-limit", spendable }, cost, currentRam);
            return log(ns, `Money we're allowed to spend (${formatMoney(spendable)}) is less than the cost (${formatMoney(cost)}) to upgrade ${upgradeDesc}`);
        }
        let locked = false, success = false;
        if (options['roi-gate'] || ["cash-fraction-purchase", "home-wealth-purchase"].includes(roi?.reason ?? "")) {
            locked = await claimInfrastructurePurchase(ns);
            if (!locked)
                return log(ns, "INFO: Another infrastructure purchase is in progress.");
        }
        try {
            if (locked) {
                roi = checkInfrastructure(ns, { kind: "home", cost, addedRam: currentRam, cash: ns.getServerMoneyAvailable("home"), reserve, homeRam: ns.getServerMaxRam("home"), cashFraction, homeRamTarget: options['priority-target'], ...(options['wealth-policy'] ? { homeWealth: { stocks } } : {}) });
                if (!roi.allow || ns.getServerMaxRam("home") !== currentRam) {
                    explain({ ...roi, allow: false, reason: roi.allow ? "capacity-changed" : roi.reason }, cost, currentRam);
                    return;
                }
            }
            success = roi?.reason === "cash-fraction-purchase" ?
                await getNsDataThroughFile(ns, `(() => {
                    const cost=ns.singularity.getUpgradeHomeRamCost(),cash=ns.getServerMoneyAvailable("home");
                    return cost>0&&cost<=ns.args[0]&&cost<cash*ns.args[1]&&cash-cost>=ns.args[2]&&
                        (!ns.args[3]||cost<=(cash+ns.args[4])*.1)&&ns.singularity.upgradeHomeRam();
                })()`, "/Temp/home-ram-cash-purchase-v2.txt", [cost, cashFraction, Math.max(0, roi.progressionReserve || 0), options['wealth-policy'], stocks], false, 5, 50, false, parseBooleanResult) :
                await getNsDataThroughFile(ns, `(() => {
                    const cost=ns.singularity.getUpgradeHomeRamCost(),cash=ns.getServerMoneyAvailable("home");
                    return ns.getServerMaxRam("home")===ns.args[0]&&cost>0&&cost<=ns.args[1]&&cash-cost>=ns.args[2]&&
                        (!ns.args[3]||cost<=(cash+ns.args[4])*.1)&&ns.singularity.upgradeHomeRam();
                })()`, "/Temp/home-ram-roi-purchase-v2.txt", [currentRam, cost, Math.max(0, roi?.progressionReserve ?? reserve), options['wealth-policy'], stocks], false, 5, 50, false, parseBooleanResult);
            if (success && locked)
                await markInfrastructurePurchase(ns, "home", cost, roi);
        }
        finally {
            if (locked)
                releaseInfrastructurePurchase(ns);
        }
        if (roi)
            explain({ ...roi, allow: success, reason: success ? roi.reason : "purchase-failed" }, cost, currentRam);
        if (!success)
            return log(ns, `ERROR: Failed to upgrade ${upgradeDesc} thinking we could afford it ` +
                `(cash: ${formatMoney(money)} budget: ${formatMoney(spendable)})`, true, 'error');
        try {
            writeBenchmark(ns, {
                schema: 1, event: "home_ram_upgrade", ts: Date.now(),
                previousRam: currentRam, ram: nextRam, cost
            }, "Tasks/ram-manager", ns.getResetInfo());
        }
        catch { }
        // Otherwise, we've successfully upgraded home ram.
        log(ns, `SUCCESS: Upgraded ${upgradeDesc}`, true, 'success');
        const newMaxRam = await queryNumber(ns, `ns.getServerMaxRam(ns.args[0])`, ["home"]);
        if (nextRam != newMaxRam)
            log(ns, `WARNING: Expected to upgrade ${upgradeDesc}, but new home ram is ${newMaxRam}`, true, 'warning');
        // Only loop again if we successfully upgraded home ram, to see if we can upgrade further
        spendable -= cost;
        if (options['roi-gate'] && !(typeof roi?.reason === "string" && ["cash-fraction-purchase", "home-wealth-purchase", "home-bootstrap"].includes(roi.reason)))
            return; // Observe one expansion at a time at every RAM tier.
        await ns.sleep(100); // On the off-chance we have an infinite loop bug, this makes us killable.
    } while (spendable > 0 || cashFraction > 0 || options['wealth-policy']);
}

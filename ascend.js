import { log, getConfiguration, getFilePath, runCommand, waitForProcessToComplete, getNsDataThroughFile, optionalStringOption, getActiveSourceFiles, getStockSymbols } from './helpers.js';
import { liquidateAugmentationStocks } from './helpers.js';
import { runHarvestPass } from './harvest-launch.js';
import { usesDaedalusVictoryPriority } from './victory-policy.js';
import { checkResetHomeRam, markInfrastructurePurchase, tryUpgradeHomeCore } from './infrastructure-policy.js';
import { writeBenchmark } from './benchmark-policy.js';
import { countQueuedNeuroFlux, quoteNeuroFluxLevels, queuedAugmentationPriceMultiplier } from './neuroflux-policy.js';
function parseBooleanResult(value) {
    if (typeof value !== 'boolean')
        throw new TypeError('Expected a boolean result from the game API.');
    return value;
}
function parseNumberResult(value) {
    if (typeof value !== 'number')
        throw new TypeError('Expected a numeric result from the game API.');
    return value;
}
function parseStringArrayResult(value) {
    if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string'))
        throw new TypeError('Expected a string array from the game API.');
    return value;
}
function parseResetState(value) {
    if (typeof value !== 'object' || value === null || !('currentNode' in value) || !('lastNodeReset' in value) || !('lastAugReset' in value))
        throw new TypeError('Expected reset information from the game API.');
    const currentNode = Reflect.get(value, 'currentNode');
    const lastNodeReset = Reflect.get(value, 'lastNodeReset');
    const lastAugReset = Reflect.get(value, 'lastAugReset');
    if (typeof currentNode !== 'number' || typeof lastNodeReset !== 'number' || typeof lastAugReset !== 'number')
        throw new TypeError('Reset information did not contain numeric node values.');
    return { currentNode, lastNodeReset, lastAugReset };
}
function parseNeuroFluxSweepResult(value) {
    if (typeof value !== 'object' || value === null)
        throw new TypeError('Expected a NeuroFlux sweep result.');
    const fields = ['bought', 'spent', 'cashBefore', 'cashAfter', 'reason'];
    const read = (key) => Reflect.get(value, key);
    const bought = read('bought'), spent = read('spent'), cashBefore = read('cashBefore'), cashAfter = read('cashAfter'), reason = read('reason');
    if (typeof bought !== 'number' || typeof spent !== 'number' || typeof cashBefore !== 'number' || typeof cashAfter !== 'number' || typeof reason !== 'string')
        throw new TypeError('NeuroFlux sweep result had an invalid shape.');
    const optionalNumber = (key) => {
        const entry = Reflect.get(value, key);
        if (entry !== null && typeof entry !== 'number')
            throw new TypeError(`NeuroFlux result field ${key} was invalid.`);
        return entry;
    };
    return { bought, spent, cashBefore, cashAfter, reason, nextPrice: optionalNumber('nextPrice'), nextRep: optionalNumber('nextRep'), bestRep: optionalNumber('bestRep') };
}
function queryData(ns, command, parser, fName = null, args = []) {
    return getNsDataThroughFile(ns, command, fName, args, false, 5, 50, false, parser);
}
function logWithLegacyToastStyle(ns, message, alsoPrintToTerminal, toastStyle) {
    return Reflect.apply(log, undefined, [ns, message, alsoPrintToTerminal, toastStyle]);
}
const argsSchema = [
    ['install-augmentations', false], // By default, augs will only be purchased. Set this flag to install (a.k.a reset)
    /* OR */ ['reset', false], // An alias for the above flag, does the same thing.
    ['allow-soft-reset', false], // If set to true, allows ascend.js to invoke a **soft** reset (installs no augs) when no augs are affordable. This is useful e.g. when ascending rapidly to grind hacknet hash upgrades.
    ['spend-all-before-install', false], // Before installing, spend all practical cash on permanent purchases/upgrades instead of preserving a RAM budget cushion.
    ['cashroot-only', false], // Limit the final augmentation purchase pass to CashRoot Starter Kit.
    ['managed-reset-sweep', false],
    ['minimum-neuroflux', 0], // An economic reset must queue at least this many NeuroFlux levels.
    ['disable-reset-sweep', false],
    ['sweep-exclusions', "{}"],
    ['skip-faction-manager-purchase', false], // Caller already purchased the intended augmentation batch.
    ['skip-staneks-gift', false], // By default, we get stanek's gift before our first install (except in BN8). If set to true, skip this step.
    // Spawn this script after installing augmentations (Note: Args not supported by the game)
    optionalStringOption('on-reset-script'), // By default, will start with `stanek.js` if you have stanek's gift, otherwise `daemon.js`.
    ['ticks-to-wait-for-additional-purchases', 10], // Don't reset until we've gone this many game ticks without any new purchases being made (10 * 200ms (game tick time) ~= 2 seconds)
    ['max-wait-time', 60000], // The maximum number of milliseconds we'll wait for external scripts to purchase whatever permanent upgrades they can before we ascend anyway.
    ['prioritize-home-ram', false], // If set to true, will spend as much money as possible on upgrading home RAM before buying augmentations
    ['final-red-pill', false], // Buy The Red Pill from Daedalus as the very last purchase (it is free but raises later prices); abort the install if it fails.
];
const ascendVersion = "2026-12-05-red-pill-last.1";
const augCashRoot = "CashRoot Starter Kit";
export function autocomplete(data, args) {
    Reflect.apply(data.flags, data, [argsSchema]);
    const lastFlag = args.length > 1 ? args[args.length - 2] : null;
    if (lastFlag !== null && lastFlag !== undefined && ["--on-reset-script"].includes(lastFlag))
        return data.scripts;
    return [];
}
/** @param {NS} ns
 * This script is meant to do all the things best done when ascending (in a generally ideal order) **/
export async function main(ns) {
    const options = getConfiguration(ns, argsSchema);
    if (!options)
        return; // Invalid options, or ran in --help mode.
    log(ns, `INFO: ascend.js version ${ascendVersion}`, true, 'info');
    let dictSourceFiles = await getActiveSourceFiles(ns); // Find out what source files the user has unlocked
    if (!(4 in dictSourceFiles))
        return log(ns, "ERROR: You cannot automate installing augmentations until you have unlocked singularity access (SF4).", true, 'error');
    ns.disableLog('sleep');
    const reset = ns.getResetInfo();
    // A final Red Pill install is always managed (verified stock sale, sweep, Red Pill last), including BN8,
    // which has no Daedalus victory priority but must not install the Pill alone while cash sits in stocks.
    const managed = (options['managed-reset-sweep'] && usesDaedalusVictoryPriority(reset.currentNode) || options['install-augmentations'] && options['final-red-pill']) &&
        (options.reset || options['install-augmentations']) && !options['cashroot-only'];
    const record = (event, fields) => { writeBenchmark(ns, { event, ...fields }, "ascend", reset); };
    const installing = !!(options.reset || options['install-augmentations']);
    const nfName = "NeuroFlux Governor";
    let exclusions = { augs: [], factions: [] }, exclusionsValid = true;
    try {
        const parsed = JSON.parse(options['sweep-exclusions']);
        if (!parsed || !Array.isArray(parsed.augs ?? []) || !Array.isArray(parsed.factions ?? []))
            throw Error("invalid exclusions");
        exclusions = { augs: parsed.augs ?? [], factions: parsed.factions ?? [] };
    }
    catch (e) {
        exclusionsValid = false;
        log(ns, "WARNING: Invalid final sweep exclusions: " + String(e), true, "warning");
    }
    const allowFinalNf = installing && reset.currentNode !== 8 && !options['cashroot-only'] &&
        exclusionsValid && !options['disable-reset-sweep'] && !exclusions.augs.includes(nfName);
    const minimumNeuroFlux = options['minimum-neuroflux'];
    if (minimumNeuroFlux !== 0 && (!Number.isSafeInteger(minimumNeuroFlux) || minimumNeuroFlux < 1 || !allowFinalNf))
        return log(ns, 'ERROR: Invalid NeuroFlux installation request.', true, 'error');
    const uniqueSweepExclusions = JSON.stringify({ ...exclusions, augs: [...new Set([...exclusions.augs, nfName, ...(installing && options['final-red-pill'] ? ["The Red Pill"] : [])])] });
    // If installation fails after stopping autopilot, restart its normal entry point.
    // The faction manager will resume only a same-cycle committed batch, with backoff.
    let recoveryArmed = false;
    try {
        // Kill every script except this one, since it can interfere with out spending
        recoveryArmed = installing && options['skip-faction-manager-purchase'] && !!options['on-reset-script'];
        let pid = await runCommand(ns, `ns.ps().filter(s => s.filename != ns.args[0] && s.pid !== ns.pid).forEach(s => ns.kill(s.pid));`, '/Temp/kill-everything-but.js', [ns.getScriptName()]);
        await waitForProcessToComplete(ns, pid, true); // Wait for the script to shut down, indicating it has shut down other scripts
        // Stop the current action so that we're no longer spending money (if training) and can collect rep earned (if working)
        await getNsDataThroughFile(ns, 'ns.singularity.stopAction()');
        // Clear any global reserve so that all money can be spent
        await Reflect.apply(ns.write, ns, ["reserve.txt", 0, "w"]);
        // STEP 1: Liquidate Stocks and (SF9) Hacknet Hashes
        log(ns, 'Sell stocks and hashes...', true, 'info');
        const verifyStocks = managed || minimumNeuroFlux > 0;
        const hashPid = ns.run(getFilePath('spend-hacknet-hashes.js'), 1, '--liquidate', ...(verifyStocks ? ['--no-capacity-upgrades'] : []));
        let verifiedStocks = null;
        if (verifyStocks) {
            verifiedStocks = await liquidateAugmentationStocks(ns, Date.now() + 30000);
            record("augmentation_stock_liquidation", { ...verifiedStocks });
            if (!verifiedStocks.ok)
                log(ns, "WARNING: Final augmentation purchases skipped: " + verifiedStocks.reason, true, "warning");
            // Give the continuous hash seller a bounded window, then stop it to make the cash budget stable.
            if (hashPid) {
                await ns.sleep(1500);
                if (ns.isRunning(hashPid))
                    ns.kill(hashPid);
            }
        }
        // If we do not have tix api access, we cannot automate checking on or selling stocks, so skip this
        const hasTixApiAccess = !verifyStocks && await queryData(ns, `ns.stock.hasTixApiAccess()`, parseBooleanResult);
        if (hasTixApiAccess) {
            const stkSymbols = await getStockSymbols(ns);
            const countOwnedStocks = async () => await queryData(ns, `ns.args.map(sym => ns.stock.getPosition(sym))` +
                `.reduce((t, stk) => t + (stk[0] + stk[2] > 0 ? 1 : 0), 0)`, parseNumberResult, '/Temp/owned-stocks.txt', stkSymbols ?? []);
            let ownedStocks;
            do {
                log(ns, `INFO: Waiting for ${ownedStocks} owned stocks to be sold...`, false, 'info');
                pid = ns.run(getFilePath('stockmaster.js'), 1, '--liquidate');
                if (pid)
                    await waitForProcessToComplete(ns, pid, true);
                else
                    logWithLegacyToastStyle(ns, `ERROR: Failed to run "stockmaster.js --liquidate" to sell ${ownedStocks} owned stocks. Will try again soon...`, false, 'true');
                await ns.sleep(1000);
                ownedStocks = await countOwnedStocks();
            } while (ownedStocks > 0);
        }
        // STEP 2: Buy Home RAM Upgrades (more important than squeezing in a few extra augs)
        const spendOnHomeRam = async () => {
            log(ns, 'Try Upgrade Home RAM...', true, 'info');
            pid = ns.run(getFilePath('Tasks/ram-manager.js'), 1, '--reserve', '0', '--budget', options['spend-all-before-install'] ? '1' : '0.8', ...(reset.currentNode === 10 ? ['--roi-gate', true] : []));
            await waitForProcessToComplete(ns, pid, true); // Wait for the script to shut down, indicating it has bought all it can.
        };
        if (options['prioritize-home-ram'] && !verifyStocks)
            await spendOnHomeRam();
        // STEP 3: (SF13) STANEK'S GIFT
        // There is now an API to accept stanek's gift without resorting to exploits. We must do this before installing augs for the first time
        if (13 in dictSourceFiles) {
            // By feature request: Auto-skip stanek in BN8 (requires a separate API check to get current BN)
            let isInBn8 = 8 === (await queryData(ns, `ns.getResetInfo()`, parseResetState)).currentNode;
            if (options['skip-staneks-gift'])
                log(ns, 'INFO: --skip-staneks-gift was set, we will not accept it.');
            else if (isInBn8) {
                log(ns, 'INFO: Stanek\'s gift is useless in BN8, setting the --skip-staneks-gift argument automatically.');
                options['skip-staneks-gift'] = true;
            }
            else {
                log(ns, 'Accepting Stanek\'s Gift (if this is the first reset)...', true, 'info');
                const haveStanek = await getNsDataThroughFile(ns, `ns.stanek.acceptGift()`);
                if (haveStanek)
                    log(ns, 'INFO: Confirmed that we have Stanek\'s Gift', true, 'info');
                else {
                    log(ns, 'WARNING: It looks like we can\'t get Stanek\'s Gift. (Did you manually purchase some augmentations?)', true, 'warning');
                    options['skip-staneks-gift'] = true; // Nothing we can do, no point in failing our augmentation install
                }
            }
        }
        if (minimumNeuroFlux) {
            if (!verifiedStocks?.ok)
                return;
            const queuePriceMultiplier = queuedAugmentationPriceMultiplier(reset.ownedSF instanceof Map ? reset.ownedSF.get(11) : dictSourceFiles[11]);
            await sweepNeuroFlux(ns, record, exclusions.factions, minimumNeuroFlux, queuePriceMultiplier);
            const purchased = await queryData(ns, 'ns.singularity.getOwnedAugmentations(true)', parseStringArrayResult, '/Temp/player-augs-purchased.txt');
            const installed = await queryData(ns, 'ns.singularity.getOwnedAugmentations()', parseStringArrayResult, '/Temp/player-augs-installed.txt');
            const queued = countQueuedNeuroFlux(installed, purchased);
            if (queued < minimumNeuroFlux)
                return log(ns, `WARNING: Only ${queued}/${minimumNeuroFlux} NeuroFlux levels queued. Keeping the current cycle.`, true, 'warning');
            // World Daemon installs take this path; cash left after a rep-capped NF sweep is wiped by the reset.
            await sweepLeftoverHomeUpgrades(ns, record);
            await finishInstall(ns, options, purchased, false);
            return;
        }
        const facmanArgs = ['--purchase', '--verbose'];
        if (installing)
            facmanArgs.push('--reset-batch', '--neuroflux-disabled');
        if (options['cashroot-only'])
            facmanArgs.push('--purchase-mode', 'cashroot-only');
        if (options['skip-staneks-gift'])
            facmanArgs.push('--ignore-stanek');
        if (managed) {
            facmanArgs.push("--defer-reset-topups");
            try {
                const exclusions = JSON.parse(options['sweep-exclusions']);
                for (const a of exclusions.augs ?? [])
                    facmanArgs.push("--omit-aug", a.replaceAll(" ", "_"));
                for (const f of exclusions.factions ?? [])
                    facmanArgs.push("--ignore-faction", f.replaceAll(" ", "_"));
                if (exclusions.augs?.includes("NeuroFlux Governor"))
                    facmanArgs.push("--neuroflux-disabled");
            }
            catch (e) {
                options['disable-reset-sweep'] = true;
                log(ns, "WARNING: Invalid sweep exclusions: " + String(e), true, "warning");
            }
        }
        if (options['skip-faction-manager-purchase']) {
            log(ns, 'INFO: Skipping faction-manager purchase passes because the caller already bought the intended augmentation batch.', true, 'info');
        }
        else if (!managed || verifiedStocks?.ok) {
            // STEP 4: Buy as many desired augmentations as possible
            log(ns, 'Purchasing augmentations...', true, 'info');
            if (options['cashroot-only'])
                log(ns, `INFO: CashRoot-only mode: limiting faction-manager purchase pass to "${augCashRoot}".`, true, 'info');
            if (options['skip-staneks-gift'])
                log(ns, 'INFO: Sending the --ignore-stanek argument to faction-manager.js');
            pid = ns.run(getFilePath('faction-manager.js'), 1, ...facmanArgs);
            await waitForProcessToComplete(ns, pid, true); // Wait for the script to shut down, indicating it is done.
        }
        // If we are not slated to install any augmentations, ABORT
        // Get owned + purchased augmentations, then installed augmentations. Ensure there's a difference
        let purchasedAugmentations = await queryData(ns, 'ns.singularity.getOwnedAugmentations(true)', parseStringArrayResult, '/Temp/player-augs-purchased.txt');
        let installedAugmentations = await queryData(ns, 'ns.singularity.getOwnedAugmentations()', parseStringArrayResult, '/Temp/player-augs-installed.txt');
        let noAugsToInstall = purchasedAugmentations.length == installedAugmentations.length;
        const finalRedPill = installing && options['final-red-pill'];
        if (noAugsToInstall && !options['allow-soft-reset'] && !managed && !finalRedPill)
            return log(ns, `ERROR: See above faction-manager.js logs - there are no new purchased augs. ` +
                `Specify --allow-soft-reset to proceed without any purchased augs.`, true, 'error');
        // STEP 2 (If Deferred): Upgrade home RAM after purchasing augmentations if this option was set.
        if (managed) {
            // Core purchases are secured. Give permanent RAM one ROI-checked opportunity before optional spending.
            try {
                const homeRam = ns.getServerMaxRam("home"), cash = ns.getServerMoneyAvailable("home");
                const cost = await queryData(ns, "ns.singularity.getUpgradeHomeRamCost()", parseNumberResult);
                const decision = checkResetHomeRam(ns, { cash, protectedCost: 0, cost, homeRam });
                record("reset_home_ram_evaluation", { phase: "after-core-batch", cash, cost, homeRam, ...decision });
                if (decision.allow && await queryData(ns, "ns.singularity.upgradeHomeRam()", parseBooleanResult)) {
                    await markInfrastructurePurchase(ns, "home", cost, decision);
                    record("home_ram_upgrade", { phase: "after-core-batch", previousRam: homeRam, ram: homeRam * 2, cost });
                }
            }
            catch (e) {
                record("reset_home_ram_evaluation", { reason: "error", error: String(e) });
            }
            if (ns.getServerMaxRam("home") >= 8192)
                await tryUpgradeHomeCore(ns, getNsDataThroughFile, { resetMode: true, record: (event, fields) => record(event, { phase: "before-final-sweep", ...fields }) });
            if (!options['disable-reset-sweep'] && verifiedStocks?.ok) {
                const deadline = Date.now() + 45000;
                const pass = await runHarvestPass(ns, { script: getFilePath("intelligence-harvest.js"),
                    dependencies: ["benchmark-policy.js", "progression-investment-policy.js", "victory-policy.js"].map(getFilePath),
                    args: [deadline - 1000, reset.lastNodeReset, "pre-reset", reset.lastAugReset, uniqueSweepExclusions],
                    deadline, resultFile: "/Temp/intelligence-harvest-result.txt",
                    expected: { nodeStart: reset.lastNodeReset, augStart: reset.lastAugReset, phase: "pre-reset" } });
                const { result, ...diagnostic } = pass;
                record("intelligence_harvest_end", { phase: "pre-reset", ...diagnostic, bought: result?.bought ?? [],
                    estimatedIntelligenceXp: result?.estimatedIntelligenceXp ?? null, cashBefore: result?.cashBefore ?? null, cashAfter: result?.cashAfter ?? null });
                if (!pass.completed)
                    log(ns, "WARNING: Final augmentation sweep incomplete: " + pass.reason, true, "warning");
            }
            else
                record("intelligence_harvest_end", { phase: "pre-reset", workerStarted: false, completed: false,
                    reason: options['disable-reset-sweep'] ? "disabled" : "stock-liquidation-failed" });
            // SoA can install immediately; re-read actual queued ordinary augs before deciding soft reset.
            purchasedAugmentations = await queryData(ns, 'ns.singularity.getOwnedAugmentations(true)', parseStringArrayResult, '/Temp/player-augs-purchased.txt');
            installedAugmentations = await queryData(ns, 'ns.singularity.getOwnedAugmentations()', parseStringArrayResult, '/Temp/player-augs-installed.txt');
            noAugsToInstall = purchasedAugmentations.length === installedAugmentations.length;
            if (noAugsToInstall && !options['allow-soft-reset'] && !finalRedPill)
                return log(ns, "ERROR: No queued augmentations; refusing reset.", true, "error");
        }
        else if (!options['prioritize-home-ram'])
            await spendOnHomeRam();
        // STEP 5: Try to Buy 4S data / API if we haven't already and can afford it (although generally stockmaster.js would have bought these if it could)
        log(ns, 'Checking on Stock Market upgrades...', true, 'info');
        await getNsDataThroughFile(ns, 'ns.stock.purchaseWseAccount()');
        let hasStockApi = await getNsDataThroughFile(ns, 'ns.stock.purchaseTixApi()');
        if (hasStockApi) {
            await getNsDataThroughFile(ns, 'ns.stock.purchase4SMarketData()');
            await getNsDataThroughFile(ns, 'ns.stock.purchase4SMarketDataTixApi()');
        }
        // STEP 6: (SF10) Buy whatever sleeve upgrades we can afford
        if (10 in dictSourceFiles) {
            log(ns, 'Try Upgrade Sleeves...', true, 'info');
            ns.run(getFilePath('sleeve.js'), 1, '--reserve', '0', '--aug-budget', '1', '--min-aug-batch', '1', '--buy-cooldown', '0', '--disable-training');
            await ns.sleep(500); // Give it time to make its initial purchases. Note that we do not block on the process shutting down - it will keep running.
        }
        // STEP 7: (SF2) Buy whatever gang equipment we can afford
        if (2 in dictSourceFiles) {
            log(ns, 'Try Upgrade Gangs...', true, 'info');
            ns.run(getFilePath('gangs.js'), 1, '--reserve', '0', '--augmentations-budget', '1', '--equipment-budget', '1');
            await ns.sleep(500); // Give it time to make its initial purchases. Note that we do not block on the process shutting down - it will keep running.
        }
        // CPU cores are optional ROI investments, never unconditional spend-all upgrades.
        // Managed resets already evaluate one core after their RAM decision.
        if (!managed && !options['spend-all-before-install'] && ns.getServerMaxRam("home") >= 8192)
            await tryUpgradeHomeCore(ns, getNsDataThroughFile, { resetMode: true, record });
        // STEP 9: Join every faction we've been invited to (gives a little INT XP)
        let invites = await queryData(ns, 'ns.singularity.checkFactionInvitations()', parseStringArrayResult);
        if (invites.length > 0) {
            pid = await runCommand(ns, 'ns.args.forEach(f => ns.singularity.joinFaction(f))', '/Temp/join-factions.js', invites);
            await waitForProcessToComplete(ns, pid, true);
        }
        // TODO: If in corporation, and buyback shares is available, buy as many as we can afford
        // STEP 10: WAIT: For money to stop decreasing, so we know that external scripts have bought what they could.
        log(ns, 'Waiting for purchasing to stop...', true, 'info');
        let money = 0, lastMoney = 0, ticksWithoutPurchases = 0;
        const maxWait = Date.now() + options['max-wait-time'];
        while (ticksWithoutPurchases < options['ticks-to-wait-for-additional-purchases'] && (Date.now() < maxWait)) {
            const start = Date.now(); // Used to wait for the game to tick.
            const refreshMoney = async () => money =
                await queryData(ns, `ns.getServerMoneyAvailable(ns.args[0])`, parseNumberResult, null, ["home"]);
            while ((Date.now() - start <= 200) && lastMoney == await refreshMoney())
                await ns.sleep(10); // Wait for game to tick (money to change) - might happen sooner than 200ms
            ticksWithoutPurchases = money < lastMoney ? 0 : ticksWithoutPurchases + 1;
            lastMoney = money;
        }
        // TODO STEP 11: Accept any outstanding faction invitations, and claim our +1 free favour if available.
        /*
        const factionInvites = ns.singularity.checkFactionInvitations()
        if (factionInvites.length > 0)
            factionInvites.forEach(factionName => ns.singularity.joinFaction(factionName));
        if (ns.singularity.exportGameBonus())
            ns.singularity.exportGame();
        // TODO: No way to close the pop-up save dialog, which is a deal-breaker for me.
        */
        if (!managed && !options['skip-faction-manager-purchase']) {
            // STEP 4 REDUX: If somehow we have money left over and can afford some junk augs that weren't on our desired list, grab them too
            log(ns, 'Seeing if we can afford any other augmentations...', true, 'info');
            const finalFacmanArgs = [...facmanArgs];
            if (!options['cashroot-only'])
                finalFacmanArgs.push('--purchase-mode', 'any');
            pid = ns.run(getFilePath('faction-manager.js'), 1, ...finalFacmanArgs);
            await waitForProcessToComplete(ns, pid, true); // Wait for the script to shut down, indicating it is done.
        }
        if (options['spend-all-before-install']) {
            log(ns, 'Spend-all mode: making one final pass over permanent upgrades before installing...', true, 'info');
            if (!managed) {
                await spendOnHomeRam();
                if (ns.getServerMaxRam("home") >= 8192)
                    await tryUpgradeHomeCore(ns, getNsDataThroughFile, { resetMode: true, record });
            }
        }
        // LAST PURCHASE: stop remaining local spenders, then exhaust the real cash/rep budget on NF.
        if (allowFinalNf) {
            await sweepNeuroFlux(ns, record, exclusions.factions);
            await sweepLeftoverHomeUpgrades(ns, record);
        }
        else if (installing)
            record("neuroflux_policy", { phase: "final-live-sweep", reason: "excluded-or-special-mode" });
        if (finalRedPill) {
            const redPill = "The Red Pill";
            let ok = false, error = null;
            try {
                ok = await queryData(ns, 'ns.singularity.getOwnedAugmentations(true).includes(ns.args[1])||ns.singularity.purchaseAugmentation(ns.args[0],ns.args[1])', parseBooleanResult, '/Temp/final-red-pill.txt', ["Daedalus", redPill]);
            }
            catch (e) {
                error = String(e);
            }
            record("final_red_pill_purchase", { ok, error });
            if (!ok)
                return log(ns, "ERROR: Final Red Pill purchase failed; refusing reset so it can be retried. " + (error ?? ""), true, "error");
            log(ns, "INFO: Bought The Red Pill as the last purchase before install.", true, "info");
        }
        if (installing) {
            purchasedAugmentations = await queryData(ns, 'ns.singularity.getOwnedAugmentations(true)', parseStringArrayResult, '/Temp/player-augs-purchased.txt');
            installedAugmentations = await queryData(ns, 'ns.singularity.getOwnedAugmentations()', parseStringArrayResult, '/Temp/player-augs-installed.txt');
            noAugsToInstall = purchasedAugmentations.length === installedAugmentations.length;
            if (noAugsToInstall && !options['allow-soft-reset'])
                return log(ns, "ERROR: No queued augmentations; refusing reset.", true, "error");
        }
        if (installing)
            await finishInstall(ns, options, purchasedAugmentations, noAugsToInstall);
        else {
            await waitForProcessToComplete(ns, ns.run(getFilePath('cleanup.js')), true);
            log(ns, `SUCCESS: Ready to ascend. In the future, you can run with --reset (or --install-augmentations) ` +
                `to actually perform the reset automatically.`, true, 'success');
        }
    }
    finally {
        if (recoveryArmed && ns.getResetInfo().lastAugReset === reset.lastAugReset &&
            ns.getResetInfo().lastNodeReset === reset.lastNodeReset) {
            let intent = null;
            try {
                intent = JSON.parse(ns.read("reset-intent.txt") || "null");
            }
            catch { }
            if (intent?.augStart === reset.lastAugReset && intent?.nodeStart === reset.lastNodeReset) {
                try {
                    record("reset_handoff_incomplete", { attempts: intent.attempts });
                }
                catch { }
                const entry = options['on-reset-script'];
                if (entry && !ns.scriptRunning(entry, "home")) {
                    const restarted = ns.run(entry, 1);
                    log(ns, restarted ? "WARNING: Reset did not complete; restarted " + entry + " to retry the committed install." :
                        "ERROR: Reset did not complete and recovery script could not start. Start " + entry + " manually.", true, "warning");
                }
            }
        }
    }
}
async function finishInstall(ns, options, purchased, emptyQueue) {
    await waitForProcessToComplete(ns, ns.run(getFilePath('cleanup.js')), true);
    log(ns, '\nCatch you on the flippity-flip\n', true, 'success');
    await ns.sleep(1000);
    const resetScript = options['on-reset-script'] ??
        (purchased.includes(`Stanek's Gift - Genesis`) ? getFilePath('stanek.js') : getFilePath('daemon.js'));
    const resetPid = await runCommand(ns, emptyQueue ?
        `ns.singularity.softReset(ns.args[0])` : `ns.singularity.installAugmentations(ns.args[0])`, null, [resetScript]);
    if (resetPid)
        await waitForProcessToComplete(ns, resetPid, true);
}
async function sweepNeuroFlux(ns, record, factions, minimum = 0, queuePriceMultiplier = 0) {
    try {
        const stopPid = await runCommand(ns, `ns.ps().filter(s=>s.pid!==ns.pid&&s.filename!==ns.args[0]).forEach(s=>ns.kill(s.pid))`, '/Temp/final-neuroflux-stop-spenders.js', [ns.getScriptName()]);
        await waitForProcessToComplete(ns, stopPid, true);
        const countAffordable = minimum ? `(offer) => {
            const queued = (${countQueuedNeuroFlux.toString()})(ns.singularity.getOwnedAugmentations(), ns.singularity.getOwnedAugmentations(true));
            return queued + (${quoteNeuroFluxLevels.toString()})(offer).levels;
        }` : 'null';
        const result = await queryData(ns, `(${finalNeuroFluxSweep.toString()})(ns, JSON.parse(ns.args[0]), ${countAffordable})`, parseNeuroFluxSweepResult, '/Temp/final-neuroflux-result.txt', [JSON.stringify({ factions, minimum, queuePriceMultiplier })]);
        record('neuroflux_policy', { phase: 'final-live-sweep', minimum, ...result });
        log(ns, `INFO: Final NeuroFlux sweep bought ${result.bought} level(s), stopped on ${result.reason}. ` +
            `Cash remaining ${result.cashAfter}.`, true, 'info');
    }
    catch (e) {
        record('neuroflux_policy', { phase: 'final-live-sweep', reason: 'error', error: String(e) });
        log(ns, `WARNING: Final NeuroFlux sweep failed: ${String(e)}`, true, 'warning');
    }
}
// After the NF sweep (spenders already stopped) any cash left is wiped by the reset, while home RAM and cores persist
// across installs. BN9 2026-12-06: 20:42 left $29.1b and 21:11 left $17.5b unspent while home 1024->2048 cost $15.9b
// (refused earlier on ROI) and a second core $7.5b. Spend only what is left: no ROI check, since the alternative is $0.
async function sweepLeftoverHomeUpgrades(ns, record) {
    try {
        const result = await queryData(ns, `(()=>{const s=ns.singularity,cash=()=>ns.getServerMoneyAvailable("home");` +
            `const cashBefore=cash(),ramBefore=ns.getServerMaxRam("home");let ram=0,cores=0;` +
            `for(let i=0;i<30&&s.getUpgradeHomeRamCost()<=cash()&&s.upgradeHomeRam();i++)ram++;` +
            `for(let i=0;i<8&&s.getUpgradeHomeCoresCost()<=cash()&&s.upgradeHomeCores();i++)cores++;` +
            `return {ram,cores,ramBefore,ramAfter:ns.getServerMaxRam("home"),cashBefore,cashAfter:cash()};})()`, (value) => {
            if (typeof value !== 'object' || value === null)
                throw new TypeError('Expected a home upgrade sweep result.');
            return value;
        }, '/Temp/final-home-upgrade-sweep.txt');
        record('home_leftover_sweep', { phase: 'final-live-sweep', ...result });
        if (result.ram || result.cores)
            log(ns, `INFO: Spent leftover cash on ${result.ram} home RAM and ${result.cores} core upgrade(s) before reset.`, true, 'info');
    }
    catch (e) {
        record('home_leftover_sweep', { phase: 'final-live-sweep', reason: 'error', error: String(e) });
    }
}
// Runs in one RAM-dodged helper: read actual game values after every successful purchase.
function finalNeuroFluxSweep(ns, { factions: excludedFactions, minimum, queuePriceMultiplier }, countAffordable) {
    const name = "NeuroFlux Governor", cashBefore = ns.getPlayer().money;
    const providers = ns.getPlayer().factions.filter(f => {
        if (excludedFactions.includes(f))
            return false;
        try {
            return ns.singularity.getAugmentationsFromFaction(f).includes(name);
        }
        catch {
            return false;
        }
    });
    let bought = 0, spent = 0, reason = "no-joined-provider", nextPrice = null, nextRep = null, bestRep = null;
    if (minimum) {
        nextPrice = ns.singularity.getAugmentationPrice(name);
        nextRep = ns.singularity.getAugmentationRepReq(name);
        bestRep = Math.max(0, ...providers.map(f => ns.singularity.getFactionRep(f)));
        if (countAffordable && countAffordable({ budget: cashBefore, price: nextPrice, repRequired: nextRep,
            supplierRep: bestRep, queuePriceMultiplier }) < minimum)
            return { bought, spent, cashBefore, cashAfter: cashBefore, reason: 'below-break-even', nextPrice, nextRep, bestRep };
    }
    const failed = new Set();
    while (providers.length) {
        nextPrice = ns.singularity.getAugmentationPrice(name);
        nextRep = ns.singularity.getAugmentationRepReq(name);
        const cash = ns.getPlayer().money;
        if (!Number.isFinite(nextPrice) || nextPrice <= 0 || nextRep === null || !Number.isFinite(nextRep)) {
            reason = "invalid-quote";
            break;
        }
        if (nextPrice > cash) {
            reason = "cash";
            break;
        }
        const ranked = providers.map(f => ({ f, rep: ns.singularity.getFactionRep(f) })).sort((a, b) => b.rep - a.rep);
        const bestProvider = ranked[0];
        if (!bestProvider)
            throw new Error('No NeuroFlux providers remain in the ranking.');
        bestRep = bestProvider.rep;
        const requiredRep = nextRep;
        const eligible = ranked.filter(p => p.rep >= requiredRep && !failed.has(p.f));
        if (!eligible.length) {
            reason = bestRep < requiredRep ? "reputation" : "purchase-rejected";
            break;
        }
        let ok = false;
        for (const p of eligible) {
            try {
                if (ns.singularity.purchaseAugmentation(p.f, name)) {
                    ok = true;
                    break;
                }
            }
            catch { }
            failed.add(p.f);
        }
        if (!ok) {
            reason = "purchase-rejected";
            break;
        }
        bought++;
        spent += nextPrice;
        // Prevent runaway retries if a game/mod reports success without advancing the price or requirement.
        if (ns.getPlayer().money >= cash && ns.singularity.getAugmentationRepReq(name) <= nextRep) {
            reason = "no-purchase-progress";
            break;
        }
        failed.clear();
    }
    return { bought, spent, cashBefore, cashAfter: ns.getPlayer().money, reason, nextPrice, nextRep, bestRep };
}

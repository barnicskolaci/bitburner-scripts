import { writeBenchmark } from './benchmark-policy.js';
import { log, getConfiguration, instanceCount, getNsDataThroughFile, formatMoney, formatRam, formatDuration, optionalNumberOption } from './helpers.js'
import type { InfrastructureDecision } from './infrastructure-policy.js';
import { checkInfrastructure, markInfrastructurePurchase, claimInfrastructurePurchase, releaseInfrastructurePurchase, refreshCloudSpending, getTrackedCloudSpend, remainingIncomeBudget } from './infrastructure-policy.js';

import type { NS } from '@ns';

interface HostManagerOptions {
    'run-continuously': boolean;
    interval: number;
    'min-ram-exponent': number;
    'roi-gate': boolean;
    'utilization-trigger': number;
    'absolute-reserve': number | null;
    'reserve-percent': number;
    'reserve-by-time': boolean;
    'reserve-by-time-decay-factor': number;
    budget: number;
    'allow-worse-purchases': boolean;
    'compare-to-home-threshold': number;
    'compare-to-network-ram-threshold': number;
    'legacy-budget-fallback': boolean;
    'cash-fraction': number;
    'income-cap': number;
    'cycle-income-cap': number;
}

// The purpose of the host manager is to buy the best servers it can
// until it thinks RAM is underutilized enough that you don't need to anymore.

const purchasedServerName = "daemon"; // The name to give all purchased servers. Also used to determine which servers were purchased
let maxPurchasableServerRamExponent: number; // The max server ram you can buy as an exponent (power of 2). Typically 1 petabyte (2^20), but less in some BNs
let maxPurchasedServers: number; // The max number of servers you can have in your farm. Typically 25, but can be less in some BNs
let costByRamExponent: Record<number, number> = {}; // A dictionary of how much each server size costs, prepped in advance.

// The following globals are set via command line arguments specified below, along with their defaults
let keepRunning = false;
let minRamExponent: number;
let absReservedMoney: number;
let pctReservedMoney: number;
let budget: number;

let options: HostManagerOptions;
const argsSchema = [
    ['run-continuously', false], // Set to true to run continuously
    ['interval', 10000], // Update interval (in milliseconds) when running continuously
    ['min-ram-exponent', 5], // the minimum amount of ram to purchase
    ['roi-gate', false], // Enabled by daemon for ordinary hacking nodes.
    ['legacy-budget-fallback', false], // Specialist routes keep their former larger-purchase budget.
    ['cash-fraction', 0], // Independent strict per-purchase live cash threshold.
    ['income-cap', 0], // Legacy explicit per-purchase cap.
    ['cycle-income-cap', -1], // Total allowance for this augmentation cycle, including previous purchases.
    ['utilization-trigger', 0.80], // the percentage utilization that will trigger an attempted purchase
    optionalNumberOption('absolute-reserve'), // Set to reserve a fixed amount of money. Defaults to the contents of reserve.txt on home
    ['reserve-percent', 0.9], // Set to reserve a percentage of home money
    ['reserve-by-time', false], // Experimental exponential decay by time in the run. Starts willing to spend lots of money, falls off over time.
    ['reserve-by-time-decay-factor', 0.2], // Controls how quickly our % reserve increases from --reserve-percent to 100% over time. For example, if --reserve-percent is set to 0.05 (allow spending 95% of money), time to reduce spending to ~25% of money is ~6hrs at 0.2, ~4hrs at 0.3, ~2hrs at 0.5
    ['budget', Number.POSITIVE_INFINITY], // Yet another way to control spending, this budget will not be exceeded, regardless of player owned money. Reserves are still respected.
    ['allow-worse-purchases', false], // Set to true to allow purchase of servers worse than our current best purchased server
    ['compare-to-home-threshold', 0.25], // Do not bother buying servers unless they are at least this big compared to current home RAM
    ['compare-to-network-ram-threshold', 0.02], // Do not bother buying servers unless they are at least this big compared to total network RAM
] as const;

function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item: unknown) => typeof item === 'string');
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseNumber(value: unknown): number {
    if (typeof value !== 'number') throw new TypeError('Expected a numeric result from the game API.');
    return value;
}

function parseBoolean(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new TypeError('Expected a boolean result from the game API.');
    return value;
}

function parseString(value: unknown): string {
    if (typeof value !== 'string') throw new TypeError('Expected a text result from the game API.');
    return value;
}

function parseStringArray(value: unknown): string[] {
    if (!Array.isArray(value) || !value.every((entry: unknown) => typeof entry === 'string'))
        throw new TypeError('Expected a string array from the game API.');
    return value;
}

function parseNullableStringArray(value: unknown): string[] | null {
    return value === null ? null : parseStringArray(value);
}

function parseNumberRecord(value: unknown): Record<number, number> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError('Expected a numeric record.');
    const result: Record<number, number> = {};
    for (const [key, entry] of Object.entries(value)) {
        if (typeof entry !== 'number') throw new TypeError('Numeric record values must be numbers.');
        result[Number(key)] = entry;
    }
    return result;
}

function parseLastAugReset(value: unknown): number {
    if (typeof value !== 'object' || value === null || !('lastAugReset' in value)) throw new TypeError('Invalid reset information.');
    return parseNumber(Reflect.get(value, 'lastAugReset'));
}

function costAtExponent(exponent: number): number {
    return costByRamExponent[exponent] ?? Number.NaN;
}

export function autocomplete(data: { flags: (schema: typeof argsSchema) => void }, _args: readonly string[]): string[] {
    data.flags(argsSchema);
    return [];
}

/** Note: In addition to this script's RAM footprint (2.7 GB last this was updated)
 *        This script requires 3.85 GB of DYNAMIC RAM (2.25 GB (for cloud.purchaseServer) + 1.6 GB Base Cost) used by getNsDataThroughFile)
 * @param {NS} ns **/
export async function main(ns: NS): Promise<unknown> {
    const runOptions: HostManagerOptions | null = getConfiguration(ns, argsSchema);
    if (!runOptions || await instanceCount(ns) > 1) return; // Prevent multiple instances of this script from being started, even with different args.
    options = runOptions; // We don't set the global "options" until we're sure this is the only running instance
    ns.disableLog('ALL')

    // Get the maximum number of purchased servers in this bitnode
    maxPurchasedServers = await getNsDataThroughFile(ns, 'ns.cloud.getServerLimit()', null, [], false, 5, 50, false, parseNumber);
    log(ns, `INFO: Max purchasable servers has been detected as ${maxPurchasedServers.toFixed(0)}.`);
    if (maxPurchasedServers == 0)
        return log(ns, `INFO: Shutting down due to host purchasing being disabled in this BN...`);

    // Get the maximum size of purchased servers in this bitnode
    const purchasedServerMaxRam = await getNsDataThroughFile(ns, 'ns.cloud.getRamLimit()', null, [], false, 5, 50, false, parseNumber);
    maxPurchasableServerRamExponent = Math.log2(purchasedServerMaxRam);
    log(ns, `INFO: Max purchasable RAM has been detected as 2^${maxPurchasableServerRamExponent} (${formatRam(2 ** maxPurchasableServerRamExponent)}).`);

    // Gather one-time info in advance about how much RAM each size of server costs (Up to 2^30 to be future-proof, but we expect everything above 2^20 to be Infinity)
    costByRamExponent = await getNsDataThroughFile(ns, 'Object.fromEntries([...Array(30).keys()].map(i => [i, ns.cloud.getServerCost(2**i)]))', '/Temp/host-costs.txt', [], false, 5, 50, false, parseNumberRecord);

    keepRunning = options['run-continuously'];
    pctReservedMoney = options['reserve-percent'];
    minRamExponent = options['min-ram-exponent'];
    budget = options['budget'];
    // Log the command line options, for new users who don't know why certain decisions are/aren't being made
    if (minRamExponent > maxPurchasableServerRamExponent) {
        log(ns, `WARN: --min-ram-exponent was set to ${minRamExponent} (${formatRam(2 ** minRamExponent)}), ` +
            `but the maximum server RAM in this BN is ${maxPurchasableServerRamExponent} (${formatRam(2 ** maxPurchasableServerRamExponent)}), ` +
            `so the minimum has been lowered accordingly.`);
        minRamExponent = maxPurchasableServerRamExponent;
    } else
        log(ns, `INFO: --min-ram-exponent is set to ${minRamExponent}: New servers will only be purchased ` +
            `if we can afford 2^${minRamExponent} (${formatRam(2 ** minRamExponent)}) or more in size.`);
    log(ns, `INFO: --compare-to-home-threshold is set to ${options['compare-to-home-threshold'] * 100}%: ` +
        `New servers are deemed "not worthwhile" unless they are at least this big compared to your home server.`);
    log(ns, `INFO: --compare-to-network-ram-threshold is set to ${options['compare-to-network-ram-threshold'] * 100}%: ` +
        `New servers are deemed "not worthwhile" unless they are this big compared to total ram on the entire network.`);
    log(ns, `INFO: --utilization-trigger is set to ${options['utilization-trigger'] * 100}%: ` +
        `New servers will only be purchased when more than this much RAM is in use across the entire network.`);
    if (options['reserve-by-time'])
        log(ns, `INFO: --reserve-by-time is active! This community-contributed option will spend more of your money on servers early on, and less later on.`);
    else
        log(ns, `INFO: --reserve-percent is set to ${pctReservedMoney * 100}%: ` +
            `This means we will spend no more than ${((1 - pctReservedMoney) * 100).toFixed(1)}% of current Money on a new server.`);
    // Start the main loop (or run once)
    if (!keepRunning)
        log(ns, `host-manager will run once. Run with argument "--run-continuously" to run continuously.`)
    do {
        absReservedMoney = options['absolute-reserve'] != null ? Number(options['absolute-reserve']) : Number(ns.read("reserve.txt") || 0);
        // BENCHMARK-V2: one decision record per manager pass, including rejected purchases.
        benchmarkHostDecision = { budget, absoluteReserve: absReservedMoney };
        try {
            // Fill the fleet quickly, yielding between successful small purchases.
            // Requote inventory and cash each time; the fleet limit bounds the loop.
            for(let i=0;i<Math.max(1,maxPurchasedServers*2);i++){
                benchmarkHostDecision['purchased']=false;
                await tryToBuyBestServerPossible(ns);
                if(!benchmarkHostDecision['purchased']||benchmarkHostDecision['reason']!=="cash-fraction-purchase")break;
                await ns.sleep(100);
            }
        }
        finally {
            try { writeBenchmark(ns, {
                schema: 1, event: "cloud_evaluation", ts: Date.now(), ...benchmarkHostDecision
            }, "host-manager", ns.getResetInfo()); } catch {}
        }
        if (keepRunning)
            await ns.sleep(options['interval']);
    } while (keepRunning);
}

// Buy the largest real RAM increment under the explicit income cap, without
// waiting for scheduler utilisation, home-relative sizing, or measured payback.
async function buyWithinIncomeCap(ns: NS): Promise<void | false> {
    let cap=Number(options['income-cap']);
    const cycleCap=Number(options['cycle-income-cap']);
    benchmarkHostDecision['incomeCap']=cap;
    benchmarkHostDecision['policy']="income-fraction";
    if(!await claimInfrastructurePurchase(ns))
        return setStatus(ns,"INFO: Another infrastructure purchase is in progress.");
    try {
        if(cycleCap>=0){
            await refreshCloudSpending(ns,getNsDataThroughFile);
            const spent=getTrackedCloudSpend(ns);
            cap=remainingIncomeBudget(cycleCap,spent ?? Number.NaN);
            Object.assign(benchmarkHostDecision,{cycleCap,cycleSpent:spent,incomeCap:cap});
            if(!(cap>0))return setStatus(ns,"INFO: Cycle cloud budget exhausted or unavailable.");
        }
        // Separate RAM-dodged calls keep the dynamic RAM requirement low.
        const hosts=await getNsDataThroughFile(ns,"ns.cloud.getServerNames()", "/Temp/cloud-income-hosts.txt");
        if(!isStringArray(hosts))return setStatus(ns,"INFO: Cloud inventory unavailable.");
        const upgrading=hosts.length>=maxPurchasedServers;
        const host=upgrading?hosts.sort((a,b)=>ns.getServerMaxRam(a)-ns.getServerMaxRam(b))[0]:null;
        const current=host?ns.getServerMaxRam(host):0;
        const sizes: number[]=[];
        for(let exp=1;exp<=maxPurchasableServerRamExponent;exp++)if(2**exp>current)sizes.push(2**exp);
        const quotes=upgrading&&sizes.length?await getNsDataThroughFile(ns,
            "ns.args.slice(1).map(ram=>ns.cloud.getServerUpgradeCost(ns.args[0],ram))",
            "/Temp/cloud-income-quotes.txt",[host,...sizes]):sizes.map(ram=>costByRamExponent[Math.log2(ram)]);
        if(!Array.isArray(quotes))return setStatus(ns,"INFO: Cloud upgrade quotes unavailable.");
        const inventory={host,upgrading,offers:sizes.map((ram,i)=>({ram,cost:quotes[i],addedRam:ram-current}))
            .filter((o): o is { ram: number; cost: number; addedRam: number }=>isFiniteNumber(o.cost)&&o.cost>0)};
        const cash=ns.getServerMoneyAvailable("home");
        const reserve=Math.max(absReservedMoney||0,Number(ns.read("reserve.txt"))||0);
        let chosen: { ram: number; cost: number; addedRam: number } | null=null,roi: InfrastructureDecision | null=null;
        for(const offer of inventory.offers.sort((a,b)=>b.addedRam-a.addedRam||a.cost-b.cost)){
            if(cycleCap>=0&&offer.cost>cap)continue;
            roi=checkInfrastructure(ns,{kind:"cloud",...offer,cash,reserve,incomeCap:cap,cashFraction:Number(options['cash-fraction'])});
            Object.assign(benchmarkHostDecision,{roi,candidateCost:offer.cost,addedRam:offer.addedRam,cash});
            if(roi.allow&&(!options['legacy-budget-fallback']||roi.reason==='cash-fraction-purchase')){chosen=offer;break;}
            if(roi.reason==="reset-imminent")break;
        }
        if(!chosen)return setStatus(ns,"INFO: Income-cap cloud purchase deferred: "+(roi?.reason??"no-valid-increment"));
        const {ram,cost,addedRam}=chosen;
        // Recheck current protected cash and reset state directly before the purchase.
        roi=checkInfrastructure(ns,{kind:"cloud",cost,addedRam,cash:ns.getServerMoneyAvailable("home"),
            reserve:Math.max(reserve,Number(ns.read("reserve.txt"))||0),incomeCap:cap,cashFraction:Number(options['cash-fraction'])});
        if(!roi.allow)return setStatus(ns,"INFO: Income-cap cloud recheck: "+String(roi.reason));
        const fraction=roi.reason==="cash-fraction-purchase"?Number(options['cash-fraction']):0;
        const server=await getNsDataThroughFile(ns,`(() => {
            const [host,ram,upgrading,approved,fraction,reserve]=ns.args;
            const cost=upgrading?ns.cloud.getServerUpgradeCost(host,ram):ns.cloud.getServerCost(ram);
            const cash=ns.getServerMoneyAvailable("home");
            if(!(cost>0&&cost<=approved&&cost<=cash-reserve&&(!fraction||cost<cash*fraction)))return "";
            return upgrading?(ns.cloud.upgradeServer(host,ram)?host:""):ns.cloud.purchaseServer(host,ram);
        })()`,"/Temp/cloud-income-purchase.txt",[inventory.upgrading?inventory.host:purchasedServerName,ram,
            inventory.upgrading,cost,fraction,Math.max(0,roi.progressionReserve||0)]);
        if(!server)return setStatus(ns,"INFO: Income-cap cloud purchase failed.");
        try{await refreshCloudSpending(ns,getNsDataThroughFile);}catch{}
        await markInfrastructurePurchase(ns,"cloud",cost,roi);
        Object.assign(benchmarkHostDecision,{purchased:true,server,ram,cost,addedRam,upgrade:inventory.upgrading,reason:roi.reason});
        writeBenchmark(ns,{event:"cloud_server_purchase",server,ram,cost,addedRam,upgrade:inventory.upgrading,
            incomeCap:cap,cashCap:roi.cashCap??null,reason:roi.reason},"host-manager",ns.getResetInfo());
        log(ns,`SUCCESS: ${inventory.upgrading?"Upgraded":"Purchased"} ${server} to ${formatRam(ram)} for ${formatMoney(cost)} (income cap ${formatMoney(cap)}).`,true,"success");
    } finally { releaseInfrastructurePurchase(ns); }
}

// Logging system to only print a log if it is different from the last log printed.
let lastStatus = "";
let benchmarkHostDecision: Record<string, unknown> = {};
function setStatus(ns: Pick<NS, 'print'>, logMessage: string): void | false {
    benchmarkHostDecision['reason'] = logMessage;
    return logMessage != lastStatus ? ns.print(lastStatus = logMessage) : false;
}

/** @param {NS} ns
  * Attempts to buy a server at or better than your home machine. **/
async function tryToBuyBestServerPossible(ns: NS): Promise<void | false | string> {
    if(Number(options['cycle-income-cap'])>=0||Number(options['income-cap'])>0||Number(options['cash-fraction'])>0){
        await buyWithinIncomeCap(ns);
        const decidedRoi=benchmarkHostDecision['roi'];
        const roiReason=isRecordValue(decidedRoi)?decidedRoi['reason']:undefined;
        if(Number(options['cycle-income-cap'])>=0||benchmarkHostDecision['purchased']||!options['legacy-budget-fallback']||
            (typeof roiReason==="string"&&["reset-imminent","sleeve-purchase-fundable"].includes(roiReason))||
            /Another infrastructure purchase|recheck|purchase failed|inventory unavailable|quotes unavailable/.test(String(benchmarkHostDecision['reason']||"")))return;
    }
    // Scan the set of all servers on the network that we own (or rooted) to get a sense of current RAM utilization
    let rootedServers: string[] = await getNsDataThroughFile(ns, 'scanAllServers(ns).filter(s => ns.hasRootAccess(s))', '/Temp/rooted-servers.txt', [], false, 5, 50, false, parseStringArray);
    // Gether the list of all purchased servers.
    let purchasedServers: string[] | null = null;
    try { purchasedServers = await getNsDataThroughFile(ns, 'ns.cloud.getServerNames()', null, null, null, 3, 5, true, parseNullableStringArray); } catch { /* Ignore */ }
    if (purchasedServers == null) // Early game, if we have insufficient RAM (1.05 GB cloud.getServerNames + 1.6 base cost), we can fall-back to guessing based on their name
        purchasedServers = rootedServers.filter(s => s.startsWith(purchasedServerName));
    // If some of the servers are hacknet servers, and they aren't being used for scripts, ignore the RAM they have available
    // with the assumption that these are reserved for generating hashes
    const likelyHacknet = rootedServers.filter(s => s.startsWith("hacknet-node-") || s.startsWith('hacknet-server-'));
    if (likelyHacknet.length > 0) {
        const totalHacknetUsedRam = likelyHacknet.reduce((t, s) => t + ns.getServerUsedRam(s), 0);
        if (totalHacknetUsedRam == 0) {
            rootedServers = rootedServers.filter(s => !likelyHacknet.includes(s));
            log(ns, `Removing ${likelyHacknet.length} hacknet servers from RAM statistics since they are not being utilized.`)
        } else if (!keepRunning)
            log(ns, `We are currently using ${formatRam(totalHacknetUsedRam)} of hacknet RAM, so including hacknet in our utilization stats.`)
    }

    const totalMaxRam = rootedServers.reduce((t, s) => t + ns.getServerMaxRam(s), 0);
    const totalUsedRam = rootedServers.reduce((t, s) => t + ns.getServerUsedRam(s), 0);
    Object.assign(benchmarkHostDecision, {
        networkRam: totalMaxRam, usedRam: totalUsedRam, cloudCount: purchasedServers.length,
        cloudLimit: maxPurchasedServers, utilizationTrigger: options['utilization-trigger']
    });
    if (options['utilization-trigger'] > 0) {
        const utilizationRate = totalUsedRam / totalMaxRam;
        setStatus(ns, `Using ${Math.round(totalUsedRam).toLocaleString('en')}/${formatRam(totalMaxRam)} (` +
            `${(utilizationRate * 100).toFixed(1)}%) across ${rootedServers.length} servers ` +
            `(Triggers at ${options['utilization-trigger'] * 100}%, ${purchasedServers.length} bought so far)`);
        // If utilization is below target. We don't need another server.
        if (utilizationRate < options['utilization-trigger'])
            return;
    }


    // Check for other reasons not to go ahead with the purchase
    let prefix = 'Host-manager wants to buy another server, but ';

    // Determine our budget for spending money on home RAM
    let cashMoney = await getNsDataThroughFile(ns, `ns.getServerMoneyAvailable(ns.args[0])`, null, ["home"], false, 5, 50, false, parseNumber);
    if (options['reserve-by-time']) { // Option to vary pctReservedMoney by time since augment.
        // Decay factor of 0.2 = Starts willing to spend 95% of our money, backing down to ~75% at 1 hour, ~60% at 2 hours, ~25% at 6 hours, and ~10% at 10 hours.
        // Decay factor of 0.3 = Starts willing to spend 95% of our money, backing down to ~66% at 1 hour, ~45% at 2 hours, ~23% at 4 hours, ~10% at 6 hours
        // Decay factor of 0.5 = Starts willing to spend 95% of our money, then halving every hour (to ~48% at 1 hour, ~24% at 2 hours, ~12% at 3 hours, etc)
        const timeSinceLastAug = Date.now() - await getNsDataThroughFile(ns, 'ns.getResetInfo()', null, [], false, 5, 50, false, parseLastAugReset);
        const t = timeSinceLastAug / (60 * 60 * 1000); // Time since last aug, in hours.
        const decayFactor = options['reserve-by-time-decay-factor'];
        pctReservedMoney = 1.0 - (1.0 - options['reserve-percent']) * Math.pow(1 - decayFactor, t);
        if (!keepRunning)
            log(ns, `After spending ${formatDuration(timeSinceLastAug)} in this augmentation, reserve % has grown from ` +
                `${(options['reserve-percent'] * 100).toFixed(1)}% to ${(pctReservedMoney * 100).toFixed(1)}%`);
    }

    let spendableMoney = Math.min(budget, cashMoney * (1.0 - pctReservedMoney), cashMoney - absReservedMoney);
    Object.assign(benchmarkHostDecision, { cash: cashMoney, reserveFraction: pctReservedMoney,
        spendable: spendableMoney, homeThreshold: options['compare-to-home-threshold'],
        networkThreshold: options['compare-to-network-ram-threshold'] });
    if (spendableMoney <= 0.01) {
        if (!keepRunning) // Show a more detailed log if we aren't running continuously

            return setStatus(ns, `${prefix}all player cash (${formatMoney(cashMoney)}) is currently reserved (budget: ${formatMoney(budget)}, ` +
                `abs reserve: ${formatMoney(absReservedMoney)}, ` +
                `% reserve: ${(pctReservedMoney * 100).toFixed(1)}% (${formatMoney(cashMoney * (1.0 - pctReservedMoney))}))`);
        // Otherwise the "status" log we show should remain relatively consistent so we aren't spamming e.g. changes in player money in --continuous mode
        return setStatus(ns, `${prefix}all player cash is currently reserved (budget: ${formatMoney(budget)}, ` +
            `abs reserve: ${formatMoney(absReservedMoney)}, % reserve: ${(pctReservedMoney * 100).toFixed(1)}%)`);
    }

    // Determine the most ram we can buy with our current money
    let exponentLevel = 1;
    for (; exponentLevel < maxPurchasableServerRamExponent; exponentLevel++)
        if (costAtExponent(exponentLevel + 1) > spendableMoney)
            break;
    let cost = costAtExponent(exponentLevel);
    let maxRamPossibleToBuy = Math.pow(2, exponentLevel);

    // Don't buy if it would put us below our reserve (shouldn't happen, since we calculated how much to buy based on reserve amount)
    if (spendableMoney < cost)
        return setStatus(ns, `${prefix}spendableMoney (${formatMoney(spendableMoney)}) is less than the cost ` +
            `of even the cheapest server (${formatMoney(cost)} for ${formatRam(2 ** exponentLevel)})`);
    // Don't buy if we can't afford our configured --min-ram-exponent
    if (exponentLevel < minRamExponent)
        return setStatus(ns, `${prefix}The highest ram exponent we can afford (2^${exponentLevel} for ${formatMoney(cost)}) on our budget ` +
            `of ${formatMoney(spendableMoney)} is less than the --min-ram-exponent (2^${minRamExponent} for ${formatMoney(costAtExponent(minRamExponent))})`);
    // Under some conditions, we consider the new server "not worthwhile". but only if it isn't the biggest possible server we can buy
    if (exponentLevel < maxPurchasableServerRamExponent) {
        // Abort if our home server is more than x times bettter (rough guage of how much we 'need' Daemon RAM at the current stage of the game?)
        const homeThreshold = options['compare-to-home-threshold'];
        // Unless we're looking at buying the maximum purchasable server size - in which case we can do no better
        if (maxRamPossibleToBuy < ns.getServerMaxRam("home") * homeThreshold)
            return setStatus(ns, `${prefix}the most RAM we can buy (${formatRam(maxRamPossibleToBuy)}) on our budget of ${formatMoney(spendableMoney)} ` +
                `is less than --compare-to-home-threshold (${homeThreshold}) x home RAM (${formatRam(ns.getServerMaxRam("home"))})`);
        // Abort if purchasing this server wouldn't improve our total RAM by more than x% (ensures we buy in meaningful increments)
        const networkThreshold = options['compare-to-network-ram-threshold'];
        if (maxRamPossibleToBuy / totalMaxRam < networkThreshold)
            return setStatus(ns, `${prefix}the most RAM we can buy (${formatRam(maxRamPossibleToBuy)}) on our budget of ${formatMoney(spendableMoney)} ` +
                `is less than --compare-to-network-ram-threshold (${networkThreshold}) x total network RAM (${formatRam(totalMaxRam)})`);
    }

    // Collect information about other previoulsy purchased servers
    const maxPurchasableServerRam = Math.pow(2, maxPurchasableServerRamExponent);
    const ramByServer: Record<string, number> = Object.fromEntries(purchasedServers.map(server => [server, ns.getServerMaxRam(server)]));
    let [worstServerName, worstServerRam] = purchasedServers.reduce<[string | null, number]>(([minS, minR], s) =>
        (ramByServer[s] ?? Number.NaN) < minR ? [s, ramByServer[s] ?? Number.NaN] : [minS, minR], [null, maxPurchasableServerRam]);
    let [bestServerName, bestServerRam] = purchasedServers.reduce<[string | null, number]>(([maxS, maxR], s) =>
        (ramByServer[s] ?? Number.NaN) > maxR ? [s, ramByServer[s] ?? Number.NaN] : [maxS, maxR], [null, 0]);

    // Abort if our worst previously-purchased server is better than the one we're looking to buy (ensures we buy in sane increments of capacity)
    if (worstServerName != null && maxRamPossibleToBuy < worstServerRam && !options['allow-worse-purchases'])
        return setStatus(ns, `${prefix}the most RAM we can buy (${formatRam(maxRamPossibleToBuy)}) on our budget of ` +
            `${formatMoney(spendableMoney)} is less than our worst purchased server ${worstServerName}'s RAM ${formatRam(worstServerRam)}`);
    // Only buy new servers as good as or better than our best bought server (anything less is deemed a regression in value)
    if (bestServerRam != null && maxRamPossibleToBuy < bestServerRam && !options['allow-worse-purchases'])
        return setStatus(ns, `${prefix}the most RAM we can buy (${formatRam(maxRamPossibleToBuy)}) on our budget of ` +
            `${formatMoney(spendableMoney)} is less than our previously purchased server ${bestServerName} RAM ${formatRam(bestServerRam)}`);

    // Test smaller valid purchases too: the largest affordable server may fail the ROI cap.
    let roi=null;
    if(options['roi-gate']){
        const upgrading=purchasedServers.length>=maxPurchasedServers;
        const homeRam=ns.getServerMaxRam("home");
        const minSize=Math.max(2**minRamExponent,upgrading?2*worstServerRam:0,
            options['allow-worse-purchases']?0:bestServerRam);
        let selected=false;
        for(let exp=exponentLevel;exp>=minRamExponent;exp--){
            const size=2**exp;
            if(size<minSize)break;
            if(exp<maxPurchasableServerRamExponent&&(size<homeRam*options['compare-to-home-threshold']||
                size<totalMaxRam*options['compare-to-network-ram-threshold']))break;
            const actualCost=upgrading?await getNsDataThroughFile(ns,'ns.cloud.getServerUpgradeCost(ns.args[0], ns.args[1])',null,[worstServerName,size],false,5,50,false,parseNumber):costAtExponent(exp);
            const deltaRam=size-(upgrading?worstServerRam:0);
            roi=checkInfrastructure(ns,{kind:"cloud",cost:actualCost,addedRam:deltaRam,cash:ns.getServerMoneyAvailable("home"),
                reserve:absReservedMoney,homeRam,networkRam:totalMaxRam});
            Object.assign(benchmarkHostDecision,{roi,candidateCost:actualCost,addedRam:deltaRam});
            if(roi.allow&&actualCost<=spendableMoney){maxRamPossibleToBuy=size;cost=actualCost;selected=true;break;}
            if(!["cash-fraction-limit","payback-too-long","reserved-cash"].includes(roi.reason ?? ""))break;
        }
        if(!selected)return setStatus(ns,`INFO: Cloud ROI gate: ${roi?.reason??"no-valid-increment"}`);
    }
    let purchasedServer,
        isUpgrade = false
    let locked=false;
    if(options['roi-gate']){
        locked=await claimInfrastructurePurchase(ns);
        if(!locked)return setStatus(ns,"INFO: Another infrastructure purchase is in progress.");
    }
    try{
        if(locked){
            const currentNetwork=rootedServers.reduce((t,s)=>t+ns.getServerMaxRam(s),0);
            roi=checkInfrastructure(ns,{kind:"cloud",cost,addedRam:maxRamPossibleToBuy-
                (purchasedServers.length>=maxPurchasedServers?worstServerRam:0),cash:ns.getServerMoneyAvailable("home"),
                reserve:absReservedMoney,homeRam:ns.getServerMaxRam("home"),networkRam:currentNetwork});
            if(!roi.allow)return setStatus(ns,`INFO: Cloud ROI recheck: ${roi.reason}`);
        }
    // if we're at capacity, check to see if we can improve the current worst purchased server. If so, upgrade it.
    if (purchasedServers.length >= maxPurchasedServers) {
        if (worstServerRam == maxPurchasableServerRam) {
            keepRunning = false;
            return setStatus(ns, `INFO: We are at the max number of servers ${maxPurchasedServers}, ` +
                `and all have the maximum possible RAM (${formatRam(maxPurchasableServerRam)}).`);
        }

        if(!options['roi-gate'])cost -= costAtExponent(Math.log2(worstServerRam))
        isUpgrade = true
        purchasedServer = (await getNsDataThroughFile(ns, `ns.cloud.upgradeServer(ns.args[0], ns.args[1])`, null,
            [worstServerName, maxRamPossibleToBuy], false, 5, 50, false, parseBoolean)) ? worstServerName : "";
    } else {
        purchasedServer = await getNsDataThroughFile(ns, `ns.cloud.purchaseServer(ns.args[0], ns.args[1])`, null,
            [purchasedServerName, maxRamPossibleToBuy], false, 5, 50, false, parseString);
    }
    if (purchasedServer) {
        try { await refreshCloudSpending(ns, getNsDataThroughFile); }
        catch (err) { log(ns, `WARNING: Cloud spending refresh failed after purchase. ${String(err)}`, false, 'warning'); }
    }
    if(purchasedServer&&locked)await markInfrastructurePurchase(ns,"cloud",cost,roi);
    }finally{if(locked)releaseInfrastructurePurchase(ns);}
    if (!purchasedServer)
        setStatus(ns, `${prefix}Could not ${isUpgrade ? 'upgrade' : 'purchase'} a server with ${formatRam(maxRamPossibleToBuy)} ` +
            `RAM for ${formatMoney(cost)} with a budget of ${formatMoney(spendableMoney)}.`);
    else {
        log(ns, `SUCCESS: ${isUpgrade ? 'Upgraded' : 'Purchased'} server ${purchasedServer} with ${formatRam(maxRamPossibleToBuy)} ` +
            `RAM for ${formatMoney(cost)} (budget was ${formatMoney(spendableMoney)})`, true, 'success');
        try {
            writeBenchmark(ns, {
                schema: 1, event: "cloud_server_purchase", ts: Date.now(),
                server: purchasedServer, ram: maxRamPossibleToBuy,
                upgrade: isUpgrade, cost
            }, "host-manager", ns.getResetInfo());
        } catch {}
        Object.assign(benchmarkHostDecision, { purchased: true, server: purchasedServer, ram: maxRamPossibleToBuy, cost, upgrade: isUpgrade, reason: 'purchased' });
        budget -= cost;
    }
}

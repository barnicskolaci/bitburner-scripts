<<<<<<< HEAD
import { getConfiguration, disableLogs, formatDuration, formatMoney, optionalNumberOption } from './helpers.js';
import { hacknetProduction, chooseHacknetInvestment, progressionReserve, infrastructureGoalFile } from './infrastructure-policy.js';
=======
import { getConfiguration, disableLogs, formatDuration, formatMoney, } from './helpers.js'
import { hacknetProduction, chooseHacknetInvestment, progressionReserve, infrastructureGoalFile, readSleeveFunding, sleeveInvestmentDecision, cashFractionPurchase } from './infrastructure-policy.js';
>>>>>>> origin/main
import { writeBenchmark } from './benchmark-policy.js';
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isInstallState(value) {
    return isRecord(value) && (value['lastAugReset'] === undefined || typeof value['lastAugReset'] === 'number' || value['lastAugReset'] === null) &&
        (value['reservedPurchase'] === undefined || typeof value['reservedPurchase'] === 'number');
}
function isInfrastructureGoal(value) {
    return isRecord(value) && typeof value['ts'] === 'number' &&
        (typeof value['nodeStart'] === 'number' || value['nodeStart'] === null) &&
        (typeof value['augStart'] === 'number' || value['augStart'] === null) && typeof value['cashRequired'] === 'number';
}
let haveHacknetServers = true; // Cached flag after detecting whether we do (or don't) have hacknet servers
const argsSchema = [
    ['max-payoff-time', '1h'], // Controls how far to upgrade hacknets. Can be a number of seconds, or an expression of minutes/hours (e.g. '123m', '4h')
    ['continuous', false], // Set to true to run continuously, otherwise, it runs once
    ['interval', 1000], // Rate at which the program purchases upgrades when running continuously
    ['max-spend', Number.MAX_VALUE], // The maximum amount of money to spend on upgrades
    ['toast', false], // Set to true to toast purchases
    optionalNumberOption('reserve'), // Reserve this much cash (defaults to contents of reserve.txt if not specified)
    ['max-upgrades-per-run', 1], // Bounded batch for periodically scheduled ROI purchases.
    ['calibrated-roi', false], // Enabled by daemon for ordinary routes only.
    ['cash-only', false], // Specialist modes only use the small-purchase exception.
    ['cash-fraction', 0], // Independent live cash purchase threshold.
    ['income-cap', 0], // A strict per-upgrade cap; bypasses estimated payback.
    ['hash-servers', false],
    ['node-money-multiplier', 1],
];
export function autocomplete(data, _args) {
    Reflect.apply(data.flags, data, [argsSchema]);
    return [];
}
/** @param {NS} ns **/
export async function main(ns) {
    const options = getConfiguration(ns, argsSchema);
<<<<<<< HEAD
    if (!options)
        return; // Invalid options, or ran in --help mode.
=======
    if (!options) return; // Invalid options, or ran in --help mode.
    if(ns.getResetInfo().currentNode===3) return await runCheapBn3Hacknet(ns,options);
>>>>>>> origin/main
    const continuous = options.continuous;
    const interval = options.interval;
    let maxSpend = options["max-spend"];
    let maxPayoffTime = options['max-payoff-time'];
    // A little string parsing to be more user friendly
    if (maxPayoffTime && String(maxPayoffTime).endsWith("m"))
        maxPayoffTime = Number.parseFloat(String(maxPayoffTime).replace("m", "")) * 60;
    else if (maxPayoffTime && String(maxPayoffTime).endsWith("h"))
        maxPayoffTime = Number.parseFloat(String(maxPayoffTime).replace("h", "")) * 3600;
    else
        maxPayoffTime = Number.parseFloat(String(maxPayoffTime));
    disableLogs(ns, ['sleep', 'getServerUsedRam', 'getServerMoneyAvailable']);
    setStatus(ns, `Starting hacknet-upgrade-manager with purchase payoff time limit of ${formatDuration(maxPayoffTime * 1000)} and ` +
        (maxSpend == Number.MAX_VALUE ? 'no spending limit' : `a spend limit of ${formatMoney(maxSpend)}`) +
        `. Current fleet: ${ns.hacknet.numNodes()} nodes...`);
    let purchases = 0, attempts = 0;
    do {
        attempts++;
        if (!(maxSpend > 0))
            break;
        try {
            const moneySpent = upgradeHacknet(ns, maxSpend, maxPayoffTime, options);
            // Using this method, we cannot know for sure that we don't have hacknet servers until we have purchased one
            if (haveHacknetServers && ns.hacknet.numNodes() > 0 && ns.hacknet.hashCapacity() == 0)
                haveHacknetServers = false;
            if (moneySpent === false) {
                setStatus(ns, `Spending limit reached. Breaking...`);
                break; // Hack, but we return a non-number (false) when we've bought all we can for the current config
            }
<<<<<<< HEAD
            const spent = moneySpent === false ? 0 : moneySpent;
            maxSpend -= spent;
            if (!continuous && !(spent > 0))
                break;
            if (spent > 0)
                purchases++;
=======
            maxSpend = Math.max(0,maxSpend-moneySpent);
            if(!continuous&&!(moneySpent>0))break;
            if(moneySpent>0)purchases++;
>>>>>>> origin/main
        }
        catch (err) {
            setStatus(ns, `WARNING: hacknet-upgrade-manager.js Caught (and suppressed) an unexpected error in the main loop:\n` +
                (typeof err === 'string' ? err : isRecord(err) ? String(err['message'] || JSON.stringify(err)) : JSON.stringify(err)), false, 'warning');
        }
<<<<<<< HEAD
        if (continuous)
            await ns.sleep(interval);
    } while (continuous || (options['calibrated-roi'] && attempts < Math.max(1, Math.min(64, Number(options['max-upgrades-per-run']) || 1))));
=======
        if (continuous) await ns.sleep(interval);
        else if(Number(options['cash-fraction'])>0&&purchases>0&&purchases%8===0)await ns.sleep(20);
    } while (continuous || (options['calibrated-roi'] && attempts<Math.max(1,Math.min(64,Number(options['max-upgrades-per-run'])||1))));
>>>>>>> origin/main
}
let lastUpgradeLog = "";
function setStatus(ns, logMessage, _toast, _type) {
    if (logMessage != lastUpgradeLog)
        ns.print(lastUpgradeLog = logMessage);
}
// Will buy the most effective hacknet upgrade, so long as it will pay for itself in the next {payoffTimeSeconds} seconds.
/** @param {NS} ns **/
export function upgradeHacknet(ns, maxSpend, maxPayoffTimeSeconds = 3600 /* 3600 sec == 1 hour */, options) {
<<<<<<< HEAD
    if (options['calibrated-roi'])
        return upgradeCalibratedHacknet(ns, maxSpend, maxPayoffTimeSeconds, options);
=======
    if(options['calibrated-roi']||Number(options['income-cap'])>0||Number(options['cash-fraction'])>0)return upgradeCalibratedHacknet(ns,maxSpend,maxPayoffTimeSeconds,options);
>>>>>>> origin/main
    const currentHacknetMult = ns.getPlayer().mults.hacknet_node_money;
    // Get the lowest cache level, we do not consider upgrading the cache level of servers above this until all have the same cache level
    const minCacheLevel = [...Array(ns.hacknet.numNodes()).keys()].reduce((min, i) => Math.min(min, ns.hacknet.getNodeStats(i).cache ?? Number.NaN), Number.MAX_VALUE);
    // Note: Formulas API has a hashGainRate which should agree with these calcs, but this way they're available even without the formulas API
    const upgrades = [{
            name: "level", upgrade: ns.hacknet.upgradeLevel, cost: i => ns.hacknet.getLevelUpgradeCost(i, 1), nextValue: nodeStats => nodeStats.level + 1,
            addedProduction: nodeStats => nodeStats.production * ((nodeStats.level + 1) / nodeStats.level - 1)
        }, {
            name: "ram", upgrade: ns.hacknet.upgradeRam, cost: i => ns.hacknet.getRamUpgradeCost(i, 1), nextValue: nodeStats => nodeStats.ram * 2,
            addedProduction: nodeStats => nodeStats.production * 0.07
        }, {
            name: "cores", upgrade: ns.hacknet.upgradeCore, cost: i => ns.hacknet.getCoreUpgradeCost(i, 1), nextValue: nodeStats => nodeStats.cores + 1,
            addedProduction: nodeStats => nodeStats.production * ((nodeStats.cores + 5) / (nodeStats.cores + 4) - 1)
        }, {
            name: "cache", upgrade: ns.hacknet.upgradeCache, cost: i => ns.hacknet.getCacheUpgradeCost(i, 1), nextValue: nodeStats => (nodeStats.cache ?? Number.NaN) + 1,
            addedProduction: nodeStats => (nodeStats.cache ?? Number.NaN) > minCacheLevel || !haveHacknetServers ? 0 : nodeStats.production * 0.01 / (nodeStats.cache ?? Number.NaN) // Note: Does not actually give production, but it has "worth" to us so we can buy more things
        }];
    // Find the best upgrade we can make to an existing node
    let nodeToUpgrade = -1;
    let bestUpgrade;
    let bestUpgradePayoff = 0; // Hashes per second per dollar spent. Bigger is better.
    let cost = 0;
    let upgradedValue = 0;
    let worstNodeProduction = Number.MAX_VALUE; // Used to how productive a newly purchased node might be
    for (var i = 0; i < ns.hacknet.numNodes(); i++) {
        let nodeStats = ns.hacknet.getNodeStats(i);
        if (haveHacknetServers) { // When a hacknet server runs scripts, nodeStats.production lags behind what it should be for current ram usage. Get the "raw" rate
            try {
                nodeStats.production = ns.formulas.hacknetServers.hashGainRate(nodeStats.level, 0, nodeStats.ram, nodeStats.cores, currentHacknetMult);
            }
            catch { /* If we do not have the formulas API yet, we cannot account for this and must simply fall-back to using the production reported by the node */ }
        }
        worstNodeProduction = Math.min(worstNodeProduction, nodeStats.production);
        for (const upgrade of upgrades) {
            let currentUpgradeCost = upgrade.cost(i);
            let payoff = upgrade.addedProduction(nodeStats) / currentUpgradeCost; // Production (Hashes per second) per dollar spent
            if (payoff > bestUpgradePayoff) {
                nodeToUpgrade = i;
                bestUpgrade = upgrade;
                bestUpgradePayoff = payoff;
                cost = currentUpgradeCost;
                upgradedValue = upgrade.nextValue(nodeStats);
            }
        }
    }
    // Compare this to the cost of adding a new node. This is an imperfect science. We are paying to unlock the ability to buy all the same upgrades our
    // other nodes have - all of which have been deemed worthwhile. Not knowing the sum total that will have to be spent to reach that same production,
    // the "most optimistic" case is to treat "price" of all that production to be just the cost of this server, but this is **very** optimistic.
    // In practice, the cost of new hacknodes scales steeply enough that this should come close to being true (cost of server >> sum of cost of upgrades)
    let newNodeCost = ns.hacknet.getPurchaseNodeCost();
    let newNodePayoff = ns.hacknet.numNodes() == ns.hacknet.maxNumNodes() ? 0 : worstNodeProduction / newNodeCost;
    let shouldBuyNewNode = newNodePayoff > bestUpgradePayoff;
    if (newNodePayoff == 0 && bestUpgradePayoff == 0) {
        setStatus(ns, `All upgrades have no value (is hashNet income disabled in this BN?)`);
        return false; // As long as maxSpend doesn't change, we will never purchase another upgrade
    }
    // If specified, only buy upgrades that will pay for themselves in {payoffTimeSeconds}.
    const hashDollarValue = haveHacknetServers ? 2.5e5 : 1; // Dollar value of one hash-per-second (0.25m dollars per production).
    let payoffTimeSeconds = 1 / (hashDollarValue * (shouldBuyNewNode ? newNodePayoff : bestUpgradePayoff));
    if (shouldBuyNewNode)
        cost = newNodeCost;
    // Prepare info about the next uprade. Whether we end up purchasing or not, we will display this info.
    let strPurchase = (shouldBuyNewNode ? `a new node "hacknet-node-${ns.hacknet.numNodes()}"` :
        `hacknet-node-${nodeToUpgrade} ${bestUpgrade?.name} ${upgradedValue}`) + ` for ${formatMoney(cost)}`;
    let strPayoff = `production ${((shouldBuyNewNode ? newNodePayoff : bestUpgradePayoff) * cost).toPrecision(3)} payoff time: ${formatDuration(1000 * payoffTimeSeconds)}`;
    if (cost > maxSpend) {
        setStatus(ns, `The next best purchase would be ${strPurchase}, but the cost exceeds the spending limit (${formatMoney(maxSpend)})`);
        return false; // Shut-down. As long as maxSpend doesn't change, we will never purchase another upgrade
    }
    if (maxPayoffTimeSeconds && payoffTimeSeconds > maxPayoffTimeSeconds) {
        setStatus(ns, `The next best purchase would be ${strPurchase}, but the ${strPayoff} is worse than the limit (${formatDuration(1000 * maxPayoffTimeSeconds)})`);
        return false; // Shut-down. As long as maxPayoffTimeSeconds doesn't change, we will never purchase another upgrade
    }
    const reserve = (options['reserve'] != null ? options['reserve'] : Number(ns.read("reserve.txt") || 0));
    const playerMoney = ns.getPlayer().money;
    if (cost > playerMoney - reserve) {
        setStatus(ns, `The next best purchase would be ${strPurchase}, but the cost exceeds the our ` +
            `current available funds` + (reserve == 0 ? '.' : ` (after reserving ${formatMoney(reserve)}).`));
        return 0; //
    }
    let success = shouldBuyNewNode ? ns.hacknet.purchaseNode() !== -1 : bestUpgrade?.upgrade(nodeToUpgrade, 1) ?? false;
    if (success && options.toast)
        ns.toast(`Purchased ${strPurchase}`, 'success');
    setStatus(ns, success ? `Purchased ${strPurchase} with ${strPayoff}` : `Insufficient funds to purchase the next best upgrade: ${strPurchase}`);
    return success ? cost : 0;
}
<<<<<<< HEAD
function upgradeCalibratedHacknet(ns, maxSpend, horizon, options) {
    const player = ns.getPlayer(), reset = ns.getResetInfo();
    const read = (path) => { try {
        const value = JSON.parse(ns.read(path) || "null");
        return value;
    }
    catch {
        return null;
    } };
    const installValue = read("/Temp/faction-manager-install-state.txt");
    const goalValue = read(infrastructureGoalFile);
    const reserve = progressionReserve({ existing: Math.max(Number(options.reserve) || 0, Number(ns.read("reserve.txt")) || 0),
        install: isInstallState(installValue) ? installValue : null, goal: isInfrastructureGoal(goalValue) ? goalValue : null, reset, now: Date.now() });
    const hashServers = ns.hacknet.numNodes() > 0 ? ns.hacknet.hashCapacity() > 0 : options['hash-servers'];
    const mult = player.mults.hacknet_node_money * Number(options['node-money-multiplier']);
    const rate = (stats) => hacknetProduction(stats, hashServers, mult);
    const offers = [];
    for (let i = 0; i < ns.hacknet.numNodes(); i++) {
        const s = ns.hacknet.getNodeStats(i), current = rate(s);
        const variants = [
            { kind: "level", cost: ns.hacknet.getLevelUpgradeCost(i, 1), next: { ...s, level: s.level + 1 } },
            { kind: "ram", cost: ns.hacknet.getRamUpgradeCost(i, 1), next: { ...s, ram: s.ram * 2 } },
            { kind: "cores", cost: ns.hacknet.getCoreUpgradeCost(i, 1), next: { ...s, cores: s.cores + 1 } },
        ];
        for (const { kind, cost, next } of variants)
            offers.push({ kind, i, cost, production: rate(next) - current });
    }
    if (ns.hacknet.numNodes() < ns.hacknet.maxNumNodes())
        offers.push({ kind: "new", i: -1, cost: ns.hacknet.getPurchaseNodeCost(),
            production: rate({ level: 1, ram: 1, cores: 1, ramUsed: 0 }) });
    const choice = chooseHacknetInvestment({ offers, cash: player.money - reserve, cap: maxSpend, hashServers, horizonSeconds: horizon });
    if (!choice) {
        setStatus(ns, "No affordable Hacknet investment meets calibrated payback.");
        return false;
    }
    const { kind, i, cost } = choice;
    const success = kind === "new" ? ns.hacknet.purchaseNode() !== -1 :
        kind === "level" ? ns.hacknet.upgradeLevel(i, 1) : kind === "ram" ? ns.hacknet.upgradeRam(i, 1) : ns.hacknet.upgradeCore(i, 1);
    if (success) {
        writeBenchmark(ns, { event: "hacknet_roi_purchase", ...choice, hashServers, reserve, horizonSeconds: horizon }, "hacknet-upgrade-manager", reset);
        if (options.toast)
            ns.toast("Purchased Hacknet " + kind, "success");
    }
    setStatus(ns, (success ? "Purchased " : "Failed to purchase ") + kind + " for " + formatMoney(cost) +
        " (estimated cash payback " + formatDuration(choice.payoffSeconds * 1000) + ").");
    return success ? cost : 0;
=======

function upgradeCalibratedHacknet(ns,maxSpend,horizon,options){
    const player=ns.getPlayer(),reset=ns.getResetInfo();
    const read=p=>{try{return JSON.parse(ns.read(p)||"null");}catch{return null;}};
    const install=read("/Temp/faction-manager-install-state.txt"), intent=read("reset-intent.txt"), now=Date.now();
    const incomeCap=Math.min(maxSpend,Number(options['income-cap'])||0);
    if((incomeCap>0||Number(options['cash-fraction'])>0)&&((install?.lastAugReset===reset.lastAugReset&&install.installCountdown>now)||
        (intent?.nodeStart===reset.lastNodeReset&&intent?.augStart===reset.lastAugReset))){
        setStatus(ns,"Income-cap Hacknet purchase deferred: reset imminent.");return false;
    }
    const reserve=progressionReserve({existing:Math.max(Number(options.reserve)||0,Number(ns.read("reserve.txt"))||0),
        install,goal:read(infrastructureGoalFile),reset,now});
    const hashServers=ns.hacknet.numNodes()>0?ns.hacknet.hashCapacity()>0:options['hash-servers'];
    const mult=player.mults.hacknet_node_money*Number(options['node-money-multiplier']);
    const rate=s=>hacknetProduction(s,hashServers,mult);
    const offers=[];
    for(let i=0;i<ns.hacknet.numNodes();i++){
        const s=ns.hacknet.getNodeStats(i),current=rate(s);
        const variants=[["level",ns.hacknet.getLevelUpgradeCost(i,1),{...s,level:s.level+1}],
            ["ram",ns.hacknet.getRamUpgradeCost(i,1),{...s,ram:s.ram*2}],
            ["cores",ns.hacknet.getCoreUpgradeCost(i,1),{...s,cores:s.cores+1}]];
        for(const [kind,cost,next] of variants)offers.push({kind,i,cost,production:rate(next)-current});
        if(hashServers)offers.push({kind:'cache',i,cost:ns.hacknet.getCacheUpgradeCost(i,1),production:0});
    }
    if(ns.hacknet.numNodes()<ns.hacknet.maxNumNodes())offers.push({kind:"new",i:-1,cost:ns.hacknet.getPurchaseNodeCost(),
        production:rate({level:1,ram:1,cores:1,ramUsed:0})});
    const sleeveGoal=readSleeveFunding(ns);
    const cashFraction=Number(options['cash-fraction'])||0;
    const cheap=offers.flatMap(o=>{
        const decision=cashFractionPurchase({cost:o.cost,cash:player.money,fraction:cashFraction,reserve,sleeveGoal});
        if(!decision.allow||o.cost>maxSpend)return [];
        const income=o.production*(hashServers?250000:1);
        if(!hashServers&&(!(income>0)||o.cost/income>horizon))return [];
        return [{...o,income,payoffSeconds:income>0?o.cost/income:null,...decision}];
    }).sort((a,b)=>(a.payoffSeconds??Infinity)-(b.payoffSeconds??Infinity)||a.cost-b.cost)[0]??null;
    const eligibleOffers=sleeveGoal?offers.filter(o=>sleeveInvestmentDecision({goal:sleeveGoal,cash:player.money,
        cost:o.cost,extraIncome:.5*o.production*(hashServers?250000:1),delaySeconds:15}).allow):offers;
    const choice=cheap??((options['cash-only']||(cashFraction>0&&incomeCap<=0))?null:
        chooseHacknetInvestment({offers:eligibleOffers,cash:sleeveGoal?player.money:player.money-reserve,cap:maxSpend,hashServers,horizonSeconds:horizon,incomeCap}));
    if(!choice){
        const best=offers.filter(o=>Number.isFinite(o.cost)&&o.cost>0&&o.production>0).map(o=>({...o,payoffSeconds:o.cost/(o.production*(hashServers?250000:1))})).sort((a,b)=>a.payoffSeconds-b.payoffSeconds)[0];
        writeBenchmark(ns,{event:"hacknet_roi_deferred",nodes:ns.hacknet.numNodes(),production:Array.from({length:ns.hacknet.numNodes()},(_,i)=>ns.hacknet.getNodeStats(i).production).reduce((a,b)=>a+b,0),
            best:best??null,horizonSeconds:horizon,incomeCap,reserve,cash:player.money,hashServers},"hacknet-upgrade-manager",reset);
        setStatus(ns,incomeCap>0?"No productive Hacknet upgrade fits income cap and protected cash.":"No affordable Hacknet investment meets calibrated payback.");return false;}
    const {kind,i,cost}=choice;
    if(cheap&&!cashFractionPurchase({cost,cash:ns.getPlayer().money,fraction:cashFraction,reserve,sleeveGoal:readSleeveFunding(ns)}).allow)return false;
    const success=kind==="new"?ns.hacknet.purchaseNode()!==-1:
        kind==="level"?ns.hacknet.upgradeLevel(i,1):kind==="ram"?ns.hacknet.upgradeRam(i,1):kind==="cache"?ns.hacknet.upgradeCache(i,1):ns.hacknet.upgradeCore(i,1);
    if(success){
        writeBenchmark(ns,{event:"hacknet_roi_purchase",...choice,hashServers,reserve,horizonSeconds:horizon,incomeCap},"hacknet-upgrade-manager",reset);
        if(options.toast)ns.toast("Purchased Hacknet "+kind,"success");
    }
    setStatus(ns,(success?"Purchased ":"Failed to purchase ")+kind+" for "+formatMoney(cost)+
        (cheap?" (below live cash threshold).":" (estimated cash payback "+formatDuration(choice.payoffSeconds*1000)+")."));
    return success?cost:0;
>>>>>>> origin/main
}

/** BN3: cash only, strict incremental one-hour payback, bounded cheap batch. */
export function chooseCheapBn3Hacknet(offers,budget,hashServers=false){
    return offers.filter(o=>Number.isFinite(o.cost)&&o.cost>0&&o.cost<=budget&&
        Number.isFinite(o.production)&&o.production>0)
        .map(o=>({...o,income:o.production*(hashServers?250000:1)}))
        .map(o=>({...o,payoffSeconds:o.cost/o.income}))
        .filter(o=>o.payoffSeconds<=3600)
        .sort((a,b)=>a.payoffSeconds-b.payoffSeconds||a.cost-b.cost)[0]??null;
}
async function runCheapBn3Hacknet(ns,options){
    let remainingSpend=Math.max(0,Number(options["max-spend"])||0);
    do{
        const reset=ns.getResetInfo(),p=ns.getPlayer(),now=Date.now();
        const read=f=>{try{return JSON.parse(ns.read(f)||"null");}catch{return null;}};
        const install=read("/Temp/faction-manager-install-state.txt"),intent=read("reset-intent.txt");
        if((install?.lastAugReset===reset.lastAugReset&&install.installCountdown>now)||
            (intent?.nodeStart===reset.lastNodeReset&&intent?.augStart===reset.lastAugReset))return;
        const reserve=progressionReserve({existing:Math.max(0,Number(options.reserve)||0,Number(ns.read("reserve.txt"))||0),
            install,goal:read(infrastructureGoalFile),reset,now});
        // One small batch per invocation; never buy merely because income was earned.
        const cap=Math.min(remainingSpend,Math.max(0,p.money-reserve)*.005);
        const hashServers=ns.hacknet.numNodes()>0?ns.hacknet.hashCapacity()>0:options["hash-servers"];
        const mult=p.mults.hacknet_node_money*Number(options["node-money-multiplier"]);
        const rate=x=>hacknetProduction(x,hashServers,mult);
        let spent=0,addedIncome=0,purchases=0,lastPayoff=null;
        for(let n=0;n<32&&spent<cap;n++){
            const offers=[];
            for(let i=0;i<ns.hacknet.numNodes();i++){
                const st=ns.hacknet.getNodeStats(i),current=rate(st);
                for(const [kind,cost,next] of [
                    ["level",ns.hacknet.getLevelUpgradeCost(i,1),{...st,level:st.level+1}],
                    ["ram",ns.hacknet.getRamUpgradeCost(i,1),{...st,ram:st.ram*2}],
                    ["cores",ns.hacknet.getCoreUpgradeCost(i,1),{...st,cores:st.cores+1}]])
                    offers.push({kind,i,cost,production:rate(next)-current});
            }
            if(ns.hacknet.numNodes()<ns.hacknet.maxNumNodes())offers.push({kind:"new",i:-1,
                cost:ns.hacknet.getPurchaseNodeCost(),production:rate({level:1,ram:1,cores:1,ramUsed:0})});
            const best=chooseCheapBn3Hacknet(offers,Math.min(cap-spent,Math.max(0,ns.getPlayer().money-reserve)),hashServers);
            if(!best)break;
            const {kind,i,cost}=best;
            const ok=kind==="new"?ns.hacknet.purchaseNode()!==-1:kind==="level"?ns.hacknet.upgradeLevel(i,1):
                kind==="ram"?ns.hacknet.upgradeRam(i,1):ns.hacknet.upgradeCore(i,1);
            if(!ok)break;
            spent+=cost;addedIncome+=best.income;purchases++;lastPayoff=best.payoffSeconds;
        }
        writeBenchmark(ns,{event:"hacknet_bn3_batch",purchases,spent,addedIncome,lastPayoff,horizonSeconds:3600,
            budget:cap,reserve,nodes:ns.hacknet.numNodes(),hashServers},"hacknet-upgrade-manager",reset);
        if(purchases)setStatus(ns,"BN3 Hacknet: "+purchases+" cheap upgrades, "+formatMoney(spent)+", all <= 1h payback.");
        remainingSpend=Math.max(0,remainingSpend-spent);
        if(options.continuous&&remainingSpend>0)await ns.sleep(Math.max(60000,Number(options.interval)||0));
    }while(options.continuous&&remainingSpend>0);
}

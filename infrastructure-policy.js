export const infrastructureSnapshotFile = "/Temp/infrastructure-roi.txt";
export const infrastructurePurchaseFile = "/Temp/infrastructure-last-purchase.txt";
export const infrastructureGoalFile = "/Temp/infrastructure-progression-goal.txt";
export const cloudSpendingRevision = "2026-12-01-cloud-spending.1";
const cloudSpendingFile = "cloud-spending.txt";
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isNullableNumber(value) {
    return value === null || typeof value === "number";
}
function isCloudSpendingLedger(value) {
    if (!isRecord(value) || typeof value["nodeStart"] !== "number" || typeof value["augStart"] !== "number" ||
        typeof value["spent"] !== "number" || !isRecord(value["byId"]))
        return false;
    return Object.values(value["byId"]).every(cost => typeof cost === "number");
}
function isCloudInventory(value) {
    return Array.isArray(value) && value.every(item => isRecord(item));
}
function readCloudSpendingLedger(ns, file) {
    const value = readJson(ns, file);
    return isCloudSpendingLedger(value) ? value : null;
}
function isFiniteNumber(value) {
    return Number.isFinite(value);
}
function isHomeCoreQuote(value) {
    return Array.isArray(value) && value.length === 2 && typeof value[0] === "number" && typeof value[1] === "number";
}
function isInfrastructureSnapshot(value) {
    return isRecord(value) && typeof value["ts"] === "number" && isNullableNumber(value["nodeStart"]) &&
        isNullableNumber(value["augStart"]) && (value["mode"] === undefined || typeof value["mode"] === "string") &&
        (value["networkRam"] === undefined || typeof value["networkRam"] === "number") &&
        (value["homeRam"] === undefined || typeof value["homeRam"] === "number") &&
        (value["productiveUtilization"] === undefined || typeof value["productiveUtilization"] === "number") &&
        (value["pressure"] === undefined || typeof value["pressure"] === "boolean") &&
        (value["priorPressure"] === undefined || typeof value["priorPressure"] === "boolean");
}
function readSnapshot(ns, file) {
    const value = readJson(ns, file);
    return isInfrastructureSnapshot(value) ? value : null;
}
function isInfrastructurePurchase(value) {
    return isRecord(value) && typeof value["ts"] === "number" &&
        (value["nodeStart"] === undefined || isNullableNumber(value["nodeStart"])) &&
        (value["augStart"] === undefined || isNullableNumber(value["augStart"])) &&
        (value["baselineIncome"] === undefined || isNullableNumber(value["baselineIncome"])) &&
        (value["estimatedExtraIncome"] === undefined || isNullableNumber(value["estimatedExtraIncome"])) &&
        (value["networkRam"] === undefined || isNullableNumber(value["networkRam"]));
}
function readInfrastructurePurchase(ns, file) {
    const value = readJson(ns, file);
    return isInfrastructurePurchase(value) ? value : null;
}
function isInstallState(value) {
    return isRecord(value) && (value["lastAugReset"] === undefined || isNullableNumber(value["lastAugReset"])) &&
        (value["reservedPurchase"] === undefined || typeof value["reservedPurchase"] === "number") &&
        (value["installCountdown"] === undefined || typeof value["installCountdown"] === "number");
}
function readInstallState(ns, file) {
    const value = readJson(ns, file);
    return isInstallState(value) ? value : null;
}
function isInfrastructureGoal(value) {
    return isRecord(value) && typeof value["ts"] === "number" && isNullableNumber(value["nodeStart"]) &&
        isNullableNumber(value["augStart"]) && typeof value["cashRequired"] === "number";
}
function readInfrastructureGoal(ns, file) {
    const value = readJson(ns, file);
    return isInfrastructureGoal(value) ? value : null;
}
function isHomeCorePurchase(value) {
    return isRecord(value) && typeof value["ts"] === "number" && isNullableNumber(value["nodeStart"]) &&
        isNullableNumber(value["augStart"]) && typeof value["cores"] === "number" && typeof value["cost"] === "number";
}
function isInfrastructurePurchaseLease(value) {
    return isRecord(value) && typeof value["pid"] === "number" && isNullableNumber(value["nodeStart"]) &&
        isNullableNumber(value["augStart"]) && typeof value["until"] === "number";
}
function isResetIntent(value) {
    return isRecord(value) && isNullableNumber(value["nodeStart"]) && isNullableNumber(value["augStart"]);
}
function readResetIntent(ns, file) {
    const value = readJson(ns, file);
    return isResetIntent(value) ? value : null;
}
function readHomeCorePurchase(ns, file) {
    const value = readJson(ns, file);
    return isHomeCorePurchase(value) ? value : null;
}
function readInfrastructureLease(ns, file) {
    const value = readJson(ns, file);
    return isInfrastructurePurchaseLease(value) ? value : null;
}
export const cloudInventoryQuery = `ns.cloud.getServerNames().map(host => {
    const { ip, maxRam } = ns.getServer(host);
    return {id: ip, cost: ns.cloud.getServerCost(maxRam)};
})`;
function isCurrentCloudLedger(ledger, reset) {
    return ledger?.nodeStart === reset.lastNodeReset && ledger?.augStart === reset.lastAugReset;
}
export function observeCloudSpending(prior, reset, inventory) {
    const byId = prior !== null && isCurrentCloudLedger(prior, reset) ? { ...prior.byId } : {};
    for (const { id, cost } of inventory) {
        if (typeof id !== "string" || !id || !isFiniteNumber(cost) || cost < 0)
            continue;
        // In v3.0.1 an upgrade costs the difference between the two purchase quotes.
        // An IP survives a rename. Keep previously observed spend after deletion.
        byId[id] = Math.max(byId[id] || 0, cost);
    }
    const spent = Object.values(byId).reduce((sum, cost) => sum + cost, 0);
    return { nodeStart: reset.lastNodeReset, augStart: reset.lastAugReset, byId, spent };
}
export async function refreshCloudSpending(ns, getData) {
    const cycle = ns.getResetInfo();
    const script = ns.getScriptName().split("/").pop();
    const inventory = await getData(ns, cloudInventoryQuery, `/Temp/cloud-inventory-${script}.txt`, [], false, 1);
    const reset = ns.getResetInfo();
    if (cycle.lastNodeReset !== reset.lastNodeReset || cycle.lastAugReset !== reset.lastAugReset || !isCloudInventory(inventory))
        return;
    const prior = readCloudSpendingLedger(ns, cloudSpendingFile);
    const ledger = observeCloudSpending(prior, reset, inventory);
    if (prior === null || !isCurrentCloudLedger(prior, reset) || ledger.spent !== prior.spent)
        await ns.write(cloudSpendingFile, JSON.stringify(ledger), "w");
}
export function getTrackedCloudSpend(ns) {
    const ledger = readCloudSpendingLedger(ns, cloudSpendingFile);
    return ledger !== null && isCurrentCloudLedger(ledger, ns.getResetInfo()) && Number.isFinite(ledger.spent) ? ledger.spent : null;
}
export function remainingCloudBudget(income, spent, hackingFraction, bitNode) {
    if (!income || spent === null || !Number.isFinite(spent))
        return 0;
    const hackingAllowance = hackingFraction * Math.max(0, income.hacking || 0);
    // Exclude the combined server debits from total income before subtracting cloud spend.
    const totalAllowance = 0.001 * ((income.total || 0) - (income.servers || 0));
    const seed = [3, 8, 10].includes(bitNode) ? 0 : 0.05 * Math.max(0, income.casino || 0) +
        0.15 * Math.max(0, income.darknet || 0) + 0.10 * Math.max(0, income.infiltration || 0);
    return Math.max(0, Math.max(hackingAllowance + seed, totalAllowance) - spent);
}
export function classifyInfrastructureWorker(p) {
    const name = String(p.filename ?? "").replace(/^\//, "");
    if (!/(^|\/)Remote\/(weak|grow|hack|manualhack)-target\.js$/.test(name))
        return null;
    const tag = String(p.args?.[3] ?? "");
    if (["FarmXP", "weakenForXp", "growForXp"].includes(tag))
        return "xp";
    if (tag === "prep" || tag.startsWith("Batch "))
        return "money";
    return null;
}
export function measureInfrastructureUsage(hosts, costs) {
    let networkRam = 0, productiveRam = 0, xpRam = 0, actualUsedRam = 0, homeProductiveRam = 0, homeCapacity = 0, homeWeakenRam = 0, homeGrowRam = 0;
    for (const h of hosts) {
        const capacity = Math.max(0, h.capacity), used = Math.max(0, h.used);
        let productive = 0, xp = 0;
        for (const p of h.processes) {
            const kind = classifyInfrastructureWorker(p);
            const name = String(p.filename).split("/").pop();
            const cost = costs[String(name)];
            if (!kind || !isFiniteNumber(cost) || cost <= 0 || !isFiniteNumber(p.threads) || p.threads <= 0)
                continue;
            if (kind === "money") {
                productive += cost * p.threads;
                if (h.name === "home" && name === "weak-target.js")
                    homeWeakenRam += cost * p.threads;
                if (h.name === "home" && name === "grow-target.js")
                    homeGrowRam += cost * p.threads;
            }
            else
                xp += cost * p.threads;
        }
        productive = Math.min(capacity, used, productive);
        xp = Math.min(Math.max(0, used - productive), xp);
        networkRam += capacity;
        productiveRam += productive;
        xpRam += xp;
        actualUsedRam += used;
        if (h.name === "home") {
            homeProductiveRam = productive;
            homeCapacity = capacity;
        }
    }
    return { networkRam, productiveRam, xpRam, actualUsedRam, homeProductiveRam, homeCapacity,
        homeWeakenRam: Math.min(homeWeakenRam, homeProductiveRam), homeGrowRam: Math.min(homeGrowRam, homeProductiveRam),
        productiveUtilization: networkRam > 0 ? productiveRam / networkRam : 0 };
}
export function evaluateInfrastructure({ kind, snapshot: s, reset, now, lastPurchase, cost, addedRam, cash, reserve, homeRam, networkRam }) {
    const result = { allow: false, reason: null, estimatedExtraIncome: null, paybackMs: null,
        horizonMs: kind === "home" ? 3600000 : 1200000, productiveUtilization: s?.productiveUtilization ?? null,
        incomeRate: s?.conservativeIncomeRate ?? null, returnDiscount: 0.5 };
    const deny = (reason) => ({ ...result, reason });
    if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(addedRam) || addedRam <= 0)
        return deny("invalid-upgrade");
    const surplus = Number.isFinite(cash) ? cash - Math.max(0, reserve || 0) : 0;
    if (surplus < cost)
        return deny("reserved-cash");
    // Preserve the explicitly configured 8 TB permanent bootstrap, not an unlimited exemption.
    if (kind === "home" && homeRam < 8192)
        return { ...result, allow: true, reason: "home-bootstrap" };
    if (!s || s.nodeStart !== reset.lastNodeReset || s.augStart !== reset.lastAugReset ||
        !isFiniteNumber(s.ts) || now - s.ts > 150000 || now < s.ts)
        return deny("missing-or-stale-scheduler");
    if (lastPurchase?.augStart === reset.lastAugReset && now >= lastPurchase.ts && now - lastPurchase.ts < 120000)
        return deny("observing-previous-upgrade");
    const xpOnly = s.mode === "xp";
    if (xpOnly && reset.currentNode !== 10)
        return deny("xp-only-no-money-roi");
    if (s.homeRam !== homeRam || (isFiniteNumber(networkRam) && isFiniteNumber(s.physicalRam) && Math.abs(networkRam - s.physicalRam) > 0.01 * s.physicalRam))
        return deny("capacity-changed");
    if (!(isFiniteNumber(s.networkRam) && s.networkRam > 0 && isFiniteNumber(s.productiveUtilization)))
        return deny("missing-productive-usage");
    if (xpOnly) {
        if (!s.xpPressure || !s.priorXpPressure || !(isFiniteNumber(s.xpRate) && s.xpRate > 0))
            return deny("no-sustained-xp-pressure");
        if (cost > surplus * (kind === "home" ? 0.05 : 0.02))
            return deny("xp-cash-fraction-limit");
        if (addedRam / s.networkRam < 0.05)
            return deny("xp-capacity-gain-too-small");
        return { ...result, allow: true, reason: "bounded-xp-capacity-investment", estimatedExtraXpPerSecond: 0.5 * s.xpRate * Math.min(0.25, addedRam / s.networkRam) };
    }
    if (s.productiveUtilization < 0.85 || !s.pressure || !s.priorPressure)
        return deny("no-sustained-productive-pressure");
    if (!(isFiniteNumber(s.conservativeIncomeRate) && s.conservativeIncomeRate > 0))
        return deny("no-stable-hacking-income");
    // Discount further if the previous expansion has shown weak observed uplift. Never treat uplift as causal proof.
    if (lastPurchase?.augStart === reset.lastAugReset && lastPurchase.nodeStart === reset.lastNodeReset &&
        isFiniteNumber(lastPurchase.baselineIncome) && lastPurchase.baselineIncome > 0 &&
        isFiniteNumber(lastPurchase.estimatedExtraIncome) && lastPurchase.estimatedExtraIncome > 0 &&
        now - lastPurchase.ts >= 180000 && now - lastPurchase.ts <= 600000 && s.ts - lastPurchase.ts >= 120000 &&
        isFiniteNumber(lastPurchase.networkRam) && s.networkRam > lastPurchase.networkRam) {
        result.observedUplift = s.conservativeIncomeRate - lastPurchase.baselineIncome;
        result.returnDiscount = 0.5 * Math.max(0.25, Math.min(1, result.observedUplift / lastPurchase.estimatedExtraIncome));
    }
    const estimatedExtraIncome = result.returnDiscount * s.conservativeIncomeRate * Math.min(addedRam / s.networkRam, 0.25);
    result.estimatedExtraIncome = estimatedExtraIncome;
    result.paybackMs = 1000 * cost / estimatedExtraIncome;
    if (cost > (kind === "home" ? 0.15 : 0.10) * surplus)
        return deny("cash-fraction-limit");
    if (result.paybackMs > result.horizonMs)
        return deny("payback-too-long");
    return { ...result, allow: true, reason: "estimated-payback-acceptable" };
}
export function observeInfrastructure(previous, s) {
    const comparable = previous?.augStart === s.augStart && previous?.nodeStart === s.nodeStart &&
        previous?.mode === s.mode && previous?.pid === s.pid && previous?.homeRam === s.homeRam &&
        previous?.networkRam === s.networkRam && previous?.homeCores === s.homeCores && s.ts - previous.ts >= 45000 && s.ts - previous.ts <= 150000;
    const incomeRate = comparable && previous && isFiniteNumber(s.hackingIncome) && isFiniteNumber(previous.hackingIncome) &&
        s.hackingIncome >= previous.hackingIncome ? (s.hackingIncome - previous.hackingIncome) * 1000 / (s.ts - previous.ts) : null;
    const conservativeIncomeRate = isFiniteNumber(incomeRate) && comparable && previous && isFiniteNumber(previous.incomeRate) ?
        Math.min(incomeRate, previous.incomeRate) : null;
    const xpRate = comparable && previous && isFiniteNumber(s.hackingXp) && isFiniteNumber(previous.hackingXp) && s.hackingXp >= previous.hackingXp ?
        (s.hackingXp - previous.hackingXp) * 1000 / (s.ts - previous.ts) : null;
    return { ...s, priorPressure: !!(comparable && previous.pressure), priorXpPressure: !!(comparable && previous.xpPressure), xpRate, incomeRate, conservativeIncomeRate };
}
function readJson(ns, file) { try {
    const value = JSON.parse(ns.read(file) || "null");
    return value;
}
catch {
    return null;
} }
export function progressionReserve({ existing, install, goal, reset, now }) {
    const batch = install?.lastAugReset === reset.lastAugReset ? Number(install.reservedPurchase) || 0 : 0;
    const victory = goal?.augStart === reset.lastAugReset && goal?.nodeStart === reset.lastNodeReset &&
        Number.isFinite(goal.ts) && now >= goal.ts && now - goal.ts <= 180000 ? Number(goal.cashRequired) || 0 : 0;
    // A cash-only conservative reserve; do not write global reserve.txt (the purchaser must be able to use it).
    return Math.max(0, Number(existing) || 0, batch, victory);
}
export function checkInfrastructure(ns, inputs) {
    const reset = ns.getResetInfo();
    const now = Date.now();
    const reserve = progressionReserve({ existing: inputs.reserve,
        install: readInstallState(ns, "/Temp/faction-manager-install-state.txt"),
        goal: readInfrastructureGoal(ns, infrastructureGoalFile), reset, now });
    const install = readInstallState(ns, "/Temp/faction-manager-install-state.txt");
    const intent = readResetIntent(ns, "reset-intent.txt");
    if (inputs.kind === "cloud" && ((install?.lastAugReset === reset.lastAugReset && isFiniteNumber(install.installCountdown) && install.installCountdown > now) ||
        (intent?.nodeStart === reset.lastNodeReset && intent?.augStart === reset.lastAugReset)))
        return { allow: false, reason: "reset-imminent", progressionReserve: reserve };
    return { ...evaluateInfrastructure({ ...inputs, reserve, reset, now,
            snapshot: readSnapshot(ns, infrastructureSnapshotFile), lastPurchase: readInfrastructurePurchase(ns, infrastructurePurchaseFile) }),
        progressionReserve: reserve };
}
export async function markInfrastructurePurchase(ns, kind, cost, roi = null) {
    const reset = ns.getResetInfo(), s = readSnapshot(ns, infrastructureSnapshotFile);
    await ns.write(infrastructurePurchaseFile, JSON.stringify({ ts: Date.now(), nodeStart: reset.lastNodeReset, augStart: reset.lastAugReset, kind, cost,
        baselineIncome: roi?.incomeRate ?? null, estimatedExtraIncome: roi?.estimatedExtraIncome ?? null, networkRam: s?.networkRam ?? null }), "w");
}
const infrastructureLeaseFile = "/Temp/infrastructure-purchase-lease.txt";
export async function claimInfrastructurePurchase(ns) {
    const reset = ns.getResetInfo(), now = Date.now(), prior = readInfrastructureLease(ns, infrastructureLeaseFile);
    if (prior?.augStart === reset.lastAugReset && prior.nodeStart === reset.lastNodeReset && prior.until > now)
        return false;
    const lease = { pid: ns.pid, nodeStart: reset.lastNodeReset, augStart: reset.lastAugReset, until: now + 120000 };
    await ns.write(infrastructureLeaseFile, JSON.stringify(lease), "w");
    return readInfrastructureLease(ns, infrastructureLeaseFile)?.pid === ns.pid;
}
export function releaseInfrastructurePurchase(ns) {
    if (readInfrastructureLease(ns, infrastructureLeaseFile)?.pid === ns.pid)
        ns.rm(infrastructureLeaseFile);
}
// Bitburner 3.0.1 production formulas. Cash valuation excludes speculative hash uses.
export function hacknetProduction({ level, ram, cores, ramUsed = 0 }, hashServers, multiplier) {
    if (![level, ram, cores, ramUsed, multiplier].every(Number.isFinite) || level < 1 || ram < 1 || cores < 1 || multiplier <= 0)
        return 0;
    return hashServers ?
        .001 * level * 1.07 ** Math.log2(ram) * (1 + (cores - 1) / 5) * Math.max(0, 1 - ramUsed / ram) * multiplier :
        1.5 * level * 1.035 ** (ram - 1) * (cores + 5) / 6 * multiplier;
}
export function chooseHacknetInvestment({ offers, cash, cap, hashServers, horizonSeconds }) {
    if (!Number.isFinite(cash) || cash <= 0 || !(cap > 0) || !(horizonSeconds > 0))
        return null;
    return offers.flatMap(o => {
        if (!Number.isFinite(o.cost) || o.cost <= 0 || o.cost > Math.min(cash, cap) || !Number.isFinite(o.production) || o.production <= 0)
            return [];
        const income = o.production * (hashServers ? 250000 : 1), payoffSeconds = o.cost / income;
        return payoffSeconds <= horizonSeconds ? [{ ...o, income, payoffSeconds }] : [];
    }).sort((a, b) => a.payoffSeconds - b.payoffSeconds || a.cost - b.cost)[0] ?? null;
}
// At a committed reset, protect the selected concrete batch first. Evaluate a single
// permanent RAM doubling against the cash held BEFORE the batch, not its NF leftovers.
export function evaluateResetHomeRam({ cash, protectedCost = 0, cost, homeRam, reset, snapshot, lastPurchase, now }) {
    if (![cash, protectedCost, cost, homeRam].every(Number.isFinite) || protectedCost < 0 || cost <= 0 || homeRam <= 0 || homeRam >= 2 ** 30)
        return { allow: false, reason: "invalid-reset-ram-quote" };
    if (cash - protectedCost < cost)
        return { allow: false, reason: "protected-batch" };
    if (lastPurchase?.nodeStart === reset.lastNodeReset && lastPurchase?.augStart === reset.lastAugReset &&
        now >= lastPurchase.ts && now - lastPurchase.ts < 120000)
        return { allow: false, reason: "recent-expansion" };
    return evaluateInfrastructure({ kind: "home", snapshot, reset, now, lastPurchase, cost, addedRam: homeRam, cash, reserve: protectedCost, homeRam });
}
export function checkResetHomeRam(ns, inputs) {
    return evaluateResetHomeRam({ ...inputs, reset: ns.getResetInfo(), now: Date.now(),
        snapshot: readSnapshot(ns, infrastructureSnapshotFile), lastPurchase: readInfrastructurePurchase(ns, infrastructurePurchaseFile) });
}
export function homeWeakThreads(threads, cores) {
    if (!Number.isSafeInteger(threads) || threads < 1 || !Number.isFinite(cores) || cores < 1)
        return threads;
    return Math.max(1, Math.ceil(threads / (1 + (cores - 1) / 16)));
}
const corePurchaseFile = "/Temp/home-core-last-purchase.txt";
export function evaluateHomeCore({ cash, reserve = 0, protectedCost = 0, cost, cores, snapshot: s, reset, now, lastCore }) {
    const out = { allow: false, reason: null, cores, cost, homeWeakenRam: s?.homeWeakenRam ?? null, homeGrowRam: s?.homeGrowRam ?? null,
        estimatedRamSaved: null, estimatedExtraIncome: null, paybackMs: null };
    const deny = (reason) => ({ ...out, reason });
    if (![cash, reserve, protectedCost, cost, cores].every(Number.isFinite) || cost <= 0 || cores < 1 || cores >= 8)
        return deny("invalid-or-max-core");
    const surplus = cash - Math.max(0, reserve, protectedCost);
    if (surplus < cost)
        return deny("protected-cash");
    if (lastCore?.nodeStart === reset.lastNodeReset && lastCore?.augStart === reset.lastAugReset && now - lastCore.ts < 120000)
        return deny("recent-core-upgrade");
    if (!s || s.nodeStart !== reset.lastNodeReset || s.augStart !== reset.lastAugReset || !Number.isFinite(s.ts) || now < s.ts || now - s.ts > 150000 || s.homeCores !== cores)
        return deny("stale-or-mismatched-sample");
    if (s.mode === "xp" || !(isFiniteNumber(s.homeWeakenRam) && s.homeWeakenRam > 0) || !(isFiniteNumber(s.networkRam) && s.networkRam > 0))
        return deny("no-measured-home-weaken-work");
    const income = s.conservativeIncomeRate;
    if (!(isFiniteNumber(income) && income > 0))
        return deny("no-stable-hacking-income");
    // Only credit weaken capacity we actually reduce, not speculative grow speedup.
    const estimatedRamSaved = s.homeWeakenRam / (cores + 16);
    out.estimatedRamSaved = estimatedRamSaved;
    const estimatedExtraIncome = .5 * income * estimatedRamSaved / s.networkRam;
    out.estimatedExtraIncome = estimatedExtraIncome;
    const paybackMs = 1000 * cost / estimatedExtraIncome;
    out.paybackMs = paybackMs;
    if (cost > .30 * surplus)
        return deny("cash-fraction-limit");
    if (paybackMs > 3600000)
        return deny("payback-too-long");
    return { ...out, allow: true, reason: "estimated-core-payback-acceptable" };
}
export async function tryUpgradeHomeCore(ns, query, { reserve = 0, protectedCost = 0, resetMode = false, record = (_event, _fields) => { } } = {}) {
    let locked = false;
    try {
        const reset = ns.getResetInfo(), now = Date.now(), s = readSnapshot(ns, infrastructureSnapshotFile), lastCore = readHomeCorePurchase(ns, corePurchaseFile);
        const current = await query(ns, '[ns.getServer("home").cpuCores,ns.singularity.getUpgradeHomeCoresCost()]', '/Temp/home-core-upgrade-quote-v1.txt');
        if (!isHomeCoreQuote(current))
            return false;
        const [cores, cost] = current;
        const evaluate = () => evaluateHomeCore({ cash: ns.getServerMoneyAvailable("home"), reserve: resetMode ? reserve : progressionReserve({
                existing: Math.max(reserve, Number(ns.read("reserve.txt")) || 0), install: readInstallState(ns, "/Temp/faction-manager-install-state.txt"),
                goal: readInfrastructureGoal(ns, infrastructureGoalFile), reset, now: Date.now()
            }), protectedCost, cost, cores, snapshot: s, reset, now: Date.now(), lastCore });
        let decision = evaluate();
        record("home_core_evaluation", decision);
        if (!decision.allow)
            return false;
        locked = await claimInfrastructurePurchase(ns);
        if (!locked)
            return false;
        decision = evaluate();
        if (!decision.allow)
            return false;
        // Recheck live count and quote before buying; no extra cost beyond the approved amount.
        const protectedCash = resetMode ? Math.max(reserve, protectedCost) : Math.max(protectedCost, progressionReserve({
            existing: Math.max(reserve, Number(ns.read("reserve.txt")) || 0), install: readInstallState(ns, "/Temp/faction-manager-install-state.txt"),
            goal: readInfrastructureGoal(ns, infrastructureGoalFile), reset, now: Date.now()
        }));
        const success = await query(ns, 'ns.getServer("home").cpuCores===ns.args[0] && ns.singularity.getUpgradeHomeCoresCost()<=ns.args[1] && ns.getServerMoneyAvailable("home")-ns.args[2]>=ns.args[1] && ns.singularity.upgradeHomeCores()', '/Temp/home-core-upgrade-purchase-v1.txt', [cores, cost, protectedCash]);
        if (!success) {
            record("home_core_evaluation", { ...decision, allow: false, reason: "purchase-failed" });
            return false;
        }
        await ns.write(corePurchaseFile, JSON.stringify({ ts: Date.now(), nodeStart: reset.lastNodeReset, augStart: reset.lastAugReset, cores: cores + 1, cost }), "w");
        record("home_core_upgrade", { ...decision, previousCores: cores, cores: cores + 1 });
        return true;
    }
    catch (e) {
        record("home_core_evaluation", { reason: "error", error: String(e) });
        return false;
    }
    finally {
        if (locked)
            releaseInfrastructurePurchase(ns);
    }
}

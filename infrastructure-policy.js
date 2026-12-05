<<<<<<< HEAD
=======
// Infrastructure ROI v3. Use measured money-lane pressure and explicit progression goals.
>>>>>>> origin/main
export const infrastructureSnapshotFile = "/Temp/infrastructure-roi.txt";
export const infrastructurePurchaseFile = "/Temp/infrastructure-last-purchase.txt";
export const infrastructureGoalFile = "/Temp/infrastructure-progression-goal.txt";
export const cloudSpendingRevision = "2026-12-02-cycle-budget.2";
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
<<<<<<< HEAD
=======

// Gross positive net income categories from the current augmentation cycle.
 // Exclude the aggregate total and negative spending categories.
export function currentIncome(income) {
    return Object.entries(income||{}).reduce((sum,[k,v])=>k!=="total"&&Number.isFinite(v)&&v>0?sum+v:sum,0);
}
export function incomePurchaseCap(income, fraction) {
    return Number.isFinite(fraction)&&fraction>0?currentIncome(income)*fraction:0;
}
// Strict per-purchase fraction of live liquid cash, independent of earned income.
export function remainingIncomeBudget(allowance, spent) {
    return Number.isFinite(allowance)&&Number.isFinite(spent)?Math.max(0,allowance-Math.max(0,spent)):0;
}
export function cashFractionPurchase({cost,cash,fraction=0,reserve=0,sleeveGoal=null}){
    const cap=Number.isFinite(cash)&&Number.isFinite(fraction)&&fraction>0&&fraction<=1?cash*fraction:0;
    const out={allow:false,reason:"cash-fraction-limit",cashCap:cap,cost};
    if(!Number.isFinite(cost)||cost<=0||!(cost<cap))return out;
    // An already fundable sleeve is a real purchase, not speculative savings.
    if(sleeveGoal&&Math.max(cash,Number(sleeveGoal.cash)||0)+Math.max(0,Number(sleeveGoal.stocks)||0)>=sleeveGoal.target)
        return {...out,reason:"sleeve-purchase-fundable"};
    // Outside the sleeve funding phase retain actual progression reserves.
    if(!sleeveGoal&&cost>cash-Math.max(0,reserve||0))return {...out,reason:"reserved-cash"};
    return {...out,allow:true,reason:"cash-fraction-purchase",progressionReserve:sleeveGoal?0:Math.max(0,reserve||0)};
}
export function incomePurchaseAllowed(cost, cap, cash, reserve=0) {
    return [cost,cap,cash,reserve].every(Number.isFinite)&&cost>0&&cost<cap&&cost<=cash-Math.max(0,reserve);
}
>>>>>>> origin/main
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
<<<<<<< HEAD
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
=======
// Legacy samples can still be evaluated, but an explicitly idle hybrid lane
// must not be mistaken for unmet demand merely because XP fills the machine.
export function moneyLaneSaturated(s){
    if(!s||!(s.networkRam>0))return false;
    if(typeof s.moneyLanePressure==="boolean"){
        return s.moneyLanePressure&&s.priorMoneyLanePressure&&
            s.moneyTarget>0&&s.productiveRam>=.8*s.moneyTarget&&s.actualUsedRam>=.8*s.networkRam;
    }
    return s.productiveUtilization>=.85&&s.pressure&&s.priorPressure;
}
function marginalMoneyCapacity(s,addedRam){
    const lane=Number(s.moneyTarget)||s.networkRam;
    return addedRam*Math.min(1,lane/s.networkRam)/Math.max(1,Number(s.productiveRam)||s.networkRam);
}
export function evaluateInfrastructure({kind, snapshot:s, reset, now, lastPurchase, cost, addedRam, cash, reserve, homeRam, networkRam, homeRamTarget=0}) {
    const result={allow:false,reason:null,estimatedExtraIncome:null,paybackMs:null,
        horizonMs:kind==="home"?3600000:1200000,productiveUtilization:s?.productiveUtilization??null,
        incomeRate:s?.conservativeIncomeRate??null,returnDiscount:0.5};
    const deny=reason=>({...result,reason});
    if(!Number.isFinite(cost)||cost<=0||!Number.isFinite(addedRam)||addedRam<=0)return deny("invalid-upgrade");
    const surplus=Number.isFinite(cash)?cash-Math.max(0,reserve||0):0;
    if(surplus<cost)return deny("reserved-cash");
    // Only waive ROI for a measured orchestration capacity shortfall.
    if(kind==="home"&&homeRam<homeRamTarget)return {...result,allow:true,reason:"home-bootstrap"};
    if(!s||s.nodeStart!==reset.lastNodeReset||s.augStart!==reset.lastAugReset||
        !Number.isFinite(s.ts)||now-s.ts>150000||now<s.ts)return deny("missing-or-stale-scheduler");
    if(lastPurchase?.nodeStart===reset.lastNodeReset&&lastPurchase?.augStart===reset.lastAugReset&&now>=lastPurchase.ts&&
        (now-lastPurchase.ts<120000||lastPurchase.ts>=s.ts))
        return deny("observing-previous-upgrade");
    const xpOnly=s.mode==="xp";
    // XP-only capacity is useful in any node when the measured lane is saturated.
    // It is a bounded progression investment, not a claim of cash payback.
    if(s.homeRam!==homeRam||(Number.isFinite(networkRam)&&Number.isFinite(s.physicalRam)&&Math.abs(networkRam-s.physicalRam)>0.01*s.physicalRam))
>>>>>>> origin/main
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
<<<<<<< HEAD
    if (s.productiveUtilization < 0.85 || !s.pressure || !s.priorPressure)
        return deny("no-sustained-productive-pressure");
    if (!(isFiniteNumber(s.conservativeIncomeRate) && s.conservativeIncomeRate > 0))
        return deny("no-stable-hacking-income");
=======
    if(!moneyLaneSaturated(s))return deny("no-sustained-productive-pressure");
    if(!(Number.isFinite(s.conservativeIncomeRate)&&s.conservativeIncomeRate>0))return deny("no-stable-hacking-income");
>>>>>>> origin/main
    // Discount further if the previous expansion has shown weak observed uplift. Never treat uplift as causal proof.
    if (lastPurchase?.augStart === reset.lastAugReset && lastPurchase.nodeStart === reset.lastNodeReset &&
        isFiniteNumber(lastPurchase.baselineIncome) && lastPurchase.baselineIncome > 0 &&
        isFiniteNumber(lastPurchase.estimatedExtraIncome) && lastPurchase.estimatedExtraIncome > 0 &&
        now - lastPurchase.ts >= 180000 && now - lastPurchase.ts <= 600000 && s.ts - lastPurchase.ts >= 120000 &&
        isFiniteNumber(lastPurchase.networkRam) && s.networkRam > lastPurchase.networkRam) {
        result.observedUplift = s.conservativeIncomeRate - lastPurchase.baselineIncome;
        result.returnDiscount = 0.5 * Math.max(0.25, Math.min(1, result.observedUplift / lastPurchase.estimatedExtraIncome));
    }
<<<<<<< HEAD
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
=======
    result.estimatedExtraIncome=result.returnDiscount*s.conservativeIncomeRate*Math.min(marginalMoneyCapacity(s,addedRam),0.25);
    result.paybackMs=1000*cost/result.estimatedExtraIncome;
    if(cost>(kind==="home"?0.50:0.10)*surplus)return deny("cash-fraction-limit");
    if(result.paybackMs>result.horizonMs)return deny("payback-too-long");
    return {...result,allow:true,reason:"estimated-payback-acceptable"};
}
export function observeInfrastructure(previous,s) {
    const comparable=previous?.augStart===s.augStart&&previous?.nodeStart===s.nodeStart&&
        previous?.mode===s.mode&&previous?.pid===s.pid&&previous?.homeRam===s.homeRam&&
        previous?.networkRam===s.networkRam&&previous?.homeCores===s.homeCores&&s.ts-previous.ts>=45000&&s.ts-previous.ts<=150000;
    const incomeRate=comparable&&Number.isFinite(s.hackingIncome)&&Number.isFinite(previous.hackingIncome)&&
        s.hackingIncome>=previous.hackingIncome?(s.hackingIncome-previous.hackingIncome)*1000/(s.ts-previous.ts):null;
    const conservativeIncomeRate=Number.isFinite(incomeRate)&&comparable&&Number.isFinite(previous.incomeRate)?
        Math.min(incomeRate,previous.incomeRate):null;
    const xpRate=comparable&&Number.isFinite(s.hackingXp)&&Number.isFinite(previous.hackingXp)&&s.hackingXp>=previous.hackingXp?
        (s.hackingXp-previous.hackingXp)*1000/(s.ts-previous.ts):null;
    return {...s,priorPressure:!!(comparable&&previous.pressure),priorXpPressure:!!(comparable&&previous.xpPressure),priorMoneyLanePressure:!!(comparable&&previous.moneyLanePressure),xpRate,incomeRate,conservativeIncomeRate};
>>>>>>> origin/main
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
<<<<<<< HEAD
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
=======
// In any node with a valid Red Pill funding goal, permanent investments may compete,
// but never spend an already fundable victory or an external protected batch.
export function redPillHomeInvestment({goal,snapshot:s,reset,now,lastPurchase,cash,reserve=0,cost,addedRam=0,homeRam,cores=null}){
    if(goal?.kind!=="red-pill"||!goal.donationUnlocked||
        goal.nodeStart!==reset.lastNodeReset||goal.augStart!==reset.lastAugReset||
        !Number.isFinite(goal.ts)||now<goal.ts||now-goal.ts>180000||!(goal.remainingRep>0))return null;
    const gap=Math.max(0,Number(goal.cashRequired)-cash-Math.max(0,Number(goal.stocks)||0));
    const out={allow:false,reason:"red-pill-home-no-measured-return",gap,cost,progressionReserve:Math.max(0,reserve)};
    const deny=reason=>({...out,reason});
    if(!Number.isFinite(gap)||gap<=0)return deny("red-pill-already-fundable");
    if(!(cost>0&&cost<=cash-reserve&&cost<=cash*.5))return deny("red-pill-home-cash-limit");
    if(!s||s.nodeStart!==reset.lastNodeReset||s.augStart!==reset.lastAugReset||
        !Number.isFinite(s.ts)||now<s.ts||now-s.ts>150000||s.homeRam!==homeRam||
        (cores!==null&&s.homeCores!==cores))return deny("red-pill-home-stale-scheduler");
    if(lastPurchase?.nodeStart===reset.lastNodeReset&&lastPurchase.augStart===reset.lastAugReset&&
        (lastPurchase.ts>=s.ts||now-lastPurchase.ts<120000))return deny("red-pill-home-awaiting-observation");
    const income=s.conservativeIncomeRate,base=Math.max(income||0,Number(goal.netMoneyRate)||0);
    // Measure saturation of the money lane, not of the whole hybrid fleet.
    const lane=Number(s.moneyTarget)||s.networkRam;
    if(!(income>0&&base>0&&moneyLaneSaturated(s)))
        return deny("red-pill-home-no-sustained-money-pressure");
    const savedRam=cores===null?addedRam*Math.min(1,lane/s.networkRam):
        Math.max(0,Number(s.homeWeakenRam)||0)/(cores+16);
    const extra=.5*income*Math.min(.25,savedRam/Math.max(1,s.productiveRam));
    if(!(extra>0))return deny("red-pill-home-no-measured-return");
    const before=gap/base;
    const delay=60,after=delay+Math.max(0,gap+cost-base*delay)/(base+extra);
    const allow=before>delay&&before-after>=Math.max(30,before*.02)&&cost/extra<=3600;
    return {...out,allow,reason:allow?"red-pill-home-eta-improved":"red-pill-home-eta-not-improved",
        incomeRate:income,baseIncome:base,estimatedExtraIncome:extra,estimatedRamSaved:savedRam,
        beforeSeconds:before,afterSeconds:after,paybackMs:1000*cost/extra};
}

export function checkInfrastructure(ns,inputs) {
    const reset = ns.getResetInfo();
    const now = Date.now();
    const goal=readJson(ns,infrastructureGoalFile);
    const reserve = progressionReserve({existing:inputs.reserve,
        install:readJson(ns,"/Temp/faction-manager-install-state.txt"),
        goal,reset,now});
    const install=readJson(ns,"/Temp/faction-manager-install-state.txt");
    const intent=readJson(ns,"reset-intent.txt");
    if(inputs.kind==="cloud"&&((install?.lastAugReset===reset.lastAugReset&&install.installCountdown>now)||
        (intent?.nodeStart===reset.lastNodeReset&&intent?.augStart===reset.lastAugReset)))
        return {allow:false,reason:"reset-imminent",progressionReserve:reserve};
    if(inputs.kind==="home"&&!(install?.lastAugReset===reset.lastAugReset&&install.installCountdown>now)&&
        !(intent?.nodeStart===reset.lastNodeReset&&intent?.augStart===reset.lastAugReset)){
        const decision=redPillHomeInvestment({...inputs,goal,reset,now,
            reserve:progressionReserve({existing:inputs.reserve,install,goal:null,reset,now}),
            snapshot:readJson(ns,infrastructureSnapshotFile),lastPurchase:readJson(ns,infrastructurePurchaseFile)});
        if(decision)return decision;
    }
    const sleeveGoal=readSleeveFunding(ns);
    if(["cloud","home"].includes(inputs.kind)&&Number.isFinite(inputs.addedRam)&&inputs.addedRam>0){
        const cheap=cashFractionPurchase({cost:inputs.cost,cash:inputs.cash,fraction:inputs.cashFraction,reserve,sleeveGoal});
        if(cheap.allow)return cheap;
        if(cheap.reason==="sleeve-purchase-fundable")return {...cheap,progressionReserve:reserve};
    }
    if(sleeveGoal&&["cloud","home"].includes(inputs.kind)){
        if(inputs.kind==="cloud"&&(!(inputs.incomeCap>0)||inputs.cost>=inputs.incomeCap))
            return {allow:false,reason:"income-cap",progressionReserve:reserve};
        return sleeveRamInvestment({...inputs,goal:sleeveGoal,reset,now,
            snapshot:readJson(ns,infrastructureSnapshotFile),lastPurchase:readJson(ns,infrastructurePurchaseFile)});
    }
    if(inputs.kind==="cloud"&&Number.isFinite(inputs.incomeCap)&&inputs.incomeCap>0){
        const allow=incomePurchaseAllowed(inputs.cost,inputs.incomeCap,inputs.cash,reserve)&&
            Number.isFinite(inputs.addedRam)&&inputs.addedRam>0;
        return {allow,reason:allow?"income-fraction-purchase":"income-cap-or-reserve",
            progressionReserve:reserve,incomeCap:inputs.incomeCap};
    }
    return {...evaluateInfrastructure({...inputs, reserve, reset, now,
        snapshot:readJson(ns,infrastructureSnapshotFile), lastPurchase:readJson(ns,infrastructurePurchaseFile)}),
        progressionReserve:reserve};
}
export async function markInfrastructurePurchase(ns,kind,cost,roi=null) {
    const reset=ns.getResetInfo(),s=readJson(ns,infrastructureSnapshotFile);
    await ns.write(infrastructurePurchaseFile,JSON.stringify({ts:Date.now(),nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,kind,cost,
        baselineIncome:roi?.incomeRate??null,estimatedExtraIncome:roi?.estimatedExtraIncome??null,networkRam:s?.networkRam??null,
        sleeveSampleTs:roi?.sleeveSampleTs??null,sleeveSampleSpend:roi?.sleeveSampleSpend??null,
        sleeveSampleAddedRam:roi?.sleeveSampleAddedRam??null,sleeveSampleCount:roi?.sleeveSampleCount??null}),"w");
>>>>>>> origin/main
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
<<<<<<< HEAD
export function chooseHacknetInvestment({ offers, cash, cap, hashServers, horizonSeconds }) {
    if (!Number.isFinite(cash) || cash <= 0 || !(cap > 0) || !(horizonSeconds > 0))
        return null;
    return offers.flatMap(o => {
        if (!Number.isFinite(o.cost) || o.cost <= 0 || o.cost > Math.min(cash, cap) || !Number.isFinite(o.production) || o.production <= 0)
            return [];
        const income = o.production * (hashServers ? 250000 : 1), payoffSeconds = o.cost / income;
        return payoffSeconds <= horizonSeconds ? [{ ...o, income, payoffSeconds }] : [];
    }).sort((a, b) => a.payoffSeconds - b.payoffSeconds || a.cost - b.cost)[0] ?? null;
=======
export function chooseHacknetInvestment({offers,cash,cap,hashServers,horizonSeconds,incomeCap=0}){
    const cheap = incomeCap>0;
    if(!Number.isFinite(cash)||cash<=0||!(cap>0)||!(horizonSeconds>0))return null;
    return offers.flatMap(o=>{
        if(!Number.isFinite(o.cost)||o.cost<=0||o.cost>Math.min(cash,cap)||!Number.isFinite(o.production)||o.production<=0)return [];
        const income=o.production*(hashServers?250000:1),payoffSeconds=o.cost/income;
        return cheap ? (o.cost<incomeCap&&(hashServers||payoffSeconds<=horizonSeconds)?[{...o,income,payoffSeconds,reason:"income-fraction-purchase"}]:[]) :
            payoffSeconds<=horizonSeconds?[{...o,income,payoffSeconds}]:[];
    }).sort((a,b)=>a.payoffSeconds-b.payoffSeconds||a.cost-b.cost)[0]??null;
>>>>>>> origin/main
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
<<<<<<< HEAD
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
=======
const corePurchaseFile="/Temp/home-core-last-purchase.txt";
export function evaluateHomeCore({cash,reserve=0,protectedCost=0,cost,cores,snapshot:s,reset,now,lastCore,sleeveGoal=null,cashFraction=0}){
    const out={allow:false,reason:null,cores,cost,homeWeakenRam:s?.homeWeakenRam??null,homeGrowRam:s?.homeGrowRam??null,
        estimatedRamSaved:null,estimatedExtraIncome:null,paybackMs:null};
    const deny=reason=>({...out,reason});
    if(![cash,reserve,protectedCost,cost,cores].every(Number.isFinite)||cost<=0||cores<1||cores>=8)return deny("invalid-or-max-core");
    const cheap=cashFractionPurchase({cost,cash,fraction:cashFraction,reserve:Math.max(reserve,protectedCost),sleeveGoal});
    if(cheap.allow)return {...out,...cheap};
    if(cheap.reason==="sleeve-purchase-fundable")return {...out,...cheap};
    const surplus=cash-Math.max(0,reserve,protectedCost);
    if(!sleeveGoal&&surplus<cost)return deny("protected-cash");
    if(lastCore?.nodeStart===reset.lastNodeReset&&lastCore?.augStart===reset.lastAugReset&&now-lastCore.ts<120000)return deny("recent-core-upgrade");
    if(!s||s.nodeStart!==reset.lastNodeReset||s.augStart!==reset.lastAugReset||!Number.isFinite(s.ts)||now<s.ts||now-s.ts>150000||s.homeCores!==cores)
        return deny("stale-or-mismatched-sample");
    if(s.mode==="xp"||!(s.homeWeakenRam>0)||!(s.networkRam>0))return deny("no-measured-home-weaken-work");
    const income=s.conservativeIncomeRate;
    if(!(Number.isFinite(income)&&income>0))return deny("no-stable-hacking-income");
    if(typeof s.moneyLanePressure==="boolean"&&!moneyLaneSaturated(s))return deny("no-sustained-productive-pressure");
    // Only credit weaken capacity we actually reduce, not speculative grow speedup.
    out.estimatedRamSaved=s.homeWeakenRam/(cores+16);
    out.estimatedExtraIncome=.5*income*out.estimatedRamSaved/Math.max(1,Number(s.productiveRam)||s.networkRam);
    out.paybackMs=1000*cost/out.estimatedExtraIncome;
    if(sleeveGoal)return {...out,...sleeveInvestmentDecision({goal:sleeveGoal,cash,cost,
        extraIncome:out.estimatedExtraIncome,baseIncome:income})};
    if(cost>.30*surplus)return deny("cash-fraction-limit");
    if(out.paybackMs>3600000)return deny("payback-too-long");
    return {...out,allow:true,reason:"estimated-core-payback-acceptable"};
}
export async function tryUpgradeHomeCore(ns,query,{reserve=0,protectedCost=0,resetMode=false,cashFraction=0,cashOnly=false,record=()=>{}}={}){
    let locked=false;
    try{
        const reset=ns.getResetInfo(),now=Date.now(),s=readJson(ns,infrastructureSnapshotFile),lastCore=readJson(ns,corePurchaseFile);
        const current=await query(ns,'[ns.getServer("home").cpuCores,ns.singularity.getUpgradeHomeCoresCost()]',
            '/Temp/home-core-upgrade-quote-v1.txt');
        const [cores,cost]=current;
        const evaluate=()=>{
            if(!resetMode&&!cashOnly){
                const last=readJson(ns,infrastructurePurchaseFile),t=Date.now();
                if(last?.nodeStart===reset.lastNodeReset&&last?.augStart===reset.lastAugReset&&
                    (last.ts>=(s?.ts??0)||t-last.ts<120000))
                    return {allow:false,reason:"observing-previous-upgrade",cores,cost};
                if(s&&s.homeRam!==ns.getServerMaxRam("home"))
                    return {allow:false,reason:"capacity-changed",cores,cost};
            }
            if(!resetMode&&cores<8){
                const t=Date.now(),install=readJson(ns,"/Temp/faction-manager-install-state.txt"),intent=readJson(ns,"reset-intent.txt");
                if(!(install?.lastAugReset===reset.lastAugReset&&install.installCountdown>t)&&
                    !(intent?.nodeStart===reset.lastNodeReset&&intent?.augStart===reset.lastAugReset)){
                    const decision=redPillHomeInvestment({goal:readJson(ns,infrastructureGoalFile),snapshot:s,reset,now:t,
                        lastPurchase:readJson(ns,infrastructurePurchaseFile),cash:ns.getServerMoneyAvailable("home"),
                        reserve:Math.max(protectedCost,progressionReserve({existing:Math.max(reserve,Number(ns.read("reserve.txt"))||0),install,goal:null,reset,now:t})),
                        cost,cores,homeRam:ns.getServerMaxRam("home")});
                    if(decision)return decision;
                }
            }
            return evaluateHomeCore({cash:ns.getServerMoneyAvailable("home"),reserve:resetMode?reserve:progressionReserve({
            existing:Math.max(reserve,Number(ns.read("reserve.txt"))||0),install:readJson(ns,"/Temp/faction-manager-install-state.txt"),
            goal:readJson(ns,infrastructureGoalFile),reset,now:Date.now()}),protectedCost,cost,cores,snapshot:s,reset,now:Date.now(),lastCore,sleeveGoal:resetMode?null:readSleeveFunding(ns),cashFraction:resetMode?0:cashFraction});
        };
        let decision=evaluate();
        record("home_core_evaluation",decision);
        if(!decision.allow||(cashOnly&&decision.reason!=="cash-fraction-purchase"))return false;
        locked=await claimInfrastructurePurchase(ns);
        if(!locked)return false;
        decision=evaluate();
        if(!decision.allow||(cashOnly&&decision.reason!=="cash-fraction-purchase"))return false;
        // Recheck live count and quote before buying; no extra cost beyond the approved amount.
        const protectedCash=decision.reason==="red-pill-home-eta-improved"?decision.progressionReserve:resetMode?Math.max(reserve,protectedCost):readSleeveFunding(ns)?Math.max(0,protectedCost):Math.max(protectedCost,progressionReserve({
            existing:Math.max(reserve,Number(ns.read("reserve.txt"))||0),install:readJson(ns,"/Temp/faction-manager-install-state.txt"),
            goal:readJson(ns,infrastructureGoalFile),reset,now:Date.now()}));
        const success=await query(ns,'ns.getServer("home").cpuCores===ns.args[0] && ns.singularity.getUpgradeHomeCoresCost()<=ns.args[1] && ns.getServerMoneyAvailable("home")-ns.args[2]>=ns.args[1] && (!ns.args[3]||ns.args[1]<ns.getServerMoneyAvailable("home")*ns.args[3]) && ns.singularity.upgradeHomeCores()','/Temp/home-core-upgrade-purchase-v1.txt',[cores,cost,protectedCash,decision.reason==="cash-fraction-purchase"?cashFraction:0]);
        if(!success){record("home_core_evaluation",{...decision,allow:false,reason:"purchase-failed"});return false;}
        await ns.write(corePurchaseFile,JSON.stringify({ts:Date.now(),nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,cores:cores+1,cost}),"w");
        if(decision.reason!=="cash-fraction-purchase")await markInfrastructurePurchase(ns,"home-core",cost,decision);
        record("home_core_upgrade",{...decision,previousCores:cores,cores:cores+1});
>>>>>>> origin/main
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

// Home-only sharing uses a short lease; active shares already count in used RAM.
export const homeShareLeaseFile="/Temp/home-faction-share-lease.txt";
export function activeDirectRepTarget(t,now){
    return t?.status==="active"&&t.method==="direct-work"&&typeof t.factionName==="string"&&
        Number.isFinite(t.updated)&&now>=t.updated&&now-t.updated<=20000&&t.remainingRep>0;
}
export function homeSharePlan({homeRam,workerRam,fraction,freeRam,helperReserve,existingThreads=0,manualThreads=0}){
    const valid=[homeRam,workerRam,fraction,freeRam,helperReserve,existingThreads,manualThreads].every(Number.isFinite)&&
        homeRam>0&&workerRam>0&&fraction>0;
    if(!valid)return {targetThreads:0,launchThreads:0,pendingRam:0};
    const targetThreads=Math.max(0,Math.floor(homeRam*Math.min(1,fraction)/workerRam)-Math.max(0,manualThreads));
    const current=Math.max(0,existingThreads);
    const pendingRam=Math.max(0,targetThreads-current)*workerRam;
    const launchThreads=Math.min(Math.max(0,targetThreads-current),
        Math.max(0,Math.floor((freeRam-Math.max(0,helperReserve))/workerRam)));
    return {targetThreads,launchThreads,pendingRam};
}
export function pendingHomeShareRam(lease,target,now){
    return activeDirectRepTarget(target,now)&&lease?.faction===target.factionName&&
        Number.isFinite(lease.updated)&&now>=lease.updated&&now-lease.updated<=30000&&
        Number.isFinite(lease.pendingRam)&&lease.pendingRam>0?lease.pendingRam:0;
}

// Live hybrid scheduler: allocation applies to usable hacking RAM after helpers/sharing.
export const hybridCashGoalFile="/Temp/hybrid-cash-goal.txt";
export function hybridMoneyFraction({cash,stocks=0,cashRequired,passivePerSecond=0,urgentXp=false,previous=null,sleeveFunding=false}){
    const wealth=Math.max(0,Number(cash)||0)+Math.max(0,Number(stocks)||0);
    const target=Math.max(0,Number(cashRequired)||0);
    const passive=Math.max(0,Number(passivePerSecond)||0)*60;
    const coverage=target>0?Math.min(1,(wealth+Math.min(target*.25,passive))/target):null;
    let desired=coverage===null?.5:.9-.8*coverage;
    if(urgentXp)desired=Math.min(desired,.1+.4*(1-(coverage??.5)));
    if(sleeveFunding)desired=.9;
    desired=Math.max(.1,Math.min(.9,desired));
    const fraction=Number.isFinite(previous)?Math.max(previous-.1,Math.min(previous+.1,desired)):desired;
    return {fraction:Math.max(.1,Math.min(.9,fraction)),desired,coverage,wealth,target,passivePerSecond};
}
export function hybridRamBudget({hosts,moneyFraction,hasXpTarget=true,utilization=.95}){
    let capacity=0,money=0,xp=0,free=0;
    for(const h of hosts){
        const usable=Math.max(0,h.capacity-Math.max(0,h.used-h.money-h.xp));
        capacity+=usable;money+=h.money;xp+=h.xp;free+=Math.max(0,h.capacity-h.used);
    }
    const budget=capacity*Math.max(0,Math.min(1,utilization));
    const moneyTarget=budget*(hasXpTarget?Math.max(.1,Math.min(.9,moneyFraction)):1);
    const xpTarget=Math.max(0,budget-moneyTarget);
    const moneyAllowance=Math.max(0,Math.min(free,moneyTarget-money));
    // Leave the largest hosts available for whole grow/hack jobs; reserve small free slots first.
    let withheld=Math.max(0,free-moneyAllowance);
    const reservations=new Map();
    for(const h of [...hosts].sort((a,b)=>(a.capacity-a.used)-(b.capacity-b.used))){
        const amount=Math.min(withheld,Math.max(0,h.capacity-h.used));
        if(amount>0){reservations.set(h.name,amount);withheld-=amount;}
    }
    const allowances=new Map(hosts.map(h=>[h.name,Math.max(0,h.capacity-h.used-(reservations.get(h.name)||0))]));
    return {capacity,money,xp,free,budget,moneyTarget,xpTarget,moneyAllowance,reservations,allowances};
}
export function hybridXpAllowance({free,capacity,xp,xpTarget,moneyAfter,moneyTarget,moneyDemand}){
    const idle=Math.max(0,free-capacity*.05);
    // Do not repeatedly lend RAM that a blocked money pipeline is waiting to claim.
    const canLend=!moneyDemand||moneyAfter>=moneyTarget*.95;
    return canLend?idle:Math.min(idle,Math.max(0,xpTarget-xp));
}

// A fresh, cycle-specific goal is published by autopilot only after victory.
export const sleeveFundingFile="/Temp/bn10-sleeve-funding.txt";
export function readSleeveFunding(ns){
    const r=ns.getResetInfo(),g=readJson(ns,sleeveFundingFile),now=Date.now();
    return r.currentNode===10&&g?.nodeStart===r.lastNodeReset&&g.augStart===r.lastAugReset&&
        Number.isFinite(g.ts)&&now>=g.ts&&now-g.ts<=120000&&Number.isFinite(g.target)&&g.target>0?g:null;
}
export function observeSleeveFunding(prior,{reset,now,target,cash,stocks,income}){
    const valid=prior?.nodeStart===reset.lastNodeReset&&prior?.augStart===reset.lastAugReset&&
        Number.isFinite(prior.anchorTs)&&now>=prior.anchorTs&&Number.isFinite(prior.anchorIncome);
    const gross=currentIncome(income),wealth=cash+stocks;
    const g={nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,ts:now,target,cash,stocks,
        anchorTs:valid?prior.anchorTs:now,anchorIncome:valid?prior.anchorIncome:gross,
        anchorWealth:valid?prior.anchorWealth:wealth,rate:valid?prior.rate:null,rateAt:valid?prior.rateAt:null};
    if(now-g.anchorTs>=60000){
        const secs=(now-g.anchorTs)/1000;
        g.rate=Math.max(0,(gross-g.anchorIncome)/secs,(wealth-g.anchorWealth)/secs);
        g.rateAt=now;g.anchorTs=now;g.anchorIncome=gross;g.anchorWealth=wealth;
    }
    if(!Number.isFinite(g.rateAt)||now-g.rateAt>180000)g.rate=null;
    return g;
}
export function sleeveInvestmentDecision({goal,cash,cost,extraIncome,baseIncome,delaySeconds=60}){
    const stocks=Math.max(0,Number(goal?.stocks)||0),gap=Math.max(0,(goal?.target||0)-Math.max(cash,Number(goal?.cash)||0)-stocks);
    const rate=Math.max(Number(goal?.rate)||0,Number(baseIncome)||0);
    const out={allow:false,reason:"sleeve-funding-no-measured-return",gap,rate,cost,estimatedExtraIncome:extraIncome};
    if(!goal||!Number.isFinite(cash)||!Number.isFinite(cost)||cost<=0||cost>cash*.25)return {...out,reason:"sleeve-investment-cash-limit"};
    if(gap<=0)return {...out,reason:"sleeve-purchase-fundable"};
    if(!(rate>0&&Number.isFinite(extraIncome)&&extraIncome>0))return out;
    const before=gap/rate;
    const delay=Math.max(0,delaySeconds);
    const after=delay+Math.max(0,gap+cost-rate*delay)/(rate+extraIncome);
    // Demand at least 5% or 30 seconds predicted improvement, whichever is smaller,
    // with a positive absolute margin. No investment if the goal is near.
    const saved=before-after;
    return {...out,allow:before>delay&&saved>=Math.max(1,Math.min(30,before*.05)),
        reason:before>delay&&saved>=Math.max(1,Math.min(30,before*.05))?"sleeve-funding-eta-improved":"sleeve-funding-eta-not-improved",
        beforeSeconds:before,afterSeconds:after,paybackMs:1000*cost/extraIncome,incomeRate:baseIncome};
}
export function sleeveRamInvestment({goal,snapshot:s,reset,now,lastPurchase,kind,cost,addedRam,cash,homeRam}){
    const deny=reason=>({allow:false,reason,progressionReserve:0});
    if(!goal||!s||s.nodeStart!==reset.lastNodeReset||s.augStart!==reset.lastAugReset||
        !Number.isFinite(s.ts)||now<s.ts||now-s.ts>150000||s.homeRam!==homeRam&&kind==="home")
        return deny("sleeve-funding-stale-scheduler");
    if(!(s.networkRam>0&&(moneyLaneSaturated(s)||(typeof s.moneyLanePressure!=="boolean"&&s.productiveUtilization>=.70))&&s.conservativeIncomeRate>0&&addedRam>0))
        return deny("sleeve-funding-no-measured-money-pressure");
    const recent=lastPurchase?.nodeStart===reset.lastNodeReset&&lastPurchase.augStart===reset.lastAugReset&&lastPurchase.ts>=s.ts;
    const sameBatch=recent&&kind==="cloud"&&lastPurchase.kind==="cloud"&&lastPurchase.sleeveSampleTs===s.ts;
    if(recent&&!sameBatch)return deny("sleeve-funding-awaiting-fresh-sample");
    const priorRam=sameBatch?Number(lastPurchase.sleeveSampleAddedRam)||0:0;
    const priorCost=sameBatch?Number(lastPurchase.sleeveSampleSpend)||0:0;
    const count=sameBatch?Number(lastPurchase.sleeveSampleCount)||0:0;
    if(count>=4||priorRam>=.25*s.networkRam)return deny("sleeve-funding-expansion-window-full");
    const estimate=ram=>.5*s.conservativeIncomeRate*Math.min(.25,marginalMoneyCapacity(s,ram));
    const totalRam=priorRam+addedRam,totalCost=priorCost+cost;
    const extra=estimate(totalRam)-estimate(priorRam);
    // A maximum of four cloud purchases against one sample; the aggregate
    // investment must meet the same cash-risk and ETA rules as each purchase.
    if(priorCost>0&&!sleeveInvestmentDecision({goal,cash:cash+priorCost,cost:totalCost,
        extraIncome:estimate(totalRam),baseIncome:s.conservativeIncomeRate}).allow)
        return deny("sleeve-funding-aggregate-eta-not-improved");
    const decision=sleeveInvestmentDecision({goal,cash,cost,extraIncome:extra,
        baseIncome:s.conservativeIncomeRate+estimate(priorRam)});
    return {...decision,progressionReserve:0,sleeveSampleTs:s.ts,sleeveSampleSpend:totalCost,
        sleeveSampleAddedRam:totalRam,sleeveSampleCount:count+1};
}

// Conservative rolling controller. Change density only at admission, never
// rewrite existing workers. Late observations and incomplete batches back off.
export function tuneHybridDensity(previous,{now,pressure=false,late=0,failures=0,regressions=0,loopMs=0,homeRam=0,explicitSpacing=null,explicitCap=null}){
    const floor=100,ceiling=4000;
    const initial={spacing:Math.max(floor,Math.min(ceiling,explicitSpacing??(homeRam>=8192?1000:4000))),cap:Math.max(1,Math.min(1200,explicitCap??(homeRam>=8192?80:40))),at:now,quietSince:now,backoffs:0};
    if(!previous)return initial;
    if(late>0||failures>0||regressions>0||loopMs>2500){
        return {...previous,spacing:explicitSpacing??Math.min(ceiling,previous.spacing*2),cap:explicitCap??Math.max(40,Math.floor(previous.cap/2)),at:now,quietSince:now,backoffs:previous.backoffs+1};
    }
    if(!pressure)return {...previous,quietSince:now};
    if(now-previous.at<30000||now-previous.quietSince<30000)return previous;
    return {...previous,spacing:explicitSpacing??Math.max(floor,Math.round(previous.spacing*.8)),cap:explicitCap??Math.min(1200,Math.ceil(previous.cap*1.5)),at:now};
}
// Start time is derived from the last *completion*, not the old launch time.
// This prevents a new, faster operation overtaking batches already in flight.
export function rollingBatchPlan({now,queueDelay,duration,spacing,cap,active=0,lastEnd=0,lastSpacing=spacing,maxPerPass=12}){
    if(![now,queueDelay,duration,spacing,cap,active,lastEnd,lastSpacing,maxPerPass].every(Number.isFinite)||duration<=0||spacing<=0||cap<=0)return {count:0,start:0};
    const start=Math.ceil(Math.max(now+queueDelay,lastEnd>0?lastEnd+Math.max(spacing,lastSpacing)/4-duration:0));
    const horizon=now+queueDelay+duration+Math.max(spacing*2,4000);
    const count=Math.max(0,Math.min(Math.floor(cap-active),Math.floor(maxPerPass),1+Math.floor((horizon-(start+duration))/spacing)));
    return {start,count,horizon};
}
export function hybridReclaimPlan({workers,xpRam,xpTarget,moneyRam,moneyTarget,free,capacity}){
    const deficit=Math.max(0,moneyTarget-moneyRam);
    const missing=Math.max(0,deficit-Math.max(0,free-capacity*.05));
    const budget=Math.min(missing,Math.max(0,xpRam-xpTarget));
    let reclaimed=0;const pids=[];
    for(const w of [...workers].sort((a,b)=>a.ram-b.ram||a.pid-b.pid)){
        if(reclaimed>=budget||w.ram>xpRam-xpTarget-reclaimed)continue;
        if(!Number.isFinite(w.ram)||w.ram<=0||!Number.isSafeInteger(w.pid)||w.pid<=0)continue;
        pids.push(w.pid);reclaimed+=w.ram;
    }
    return {pids,reclaimed,deficit,missing};
}

// Conservative packer for one admission window. Hack/grow must fit on one
// host; weaken can split. Round split chunks to whole worker threads.
export function fitHybridBatches({freeRam,jobs,weakCost,limit}){
    const free=freeRam.filter(v=>Number.isFinite(v)&&v>0).slice();
    if(!Number.isFinite(weakCost)||weakCost<=0||!Number.isFinite(limit)||limit<=0||
        jobs.some(j=>!Number.isFinite(j.ram)||j.ram<0))return 0;
    const whole=jobs.filter(j=>!j.split).sort((a,b)=>b.ram-a.ram);
    const split=jobs.filter(j=>j.split);
    let batches=0;
    for(;batches<Math.min(80,Math.floor(limit));batches++){
        for(const job of whole){
            if(job.ram===0)continue;
            let idx=-1;
            for(let i=0;i<free.length;i++)if(free[i]>=job.ram&&(idx===-1||free[i]<free[idx]))idx=i;
            if(idx===-1)return batches;
            free[idx]-=job.ram;
        }
        for(const job of split){
            let threads=Math.ceil(job.ram/weakCost-1e-8);
            // largest first, as in the real split-weaken executor.
            free.sort((a,b)=>b-a);
            for(let i=0;i<free.length&&threads>0;i++){
                const take=Math.min(threads,Math.floor(free[i]/weakCost));
                free[i]-=take*weakCost;threads-=take;
            }
            if(threads>0)return batches;
        }
    }
    return batches;
}

// Infrastructure ROI v3. Use measured money-lane pressure and explicit progression goals.
import type { NS } from '@ns';

type ResetInfo = ReturnType<NS['getResetInfo']>;

export interface CloudInventoryEntry {
    id: unknown;
    cost: unknown;
}

export interface CloudSpendingLedger {
    nodeStart: number;
    augStart: number;
    byId: Record<string, number>;
    spent: number;
}

export interface IncomeSources {
    hacknet_expenses?: number;
    hacking?: number;
    total?: number;
    servers?: number;
    casino?: number;
    darknet?: number;
    infiltration?: number;
}

export interface InfrastructureProcess {
    filename?: string;
    threads?: number;
    args?: readonly unknown[];
}

export interface InfrastructureHost {
    name: string;
    capacity: number;
    used: number;
    processes: readonly InfrastructureProcess[];
}

export interface InfrastructureSnapshot {
    ts: number;
    nodeStart: number | null;
    augStart: number | null;
    pid?: number;
    mode?: string;
    homeRam?: number;
    homeCores?: number;
    networkRam?: number;
    physicalRam?: number;
    productiveUtilization?: number;
    pressure?: boolean;
    priorPressure?: boolean;
    xpPressure?: boolean;
    priorXpPressure?: boolean;
    xpRate?: number | null;
    hackingIncome?: number;
    hackingXp?: number;
    incomeRate?: number | null;
    conservativeIncomeRate?: number | null;
    homeWeakenRam?: number;
    homeGrowRam?: number;
    moneyLanePressure?: boolean;
    priorMoneyLanePressure?: boolean;
    moneyTarget?: number;
    productiveRam?: number;
    actualUsedRam?: number;
    xpRam?: number;
}

export interface InfrastructureObservation extends InfrastructureSnapshot {
    ts: number;
    nodeStart: number | null;
    augStart: number | null;
}

export interface InfrastructurePurchase {
    ts: number;
    nodeStart?: number | null;
    augStart?: number | null;
    baselineIncome?: number | null;
    estimatedExtraIncome?: number | null;
    networkRam?: number | null;
    kind?: string;
    cost?: number;
    cores?: number;
    // Written by sleeve-funding cloud purchases; read only through Number()/===, so left unvalidated.
    sleeveSampleTs?: unknown;
    sleeveSampleSpend?: unknown;
    sleeveSampleAddedRam?: unknown;
    sleeveSampleCount?: unknown;
}

export interface InfrastructureGoal {
    ts: number;
    nodeStart: number | null;
    augStart: number | null;
    cashRequired: number;
    kind?: unknown;
    donationUnlocked?: unknown;
    stocks?: unknown;
    remainingRep?: unknown;
    netMoneyRate?: unknown;
}

export interface InstallState {
    lastAugReset?: number | null;
    reservedPurchase?: number;
    installCountdown?: number;
}

export interface InfrastructureEvaluation {
    allow: boolean;
    reason: string | null;
    estimatedExtraIncome?: number | null;
    paybackMs?: number | null;
    horizonMs?: number;
    productiveUtilization?: number | null;
    incomeRate?: number | null;
    returnDiscount?: number;
    estimatedExtraXpPerSecond?: number;
    observedUplift?: number;
    cores?: number;
    cost?: number;
    homeWeakenRam?: number | null;
    homeGrowRam?: number | null;
    estimatedRamSaved?: number | null;
}

/** Any purchase decision: an ROI evaluation plus the optional fields the cash-fraction, Red Pill and sleeve paths add. */
export interface InfrastructureDecision extends InfrastructureEvaluation {
    progressionReserve?: number;
    incomeCap?: number;
    cashCap?: number;
    gap?: number;
    rate?: number;
    baseIncome?: number;
    beforeSeconds?: number;
    afterSeconds?: number;
    sleeveSampleTs?: number;
    sleeveSampleSpend?: number;
    sleeveSampleAddedRam?: number;
    sleeveSampleCount?: number;
}

export interface CompleteInfrastructureEvaluation extends InfrastructureEvaluation {
    estimatedExtraIncome: number | null;
    paybackMs: number | null;
    horizonMs: number;
    productiveUtilization: number | null;
    incomeRate: number | null;
    returnDiscount: number;
}

export interface EvaluateInfrastructureInput {
    kind: string;
    snapshot: InfrastructureSnapshot | null;
    reset: ResetInfo;
    now: number;
    lastPurchase: InfrastructurePurchase | null;
    cost: number;
    addedRam: number;
    cash: number;
    reserve: number;
    // Cloud callers do not pass home RAM; an undefined value never matches a sample.
    homeRam?: number;
    networkRam?: number;
    homeRamTarget?: number;
}

export interface HacknetOffer {
    cost: number;
    production: number;
    [field: string]: unknown;
}

export interface HomeCorePurchase {
    ts: number;
    nodeStart: number | null;
    augStart: number | null;
    cores: number;
    cost: number;
}

interface InfrastructurePurchaseLease {
    pid: number;
    nodeStart: number | null;
    augStart: number | null;
    until: number;
}

interface ResetIntent {
    nodeStart: number | null;
    augStart: number | null;
}

export type DataThroughFile = (ns: NS, script: string, file: string | null, args?: unknown[] | null, verbose?: boolean | null, maxRetries?: number) => Promise<unknown>;
export type InfrastructureQuery = (ns: NS, script: string, file: string, args?: unknown[]) => Promise<unknown>;

export const infrastructureSnapshotFile = "/Temp/infrastructure-roi.txt";
export const infrastructurePurchaseFile = "/Temp/infrastructure-last-purchase.txt";
export const infrastructureGoalFile = "/Temp/infrastructure-progression-goal.txt";
export const cloudSpendingRevision = "2026-12-02-cycle-budget.2";
const cloudSpendingFile = "cloud-spending.txt";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableNumber(value: unknown): value is number | null {
    return value === null || typeof value === "number";
}

function isCloudSpendingLedger(value: unknown): value is CloudSpendingLedger {
    if (!isRecord(value) || typeof value["nodeStart"] !== "number" || typeof value["augStart"] !== "number" ||
        typeof value["spent"] !== "number" || !isRecord(value["byId"])) return false;
    return Object.values(value["byId"]).every(cost => typeof cost === "number");
}

function isCloudInventory(value: unknown): value is CloudInventoryEntry[] {
    return Array.isArray(value) && value.every(item => isRecord(item));
}

function readCloudSpendingLedger(ns: Pick<NS, 'read'>, file: string): CloudSpendingLedger | null {
    const value = readJson(ns, file);
    return isCloudSpendingLedger(value) ? value : null;
}

function isFiniteNumber(value: unknown): value is number {
    return Number.isFinite(value);
}

function isHomeCoreQuote(value: unknown): value is [number, number] {
    return Array.isArray(value) && value.length === 2 && typeof value[0] === "number" && typeof value[1] === "number";
}

function isInfrastructureSnapshot(value: unknown): value is InfrastructureSnapshot {
    return isRecord(value) && typeof value["ts"] === "number" && isNullableNumber(value["nodeStart"]) &&
        isNullableNumber(value["augStart"]) && (value["mode"] === undefined || typeof value["mode"] === "string") &&
        (value["networkRam"] === undefined || typeof value["networkRam"] === "number") &&
        (value["homeRam"] === undefined || typeof value["homeRam"] === "number") &&
        (value["productiveUtilization"] === undefined || typeof value["productiveUtilization"] === "number") &&
        (value["pressure"] === undefined || typeof value["pressure"] === "boolean") &&
        (value["priorPressure"] === undefined || typeof value["priorPressure"] === "boolean") &&
        (value["moneyLanePressure"] === undefined || typeof value["moneyLanePressure"] === "boolean") &&
        (value["priorMoneyLanePressure"] === undefined || typeof value["priorMoneyLanePressure"] === "boolean") &&
        ["moneyTarget", "productiveRam", "actualUsedRam", "xpRam"].every(key => value[key] === undefined || typeof value[key] === "number");
}

function readSnapshot(ns: Pick<NS, 'read'>, file: string): InfrastructureSnapshot | null {
    const value = readJson(ns, file);
    return isInfrastructureSnapshot(value) ? value : null;
}

function isInfrastructurePurchase(value: unknown): value is InfrastructurePurchase {
    return isRecord(value) && typeof value["ts"] === "number" &&
        (value["nodeStart"] === undefined || isNullableNumber(value["nodeStart"])) &&
        (value["augStart"] === undefined || isNullableNumber(value["augStart"])) &&
        (value["baselineIncome"] === undefined || isNullableNumber(value["baselineIncome"])) &&
        (value["estimatedExtraIncome"] === undefined || isNullableNumber(value["estimatedExtraIncome"])) &&
        (value["networkRam"] === undefined || isNullableNumber(value["networkRam"]));
}

function readInfrastructurePurchase(ns: Pick<NS, 'read'>, file: string): InfrastructurePurchase | null {
    const value = readJson(ns, file);
    return isInfrastructurePurchase(value) ? value : null;
}

function isInstallState(value: unknown): value is InstallState {
    return isRecord(value) && (value["lastAugReset"] === undefined || isNullableNumber(value["lastAugReset"])) &&
        (value["reservedPurchase"] === undefined || typeof value["reservedPurchase"] === "number") &&
        (value["installCountdown"] === undefined || typeof value["installCountdown"] === "number");
}

function readInstallState(ns: Pick<NS, 'read'>, file: string): InstallState | null {
    const value = readJson(ns, file);
    return isInstallState(value) ? value : null;
}

function isInfrastructureGoal(value: unknown): value is InfrastructureGoal {
    return isRecord(value) && typeof value["ts"] === "number" && isNullableNumber(value["nodeStart"]) &&
        isNullableNumber(value["augStart"]) && typeof value["cashRequired"] === "number";
}

function readInfrastructureGoal(ns: Pick<NS, 'read'>, file: string): InfrastructureGoal | null {
    const value = readJson(ns, file);
    return isInfrastructureGoal(value) ? value : null;
}

function isHomeCorePurchase(value: unknown): value is HomeCorePurchase {
    return isRecord(value) && typeof value["ts"] === "number" && isNullableNumber(value["nodeStart"]) &&
        isNullableNumber(value["augStart"]) && typeof value["cores"] === "number" && typeof value["cost"] === "number";
}

function isInfrastructurePurchaseLease(value: unknown): value is InfrastructurePurchaseLease {
    return isRecord(value) && typeof value["pid"] === "number" && isNullableNumber(value["nodeStart"]) &&
        isNullableNumber(value["augStart"]) && typeof value["until"] === "number";
}

function isResetIntent(value: unknown): value is ResetIntent {
    return isRecord(value) && isNullableNumber(value["nodeStart"]) && isNullableNumber(value["augStart"]);
}

function readResetIntent(ns: Pick<NS, 'read'>, file: string): ResetIntent | null {
    const value = readJson(ns, file);
    return isResetIntent(value) ? value : null;
}

function readHomeCorePurchase(ns: Pick<NS, 'read'>, file: string): HomeCorePurchase | null {
    const value = readJson(ns, file);
    return isHomeCorePurchase(value) ? value : null;
}

function readInfrastructureLease(ns: Pick<NS, 'read'>, file: string): InfrastructurePurchaseLease | null {
    const value = readJson(ns, file);
    return isInfrastructurePurchaseLease(value) ? value : null;
}

export const cloudInventoryQuery = `ns.cloud.getServerNames().map(host => {
    const { ip, maxRam } = ns.getServer(host);
    return {id: ip, cost: ns.cloud.getServerCost(maxRam)};
})`;

function isCurrentCloudLedger(ledger: CloudSpendingLedger | null, reset: ResetInfo): boolean {
    return ledger?.nodeStart === reset.lastNodeReset && ledger?.augStart === reset.lastAugReset;
}

export function observeCloudSpending(prior: CloudSpendingLedger | null, reset: ResetInfo, inventory: readonly CloudInventoryEntry[]): CloudSpendingLedger {
    const byId = prior !== null && isCurrentCloudLedger(prior, reset) ? { ...prior.byId } : {};
    for (const { id, cost } of inventory) {
        if (typeof id !== "string" || !id || !isFiniteNumber(cost) || cost < 0) continue;
        // In v3.0.1 an upgrade costs the difference between the two purchase quotes.
        // An IP survives a rename. Keep previously observed spend after deletion.
        byId[id] = Math.max(byId[id] || 0, cost);
    }
    const spent = Object.values(byId).reduce((sum, cost) => sum + cost, 0);
    return { nodeStart: reset.lastNodeReset, augStart: reset.lastAugReset, byId, spent };
}

export async function refreshCloudSpending(ns: NS, getData: DataThroughFile): Promise<void> {
    const cycle = ns.getResetInfo();
    const script = ns.getScriptName().split("/").pop();
    const inventory = await getData(ns, cloudInventoryQuery, `/Temp/cloud-inventory-${script}.txt`, [], false, 1);
    const reset = ns.getResetInfo();
    if (cycle.lastNodeReset !== reset.lastNodeReset || cycle.lastAugReset !== reset.lastAugReset || !isCloudInventory(inventory)) return;
    const prior = readCloudSpendingLedger(ns, cloudSpendingFile);
    const ledger = observeCloudSpending(prior, reset, inventory);
    if (prior === null || !isCurrentCloudLedger(prior, reset) || ledger.spent !== prior.spent)
        await ns.write(cloudSpendingFile, JSON.stringify(ledger), "w");
}

export function getTrackedCloudSpend(ns: NS): number | null {
    const ledger = readCloudSpendingLedger(ns, cloudSpendingFile);
    return ledger !== null && isCurrentCloudLedger(ledger, ns.getResetInfo()) && Number.isFinite(ledger.spent) ? ledger.spent : null;
}

// Gross positive net income categories from the current augmentation cycle.
 // Exclude the aggregate total and negative spending categories.
export function currentIncome(income: object | null | undefined): number {
    return Object.entries(income||{}).reduce((sum: number,[k,v]: [string, unknown])=>k!=="total"&&isFiniteNumber(v)&&v>0?sum+v:sum,0);
}
export function incomePurchaseCap(income: object | null | undefined, fraction: number): number {
    return Number.isFinite(fraction)&&fraction>0?currentIncome(income)*fraction:0;
}
// Strict per-purchase fraction of live liquid cash, independent of earned income.
export function remainingIncomeBudget(allowance: number, spent: number | null): number {
    return Number.isFinite(allowance)&&spent!==null&&Number.isFinite(spent)?Math.max(0,allowance-Math.max(0,spent)):0;
}
export function cashFractionPurchase({cost,cash,fraction=0,reserve=0,sleeveGoal=null}: {
    cost: number; cash: number; fraction?: number; reserve?: number; sleeveGoal?: SleeveFundingGoal | null;
}): InfrastructureDecision & { reason: string; cashCap: number; cost: number } {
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
export function homeWealthPurchase({cost,cash,stocks,reserve=0,sleeveFundable=false}: {
    cost: number; cash: number; stocks: number; reserve?: number; sleeveFundable?: boolean;
}): InfrastructureDecision {
    const cap=Math.max(0, cash + Math.max(0, stocks)) * .1;
    if (![cost,cash,stocks,reserve].every(Number.isFinite) || cost <= 0 || cost > cap)
        return {allow:false,reason:"home-wealth-limit"};
    if (sleeveFundable) return {allow:false,reason:"sleeve-purchase-fundable"};
    if (cash - Math.max(0,reserve) < cost)
        return {allow:false,reason:cash + Math.max(0,stocks) - Math.max(0,reserve) >= cost
            ? "home-wealth-liquidation-needed" : "reserved-cash",progressionReserve:Math.max(0,reserve)};
    return {allow:true,reason:"home-wealth-purchase",progressionReserve:Math.max(0,reserve)};
}
export function incomePurchaseAllowed(cost: number, cap: number, cash: number, reserve=0): boolean {
    return [cost,cap,cash,reserve].every(Number.isFinite)&&cost>0&&cost<cap&&cost<=cash-Math.max(0,reserve);
}
export function remainingCloudBudget(income: IncomeSources | null | undefined, spent: number | null, hackingFraction: number, bitNode: number): number {
    if (!income || spent === null || !Number.isFinite(spent)) return 0;
    const hackingAllowance = hackingFraction * Math.max(0, income.hacking || 0);
    // Exclude the combined server debits from total income before subtracting cloud spend.
    const totalAllowance = 0.001 * ((income.total || 0) - (income.servers || 0));
    const seed = [3, 8, 10].includes(bitNode) ? 0 : 0.05 * Math.max(0, income.casino || 0) +
        0.15 * Math.max(0, income.darknet || 0) + 0.10 * Math.max(0, income.infiltration || 0);
    return Math.max(0, Math.max(hackingAllowance + seed, totalAllowance) - spent);
}
export function classifyInfrastructureWorker(p: InfrastructureProcess): "xp" | "money" | null {
    const name=String(p.filename??"").replace(/^\//,"");
    if(!/(^|\/)Remote\/(weak|grow|hack|manualhack)-target\.js$/.test(name))return null;
    const tag=String(p.args?.[3]??"");
    if(["FarmXP","weakenForXp","growForXp"].includes(tag))return "xp";
    if(tag==="prep"||tag.startsWith("Batch "))return "money";
    return null;
}
export function measureInfrastructureUsage(hosts: readonly InfrastructureHost[], costs: Readonly<Record<string, number>>): {
    networkRam: number; productiveRam: number; xpRam: number; actualUsedRam: number; homeProductiveRam: number;
    homeCapacity: number; homeWeakenRam: number; homeGrowRam: number; productiveUtilization: number;
} {
    let networkRam=0, productiveRam=0,xpRam=0,actualUsedRam=0,homeProductiveRam=0,homeCapacity=0,homeWeakenRam=0,homeGrowRam=0;
    for(const h of hosts){
        const capacity=Math.max(0,h.capacity),used=Math.max(0,h.used);
        let productive=0,xp=0;
        for(const p of h.processes){
            const kind=classifyInfrastructureWorker(p);
            const name=String(p.filename).split("/").pop();
            const cost=costs[String(name)];
            if(!kind||!isFiniteNumber(cost)||cost<=0||!isFiniteNumber(p.threads)||p.threads<=0)continue;
            if(kind==="money"){
                productive+=cost*p.threads;
                if(h.name==="home"&&name==="weak-target.js")homeWeakenRam+=cost*p.threads;
                if(h.name==="home"&&name==="grow-target.js")homeGrowRam+=cost*p.threads;
            }else xp+=cost*p.threads;
        }
        productive=Math.min(capacity,used,productive);
        xp=Math.min(Math.max(0,used-productive),xp);
        networkRam+=capacity;productiveRam+=productive;xpRam+=xp;actualUsedRam+=used;
        if(h.name==="home"){homeProductiveRam=productive;homeCapacity=capacity;}
    }
    return {networkRam,productiveRam,xpRam,actualUsedRam,homeProductiveRam,homeCapacity,
        homeWeakenRam:Math.min(homeWeakenRam,homeProductiveRam),homeGrowRam:Math.min(homeGrowRam,homeProductiveRam),
        productiveUtilization:networkRam>0?productiveRam/networkRam:0};
}
// Legacy samples can still be evaluated, but an explicitly idle hybrid lane
// must not be mistaken for unmet demand merely because XP fills the machine.
export function moneyLaneSaturated(s: InfrastructureSnapshot | null | undefined): boolean {
    if(!s||!(num(s.networkRam)>0))return false;
    if(typeof s.moneyLanePressure==="boolean"){
        return Boolean(s.moneyLanePressure&&s.priorMoneyLanePressure&&
            num(s.moneyTarget)>0&&num(s.productiveRam)>=.8*num(s.moneyTarget)&&num(s.actualUsedRam)>=.8*num(s.networkRam));
    }
    return Boolean(num(s.productiveUtilization)>=.85&&s.pressure&&s.priorPressure);
}
function marginalMoneyCapacity(s: InfrastructureSnapshot, addedRam: number): number {
    const lane=Number(s.moneyTarget)||num(s.networkRam);
    return addedRam*Math.min(1,lane/num(s.networkRam))/Math.max(1,Number(s.productiveRam)||num(s.networkRam));
}
export function evaluateInfrastructure({kind, snapshot:s, reset, now, lastPurchase, cost, addedRam, cash, reserve, homeRam, networkRam, homeRamTarget=0}: EvaluateInfrastructureInput): CompleteInfrastructureEvaluation {
    const result: CompleteInfrastructureEvaluation={allow:false,reason:null,estimatedExtraIncome:null,paybackMs:null,
        horizonMs:kind==="home"?3600000:1200000,productiveUtilization:s?.productiveUtilization??null,
        incomeRate:s?.conservativeIncomeRate??null,returnDiscount:0.5};
    const deny=(reason: string): CompleteInfrastructureEvaluation=>({...result,reason});
    if(!Number.isFinite(cost)||cost<=0||!Number.isFinite(addedRam)||addedRam<=0)return deny("invalid-upgrade");
    const surplus=Number.isFinite(cash)?cash-Math.max(0,reserve||0):0;
    if(surplus<cost)return deny("reserved-cash");
    // Only waive ROI for a measured orchestration capacity shortfall.
    if(kind==="home"&&num(homeRam)<homeRamTarget)return {...result,allow:true,reason:"home-bootstrap"};
    if(!s||s.nodeStart!==reset.lastNodeReset||s.augStart!==reset.lastAugReset||
        !Number.isFinite(s.ts)||now-s.ts>150000||now<s.ts)return deny("missing-or-stale-scheduler");
    if(lastPurchase?.nodeStart===reset.lastNodeReset&&lastPurchase?.augStart===reset.lastAugReset&&now>=lastPurchase.ts&&
        (now-lastPurchase.ts<120000||lastPurchase.ts>=s.ts))
        return deny("observing-previous-upgrade");
    const xpOnly=s.mode==="xp";
    // XP-only capacity is useful in any node when the measured lane is saturated.
    // It is a bounded progression investment, not a claim of cash payback.
    if(s.homeRam!==homeRam||(isFiniteNumber(networkRam)&&isFiniteNumber(s.physicalRam)&&Math.abs(networkRam-s.physicalRam)>0.01*s.physicalRam))
        return deny("capacity-changed");
    if(!(isFiniteNumber(s.networkRam)&&s.networkRam>0&&isFiniteNumber(s.productiveUtilization)))return deny("missing-productive-usage");
    if(xpOnly){
        if(!s.xpPressure||!s.priorXpPressure||!(isFiniteNumber(s.xpRate)&&s.xpRate>0))return deny("no-sustained-xp-pressure");
        if(cost>surplus*(kind==="home"?0.05:0.02))return deny("xp-cash-fraction-limit");
        if(addedRam/s.networkRam<0.05)return deny("xp-capacity-gain-too-small");
        return {...result,allow:true,reason:"bounded-xp-capacity-investment",estimatedExtraXpPerSecond:0.5*s.xpRate*Math.min(0.25,addedRam/s.networkRam)};
    }
    if(!moneyLaneSaturated(s))return deny("no-sustained-productive-pressure");
    if(!(isFiniteNumber(s.conservativeIncomeRate)&&s.conservativeIncomeRate>0))return deny("no-stable-hacking-income");
    // Discount further if the previous expansion has shown weak observed uplift. Never treat uplift as causal proof.
    if(lastPurchase?.augStart===reset.lastAugReset&&lastPurchase.nodeStart===reset.lastNodeReset&&
        isFiniteNumber(lastPurchase.baselineIncome)&&lastPurchase.baselineIncome>0&&
        isFiniteNumber(lastPurchase.estimatedExtraIncome)&&lastPurchase.estimatedExtraIncome>0&&
        now-lastPurchase.ts>=180000&&now-lastPurchase.ts<=600000&&s.ts-lastPurchase.ts>=120000&&
        isFiniteNumber(lastPurchase.networkRam)&&s.networkRam>lastPurchase.networkRam){
        result.observedUplift=s.conservativeIncomeRate-lastPurchase.baselineIncome;
        result.returnDiscount=0.5*Math.max(0.25,Math.min(1,result.observedUplift/lastPurchase.estimatedExtraIncome));
    }
    const estimatedExtraIncome=result.returnDiscount*s.conservativeIncomeRate*Math.min(marginalMoneyCapacity(s,addedRam),0.25);
    const paybackMs=1000*cost/estimatedExtraIncome;
    result.estimatedExtraIncome=estimatedExtraIncome;
    result.paybackMs=paybackMs;
    if(cost>(kind==="home"?0.50:0.10)*surplus)return deny("cash-fraction-limit");
    if(paybackMs>result.horizonMs)return deny("payback-too-long");
    return {...result,allow:true,reason:"estimated-payback-acceptable"};
}
export function observeInfrastructure(previous: InfrastructureObservation | null, s: InfrastructureObservation): InfrastructureObservation & {
    priorPressure: boolean; priorXpPressure: boolean; priorMoneyLanePressure: boolean; xpRate: number | null; incomeRate: number | null; conservativeIncomeRate: number | null;
} {
    const comparable=previous?.augStart===s.augStart&&previous?.nodeStart===s.nodeStart&&
        previous?.mode===s.mode&&previous?.pid===s.pid&&previous?.homeRam===s.homeRam&&
        previous?.networkRam===s.networkRam&&previous?.homeCores===s.homeCores&&s.ts-previous.ts>=45000&&s.ts-previous.ts<=150000;
    const incomeRate=comparable&&previous&&isFiniteNumber(s.hackingIncome)&&isFiniteNumber(previous.hackingIncome)&&
        s.hackingIncome>=previous.hackingIncome?(s.hackingIncome-previous.hackingIncome)*1000/(s.ts-previous.ts):null;
    const conservativeIncomeRate=isFiniteNumber(incomeRate)&&comparable&&previous&&isFiniteNumber(previous.incomeRate)?
        Math.min(incomeRate,previous.incomeRate):null;
    const xpRate=comparable&&previous&&isFiniteNumber(s.hackingXp)&&isFiniteNumber(previous.hackingXp)&&s.hackingXp>=previous.hackingXp?
        (s.hackingXp-previous.hackingXp)*1000/(s.ts-previous.ts):null;
    return {...s,priorPressure:!!(comparable&&previous.pressure),priorXpPressure:!!(comparable&&previous.xpPressure),priorMoneyLanePressure:!!(comparable&&previous.moneyLanePressure),xpRate,incomeRate,conservativeIncomeRate};
}
function readJson(ns: Pick<NS, 'read'>, file: string): unknown { try { const value: unknown = JSON.parse(ns.read(file) || "null"); return value; } catch { return null; } }
export function progressionReserve({existing, install, goal, reset, now}: {
    existing: unknown; install: InstallState | null; goal: InfrastructureGoal | null; reset: ResetInfo; now: number;
}): number {
    const batch = install?.lastAugReset === reset.lastAugReset ? Number(install.reservedPurchase) || 0 : 0;
    const victory = goal?.augStart === reset.lastAugReset && goal?.nodeStart === reset.lastNodeReset &&
        Number.isFinite(goal.ts) && now >= goal.ts && now - goal.ts <= 180000 ? Number(goal.cashRequired) || 0 : 0;
    // A cash-only conservative reserve; do not write global reserve.txt (the purchaser must be able to use it).
    return Math.max(0, Number(existing) || 0, batch, victory);
}
// In any node with a valid Red Pill funding goal, permanent investments may compete,
// but never spend an already fundable victory or an external protected batch.
export function redPillHomeInvestment({goal,snapshot:s,reset,now,lastPurchase,cash,reserve=0,cost,addedRam=0,homeRam,cores=null}: {
    goal: InfrastructureGoal | null; snapshot: InfrastructureSnapshot | null; reset: ResetInfo; now: number;
    lastPurchase: InfrastructurePurchase | null; cash: number; reserve?: number; cost: number; addedRam?: number;
    homeRam?: number; cores?: number | null;
}): (InfrastructureDecision & { reason: string; progressionReserve: number }) | null {
    if(goal?.kind!=="red-pill"||!goal.donationUnlocked||
        goal.nodeStart!==reset.lastNodeReset||goal.augStart!==reset.lastAugReset||
        !Number.isFinite(goal.ts)||now<goal.ts||now-goal.ts>180000||!(numLoose(goal.remainingRep)>0))return null;
    const gap=Math.max(0,Number(goal.cashRequired)-cash-Math.max(0,Number(goal.stocks)||0));
    const out={allow:false,reason:"red-pill-home-no-measured-return",gap,cost,progressionReserve:Math.max(0,reserve)};
    const deny=(reason: string)=>({...out,reason});
    if(!Number.isFinite(gap)||gap<=0)return deny("red-pill-already-fundable");
    if(!(cost>0&&cost<=cash-reserve&&cost<=cash*.5))return deny("red-pill-home-cash-limit");
    if(!s||s.nodeStart!==reset.lastNodeReset||s.augStart!==reset.lastAugReset||
        !Number.isFinite(s.ts)||now<s.ts||now-s.ts>150000||s.homeRam!==homeRam||
        (cores!==null&&s.homeCores!==cores))return deny("red-pill-home-stale-scheduler");
    if(lastPurchase?.nodeStart===reset.lastNodeReset&&lastPurchase.augStart===reset.lastAugReset&&
        (lastPurchase.ts>=s.ts||now-lastPurchase.ts<120000))return deny("red-pill-home-awaiting-observation");
    const income=num(s.conservativeIncomeRate),base=Math.max(income||0,Number(goal.netMoneyRate)||0);
    // Measure saturation of the money lane, not of the whole hybrid fleet.
    const lane=Number(s.moneyTarget)||num(s.networkRam);
    if(!(income>0&&base>0&&moneyLaneSaturated(s)))
        return deny("red-pill-home-no-sustained-money-pressure");
    const savedRam=cores===null?addedRam*Math.min(1,lane/num(s.networkRam)):
        Math.max(0,Number(s.homeWeakenRam)||0)/(cores+16);
    const extra=.5*income*Math.min(.25,savedRam/Math.max(1,num(s.productiveRam)));
    if(!(extra>0))return deny("red-pill-home-no-measured-return");
    const before=gap/base;
    const delay=60,after=delay+Math.max(0,gap+cost-base*delay)/(base+extra);
    const allow=before>delay&&before-after>=Math.max(30,before*.02)&&cost/extra<=3600;
    return {...out,allow,reason:allow?"red-pill-home-eta-improved":"red-pill-home-eta-not-improved",
        incomeRate:income,baseIncome:base,estimatedExtraIncome:extra,estimatedRamSaved:savedRam,
        beforeSeconds:before,afterSeconds:after,paybackMs:1000*cost/extra};
}

export interface CheckInfrastructureInputs {
    kind: string;
    cost: number;
    addedRam: number;
    cash: number;
    reserve?: number;
    homeRam?: number;
    networkRam?: number;
    homeRamTarget?: number;
    cashFraction?: number;
    incomeCap?: number;
    homeWealth?: { stocks: number };
}
export function checkInfrastructure(ns: NS,inputs: CheckInfrastructureInputs): InfrastructureDecision {
    const reset = ns.getResetInfo();
    const now = Date.now();
    const goal=readInfrastructureGoal(ns,infrastructureGoalFile);
    const reserve = progressionReserve({existing:inputs.reserve,
        install:readInstallState(ns,"/Temp/faction-manager-install-state.txt"),
        goal,reset,now});
    const install=readInstallState(ns,"/Temp/faction-manager-install-state.txt");
    const intent=readResetIntent(ns,"reset-intent.txt");
    if(inputs.kind==="home"&&inputs.homeWealth &&
        inputs.cost > Math.max(0,inputs.cash + Math.max(0,inputs.homeWealth.stocks))*.1)
        return {allow:false,reason:"home-wealth-limit",progressionReserve:reserve};
    if(inputs.kind==="cloud"&&((install?.lastAugReset===reset.lastAugReset&&num(install.installCountdown)>now)||
        (intent?.nodeStart===reset.lastNodeReset&&intent?.augStart===reset.lastAugReset)))
        return {allow:false,reason:"reset-imminent",progressionReserve:reserve};
    if(inputs.kind==="home"&&!(install?.lastAugReset===reset.lastAugReset&&num(install.installCountdown)>now)&&
        !(intent?.nodeStart===reset.lastNodeReset&&intent?.augStart===reset.lastAugReset)){
        const decision=redPillHomeInvestment({...inputs,goal,reset,now,
            reserve:progressionReserve({existing:inputs.reserve,install,goal:null,reset,now}),
            snapshot:readSnapshot(ns,infrastructureSnapshotFile),lastPurchase:readInfrastructurePurchase(ns,infrastructurePurchaseFile)});
        if(decision)return decision;
    }
    const sleeveGoal=readSleeveFunding(ns);
    if(inputs.kind==="home" && inputs.homeWealth &&
        !(install?.lastAugReset===reset.lastAugReset&&num(install.installCountdown)>now) &&
        !(intent?.nodeStart===reset.lastNodeReset&&intent?.augStart===reset.lastAugReset)){
        const sleeveFundable=!!sleeveGoal && Math.max(inputs.cash,Number(sleeveGoal.cash)||0)+
            Math.max(0,Number(sleeveGoal.stocks)||0)>=sleeveGoal.target;
        const decision=homeWealthPurchase({cost:inputs.cost,cash:inputs.cash,stocks:inputs.homeWealth.stocks,
            reserve,sleeveFundable});
        if(decision.allow)return decision;
        if(sleeveFundable||decision.reason==="home-wealth-liquidation-needed")return {...decision,progressionReserve:reserve};
    }
    if(["cloud","home"].includes(inputs.kind)&&Number.isFinite(inputs.addedRam)&&inputs.addedRam>0){
        const cheap=cashFractionPurchase({cost:inputs.cost,cash:inputs.cash,...(inputs.cashFraction===undefined?{}:{fraction:inputs.cashFraction}),reserve,sleeveGoal});
        if(cheap.allow)return cheap;
        if(cheap.reason==="sleeve-purchase-fundable")return {...cheap,progressionReserve:reserve};
    }
    if(sleeveGoal&&["cloud","home"].includes(inputs.kind)){
        if(inputs.kind==="cloud"&&(!(num(inputs.incomeCap)>0)||inputs.cost>=num(inputs.incomeCap)))
            return {allow:false,reason:"income-cap",progressionReserve:reserve};
        return sleeveRamInvestment({...inputs,goal:sleeveGoal,reset,now,
            snapshot:readSnapshot(ns,infrastructureSnapshotFile),lastPurchase:readInfrastructurePurchase(ns,infrastructurePurchaseFile)});
    }
    if(inputs.kind==="cloud"&&isFiniteNumber(inputs.incomeCap)&&inputs.incomeCap>0){
        const allow=incomePurchaseAllowed(inputs.cost,inputs.incomeCap,inputs.cash,reserve)&&
            Number.isFinite(inputs.addedRam)&&inputs.addedRam>0;
        return {allow,reason:allow?"income-fraction-purchase":"income-cap-or-reserve",
            progressionReserve:reserve,incomeCap:inputs.incomeCap};
    }
    return {...evaluateInfrastructure({...inputs, reserve, reset, now,
        snapshot:readSnapshot(ns,infrastructureSnapshotFile), lastPurchase:readInfrastructurePurchase(ns,infrastructurePurchaseFile)}),
        progressionReserve:reserve};
}
export async function markInfrastructurePurchase(ns: NS,kind: string,cost: number,roi: InfrastructureDecision | null = null): Promise<void> {
    const reset=ns.getResetInfo(),s=readSnapshot(ns,infrastructureSnapshotFile);
    await ns.write(infrastructurePurchaseFile,JSON.stringify({ts:Date.now(),nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,kind,cost,
        baselineIncome:roi?.incomeRate??null,estimatedExtraIncome:roi?.estimatedExtraIncome??null,networkRam:s?.networkRam??null,
        sleeveSampleTs:roi?.sleeveSampleTs??null,sleeveSampleSpend:roi?.sleeveSampleSpend??null,
        sleeveSampleAddedRam:roi?.sleeveSampleAddedRam??null,sleeveSampleCount:roi?.sleeveSampleCount??null}),"w");
}

const infrastructureLeaseFile="/Temp/infrastructure-purchase-lease.txt";
export async function claimInfrastructurePurchase(ns: NS): Promise<boolean> {
    const reset=ns.getResetInfo(), now=Date.now(), prior=readInfrastructureLease(ns,infrastructureLeaseFile);
    if(prior?.augStart===reset.lastAugReset&&prior.nodeStart===reset.lastNodeReset&&prior.until>now)return false;
    const lease={pid:ns.pid,nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,until:now+120000};
    await ns.write(infrastructureLeaseFile,JSON.stringify(lease),"w");
    return readInfrastructureLease(ns,infrastructureLeaseFile)?.pid===ns.pid;
}
export function releaseInfrastructurePurchase(ns: NS): void {
    if(readInfrastructureLease(ns,infrastructureLeaseFile)?.pid===ns.pid)ns.rm(infrastructureLeaseFile);
}
// Bitburner 3.0.1 production formulas. Cash valuation excludes speculative hash uses.
export function hacknetProduction({level,ram,cores,ramUsed=0}: { level: number; ram: number; cores: number; ramUsed?: number },hashServers: boolean,multiplier: number): number {
    if(![level,ram,cores,ramUsed,multiplier].every(Number.isFinite)||level<1||ram<1||cores<1||multiplier<=0)return 0;
    return hashServers?
        .001*level*1.07**Math.log2(ram)*(1+(cores-1)/5)*Math.max(0,1-ramUsed/ram)*multiplier:
        1.5*level*1.035**(ram-1)*(cores+5)/6*multiplier;
}
export function chooseHacknetInvestment<T extends HacknetOffer>({offers,cash,cap,hashServers,horizonSeconds,incomeCap=0}: {
    offers: readonly T[]; cash: number; cap: number; hashServers: boolean; horizonSeconds: number; incomeCap?: number;
}): (T & {income: number; payoffSeconds: number; reason?: string}) | null {
    const cheap = incomeCap>0;
    if(!Number.isFinite(cash)||cash<=0||!(cap>0)||!(horizonSeconds>0))return null;
    return offers.flatMap((o): Array<T & {income: number; payoffSeconds: number; reason?: string}>=>{
        if(!Number.isFinite(o.cost)||o.cost<=0||o.cost>Math.min(cash,cap)||!Number.isFinite(o.production)||o.production<=0)return [];
        const income=o.production*(hashServers?250000:1),payoffSeconds=o.cost/income;
        return cheap ? (o.cost<incomeCap&&(hashServers||payoffSeconds<=horizonSeconds)?[{...o,income,payoffSeconds,reason:"income-fraction-purchase"}]:[]) :
            payoffSeconds<=horizonSeconds?[{...o,income,payoffSeconds}]:[];
    }).sort((a,b)=>a.payoffSeconds-b.payoffSeconds||a.cost-b.cost)[0]??null;
}

// At a committed reset, protect the selected concrete batch first. Evaluate a single
// permanent RAM doubling against the cash held BEFORE the batch, not its NF leftovers.
export function evaluateResetHomeRam({cash,protectedCost=0,cost,homeRam,reset,snapshot,lastPurchase,now}: {
    cash: number; protectedCost?: number; cost: number; homeRam: number; reset: ResetInfo;
    snapshot: InfrastructureSnapshot | null; lastPurchase: InfrastructurePurchase | null; now: number;
}): InfrastructureEvaluation {
    if(![cash,protectedCost,cost,homeRam].every(Number.isFinite)||protectedCost<0||cost<=0||homeRam<=0||homeRam>=2**30)
        return {allow:false,reason:"invalid-reset-ram-quote"};
    if(cash-protectedCost<cost)return {allow:false,reason:"protected-batch"};
    if(lastPurchase?.nodeStart===reset.lastNodeReset&&lastPurchase?.augStart===reset.lastAugReset&&
        now>=lastPurchase.ts&&now-lastPurchase.ts<120000)return {allow:false,reason:"recent-expansion"};
    // The reset sweeps every unprotected dollar into optional augs/NF that are gone after the next
    // install. Permanent home RAM within the AGENTS.md 10% cap beats that even without a money-lane ROI
    // (e.g. BN9 World Daemon hybrid XP: $1.5T swept at 13:16Z on 2026-12-07 while 4->8TB at $158.6b was refused).
    if(cost<=.10*(cash-protectedCost))return {allow:true,reason:"reset-surplus-permanent-ram"};
    return evaluateInfrastructure({kind:"home",snapshot,reset,now,lastPurchase,cost,addedRam:homeRam,cash,reserve:protectedCost,homeRam});
}
export function checkResetHomeRam(ns: NS, inputs: Omit<Parameters<typeof evaluateResetHomeRam>[0], 'reset' | 'now' | 'snapshot' | 'lastPurchase'>): InfrastructureEvaluation {
    return evaluateResetHomeRam({...inputs,reset:ns.getResetInfo(),now:Date.now(),
        snapshot:readSnapshot(ns,infrastructureSnapshotFile),lastPurchase:readInfrastructurePurchase(ns,infrastructurePurchaseFile)});
}

export function homeWeakThreads(threads: number,cores: number): number {
    if(!Number.isSafeInteger(threads)||threads<1||!Number.isFinite(cores)||cores<1)return threads;
    return Math.max(1,Math.ceil(threads/(1+(cores-1)/16)));
}
export const corePurchaseFile="/Temp/home-core-last-purchase.txt";
export function evaluateHomeCore({cash,reserve=0,protectedCost=0,cost,cores,snapshot:s,reset,now,lastCore,sleeveGoal=null,cashFraction=0}: {
    cash: number; reserve?: number; protectedCost?: number; cost: number; cores: number;
    snapshot: InfrastructureSnapshot | null; reset: ResetInfo; now: number; lastCore: HomeCorePurchase | null;
    sleeveGoal?: SleeveFundingGoal | null; cashFraction?: number;
}): InfrastructureDecision {
    const out: InfrastructureDecision & { cores: number; cost: number; estimatedRamSaved: number | null; estimatedExtraIncome: number | null; paybackMs: number | null; homeWeakenRam: number | null; homeGrowRam: number | null } = {allow:false,reason:null,cores,cost,homeWeakenRam:s?.homeWeakenRam??null,homeGrowRam:s?.homeGrowRam??null,
        estimatedRamSaved:null,estimatedExtraIncome:null,paybackMs:null};
    const deny=(reason: string)=>({...out,reason});
    if(![cash,reserve,protectedCost,cost,cores].every(Number.isFinite)||cost<=0||cores<1||cores>=8)return deny("invalid-or-max-core");
    const cheap=cashFractionPurchase({cost,cash,fraction:cashFraction,reserve:Math.max(reserve,protectedCost),sleeveGoal});
    if(cheap.allow)return {...out,...cheap};
    if(cheap.reason==="sleeve-purchase-fundable")return {...out,...cheap};
    const surplus=cash-Math.max(0,reserve,protectedCost);
    if(!sleeveGoal&&surplus<cost)return deny("protected-cash");
    if(lastCore?.nodeStart===reset.lastNodeReset&&lastCore?.augStart===reset.lastAugReset&&now-lastCore.ts<120000)return deny("recent-core-upgrade");
    if(!s||s.nodeStart!==reset.lastNodeReset||s.augStart!==reset.lastAugReset||!Number.isFinite(s.ts)||now<s.ts||now-s.ts>150000||s.homeCores!==cores)
        return deny("stale-or-mismatched-sample");
    if(s.mode==="xp"||!(isFiniteNumber(s.homeWeakenRam)&&s.homeWeakenRam>0)||!(isFiniteNumber(s.networkRam)&&s.networkRam>0))return deny("no-measured-home-weaken-work");
    const income=s.conservativeIncomeRate;
    if(!(isFiniteNumber(income)&&income>0))return deny("no-stable-hacking-income");
    if(typeof s.moneyLanePressure==="boolean"&&!moneyLaneSaturated(s))return deny("no-sustained-productive-pressure");
    // Only credit weaken capacity we actually reduce, not speculative grow speedup.
    const estimatedRamSaved=s.homeWeakenRam/(cores+16);
    const estimatedExtraIncome=.5*income*estimatedRamSaved/Math.max(1,Number(s.productiveRam)||s.networkRam);
    const paybackMs=1000*cost/estimatedExtraIncome;
    out.estimatedRamSaved=estimatedRamSaved;
    out.estimatedExtraIncome=estimatedExtraIncome;
    out.paybackMs=paybackMs;
    if(sleeveGoal)return {...out,...sleeveInvestmentDecision({goal:sleeveGoal,cash,cost,
        extraIncome:estimatedExtraIncome,baseIncome:income})};
    if(cost>.30*surplus)return deny("cash-fraction-limit");
    if(paybackMs>3600000)return deny("payback-too-long");
    return {...out,allow:true,reason:"estimated-core-payback-acceptable"};
}
export async function tryUpgradeHomeCore(ns: NS,query: InfrastructureQuery,{reserve=0,protectedCost=0,resetMode=false,cashFraction=0,cashOnly=false,record=(_event: string,_fields: object)=>{}}: {
    reserve?: number; protectedCost?: number; resetMode?: boolean; cashFraction?: number; cashOnly?: boolean;
    record?: (event: string, fields: object) => void;
} = {}): Promise<boolean> {
    let locked=false;
    try{
        const reset=ns.getResetInfo(),s=readSnapshot(ns,infrastructureSnapshotFile),lastCore=readHomeCorePurchase(ns,corePurchaseFile);
        const current=await query(ns,'[ns.getServer("home").cpuCores,ns.singularity.getUpgradeHomeCoresCost()]',
            '/Temp/home-core-upgrade-quote-v1.txt');
        if (!isHomeCoreQuote(current)) return false;
        const [cores,cost]=current;
        const evaluate=(): InfrastructureDecision=>{
            if(!resetMode&&!cashOnly){
                const last=readInfrastructurePurchase(ns,infrastructurePurchaseFile),t=Date.now();
                if(last?.nodeStart===reset.lastNodeReset&&last?.augStart===reset.lastAugReset&&
                    (last.ts>=(s?.ts??0)||t-last.ts<120000))
                    return {allow:false,reason:"observing-previous-upgrade",cores,cost};
                if(s&&s.homeRam!==ns.getServerMaxRam("home"))
                    return {allow:false,reason:"capacity-changed",cores,cost};
            }
            if(!resetMode&&cores<8){
                const t=Date.now(),install=readInstallState(ns,"/Temp/faction-manager-install-state.txt"),intent=readResetIntent(ns,"reset-intent.txt");
                if(!(install?.lastAugReset===reset.lastAugReset&&num(install.installCountdown)>t)&&
                    !(intent?.nodeStart===reset.lastNodeReset&&intent?.augStart===reset.lastAugReset)){
                    const decision=redPillHomeInvestment({goal:readInfrastructureGoal(ns,infrastructureGoalFile),snapshot:s,reset,now:t,
                        lastPurchase:readInfrastructurePurchase(ns,infrastructurePurchaseFile),cash:ns.getServerMoneyAvailable("home"),
                        reserve:Math.max(protectedCost,progressionReserve({existing:Math.max(reserve,Number(ns.read("reserve.txt"))||0),install,goal:null,reset,now:t})),
                        cost,cores,homeRam:ns.getServerMaxRam("home")});
                    if(decision)return decision;
                }
            }
            return evaluateHomeCore({cash:ns.getServerMoneyAvailable("home"),reserve:resetMode?reserve:progressionReserve({
            existing:Math.max(reserve,Number(ns.read("reserve.txt"))||0),install:readInstallState(ns,"/Temp/faction-manager-install-state.txt"),
            goal:readInfrastructureGoal(ns,infrastructureGoalFile),reset,now:Date.now()}),protectedCost,cost,cores,snapshot:s,reset,now:Date.now(),lastCore,sleeveGoal:resetMode?null:readSleeveFunding(ns),cashFraction:resetMode?0:cashFraction});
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
            existing:Math.max(reserve,Number(ns.read("reserve.txt"))||0),install:readInstallState(ns,"/Temp/faction-manager-install-state.txt"),
            goal:readInfrastructureGoal(ns,infrastructureGoalFile),reset,now:Date.now()}));
        const success=await query(ns,'ns.getServer("home").cpuCores===ns.args[0] && ns.singularity.getUpgradeHomeCoresCost()<=ns.args[1] && ns.getServerMoneyAvailable("home")-ns.args[2]>=ns.args[1] && (!ns.args[3]||ns.args[1]<ns.getServerMoneyAvailable("home")*ns.args[3]) && ns.singularity.upgradeHomeCores()','/Temp/home-core-upgrade-purchase-v1.txt',[cores,cost,protectedCash,decision.reason==="cash-fraction-purchase"?cashFraction:0]);
        if(!success){record("home_core_evaluation",{...decision,allow:false,reason:"purchase-failed"});return false;}
        await ns.write(corePurchaseFile,JSON.stringify({ts:Date.now(),nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,cores:cores+1,cost}),"w");
        if(decision.reason!=="cash-fraction-purchase")await markInfrastructurePurchase(ns,"home-core",cost,decision);
        record("home_core_upgrade",{...decision,previousCores:cores,cores:cores+1});
        return true;
    }catch(e){record("home_core_evaluation",{reason:"error",error:String(e)});return false;}
    finally{if(locked)releaseInfrastructurePurchase(ns);}
}

// Home-only sharing uses a short lease; active shares already count in used RAM.
export const homeShareLeaseFile="/Temp/home-faction-share-lease.txt";
export interface DirectRepTarget { status?: unknown; method?: unknown; factionName?: unknown; updated?: unknown; remainingRep?: unknown }
export interface HomeShareLease { faction?: unknown; updated?: unknown; pendingRam?: unknown }
export function activeDirectRepTarget(t: DirectRepTarget | null | undefined,now: number): t is DirectRepTarget & { factionName: string; updated: number } {
    return t?.status==="active"&&t.method==="direct-work"&&typeof t.factionName==="string"&&
        isFiniteNumber(t.updated)&&now>=t.updated&&now-t.updated<=20000&&numLoose(t.remainingRep)>0;
}
export function homeSharePlan({homeRam,workerRam,fraction,freeRam,helperReserve,existingThreads=0,manualThreads=0}: {
    homeRam: number; workerRam: number; fraction: number; freeRam: number; helperReserve: number; existingThreads?: number; manualThreads?: number;
}): { targetThreads: number; launchThreads: number; pendingRam: number } {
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
export function pendingHomeShareRam(lease: HomeShareLease | null | undefined,target: DirectRepTarget | null | undefined,now: number): number {
    return activeDirectRepTarget(target,now)&&lease?.faction===target.factionName&&
        isFiniteNumber(lease.updated)&&now>=lease.updated&&now-lease.updated<=30000&&
        isFiniteNumber(lease.pendingRam)&&lease.pendingRam>0?lease.pendingRam:0;
}

// Live hybrid scheduler: allocation applies to usable hacking RAM after helpers/sharing.
export const hybridCashGoalFile="/Temp/hybrid-cash-goal.txt";
export interface HybridAllocation {
    fraction: number; desired: number; coverage: number | null; wealth: number; target: number; passivePerSecond: unknown;
    reason?: string;
    bn3?: { cap: number; moneyRate: number; xpRate: number; skillSeconds: number | null; cashSeconds: number | null };
}
export function hybridMoneyFraction({cash,stocks=0,cashRequired,passivePerSecond=0,urgentXp=false,previous=null,sleeveFunding=false}: {
    cash: unknown; stocks?: unknown; cashRequired: unknown; passivePerSecond?: unknown; urgentXp?: boolean;
    previous?: number | null; sleeveFunding?: boolean;
}): HybridAllocation {
    const wealth=Math.max(0,Number(cash)||0)+Math.max(0,Number(stocks)||0);
    const target=Math.max(0,Number(cashRequired)||0);
    const passive=Math.max(0,Number(passivePerSecond)||0)*60;
    const coverage=target>0?Math.min(1,(wealth+Math.min(target*.25,passive))/target):null;
    let desired=coverage===null?.5:.9-.8*coverage;
    if(urgentXp)desired=Math.min(desired,.1+.4*(1-(coverage??.5)));
    if(sleeveFunding)desired=.9;
    desired=Math.max(.1,Math.min(.9,desired));
    const fraction=isFiniteNumber(previous)?Math.max(previous-.1,Math.min(previous+.1,desired)):desired;
    return {fraction:Math.max(.1,Math.min(.9,fraction)),desired,coverage,wealth,target,passivePerSecond};
}
export interface HybridHostUsage { name: string; capacity: number; used: number; money: number; xp: number }
export interface HybridRamBudget {
    capacity: number; money: number; xp: number; free: number; budget: number; moneyTarget: number; xpTarget: number;
    moneyAllowance: number; reservations: Map<string, number>; allowances: Map<string, number>;
}
export function hybridRamBudget({hosts,moneyFraction,hasXpTarget=true,utilization=.95}: {
    hosts: readonly HybridHostUsage[]; moneyFraction: number; hasXpTarget?: boolean; utilization?: number;
}): HybridRamBudget {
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
    const reservations=new Map<string, number>();
    for(const h of [...hosts].sort((a,b)=>(a.capacity-a.used)-(b.capacity-b.used))){
        const amount=Math.min(withheld,Math.max(0,h.capacity-h.used));
        if(amount>0){reservations.set(h.name,amount);withheld-=amount;}
    }
    const allowances=new Map(hosts.map(h=>[h.name,Math.max(0,h.capacity-h.used-(reservations.get(h.name)||0))]));
    return {capacity,money,xp,free,budget,moneyTarget,xpTarget,moneyAllowance,reservations,allowances};
}
export function hybridXpLaunchDue({now,lastLaunch,waveEnd,maxGap=5000,minGap=1000}: {now: number; lastLaunch: number; waveEnd: number; maxGap?: number; minGap?: number}): boolean {
    const since=now-(Number(lastLaunch)||0);
    return since>=maxGap||(since>=minGap&&now>=(Number(waveEnd)||0));
}
export function hybridXpAllowance({free,capacity,xp,xpTarget,moneyAfter,moneyTarget,moneyDemand}: {
    free: number; capacity: number; xp: number; xpTarget: number; moneyAfter: number; moneyTarget: number; moneyDemand: boolean;
}): number {
    const idle=Math.max(0,free-capacity*.05);
    // Do not repeatedly lend RAM that a blocked money pipeline is waiting to claim.
    const canLend=!moneyDemand||moneyAfter>=moneyTarget*.95;
    return canLend?idle:Math.min(idle,Math.max(0,xpTarget-xp));
}

// A fresh, cycle-specific goal is published by autopilot only after victory.
export const sleeveFundingFile="/Temp/bn10-sleeve-funding.txt";
export interface SleeveFundingGoal {
    nodeStart: number; augStart: number; ts: number; target: number;
    cash?: unknown; stocks?: unknown; rate?: unknown; rateAt?: unknown;
    anchorTs?: unknown; anchorIncome?: unknown; anchorWealth?: unknown;
}
function isSleeveFundingGoal(value: unknown): value is SleeveFundingGoal {
    return isRecord(value) && typeof value["nodeStart"] === "number" && typeof value["augStart"] === "number" &&
        typeof value["ts"] === "number" && typeof value["target"] === "number";
}
export function readSleeveFunding(ns: Pick<NS, 'read' | 'getResetInfo'>): SleeveFundingGoal | null {
    const r=ns.getResetInfo(),g=readJson(ns,sleeveFundingFile),now=Date.now();
    return r.currentNode===10&&isSleeveFundingGoal(g)&&g.nodeStart===r.lastNodeReset&&g.augStart===r.lastAugReset&&
        Number.isFinite(g.ts)&&now>=g.ts&&now-g.ts<=120000&&Number.isFinite(g.target)&&g.target>0?g:null;
}
export interface ObservedSleeveFunding {
    nodeStart: number; augStart: number; ts: number; target: number; cash: number; stocks: number;
    anchorTs: number; anchorIncome: number; anchorWealth: unknown; rate: unknown; rateAt: unknown;
}
export function observeSleeveFunding(prior: SleeveFundingGoal | null | undefined,{reset,now,target,cash,stocks,income}: {
    reset: ResetInfo; now: number; target: number; cash: number; stocks: number; income: object | null | undefined;
}): ObservedSleeveFunding {
    const priorAnchorTs=prior?.anchorTs,priorAnchorIncome=prior?.anchorIncome;
    const valid=prior?.nodeStart===reset.lastNodeReset&&prior?.augStart===reset.lastAugReset&&
        isFiniteNumber(priorAnchorTs)&&now>=priorAnchorTs&&isFiniteNumber(priorAnchorIncome);
    const gross=currentIncome(income),wealth=cash+stocks;
    const g: ObservedSleeveFunding={nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,ts:now,target,cash,stocks,
        anchorTs:valid&&isFiniteNumber(priorAnchorTs)?priorAnchorTs:now,anchorIncome:valid&&isFiniteNumber(priorAnchorIncome)?priorAnchorIncome:gross,
        anchorWealth:valid?prior?.anchorWealth:wealth,rate:valid?prior?.rate:null,rateAt:valid?prior?.rateAt:null};
    if(now-g.anchorTs>=60000){
        const secs=(now-g.anchorTs)/1000;
        g.rate=Math.max(0,(gross-g.anchorIncome)/secs,(wealth-numLoose(g.anchorWealth))/secs);
        g.rateAt=now;g.anchorTs=now;g.anchorIncome=gross;g.anchorWealth=wealth;
    }
    if(!isFiniteNumber(g.rateAt)||now-g.rateAt>180000)g.rate=null;
    return g;
}
export function sleeveInvestmentDecision({goal,cash,cost,extraIncome,baseIncome,delaySeconds=60}: {
    goal: SleeveFundingGoal | null | undefined; cash: number; cost: number; extraIncome: number; baseIncome?: number; delaySeconds?: number;
}): InfrastructureDecision & { reason: string } {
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
        beforeSeconds:before,afterSeconds:after,paybackMs:1000*cost/extraIncome,...(baseIncome===undefined?{}:{incomeRate:baseIncome})};
}
export function sleeveRamInvestment({goal,snapshot:s,reset,now,lastPurchase,kind,cost,addedRam,cash,homeRam}: {
    goal: SleeveFundingGoal | null; snapshot: InfrastructureSnapshot | null; reset: ResetInfo; now: number;
    lastPurchase: InfrastructurePurchase | null; kind: string; cost: number; addedRam: number; cash: number; homeRam?: number;
}): InfrastructureDecision & { progressionReserve: number } {
    const deny=(reason: string)=>({allow:false,reason,progressionReserve:0});
    if(!goal||!s||s.nodeStart!==reset.lastNodeReset||s.augStart!==reset.lastAugReset||
        !Number.isFinite(s.ts)||now<s.ts||now-s.ts>150000||s.homeRam!==homeRam&&kind==="home")
        return deny("sleeve-funding-stale-scheduler");
    const conservativeIncomeRate=num(s.conservativeIncomeRate);
    if(!(num(s.networkRam)>0&&(moneyLaneSaturated(s)||(typeof s.moneyLanePressure!=="boolean"&&num(s.productiveUtilization)>=.70))&&conservativeIncomeRate>0&&addedRam>0))
        return deny("sleeve-funding-no-measured-money-pressure");
    const recent=lastPurchase?.nodeStart===reset.lastNodeReset&&lastPurchase.augStart===reset.lastAugReset&&lastPurchase.ts>=s.ts;
    const sameBatch=recent&&kind==="cloud"&&lastPurchase.kind==="cloud"&&lastPurchase.sleeveSampleTs===s.ts;
    if(recent&&!sameBatch)return deny("sleeve-funding-awaiting-fresh-sample");
    const priorRam=sameBatch?Number(lastPurchase.sleeveSampleAddedRam)||0:0;
    const priorCost=sameBatch?Number(lastPurchase.sleeveSampleSpend)||0:0;
    const count=sameBatch?Number(lastPurchase.sleeveSampleCount)||0:0;
    if(count>=4||priorRam>=.25*num(s.networkRam))return deny("sleeve-funding-expansion-window-full");
    const estimate=(ram: number)=>.5*conservativeIncomeRate*Math.min(.25,marginalMoneyCapacity(s,ram));
    const totalRam=priorRam+addedRam,totalCost=priorCost+cost;
    const extra=estimate(totalRam)-estimate(priorRam);
    // A maximum of four cloud purchases against one sample; the aggregate
    // investment must meet the same cash-risk and ETA rules as each purchase.
    if(priorCost>0&&!sleeveInvestmentDecision({goal,cash:cash+priorCost,cost:totalCost,
        extraIncome:estimate(totalRam),baseIncome:conservativeIncomeRate}).allow)
        return deny("sleeve-funding-aggregate-eta-not-improved");
    const decision=sleeveInvestmentDecision({goal,cash,cost,extraIncome:extra,
        baseIncome:conservativeIncomeRate+estimate(priorRam)});
    return {...decision,progressionReserve:0,sleeveSampleTs:s.ts,sleeveSampleSpend:totalCost,
        sleeveSampleAddedRam:totalRam,sleeveSampleCount:count+1};
}

// Conservative rolling controller. Change density only at admission, never
// rewrite existing workers. Late observations and incomplete batches back off.
export interface HybridDensity { spacing: number; cap: number; at: number; quietSince: number; backoffs: number }
export function tuneHybridDensity(previous: HybridDensity | null,{now,pressure=false,late=0,failures=0,regressions=0,loopMs=0,homeRam=0,explicitSpacing=null,explicitCap=null}: {
    now: number; pressure?: boolean; late?: number; failures?: number; regressions?: number; loopMs?: number; homeRam?: number;
    explicitSpacing?: number | null; explicitCap?: number | null;
}): HybridDensity {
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
export function rollingBatchPlan({now,queueDelay,duration,spacing,cap,active=0,lastEnd=0,lastSpacing=spacing,maxPerPass=12}: {
    now: number; queueDelay: number; duration: number; spacing: number; cap: number; active?: number; lastEnd?: number;
    lastSpacing?: number; maxPerPass?: number;
}): { count: number; start: number; horizon?: number } {
    if(![now,queueDelay,duration,spacing,cap,active,lastEnd,lastSpacing,maxPerPass].every(Number.isFinite)||duration<=0||spacing<=0||cap<=0)return {count:0,start:0};
    const start=Math.ceil(Math.max(now+queueDelay,lastEnd>0?lastEnd+Math.max(spacing,lastSpacing)/4-duration:0));
    const horizon=now+queueDelay+duration+Math.max(spacing*2,4000);
    const count=Math.max(0,Math.min(Math.floor(cap-active),Math.floor(maxPerPass),1+Math.floor((horizon-(start+duration))/spacing)));
    return {start,count,horizon};
}
export function hybridReclaimPlan({workers,xpRam,xpTarget,moneyRam,moneyTarget,free,capacity}: {
    workers: readonly { pid: number; ram: number }[]; xpRam: number; xpTarget: number; moneyRam: number; moneyTarget: number;
    free: number; capacity: number;
}): { pids: number[]; reclaimed: number; deficit: number; missing: number } {
    const deficit=Math.max(0,moneyTarget-moneyRam);
    const missing=Math.max(0,deficit-Math.max(0,free-capacity*.05));
    const budget=Math.min(missing,Math.max(0,xpRam-xpTarget));
    let reclaimed=0;const pids: number[]=[];
    for(const w of [...workers].sort((a,b)=>a.ram-b.ram||a.pid-b.pid)){
        if(reclaimed>=budget||w.ram>xpRam-xpTarget-reclaimed)continue;
        if(!Number.isFinite(w.ram)||w.ram<=0||!Number.isSafeInteger(w.pid)||w.pid<=0)continue;
        pids.push(w.pid);reclaimed+=w.ram;
    }
    return {pids,reclaimed,deficit,missing};
}

// Conservative packer for one admission window. Hack/grow must fit on one
// host; weaken can split. Round split chunks to whole worker threads.
export function fitHybridBatches({freeRam,jobs,weakCost,limit}: {
    freeRam: readonly number[]; jobs: readonly { ram: number; split: boolean }[]; weakCost: number; limit: number;
}): number {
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
            for(let i=0;i<free.length;i++)if(num(free[i])>=job.ram&&(idx===-1||num(free[i])<num(free[idx])))idx=i;
            if(idx===-1)return batches;
            free[idx]=num(free[idx])-job.ram;
        }
        for(const job of split){
            let threads=Math.ceil(job.ram/weakCost-1e-8);
            // largest first, as in the real split-weaken executor.
            free.sort((a,b)=>b-a);
            for(let i=0;i<free.length&&threads>0;i++){
                const take=Math.min(threads,Math.floor(num(free[i])/weakCost));
                free[i]=num(free[i])-take*weakCost;threads-=take;
            }
            if(threads>0)return batches;
        }
    }
    return batches;
}

/** Missing optional numbers become NaN, which compares and computes exactly like `undefined`. */
function num(value: number | null | undefined): number {
    return value ?? Number.NaN;
}
/** An unvalidated JSON field coerced exactly as JavaScript arithmetic would coerce it. */
function numLoose(value: unknown): number {
    return typeof value === "number" ? value : Number(value);
}

/**
 * Set up and run a corporation. Note that access to the corporation API costs tons of RAM.
 *
 * TODO: Make daemon.js reserve memory for a corporate script to run someplace if we have enough RAM.
 */
<<<<<<< HEAD
import { argsSchema } from './corporation-options.js';
import { formatMoney, formatNumberShort, getActiveSourceFiles, getStocksValue, getFilePath } from './helpers.js';
// Formatting for money and big numbers.
const mf = (n) => formatMoney(n, 6, 2);
const nf = (n) => formatNumberShort(n, 3);
const _ = Reflect.get(globalThis, '_'); // lodash
// Global constants
const version = '2026-07-16-funding-warehouse-guard.1';
const initialProductDivisionCount = 2; // One material division to bootstrap, then one product division to scale funding.
const minimumProductInvestment = 2e9;
=======

import { argsSchema } from './corporation-options.js';
import { bn3EarlyIpo } from './victory-policy.js';
import { formatMoney, formatNumberShort, getActiveSourceFiles, getStocksValue, getFilePath, getNsDataThroughFile } from './helpers.js';

// Formatting for money and big numbers.
const mf = (n) => formatMoney(n, 6, 2);
const nf = (n) => formatNumberShort(n, 3);
const _ = globalThis._; // lodash
/** @typedef {import('./index.js').NS} NS */
/** @typedef {import('./index.js').Division} Division */
/** @typedef {import('./index.js').CorporationInfo} CorporationInfo */

// Global constants
const version = '2026-12-03-bn3-focused-growth.8';
const initialProductDivisionCount = 2; // One material division to bootstrap, then one product division to scale funding.
const minimumProductInvestment = 2e9;

>>>>>>> origin/main
const bonusMaterials = ['Hardware', 'Robots', 'AI Cores', 'Real Estate'];
const materialSizes = { Water: 0.05, Ore: 0.01, Minerals: 0.04, Food: 0.03, Plants: 0.05, Metal: 0.1, Hardware: 0.06, Chemicals: 0.05, Drugs: 0.02, Robots: 0.5, 'AI Cores': 0.1, 'Real Estate': 0.005 };
const allMaterials = ['Water', 'Ore', 'Minerals', 'Food', 'Plants', 'Metal', 'Hardware', 'Chemicals', 'Drugs', 'Robots', 'AI Cores', 'Real Estate'];
// Map of material (by name) to their sizes (how much space it takes in warehouse)
const unlocks = ['Export', 'Smart Supply', 'Market Research - Demand', 'Market Data - Competition', 'Shady Accounting', 'Government Partnership', 'Warehouse API', 'Office API'];
const upgrades = ['Smart Factories', 'Smart Storage', 'Wilson Analytics', 'Nuoptimal Nootropic Injector Implants', 'Speech Processor Implants', 'Neural Accelerators', 'FocusWires', 'ABC SalesBots', 'Project Insight'];
const cities = ['Aevum', 'Chongqing', 'Sector-12', 'New Tokyo', 'Ishima', 'Volhaven'];
const hqCity = 'Aevum'; // Our production industries will need a headquarters. It doesn't matter which city we use, AFAICT.
const jobs = ['Operations', 'Engineer', 'Research & Development', 'Management', 'Business']; // Interns are deliberately excluded from production assignments.
const clearableJobs = ['Intern', ...jobs];
const industryAliases = { Agriculture: 'Agriculture', 'Real Estate': 'Real Estate', Computer: 'Computer Hardware', Food: 'Restaurant', Utilities: 'Water Utilities', RealEstate: 'Real Estate' };
const employeeWellnessThreshold = 0.9995;
const revenueGrowthSoftcap = 1e21;
const lateGameCatchUpOfficeSize = 180;
const lateGameBaseOfficeSizeLimit = 1000;
const lateGameMaxOfficeSizeLimit = 10000;
const historyLogFile = '/Temp/corporation-history.txt';
const corporationDivisionMultipliers = [1, 0.9, 1, 1, 0.75, 0.8, 0.8, 0, 0.8, 0.9, 0.9, 0.5, 0.4, 0.8];
const startupIndustryOrder = ['Refinery', 'Chemical', 'Agriculture', 'Fishing', 'Water Utilities', 'Mining'];
const preferredIndustryOrder = ['Tobacco', 'Software', 'Restaurant', 'Pharmaceutical', 'Computer Hardware', 'Real Estate', 'Robotics', 'Healthcare', 'Agriculture', 'Chemical', 'Refinery', 'Fishing', 'Water Utilities', 'Mining'];
const commonResearchPlan = [
    'Hi-Tech R&D Laboratory',
    'AutoBrew',
    'AutoPartyManager',
    'Market-TA.I',
    'Market-TA.II',
];
const growthResearchPlan = [
    'Drones',
    'Drones - Assembly',
    'Self-Correcting Assemblers',
    'Overclock',
    'Automatic Drug Administration',
    'CPH4 Injections',
    'Drones - Transport',
    'Go-Juice',
    'Sti.mu',
];
<<<<<<< HEAD
class Industry {
    name;
    factors;
    reqMats;
    prodMats;
    makesProducts;
    startupCost;
    materialBonusPerSqMeter;
    scaledMaterialBonus;
    constructor(name, robFac = 0.0, aiFac = 0.0, advFac = 0.0, sciFac = 0.0, hwFac = 0.0, reFac = 0.0, reqMats = {}, prodMats = [], makesProducts = false, startupCost = 0) {
=======

// Classes here, since we want to use Industry shortly.
class Industry {
    constructor(name = '', robFac = 0.0, aiFac = 0.0, advFac = 0.0, sciFac = 0.0, hwFac = 0.0, reFac = 0.0, reqMats = {}, prodMats = [], makesProducts = false, startupCost = 0) {
>>>>>>> origin/main
        this.name = name;
        this.factors = {
            Hardware: hwFac,
            Robots: robFac,
            'AI Cores': aiFac,
            'Real Estate': reFac,
            Science: sciFac,
            Advertising: advFac,
        };
        this.reqMats = reqMats;
        this.prodMats = prodMats;
        this.makesProducts = makesProducts;
        this.startupCost = startupCost;
<<<<<<< HEAD
        this.materialBonusPerSqMeter = { Hardware: 0, Robots: 0, 'AI Cores': 0, 'Real Estate': 0 };
=======
        this.materialBonusPerSqMeter = {};
>>>>>>> origin/main
        for (const material of bonusMaterials) {
            this.materialBonusPerSqMeter[material] = this.factors[material] / materialSizes[material];
        }
        let scaleFactor = Object.values(this.materialBonusPerSqMeter).reduce((sum, prod) => sum + prod, 0);
<<<<<<< HEAD
        this.scaledMaterialBonus = { Hardware: 0, Robots: 0, 'AI Cores': 0, 'Real Estate': 0 };
        for (const material of bonusMaterials) {
            const bonus = this.materialBonusPerSqMeter[material];
            if (bonus === undefined)
                throw new Error(`Missing material bonus for ${material}.`);
            this.scaledMaterialBonus[material] = bonus / scaleFactor;
=======
        this.scaledMaterialBonus = {};
        for (const material of bonusMaterials) {
            this.scaledMaterialBonus[material] = this.materialBonusPerSqMeter[material] / scaleFactor;
>>>>>>> origin/main
        }
    }
    static fromObject(obj) {
        return new Industry(obj.name, obj.robFac, obj.aiFac, obj.advFac, obj.sciFac, obj.hwFac, obj.reFac, obj.reqMats, obj.prodMats, obj.makesProducts, obj.startupCost);
    }
}
class Task {
    /**
     * A Task that we will try to run later.
     * @param {string} name Human readable name of the task to be run.
     * @param {function} run callback to run the task.
     * @param {number} cost allocated budget for this task
     * @param {number} priority priority, higher number is a higher priority
     */
<<<<<<< HEAD
    name;
    run;
    cost;
    priority;
=======
>>>>>>> origin/main
    constructor(name, run, cost = 0, priority = 0) {
        this.name = name;
        this.run = run;
        this.cost = cost;
        this.priority = priority; // Higher will be done sooner.
    }
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
// Industry and Material data copied from Bitburner's code on February 10, 2022. (https://github.com/danielyxie/bitburner/blob/dev/src/Corporation/Industry.ts) with startupCost added manually.
/** @type {Industry[]} */
const industries = [
    Industry.fromObject({ name: 'Agriculture', reFac: 0.72, sciFac: 0.5, hwFac: 0.2, robFac: 0.3, aiFac: 0.3, advFac: 0.04, reqMats: { Water: 0.5, Chemicals: 0.2 }, prodMats: ['Plants', 'Food'], startupCost: 40e9 }),
    Industry.fromObject({ name: 'Refinery', reFac: 0.3, sciFac: 0.5, hwFac: 0.5, robFac: 0.4, aiFac: 0.3, advFac: 0.04, reqMats: { Ore: 1 }, prodMats: ['Metal'], startupCost: 50e9 }),
    Industry.fromObject({ name: 'Chemical', reFac: 0.25, sciFac: 0.75, hwFac: 0.2, robFac: 0.25, aiFac: 0.2, advFac: 0.07, reqMats: { Plants: 1, Water: 0.5 }, prodMats: ['Chemicals'], startupCost: 70e9 }),
    Industry.fromObject({ name: 'Fishing', reFac: 0.15, sciFac: 0.35, hwFac: 0.35, robFac: 0.5, aiFac: 0.2, advFac: 0.08, reqMats: { Plants: 0.5 }, prodMats: ['Food'], startupCost: 80e9 }),
    Industry.fromObject({ name: 'Water Utilities', reFac: 0.5, sciFac: 0.6, robFac: 0.4, aiFac: 0.4, advFac: 0.08, reqMats: { Hardware: 0.1 }, prodMats: ['Water'], startupCost: 150e9 }),
    Industry.fromObject({ name: 'Mining', reFac: 0.3, sciFac: 0.26, hwFac: 0.4, robFac: 0.45, aiFac: 0.45, advFac: 0.06, reqMats: { Hardware: 0.1 }, prodMats: ['Ore', 'Minerals'], startupCost: 300e9 }),
    //reFac is unique for 'Food' bc it diminishes greatly per city. Handle this separately in code?
    Industry.fromObject({ name: 'Restaurant', sciFac: 0.12, hwFac: 0.15, robFac: 0.3, aiFac: 0.25, advFac: 0.25, reFac: 0.05, reqMats: { Food: 0.5, Water: 0.5 }, makesProducts: true, startupCost: 10e9 }),
    Industry.fromObject({ name: 'Tobacco', reFac: 0.15, sciFac: 0.75, hwFac: 0.15, robFac: 0.2, aiFac: 0.15, advFac: 0.2, reqMats: { Plants: 1 }, makesProducts: true, startupCost: 20e9 }),
    Industry.fromObject({ name: 'Software', sciFac: 0.62, advFac: 0.16, hwFac: 0.25, reFac: 0.15, aiFac: 0.18, robFac: 0.05, reqMats: { Hardware: 0.5 }, prodMats: ['AI Cores'], makesProducts: true, startupCost: 25e9 }),
    Industry.fromObject({ name: 'Pharmaceutical', reFac: 0.05, sciFac: 0.8, hwFac: 0.15, robFac: 0.25, aiFac: 0.2, advFac: 0.16, reqMats: { Chemicals: 2, Water: 0.5 }, prodMats: ['Drugs'], makesProducts: true, startupCost: 200e9 }),
    Industry.fromObject({ name: 'Computer Hardware', reFac: 0.2, sciFac: 0.62, robFac: 0.36, aiFac: 0.19, advFac: 0.17, reqMats: { Metal: 2 }, prodMats: ['Hardware'], makesProducts: true, startupCost: 500e9 }),
    Industry.fromObject({ name: 'Real Estate', robFac: 0.6, aiFac: 0.6, advFac: 0.25, sciFac: 0.05, hwFac: 0.05, reqMats: { Metal: 5, Plants: 1, Water: 2, Hardware: 4 }, prodMats: ['Real Estate'], makesProducts: true, startupCost: 600e9 }),
    Industry.fromObject({ name: 'Healthcare', reFac: 0.1, sciFac: 0.75, advFac: 0.11, hwFac: 0.1, robFac: 0.1, aiFac: 0.1, reqMats: { Robots: 10, 'AI Cores': 5, Drugs: 5, Food: 5 }, makesProducts: true, startupCost: 750e9 }),
    Industry.fromObject({ name: 'Robotics', reFac: 0.32, sciFac: 0.65, aiFac: 0.36, advFac: 0.18, hwFac: 0.19, reqMats: { Hardware: 5, 'AI Cores': 3 }, prodMats: ['Robots'], makesProducts: true, startupCost: 1e12 }),
];
<<<<<<< HEAD
=======

>>>>>>> origin/main
// Global state
let dictSourceFiles;
/** @type {CorporationInfo} */
let myCorporation;
let options;
let verbose;
let raisingCapital = 0; // Used to flag that we are trying to raise private funding
let profitableSince=0,lastBribeAt=0;
let extraReserve = 0; // Used when we're saving to fund a new product.
let fillSpaceQueue = []; // Flag these offices as needing workers assigned to roles.
let lateGameGrowthLimited = false;
let currentNode = 1;
let loggedMessages = new Set();
<<<<<<< HEAD
=======

>>>>>>> origin/main
function getCorpDivisions(ns) {
    return myCorporation.divisions.map((division) => (typeof division === 'string' ? ns.corporation.getDivision(division) : division));
}
function getCorporationDivisionLimit() {
    const multiplier = corporationDivisionMultipliers[currentNode - 1] ?? 1;
    return Math.max(0, Math.floor(20 * multiplier));
}
function getDesiredDivisionCount() {
    return Math.min(industries.length, getCorporationDivisionLimit());
}
function getExistingIndustryNames(ns) {
    return new Set(getCorpDivisions(ns).map((division) => getDivisionIndustryName(division)));
}
function corporationHasDivision(ns, divisionName) {
    try {
        ns.corporation.getDivision(divisionName);
        return true;
    }
    catch {
        return false;
    }
}
function getDivisionIndustryName(division) {
    const industryName = division.industry;
    return industryAliases[industryName] ?? industryName;
}
function getProductNamePrefix(division) {
    return getDivisionIndustryName(division).replace(/[^A-Za-z0-9]/g, '');
}
function getIndustry(division) {
    const industryName = getDivisionIndustryName(division);
    const industry = industries.find((industry) => industry.name === industryName);
<<<<<<< HEAD
    if (!industry)
        throw new Error(`Unsupported corporation industry "${industryName}" for division "${division.name}".`);
    return industry;
}
function getDivisionResearch(division) {
    return division.researchPoints;
}
=======
    if (!industry) throw new Error(`Unsupported corporation industry "${industryName}" for division "${division.name}".`);
    return industry;
}

function getDivisionResearch(division) {
    return division.researchPoints;
}

>>>>>>> origin/main
function getDivisionProductionMult(division) {
    return division.productionMult;
}
function getDivisionProfit(division) {
    return Math.max(0, (division.lastCycleRevenue || 0) - (division.lastCycleExpenses || 0));
}
function getCorpState(corporation = myCorporation) {
    return corporation.nextState;
}
<<<<<<< HEAD
function getDivisionProductCity(division) {
    return division.cities.includes(hqCity) ? hqCity : division.cities[0] ?? hqCity;
}
function getReportedDivisionRevenue(division) {
    const revenue = Reflect.get(division, 'revenue');
    return typeof revenue === 'number' ? revenue : 0;
}
function getCorporationMaterialName(value) {
    const material = allMaterials.find((candidate) => candidate === value);
    if (!material)
        throw new Error(`Unsupported corporation material: ${value}`);
    return material;
}
function hasUnlock(ns, unlockName) {
    return ns.corporation.hasUnlock(unlockName);
}
function getUnlockCost(ns, unlockName) {
    return ns.corporation.getUnlockCost(unlockName);
}
function purchaseUnlock(ns, unlockName) {
    return ns.corporation.purchaseUnlock(unlockName);
}
function getCorpConstants(ns) {
    return ns.corporation.getConstants();
}
=======

function getDivisionProductCity(division) {
    return division.cities.includes(hqCity) ? hqCity : division.cities[0];
}

function hasUnlock(ns, unlockName) {
    return ns.corporation.hasUnlock(unlockName);
}

function getUnlockCost(ns, unlockName) {
    return ns.corporation.getUnlockCost(unlockName);
}

function purchaseUnlock(ns, unlockName) {
    return ns.corporation.purchaseUnlock(unlockName);
}

function getCorpConstants(ns) {
    return ns.corporation.getConstants();
}

>>>>>>> origin/main
function getProduct(ns, divisionName, productName, city = hqCity) {
    return ns.corporation.getProduct(divisionName, city, productName);
}
function tryGetProduct(ns, divisionName, productName, city = hqCity) {
    try {
        return getProduct(ns, divisionName, productName, city);
    }
    catch (err) {
        logOnce(ns, `WARNING: Skipping unreadable product '${divisionName}/${productName}' in ${city}: ${err}`);
        return null;
    }
}
function getProductCityStats(ns, divisionName, productName, city) {
    const product = tryGetProduct(ns, divisionName, productName, city);
    if (!product)
        return { product: null, qty: 0, produced: 0, sold: 0 };
    return {
        product,
        qty: product.stored,
        produced: product.productionAmount,
        sold: product.actualSellAmount,
        desiredSellPrice: product.desiredSellPrice,
    };
}
<<<<<<< HEAD
export function autocomplete(data, _args) {
    data.flags(argsSchema);
    return [];
}
function readStringOption(raw, key) {
    const value = raw[key];
    if (typeof value !== 'string')
        throw new TypeError(`Expected string corporation option: ${key}`);
    return value;
}
function readNumberOption(raw, key) {
    const value = raw[key];
    if (typeof value !== 'number')
        throw new TypeError(`Expected numeric corporation option: ${key}`);
    return value;
}
function readBooleanOption(raw, key) {
    const value = raw[key];
    if (typeof value !== 'boolean')
        throw new TypeError(`Expected boolean corporation option: ${key}`);
    return value;
}
function readCorporationOptions(raw) {
    return {
        'corporation-name': readStringOption(raw, 'corporation-name'),
        'no-expansion': readBooleanOption(raw, 'no-expansion'),
        'reserve-amount': readNumberOption(raw, 'reserve-amount'),
        verbose: readBooleanOption(raw, 'verbose'),
        'can-accept-funding': readBooleanOption(raw, 'can-accept-funding'),
        'can-go-public': readBooleanOption(raw, 'can-go-public'),
        'issue-shares': readNumberOption(raw, 'issue-shares'),
        'can-issue-new-shares': readBooleanOption(raw, 'can-issue-new-shares'),
        'issue-new-shares-min-ownership': readNumberOption(raw, 'issue-new-shares-min-ownership'),
        'can-buy-back-shares': readBooleanOption(raw, 'can-buy-back-shares'),
        'buyback-shares-target-ownership': readNumberOption(raw, 'buyback-shares-target-ownership'),
        'buyback-shares-budget-fraction': readNumberOption(raw, 'buyback-shares-budget-fraction'),
        'can-sell-divisions': readBooleanOption(raw, 'can-sell-divisions'),
        'can-spend-hashes': readBooleanOption(raw, 'can-spend-hashes'),
        once: readBooleanOption(raw, 'once'),
        interval: readNumberOption(raw, 'interval'),
        mock: readBooleanOption(raw, 'mock'),
        'price-discovery-only': readBooleanOption(raw, 'price-discovery-only'),
        first: readStringOption(raw, 'first'),
        second: readStringOption(raw, 'second'),
        'no-tail-windows': readBooleanOption(raw, 'no-tail-windows'),
    };
}
=======

export function autocomplete(data, _) {
    data.flags(argsSchema);
    return [];
}

>>>>>>> origin/main
/** @param {NS} ns **/
export async function main(ns) {
    // Pull in any information we only need at startup.
    await ns.write(historyLogFile, '', 'w');
    log(ns, `corporation.js version ${version}`);
    options = readCorporationOptions(ns.flags(argsSchema));
    verbose = options.verbose;
    if (!options['no-tail-windows'])
        ns.ui.openTail(ns.pid);
    dictSourceFiles = await getActiveSourceFiles(ns);
    currentNode = ns.getResetInfo().currentNode;
    const sf3Level = dictSourceFiles[3] ?? 0;
    let runOnce = options.once;
    let shouldManage = !options['price-discovery-only'];
    const loopInterval = Math.max(0, Number(options.interval) || 0);
    // If we haven't unlocked corporations, just give up now.
    if (sf3Level <= 0 && currentNode !== 3) {
        log(ns, `ERROR: Corporation API is unavailable. Current BN${currentNode}, SF3.${sf3Level}. Exiting.`, undefined, true);
        ns.exit();
    }
<<<<<<< HEAD
=======

>>>>>>> origin/main
    // See if we've already created a corporation.
    const existingCorporation = tryGetCorporation(ns);
    let hasCorporation = !!existingCorporation;
    if (existingCorporation)
        myCorporation = existingCorporation;
    log(ns, `Corporation startup: BN${currentNode}, SF3.${sf3Level}, hasCorporation=${hasCorporation}.`);
    // In BN3 itself, creating a seed-funded corporation grants Warehouse and Office APIs.
    // Outside BN3, we need SF3.3 for the same bootstrap path.
<<<<<<< HEAD
    if ((currentNode === 3 || (dictSourceFiles[3] ?? 0) >= 3) && !hasCorporation) {
        await doInitialCorporateSetup(ns);
        const createdCorporation = tryGetCorporation(ns);
        hasCorporation = !!createdCorporation;
        if (createdCorporation)
            myCorporation = createdCorporation;
=======
    if ((currentNode === 3 || dictSourceFiles[3] >= 3) && !hasCorporation) {
        await doInitialCorporateSetup(ns);
        myCorporation = tryGetCorporation(ns);
        hasCorporation = !!myCorporation;
>>>>>>> origin/main
        if (!hasCorporation) {
            log(ns, `ERROR: Corporation bootstrap finished but no corporation exists. ` +
                `Current BN${currentNode}, SF3.${sf3Level}. Aborting before management loop.`, undefined, true);
            ns.exit();
            return;
        }
    }
    else if ((dictSourceFiles[3] ?? 0) < 3 && !hasCorporation) {
        log(ns, `Missing SF3.3 and no existing corporation. Current BN${currentNode}, SF3.${sf3Level}.`, undefined, true);
        log(ns, `You must found the corporation manually, or wait until BN3/SF3.3 before this script can bootstrap it.`, undefined, true);
        ns.exit();
        return;
    }
<<<<<<< HEAD
=======

>>>>>>> origin/main
    // If we already have a corporation, make sure we didn't leave any workers waiting for assignment.
    if (hasCorporation) {
        for (const division of getCorpDivisions(ns)) {
            for (const city of division.cities) {
                fillSpaceQueue.push(`${division.name}/${city}`);
            }
        }
    }
<<<<<<< HEAD
    // We've set up the initial corporation, now run it over time.
    while (true) {
        // Do all our spending and expanding.
        if (shouldManage)
            await doManageCorporation(ns);
        // Try to manage sale prices for products.
        await doPriceDiscovery(ns);
        // While we wait for the next tick, process any open office positions
        await fillOpenPositionsFromQueue(ns);
=======

    // The focused BN3 route uses one coherent START-cycle snapshot, not one wait per city.
    if (currentNode===3 && !options['legacy-growth'] && shouldManage) {
        if(options.mock){log(ns,'Focused BN3 dry run: no corporate mutations.');return;}
        log(ns,'BN3 focused growth: Agriculture -> Chemical -> Tobacco; existing divisions retained.');
        while(true){
            await sleepWhileNotInStartState(ns);
            try{await manageFocusedBn3(ns);}catch(error){log(ns,'WARN: Focused corporation cycle: '+String(error));}
            if(runOnce)return;
            await sleepWhileNotInStartState(ns,true);
        }
    }
    // We've set up the initial corporation, now run it over time.
    while (true) {
        // Do all our spending and expanding.
        if (shouldManage) await doManageCorporation(ns);

        // Try to manage sale prices for products.
        await doPriceDiscovery(ns);

        // While we wait for the next tick, process any open office positions
        await fillOpenPositionsFromQueue(ns);

>>>>>>> origin/main
        if (runOnce) {
            log(ns, 'Ran once through the corporation loop. Exiting.');
            ns.exit();
        }
<<<<<<< HEAD
=======

>>>>>>> origin/main
        if (loopInterval > 0) {
            if (verbose)
                log(ns, `Sleeping ${ns.format.time(loopInterval)} before next corporation loop.`);
            await ns.sleep(loopInterval);
        }
        else {
            // Sleep until the next time we go into the 'START' phase
            await sleepWhileNotInStartState(ns, true);
        }
        if (verbose)
            log(ns, ``);
    }
}
<<<<<<< HEAD
function tryGetCorporation(ns) {
    try {
        return ns.corporation.getCorporation();
    }
    catch {
        return null;
    }
}
=======


/* BN3 focused growth. Strategy follows the 3.0.1 advanced corporation guide.
 * The round gates and budgets below are conservative operational heuristics, not fixed game requirements.
 * Keep the legacy manager for other nodes and explicit opt-out. Never sell existing divisions. */
const focusedIndustries=["Agriculture","Chemical","Tobacco"];
const focusedStateFile="corporation-focused-state.txt";
const focusedExportAmount="(IPROD+IINV/10)*(-1)";
let focusedState=null;
function focusedRequiredIndustries(round){return focusedIndustries.slice(0,Math.min(3,Math.max(1,round)));}
function focusedBoostTargets(space,factors){
    const result=Object.fromEntries(bonusMaterials.map(m=>[m,0]));
    let active=bonusMaterials.filter(m=>factors[m]>0);
    while(active.length){
        const sum=active.reduce((n,m)=>n+factors[m],0);
        const adjusted=Math.max(0,space)+500*active.reduce((n,m)=>n+materialSizes[m],0);
        const values=active.map(m=>[m,factors[m]*adjusted/(sum*materialSizes[m])-500]);
        const negative=values.filter(([,v])=>v<0).map(([m])=>m);
        if(negative.length){active=active.filter(m=>!negative.includes(m));continue;}
        for(const [m,v] of values)result[m]=Math.max(0,v);
        break;
    }
    return result;
}
function focusedJobs(count,industry,round,rp,headquarters,profit){
    const a=Object.fromEntries(jobs.map(j=>[j,0]));
    if(count<=0)return a;
    const researchTarget=industry==="Agriculture"?(round===1?55:round===2?700:0):industry==="Chemical"&&round===2?390:0;
    if(researchTarget>rp&&round<=2&&profit){a["Research & Development"]=count;return a;}
    if(industry==="Tobacco"&&!headquarters){
        for(const j of ["Operations","Engineer","Business","Management"])if(Object.values(a).reduce((n,v)=>n+v,0)<count)a[j]=1;
        a["Research & Development"]=count-Object.values(a).reduce((n,v)=>n+v,0);
        return a;
    }
    if(round===1&&industry==="Agriculture"&&count>=4){
        a.Operations=1;a.Engineer=1;a.Business=1;a.Management=1;
        a["Research & Development"]=count-4;return a;
    }
    const order=industry==="Tobacco"?(count<=3?["Engineer","Operations","Business"]:["Engineer","Operations","Business","Research & Development","Management","Engineer","Management","Operations","Engineer","Research & Development"]):
        ["Engineer","Operations","Business","Management","Research & Development"];
    for(let i=0;i<count;i++)a[order[i%order.length]]++;
    return a;
}
function focusedFundingDecision({round,offer,funds,profit,blockers,history,ageMs,hasOperation}){
    const floor=([0,100e9,200e9,500e9,1e12][round]||1e12);
    const ready=blockers.length===0;
    const useful=offer>=Math.max(floor,Math.max(0,funds)*.25);
    const recent=history.slice(-10);
    const settled=recent.length>=10&&offer>=Math.max(...recent)*.90&&offer<=recent[0]*1.12;
    // A good offer is worth taking once the operating foundation is ready. Give the
    // game's 10-cycle valuation average time to settle, but do not require perfect fill.
    if(ready&&useful&&(settled||ageMs>=300000))return {accept:true,settle:false,reason:"useful stage offer"};
    // Recovery for an already stalled corporation: take enough new capital to
    // restart production, rather than wait forever on an unaffordable prerequisite.
    if(ageMs>=300000&&hasOperation&&funds<25e9&&offer>=Math.max(20e9,funds*2))
        return {accept:true,settle:false,reason:"capital-starved recovery"};
    if(ready&&profit>0&&ageMs>=600000&&offer>=Math.max(20e9,funds*.25))
        return {accept:true,settle:false,reason:"bounded wait for profitable foundation"};
    return {accept:false,settle:ready&&useful,reason:ready?"observe valuation / improve offer":"build stage foundation"};
}
function focusedNextPrice(mult,produced,sold,stored){
    const base=Number.isFinite(mult)&&mult>0?mult:1;
    if(!(produced>0)&&!(stored>0))return base;
    if(stored>Math.max(1,produced*20))return Math.max(.01,base*.7);
    if(produced>0&&sold>=produced*.99&&stored<=Math.max(.01,produced*.1))return Math.min(1e100,base*1.5);
    if(produced>0&&sold<produced*.9)return Math.max(.01,base*.85);
    return base;
}
function focusedCore(ns){
    const all=getCorpDivisions(ns);
    return Object.fromEntries(focusedIndustries.map(name=>[name,all.find(d=>getDivisionIndustryName(d)===name)]));
}
function focusedGetState(ns,round){
    const nodeStart=ns.getResetInfo().lastNodeReset;
    if(!focusedState){
        try{focusedState=JSON.parse(ns.read(focusedStateFile)||"null");}catch{}
    }
    if(focusedState?.nodeStart!==nodeStart||focusedState?.round!==round)
        focusedState={nodeStart,round,started:Date.now(),offers:[]};
    if(!Array.isArray(focusedState.offers))focusedState.offers=[];
    return focusedState;
}
// Keep the existing developed product city as HQ when opening a new 3-seat city.
function focusedProductCity(ns,d){
    const fallback=getDivisionProductCity(d);
    if(!getIndustry(d).makesProducts||d.cities.length<2)return fallback;
    let best=fallback,size=-1;
    for(const city of [fallback,...d.cities.filter(c=>c!==fallback)]){
        if(!ns.corporation.hasWarehouse(d.name,city))continue;
        const n=ns.corporation.getOffice(d.name,city).size;
        if(n>size){best=city;size=n;}
    }
    return best;
}
function focusedStatus(ns,round,core,blockers,decision){
    const snap={pid:ns.pid,updated:Date.now(),round,policy:"focused-bn3",willAccept:decision.accept,
        raisingCapital:decision.settle?1:0,blockers,reason:decision.reason,offer:myCorporation.public?null:ns.corporation.getInvestmentOffer().funds,
        funds:myCorporation.funds,profit:myCorporation.revenue-myCorporation.expenses,public:myCorporation.public,
        divisions:focusedIndustries.map(name=>{const d=core[name];return d?{name,division:d.name,cities:d.cities.length,
            research:d.researchPoints,hqCity:focusedProductCity(ns,d),headquarters:ns.corporation.getOffice(d.name,focusedProductCity(ns,d)).size,
            nextSeatCost:name==="Tobacco"?ns.corporation.getOfficeSizeUpgradeCost(d.name,focusedProductCity(ns,d),1):null,products:d.products.map(p=>({name:p,progress:tryGetProduct(ns,d.name,p,focusedProductCity(ns,d))?.developmentProgress??null})),
            profit:d.lastCycleRevenue-d.lastCycleExpenses}:null;}).filter(Boolean)};
    ns.write("/Temp/corporation-funding-status.txt",JSON.stringify(snap),"w");
}
function focusedRoutes(ns,core){
    if(!hasUnlock(ns,"Export"))return;
    const ag=core.Agriculture,chem=core.Chemical,tob=core.Tobacco;
    const route=(source,material,targets,city)=>{
        if(!source||!source.cities.includes(city)||!ns.corporation.hasWarehouse(source.name,city))return;
        const wanted=targets.filter(t=>t&&t.cities.includes(city)&&ns.corporation.hasWarehouse(t.name,city));
        if(!wanted.length)return;
        const existing=ns.corporation.getMaterial(source.name,city,material).exports||[];
        const managed=existing.filter(e=>wanted.some(t=>t.name===e.division&&e.city===city));
        if(managed.length===wanted.length&&managed.every((e,i)=>e.division===wanted[i].name&&String(e.amount).replace(/\s/g,"")===focusedExportAmount))return;
        for(const e of managed)ns.corporation.cancelExportMaterial(source.name,city,e.division,e.city,material);
        for(const t of wanted)ns.corporation.exportMaterial(source.name,city,t.name,city,material,focusedExportAmount);
    };
    for(const city of cities){
        route(ag,"Plants",[tob,chem],city); // Tobacco first, then Chemical (FIFO).
        route(chem,"Chemicals",[ag],city);
    }
}
function focusedFoundation(ns,core,round){
    const blockers=[];
    for(const name of focusedRequiredIndustries(round)){
        const d=core[name];
        if(!d){blockers.push("missing-division:"+name);continue;}
        for(const city of cities){
            if(!d.cities.includes(city)){blockers.push("missing-city:"+name+"/"+city);continue;}
            if(!ns.corporation.hasWarehouse(d.name,city))blockers.push("missing-warehouse:"+name+"/"+city);
            const o=ns.corporation.getOffice(d.name,city);
            const min=name==="Agriculture"?(round===1?4:8):name==="Tobacco"&&city===focusedProductCity(ns,d)?12:3;
            if(o.numEmployees<min)blockers.push("office:"+name+"/"+city);
            if(o.avgEnergy<o.maxEnergy*.95||o.avgMorale<o.maxMorale*.95)blockers.push("wellness:"+name+"/"+city);
        }
        if(name==="Agriculture"&&round<=2&&d.researchPoints<(round===1?55:700))blockers.push("research:"+name);
        if(name==="Chemical"&&round===2&&d.researchPoints<390)blockers.push("research:"+name);
        if(name==="Tobacco"&&!d.products.some(p=>tryGetProduct(ns,d.name,p,focusedProductCity(ns,d))?.developmentProgress>=100))blockers.push("first-completed-product");
    }
    if(round>=2&&!hasUnlock(ns,"Export"))blockers.push("export-unlock");
    return blockers;
}
async function manageFocusedBn3(ns){
    myCorporation=ns.corporation.getCorporation();
    const corp=ns.corporation,constants=getCorpConstants(ns);
    const offer=myCorporation.public?{round:5,funds:0}:corp.getInvestmentOffer();
    const round=offer.round, state=focusedGetState(ns,round);
    let core=focusedCore(ns);
    const tobacco=core.Tobacco;
    const recoveringHQ=myCorporation.public&&tobacco&&
        corp.getOffice(tobacco.name,focusedProductCity(ns,tobacco)).size<12;
    // A fixed billion-dollar floor prevents even a single seat at a stalled public HQ.
    // Preserve an operating runway instead during recovery, then restore normal reserves.
    const recoveringProducts=myCorporation.public&&tobacco&&tobacco.products.length<2;
    const reserve=(recoveringHQ||recoveringProducts)?Math.max(100e6,Math.max(0,myCorporation.expenses)*60):Math.max(1e9,Number(options["reserve-amount"])||0);
    const profit=myCorporation.revenue-myCorporation.expenses;
    const required=focusedRequiredIndustries(round);
    // Seed funding grants both APIs in BN3. Recover cleanly if an existing corp lacks either.
    for(const name of ["Warehouse API","Office API"]){
        if(!hasUnlock(ns,name)){
            const cost=getUnlockCost(ns,name);
            if(myCorporation.funds>=reserve+cost)purchaseUnlock(ns,name);
            else {logOnce(ns,"BN3 focused growth waiting for "+name);return;}
        }
    }
    if(options["can-spend-hashes"]&&myCorporation.funds<10e9)await doSpendHashes(ns,"Sell for Corporation Funds");
    myCorporation=corp.getCorporation();
    // Reserve cash and use one live budget ledger for all actual purchases and buy orders.
    let remaining=Math.max(0,myCorporation.funds-reserve);
    const spend=(cost,action)=>{
        if(!Number.isFinite(cost)||cost<0||cost>remaining||corp.getCorporation().funds<reserve+cost)return false;
        try{if(action()===false)return false;remaining-=cost;return true;}
        catch(error){logOnce(ns,"BN3 purchase deferred: "+String(error));return false;}
    };
    // Keep morale/energy healthy, including assets retained from the old manager.
    const smallTobaccoHQ=myCorporation.public&&core.Tobacco&&
        corp.getOffice(core.Tobacco.name,focusedProductCity(ns,core.Tobacco)).size<12;
    // During public recovery, wellness is a recurring operating expense, not
    // an unlimited fraction of cash. Bank unspent allowance so costly parties
    // remain possible without consuming every dollar of profit each cycle.
    const recoveringPublic=myCorporation.public&&(recoveringHQ||recoveringProducts);
    const cycleProfit=Math.max(0,profit)*(constants.secondsPerMarketCycle||10);
    const credit=recoveringPublic?Math.min(100e6,Math.max(0,Number(state.wellnessCredit)||0)+cycleProfit*.35):0;
    const wellnessBudget=recoveringPublic?Math.min(remaining,credit):
        smallTobaccoHQ?remaining*.15:Math.min(remaining,Math.max(1e9,remaining*.05));
    const wellness=maintainEmployeeWellness(ns,wellnessBudget,d=>required.includes(getDivisionIndustryName(d))||d.lastCycleRevenue>d.lastCycleExpenses);
    state.wellnessCredit=Math.max(0,credit-wellness);
    remaining=Math.max(0,remaining-wellness);
    myCorporation=corp.getCorporation();
    const blockers=focusedFoundation(ns,core,round);
    const hasOperation=Object.values(core).some(d=>d&&d.cities.some(city=>corp.hasWarehouse(d.name,city)));
    state.offers.push(offer.funds);state.offers=state.offers.slice(-20);
    const decision=focusedFundingDecision({round,offer:offer.funds,funds:myCorporation.funds,profit,blockers,history:state.offers,ageMs:Date.now()-state.started,hasOperation});
    ns.write(focusedStateFile,JSON.stringify(state),"w");
    focusedStatus(ns,round,core,blockers,decision);
    if(!myCorporation.public&&round<=4&&decision.accept&&options["can-accept-funding"]){
        if(corp.acceptInvestmentOffer()){log(ns,"SUCCESS: BN3 accepted round "+round+" funding "+mf(offer.funds)+" ("+decision.reason+").");return;}
    }
    if(!myCorporation.public&&round>4&&options["can-go-public"]){
        if(corp.goPublic(options["issue-shares"])){corp.issueDividends(.1);log(ns,"SUCCESS: BN3 completed private funding; now public with 10% dividends.");return;}
    }
    const settling=!myCorporation.public&&round<=4&&decision.settle&&options["can-accept-funding"];
    // Bank scarce capital for products in a public company before adding satellites.
    const localProductGrowth=!!(myCorporation.public&&core.Tobacco&&core.Tobacco.products.length<2);
    // A public corporation with a tiny HQ needs to bank revenue for incremental
    // seats even after its first product completes. Preserve production and wellness.
    let hqRecovery=false;
    if(myCorporation.public&&core.Tobacco){
        const d=core.Tobacco,city=focusedProductCity(ns,d);
        if(d.cities.includes(city)&&corp.hasWarehouse(d.name,city)){
            const office=corp.getOffice(d.name,city);
            hqRecovery=office.size<12;
            if(hqRecovery){
                const seats=Math.min(3,12-office.size);
                for(let n=seats;n>=1;n--){
                    if(spend(corp.getOfficeSizeUpgradeCost(d.name,city,n),()=>corp.upgradeOfficeSize(d.name,city,n)))break;
                }
            }
        }
    }
    if(!settling&&!hqRecovery){
        // Only add the next required core industry; never sell existing divisions.
        for(const name of required){
            if(core[name]||options["no-expansion"]||myCorporation.divisions.length>=getCorporationDivisionLimit())continue;
            const industry=industries.find(i=>i.name===name);
            if(spend(industry.startupCost,()=>corp.expandIndustry(name,name))){
                myCorporation=corp.getCorporation();core=focusedCore(ns);
                log(ns,"BN3 founded "+name+" in round "+round);
            }
            break;
        }
        for(const name of ["Smart Supply",...(round>=2?["Export"]:[])]){
            if(!hasUnlock(ns,name))spend(getUnlockCost(ns,name),()=>purchaseUnlock(ns,name));
        }
        // All six city/warehouse foundations before discretionary spending.
        for(const name of required){
            let d=core[name];if(!d)continue;
            for(const city of cities){
                if(!d.cities.includes(city)){
                    if(name==="Tobacco"&&localProductGrowth)continue;
                    if(!spend(constants.officeInitialCost+constants.warehouseInitialCost,()=>{
                        corp.expandCity(d.name,city);corp.purchaseWarehouse(d.name,city);
                    }))continue;
                    d=corp.getDivision(d.name);
                }
                if(!corp.hasWarehouse(d.name,city))spend(constants.warehouseInitialCost,()=>corp.purchaseWarehouse(d.name,city));
            }
            for(const city of d.cities){
                const office=corp.getOffice(d.name,city);
                const hq=city===focusedProductCity(ns,d);
                const target=name==="Agriculture"?(round===1?4:round===2?8:12):name==="Chemical"?3:hq?12:6;
                if(office.size<target)spend(corp.getOfficeSizeUpgradeCost(d.name,city,target-office.size),()=>corp.upgradeOfficeSize(d.name,city,target-office.size));
                const w=corp.hasWarehouse(d.name,city)?corp.getWarehouse(d.name,city):null;
                const targetLevel=name==="Chemical"?2:name==="Agriculture"?(round===1?3:5):3;
                if(w&&w.level<targetLevel)spend(corp.getUpgradeWarehouseCost(d.name,city),()=>corp.upgradeWarehouse(d.name,city));
            }
        }
        myCorporation=corp.getCorporation();core=focusedCore(ns);
        remaining=Math.min(remaining,Math.max(0,corp.getCorporation().funds-reserve));
        const growthBudget=Math.max(0,remaining*(localProductGrowth?.10:.25));
        let growthSpent=0;
        const grow=(cost,action)=>cost<=growthBudget-growthSpent&&spend(cost,action)?(growthSpent+=cost,true):false;
        for(const upgrade of round===1?["Smart Storage"]:round===2?["Smart Storage","Smart Factories"]:["Wilson Analytics","Smart Storage","Smart Factories","Neural Accelerators","FocusWires","Nuoptimal Nootropic Injector Implants","Speech Processor Implants","ABC SalesBots","Project Insight"]){
            if(upgrade==="Wilson Analytics"&&!core.Tobacco)continue;
            const level=corp.getUpgradeLevel(upgrade);
            if(round===1&&level>=5||round===2&&level>=15)continue;
            grow(corp.getUpgradeLevelCost(upgrade),()=>corp.levelUpgrade(upgrade));
        }
        if(myCorporation.public)for(const name of ["Shady Accounting","Government Partnership"]){
            if(!hasUnlock(ns,name)){
                const cost=getUnlockCost(ns,name);
                if(cost<=remaining*.25)spend(cost,()=>purchaseUnlock(ns,name));
            }
        }
        for(const name of required){
            const d=core[name];if(!d)continue;
            const ads=corp.getHireAdVertCount(d.name);
            if(name==="Agriculture"&&ads<(round===1?2:8)||name==="Tobacco"&&d.awareness<1e300&&d.popularity<1e300)
                grow(corp.getHireAdVertCost(d.name),()=>corp.hireAdVert(d.name));
            if(round>=3&&name==="Tobacco"&&myCorporation.revenue<revenueGrowthSoftcap){
                const city=focusedProductCity(ns,d),hq=corp.getOffice(d.name,city);
                const seats=Math.min(15,Math.max(3,Math.floor(hq.size/3)),1000-hq.size);
                if(seats>0)grow(corp.getOfficeSizeUpgradeCost(d.name,city,seats),()=>corp.upgradeOfficeSize(d.name,city,seats));
                for(const other of d.cities.filter(c=>c!==city)){
                    const o=corp.getOffice(d.name,other);
                    if(o.size<Math.max(6,hq.size/4))grow(corp.getOfficeSizeUpgradeCost(d.name,other,3),()=>corp.upgradeOfficeSize(d.name,other,3));
                }
            }
            if(round>=3)for(const city of d.cities){
                if(!corp.hasWarehouse(d.name,city))continue;
                const w=corp.getWarehouse(d.name,city);
                if(w.sizeUsed>w.size*.75)grow(corp.getUpgradeWarehouseCost(d.name,city),()=>corp.upgradeWarehouse(d.name,city));
            }
        }
    }
    myCorporation=corp.getCorporation();core=focusedCore(ns);
    // Reconcile roles each cycle, but only write when the applied assignment differs.
    for(const name of required){
        const d=core[name];if(!d)continue;
        for(const city of d.cities){
            let o=corp.getOffice(d.name,city);
            for(let n=o.numEmployees;n<o.size;n++)corp.hireEmployee(d.name,city);
            o=corp.getOffice(d.name,city);
            // When cash is scarce keep some production going instead of waiting in pure R&D.
            const a=focusedJobs(o.numEmployees,name,round,d.researchPoints,city===focusedProductCity(ns,d),
                !settling&&myCorporation.funds>reserve+10e9);
            if(jobs.some(j=>o.employeeJobs[j]!==a[j])||o.employeeJobs.Intern>0){
                for(const j of clearableJobs)corp.setJobAssignment(d.name,city,j,0);
                for(const j of jobs)if(a[j]>0)corp.setJobAssignment(d.name,city,j,a[j]);
            }
        }
    }
    focusedRoutes(ns,core);
    if(round>=3&&core.Tobacco){
        const d=corp.getDivision(core.Tobacco.name),city=focusedProductCity(ns,d);
        // Buy the research multiplier promptly; TA-II is bought with its prerequisite together.
        const research=d.researchPoints;
        if(!corp.hasResearched(d.name,"Hi-Tech R&D Laboratory")&&research>=corp.getResearchCost(d.name,"Hi-Tech R&D Laboratory"))
            corp.research(d.name,"Hi-Tech R&D Laboratory");
        if(!corp.hasResearched(d.name,"Market-TA.II")){
            const plan=["Market-TA.I","Market-TA.II"].filter(k=>!corp.hasResearched(d.name,k));
            const cost=plan.reduce((n,k)=>n+corp.getResearchCost(d.name,k),0);
            if(corp.getDivision(d.name).researchPoints>=cost)for(const k of plan)corp.research(d.name,k);
        }
        const products=d.products.map(p=>tryGetProduct(ns,d.name,p,city)).filter(Boolean);
        if(!settling&&(!hqRecovery||products.length<2||corp.getOffice(d.name,city).numEmployees>=6)&&corp.hasWarehouse(d.name,city)&&corp.getOffice(d.name,city).numEmployees>0&&products.length===d.products.length&&!products.some(p=>p.developmentProgress<100)){
            const cash=corp.getCorporation().funds;
            const underfunded=myCorporation.public&&cash<10e9;
            // At low funds, fill empty slots with a modest investment. Product
            // design and advertising scale with investment^0.1 in v3.0.1.
            const cost=underfunded?Math.max(100e6,Math.min(500e6,cash*.10)):Math.max(minimumProductInvestment,cash*.02);
            const hasEmptySlot=d.products.length<getMaxProducts(ns,d.name);
            if((!underfunded||hasEmptySlot)&&cost<=remaining&&cost<=corp.getCorporation().funds-reserve){
                if(d.products.length>=getMaxProducts(ns,d.name)){
                    // Never remove the only completed product; replace the weakest of at least two.
                    const weakest=products.filter(p=>p.developmentProgress>=100).sort((a,b)=>a.rating-b.rating)[0];
                    if(products.length>=2&&weakest)corp.discontinueProduct(d.name,weakest.name);
                }
                if(corp.getDivision(d.name).products.length<getMaxProducts(ns,d.name))
                    spend(cost,()=>corp.makeProduct(d.name,city,"Tobacco-"+Date.now(),cost/2,cost/2));
            }
        }
    }
    // One bounded boost-material plan shared across all cities; buying per second
    // is scheduled against remaining funds for the next market cycle, not free debt.
    remaining=Math.min(remaining,Math.max(0,corp.getCorporation().funds-reserve));
    let boostBudget=settling||hqRecovery?0:Math.max(0,Math.min(remaining*.25,corp.getCorporation().funds*.08));
    const cycleSeconds=constants.secondsPerMarketCycle||10;
    for(const d of getCorpDivisions(ns)){
        const name=getDivisionIndustryName(d),managed=required.includes(name),industry=getIndustry(d);
        const ta2=corp.hasResearched(d.name,"Market-TA.II");
        for(const city of d.cities){
            if(!corp.hasWarehouse(d.name,city))continue;
            const w=corp.getWarehouse(d.name,city);
            const operate=managed||d.lastCycleRevenue>d.lastCycleExpenses;
            if(!operate){
                // Retain unrelated divisions, but stop funding loss-making production.
                if(w.smartSupplyEnabled)corp.setSmartSupply(d.name,city,false);
                for(const m of Object.keys(industry.reqMats))corp.buyMaterial(d.name,city,m,0);
            }else if(hasUnlock(ns,"Smart Supply")){
                if(!w.smartSupplyEnabled)corp.setSmartSupply(d.name,city,true);
                if(managed)for(const m of Object.keys(industry.reqMats))corp.setSmartSupplyOption(d.name,city,m,"leftovers");
            }else if(managed){
                // Lightweight fallback: buy enough for observed consumption, with a
                // small starting quantity and a warehouse-space cap.
                for(const [m,ratio] of Object.entries(industry.reqMats)){
                    const mat=corp.getMaterial(d.name,city,m);
                    const want=Math.max(0,Math.max(-mat.productionAmount*cycleSeconds,ratio*10)-mat.stored);
                    const units=Math.max(0,Math.min(want,Math.max(0,w.size-w.sizeUsed)*.15/materialSizes[m],boostBudget/Math.max(1,mat.marketPrice)));
                    corp.buyMaterial(d.name,city,m,units/cycleSeconds);boostBudget-=units*Math.max(1,mat.marketPrice);
                }
            }
            const mats=Object.fromEntries(bonusMaterials.map(m=>[m,corp.getMaterial(d.name,city,m)]));
            const boostSpace=bonusMaterials.reduce((n,m)=>n+mats[m].stored*materialSizes[m],0);
            const otherSpace=Math.max(0,w.sizeUsed-boostSpace);
            const targetSpace=Math.max(0,Math.min(w.size*(name==="Chemical"?.35:.65),w.size-otherSpace-w.size*.30));
            const targets=focusedBoostTargets(targetSpace,name==="Tobacco"?{...industry.factors,Robots:.25}:industry.factors);
            for(const m of bonusMaterials){
                if(industry.prodMats.includes(m)||Object.hasOwn(industry.reqMats,m))continue;
                const mat=mats[m],price=Math.max(1,mat.marketPrice);
                const units=managed&&!settling?Math.max(0,Math.min(targets[m]-mat.stored,boostBudget/price)):0;
                corp.buyMaterial(d.name,city,m,units/cycleSeconds);boostBudget-=units*price;
                if(managed&&w.sizeUsed>w.size*.92&&mat.stored>targets[m])
                    corp.sellMaterial(d.name,city,m,String((mat.stored-targets[m])/cycleSeconds),"MP");
                else if(managed)corp.sellMaterial(d.name,city,m,"0","MP");
            }
            for(const m of industry.prodMats){
                const mat=corp.getMaterial(d.name,city,m);
                const mult=parseProductPriceMultiplier(String(mat.desiredSellPrice),1);
                const next=focusedNextPrice(mult,mat.productionAmount,mat.actualSellAmount,mat.stored);
                corp.sellMaterial(d.name,city,m,"MAX",ta2?"MP":"MP*"+next);
                if(ta2)corp.setMaterialMarketTA2(d.name,city,m,true);
            }
            for(const p of d.products){
                const product=tryGetProduct(ns,d.name,p,city);if(!product||product.developmentProgress<100)continue;
                const mult=parseProductPriceMultiplier(String(product.desiredSellPrice),1);
                const next=focusedNextPrice(mult,product.productionAmount,product.actualSellAmount,product.stored);
                corp.sellProduct(d.name,city,p,"MAX",ta2?"MP":"MP*"+next,false);
                if(ta2)corp.setProductMarketTA2(d.name,p,true);
            }
        }
    }
    myCorporation=corp.getCorporation();
    if(myCorporation.public&&(hqRecovery||localProductGrowth)&&myCorporation.dividendRate>0)
        corp.issueDividends(0); // Reinvest rather than extract cash while recovering.
    else if(myCorporation.public&&!hqRecovery&&!localProductGrowth&&myCorporation.revenue>myCorporation.expenses&&myCorporation.dividendRate===0&&myCorporation.funds>reserve+10e9)
        corp.issueDividends(.1);
    if(round>=3&&core.Tobacco&&Date.now()-lastBribeAt>=60000){
        lastBribeAt=Date.now();
        // Never drain the operating budget or sacrifice the next investment round.
        if(myCorporation.public)try{await tryVictoryBribe(ns,reserve+myCorporation.funds*.25);}catch(error){logOnce(ns,"BN3 bribe deferred: "+String(error));}
    }
    myCorporation=corp.getCorporation();
    focusedStatus(ns,round,focusedCore(ns),blockers,decision);
}

function tryGetCorporation(ns) {
    try {
        return ns.corporation.getCorporation();
    } catch {
        return null;
    }
}

>>>>>>> origin/main
/**
 * This function is called in our main loop. Assess the current state of the corporation, and improve it as best we can.
 * @param {NS} ns
 **/
async function doManageCorporation(ns) {
    // Assess the current state of the corporation, and figure out our budget.
    myCorporation = ns.corporation.getCorporation();
    let netIncome = myCorporation.revenue - myCorporation.expenses;
    let now = new Date().toLocaleString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
<<<<<<< HEAD
    if (verbose)
        log(ns, `----- [ ${myCorporation.name} Quarterly Report ${now} ] -----`);
    log(ns, `Corporate cash on hand: ${mf(myCorporation.funds)} (Gross: ${mf(myCorporation.revenue)}/s, Net: ${mf(netIncome)}/s)`);
=======

    if (verbose) log(ns, `----- [ ${myCorporation.name} Quarterly Report ${now} ] -----`);
    log(ns, `Corporate cash on hand: ${mf(myCorporation.funds)} (Gross: ${mf(myCorporation.revenue)}/s, Net: ${mf(netIncome)}/s)`);

>>>>>>> origin/main
    // Before the product division exists, spend only enough hashes to automate energy and morale.
    // Saving every hash for two divisions can otherwise strand an unhealthy first division indefinitely.
    if (options['can-spend-hashes'] && myCorporation.divisions.length < initialProductDivisionCount)
        bootstrapEmployeeAutomationWithHashes(ns);
    myCorporation = ns.corporation.getCorporation();
    if (extraReserve > 0 && corporationHasDevelopmentBacklog(ns)) {
        log(ns, `Clearing product reserve ${mf(extraReserve)} while existing divisions still need city, warehouse, or office catch-up.`);
        extraReserve = 0;
    }
    // Morale and energy directly multiply employee productivity. Restore them before discretionary spending,
    // otherwise an unhealthy corporation can stay unprofitable and never qualify for its next funding round.
    const wellnessBudget = Math.max(0, myCorporation.funds - options['reserve-amount'] - extraReserve);
    const wellnessSpent = maintainEmployeeWellness(ns, wellnessBudget);
<<<<<<< HEAD
    if (wellnessSpent > 0)
        myCorporation = ns.corporation.getCorporation();
    // See if we can raise more money.
    await tryRaiseCapital(ns);
=======
    if (wellnessSpent > 0) myCorporation = ns.corporation.getCorporation();

    // See if we can raise more money.
    await tryRaiseCapital(ns);
    if(currentNode===3&&!options.mock&&Date.now()-lastBribeAt>=60000){
        lastBribeAt=Date.now();
        try{await tryVictoryBribe(ns);}catch(error){logOnce(ns,'INFO: Daedalus bribe deferred: '+String(error));}
    }

>>>>>>> origin/main
    myCorporation = ns.corporation.getCorporation();
    let budget = myCorporation.funds - options['reserve-amount'] - extraReserve;
    // Past this point the game can slow down if we keep growing every office forever.
    // Keep a real budget so existing divisions can still catch up in every city, but
    // gate unbounded office growth inside doManageDivision().
    lateGameGrowthLimited = myCorporation.revenue > revenueGrowthSoftcap;
    budget = Math.max(0, budget);
    if (verbose)
        log(ns, ``);
    if (verbose)
        log(ns, `Working with a corporate budget of ${mf(budget)}`);
    if (verbose && lateGameGrowthLimited)
        log(ns, `Late-game growth limit active: catching up underdeveloped city offices without unbounded office growth.`);
<<<<<<< HEAD
=======

>>>>>>> origin/main
    // Let's figure out all of the things we'd like to do, before we commit to anything.
    let tasks = [];
    /**
     * What sort of corporation-wide stuff would we like to do?
     * Buy Unlocks? Buy upgrades?
     */
<<<<<<< HEAD
    let availableUnlocks = [], purchasedUnlocks = [];
    for (const unlockable of unlocks) {
        if (hasUnlock(ns, unlockable))
            purchasedUnlocks.push(unlockable);
        else
            availableUnlocks.push(unlockable);
    }
    for (const unlockable of availableUnlocks) {
        let cost = getUnlockCost(ns, unlockable);
        if (cost > budget)
            continue;
=======
    let availableUnlocks = [],
        purchasedUnlocks = [];
    for (const unlockable of unlocks) {
        if (hasUnlock(ns, unlockable)) purchasedUnlocks.push(unlockable);
        else availableUnlocks.push(unlockable);
    }
    for (const unlockable of availableUnlocks) {
        let cost = getUnlockCost(ns, unlockable);
        if (cost > budget) continue;
>>>>>>> origin/main
        // If we can afford it, and we don't have it yet, consider buying it.
        let shouldBuy = false;
        if (unlockable === 'Smart Supply' && cost < budget * 0.8) {
            // Push this one to the top of the list. Doing it in code is annoying.
            tasks.push(new Task('Unlock ' + unlockable, () => purchaseUnlock(ns, unlockable), cost, 110));
        }
        // Unlocks that have a strong long‑term ROI should be bought more aggressively.
        // The original thresholds were very conservative (25 % of the remaining budget for
        // Warehouse / Office API). Empirical testing shows that early investment in these
        // APIs yields higher profit per RAM spent, because they unlock bulk material buying
        // and automated staffing. We therefore raise the threshold to 50 % of the budget.
        else if (unlockable === 'Warehouse API' && cost < budget * 0.5)
            shouldBuy = true;
        else if (unlockable === 'Office API' && cost < budget * 0.5)
            shouldBuy = true;
        // Shady Accounting and Government Partnership are still valuable, keep the original
        // 50 % threshold but give them a modest priority boost later.
        else if (unlockable === 'Shady Accounting' && cost < budget * 0.5)
            shouldBuy = true;
        else if (unlockable === 'Government Partnership' && cost < budget * 0.5)
            shouldBuy = true;
        // Export was previously commented out – it expands market reach and improves sales
        // margins for all divisions. It is relatively cheap, so we enable it when it costs
        // less than 10 % of the current budget.
<<<<<<< HEAD
        else if (unlockable === 'Export' && cost < budget * 0.1)
            shouldBuy = true;
        // Put the task on our to-do list. Put all unlocks at priority 0 as "nice-to-haves".
        if (shouldBuy)
            tasks.push(new Task('Unlock ' + unlockable, () => purchaseUnlock(ns, unlockable), cost, 0));
    }
    let hasProductionDivision = false;
    for (const division of getCorpDivisions(ns)) {
        let industry = getIndustry(division);
        if (industry.makesProducts)
            hasProductionDivision = true;
=======
        else if (unlockable === 'Export' && cost < budget * 0.1) shouldBuy = true;

        // Put the task on our to-do list. Put all unlocks at priority 0 as "nice-to-haves".
        if (shouldBuy) tasks.push(new Task('Unlock ' + unlockable, () => purchaseUnlock(ns, unlockable), cost, 0));
    }

    let hasProductionDivision = false;
    for (const division of getCorpDivisions(ns)) {
        let industry = getIndustry(division);
        if (industry.makesProducts) hasProductionDivision = true;
>>>>>>> origin/main
    }
    // Can we afford to level any upgrades?
    for (const upgrade of upgrades) {
        let cost = ns.corporation.getUpgradeLevelCost(upgrade);
        let nextLevel = ns.corporation.getUpgradeLevel(upgrade) + 1;
        if (cost > budget)
            continue;
        if (upgrade === 'Wilson Analytics' && cost < budget * 0.9 && hasProductionDivision) {
            // Analytics fuels advertising, which drives up the price of products, which generates profits.
            // Scale the priority based on how cheap this is (cheaper is higher priority [0-100]).
            let priority = Math.round((1 - cost / budget) * 100);
            tasks.push(new Task(`Upgrading '${upgrade}' to level ${nextLevel}`, () => ns.corporation.levelUpgrade(upgrade), cost, priority));
        }
        else if (['Smart Factories', 'Smart Storage'].includes(upgrade) && cost < budget * 0.1) {
            // More storage means more materials, which drives more production. More production means more sales.
            tasks.push(new Task(`Upgrading '${upgrade}' to level ${nextLevel}`, () => ns.corporation.levelUpgrade(upgrade), cost, 10));
        }
        else if (cost < budget * 0.01) {
            // Upgrade other stuff too, as long as it's cheap compared to our budget.
            tasks.push(new Task(`Upgrading '${upgrade}' to level ${nextLevel}`, () => ns.corporation.levelUpgrade(upgrade), cost, 1));
        }
    }
    if (options['can-sell-divisions']) {
        const soldDivisionValue = trySellWeakDivisionForBetterIndustry(ns, budget);
        if (soldDivisionValue > 0) {
            myCorporation = ns.corporation.getCorporation();
            budget = Math.max(0, myCorporation.funds - options['reserve-amount'] - extraReserve);
        }
    }
    // ---------------------------------------------------------------------
    // Expansion of existing divisions – prioritize long‑term profit.
    // ---------------------------------------------------------------------
    // For each division we already own, evaluate missing cities.  Expanding
    // to a new city costs the same amount (officeInitialCost) regardless of
    // division, but the profit impact varies.  We approximate long‑term profit
    // by the division's current revenue – divisions that already generate
    // more money are likely to benefit most from a new market.
    //
    // We create tasks for each affordable city expansion, giving a higher
    // priority to divisions with larger revenue.  The priority is scaled to the
    // proportion of the division's revenue relative to the highest‑earning
    // division, then multiplied by 100 (so priority is in the range 0‑100).
    // This keeps the existing task ordering logic intact while ensuring that
    // expansion decisions are driven by long‑term profit potential.
    const divisionRevenues = getCorpDivisions(ns).map(d => getReportedDivisionRevenue(d));
    const maxRevenue = Math.max(...divisionRevenues, 1); // avoid division by zero
    const expansionCost = getCorpConstants(ns).officeInitialCost;
    for (const division of getCorpDivisions(ns)) {
        // Determine which cities we don't have yet.
        const missing = cities.filter(city => !division.cities.includes(city));
        if (!missing.length)
            continue;
        // Only consider expansion if we can afford at least one city.  The
        // threshold is more generous than the per‑division heuristic earlier –
        // we allow up to 40 % of the remaining budget for a single city if it
        // promises high profit.
        if (expansionCost > budget * 0.4)
            continue;
        // Compute a priority based on revenue share.
        const revenueShare = getReportedDivisionRevenue(division) / maxRevenue;
        const basePriority = Math.round(revenueShare * 100);
        // Create a task for each missing city (usually only a few).
        for (const city of missing) {
            tasks.push(new Task(`Expand ${division.name} to ${city}`, () => doExpandCity(ns, division.name, city), expansionCost, basePriority + 50 // boost above generic upgrades
            ));
        }
    }
    /**
     * Let's take a look at our divisions for big problems. Do we need to expand to a new industry? Are any
     * of our existing industries showing a loss? What else might we need to consider here? We'll be looking
     * at every division at the end of the loop to do maintence, so this is just high level stuff.
     */
    if (myCorporation.divisions.length === 0) {
        // We definitely need a new division!
        // Use up to 80% of our budget to start this first division.
        let newDivisionBudget = budget * 0.9;
        // Just consider the basic materials-producing industries for our first division. Products take a long time to come online.
        let possibleIndustries = industries.filter((ind) => !ind.makesProducts);
        // And only the ones where we'll be able to spend at least half our budget setting up shop.
        possibleIndustries = possibleIndustries.filter((ind) => ind.startupCost < newDivisionBudget * 0.5);
        possibleIndustries.sort((a, b) => getStartupIndustryRank(a.name) - getStartupIndustryRank(b.name) || a.startupCost - b.startupCost);
        let firstIndustry = industryAliases[options['first']] || options['first'];
        let newIndustry = possibleIndustries.find((ind) => ind.name === firstIndustry) || possibleIndustries[0];
        if (newIndustry) {
            tasks.push(new Task(`Add the first division, '${newIndustry.name}'`, () => doCreateNewDivision(ns, newIndustry, newDivisionBudget), newDivisionBudget, 120));
<<<<<<< HEAD
        }
        else {
=======
        } else {
>>>>>>> origin/main
            // If we can't afford to create our first industry, something has gone very wrong. Quit now.
            log(ns, `ERROR: Could not afford to create our first industry!`, 'error', 'true');
            ns.exit();
        }
    }
    // Expand into every industry we can afford, cheapest first. Earlier versions gated this
    // behind product-division funding readiness, which made later material divisions look stuck.
    let offer = ns.corporation.getInvestmentOffer();
    const readyForProductDivision = isReadyForProductDivision(myCorporation, offer);
    const desiredDivisionCount = getDesiredDivisionCount();
    if (!options['no-expansion'] && myCorporation.divisions.length > 0 && myCorporation.divisions.length >= desiredDivisionCount) {
        logOnce(ns, `INFO: Corporation division limit reached in BN${currentNode}: ` +
            `${myCorporation.divisions.length}/${desiredDivisionCount}. Skipping new industry expansion.`);
    }
    if (!options['no-expansion'] && myCorporation.divisions.length > 0 && myCorporation.divisions.length < desiredDivisionCount) {
        let newDivisionBudget = budget * 0.9;
        const existingIndustryNames = getExistingIndustryNames(ns);
        let possibleIndustries = industries.filter((ind) => !existingIndustryNames.has(ind.name));
        if (!readyForProductDivision)
            possibleIndustries = possibleIndustries.filter((ind) => !ind.makesProducts);
        // Keep enough money after product-industry expansion to start its first product immediately.
        possibleIndustries = possibleIndustries.filter((ind) => ind.startupCost + (ind.makesProducts ? minimumProductInvestment : 0) <= newDivisionBudget);
        possibleIndustries.sort((a, b) => getIndustryPreferenceRank(a.name) - getIndustryPreferenceRank(b.name) || a.startupCost - b.startupCost);
        if (verbose && possibleIndustries.length) {
            log(ns, `We would like to expand into a new industry. Possibilities:`);
            for (const industry of possibleIndustries) {
                log(ns, `  ${mf(industry.startupCost)} - ${industry.name}`);
            }
        }
        else if (verbose)
            log(ns, `INFO: We would like to create a new division but none are currently eligible. Willing to spend ${mf(budget)}.`);
        const newIndustry = possibleIndustries[0];
        if (newIndustry) {
            tasks.push(new Task(`Add cheapest available division, '${newIndustry.name}'`, () => doCreateNewDivision(ns, newIndustry, newDivisionBudget), newDivisionBudget, 100));
        }
        else {
            const targetIndustry = industries.filter((ind) => !existingIndustryNames.has(ind.name)).sort((a, b) => getIndustryPreferenceRank(a.name) - getIndustryPreferenceRank(b.name) || a.startupCost - b.startupCost)[0];
            if (targetIndustry)
                log(ns, `INFO: Waiting to afford the next cheapest division '${targetIndustry.name}' ` +
                    `at ${mf(targetIndustry.startupCost + (targetIndustry.makesProducts ? minimumProductInvestment : 0))} including its first product if needed; ` +
                    `expansion budget is ${mf(newDivisionBudget)}.`);
        }
    }
    // If we have all of our divisions bought, it's worth spending hashes on research.
    if (myCorporation.divisions.length >= initialProductDivisionCount) {
        if (options['can-spend-hashes'])
            await doSpendHashes(ns, 'Exchange for Corporation Research');
    }
<<<<<<< HEAD
=======

>>>>>>> origin/main
    /**
     * We've looked at the at the corporation, and come up with a list of tasks we'd like to do. Now, figure out
     * which ones we can actually accomplish on our budget.
     */
    tasks.sort((a, b) => a.cost - b.cost).reverse();
    tasks.sort((a, b) => a.priority - b.priority).reverse();
    /**
     * Finally, run each task in priority order. If we run out of money, should we buy lower priority stuff, or
     * wait? If we wait, the money might get spent expanding a division instead. This may all take some
     * adjustments over time.
     */
    let spent = await runTasks(ns, tasks, budget);
<<<<<<< HEAD
    if (spent)
        budget -= spent;
    if (spent > 0 && verbose)
        log(ns, `Spent ${mf(spent)} of our budget of ${mf(budget)}.`);
=======
    if (spent) budget -= spent;
    if (spent > 0 && verbose) log(ns, `Spent ${mf(spent)} of our budget of ${mf(budget)}.`);

>>>>>>> origin/main
    /**
     * Even though we've done all of our desired high level tasks, we still need to tend to each division individually.
     * If we don't have all the automation bits, we may need to adjust pricing. If we have room in warehouses, we can buy
     * more materials. If we have products, we may be able to start on a new product. We may have research to spend.
     */
    const divisionsToManage = getCorpDivisions(ns)
        .sort((a, b) => getDivisionManagementPriority(ns, b) - getDivisionManagementPriority(ns, a));
    for (const division of divisionsToManage) {
        // If we have multiple divisions, hold the lion's share of the budget for production industries.
        let industry = getIndustry(division);
        let divisionalBudget = budget;
        if (myCorporation.divisions.length > 1 && !industry.makesProducts) {
            divisionalBudget *= 0.05;
        }
        let spent = await doManageDivision(ns, division, divisionalBudget);
<<<<<<< HEAD
        if (spent)
            budget -= spent;
=======
        if (spent) budget -= spent;
>>>>>>> origin/main
    }
}
function getDivisionManagementPriority(ns, division) {
    const industry = getIndustry(division);
    const revenue = division.lastCycleRevenue || getReportedDivisionRevenue(division) || 0;
    if (industry.makesProducts && revenue <= 0)
        return 300;
    if (industry.makesProducts && division.products.length === 0)
        return 280;
    if (!hasUnlock(ns, 'Office API'))
        return industry.makesProducts ? 150 : 0;
    if (industry.makesProducts && getOfficeCatchUpCities(ns, division).length > 0)
        return 220;
    if (getOfficeCatchUpCities(ns, division).length > 0)
        return 120;
    return Math.min(100, Math.log10(Math.max(1, revenue)));
}
/**
 * Try to raise money.
 * Advances through the funding rounds, eventually going public. Potentially spends hacknet hashes for money.
 * @param {NS} ns
 */
async function tryRaiseCapital(ns) {
    // First, spend hacknet hashes.
<<<<<<< HEAD
    if (options['can-spend-hashes'] && myCorporation.funds < 10e9)
=======
    if (options['can-spend-hashes'] && myCorporation.funds < 10e9) 
>>>>>>> origin/main
        await doSpendHashes(ns, 'Sell for Corporation Funds');
    // If we're not public, then raise private funding.
    if (!myCorporation.public) {
        let offer = ns.corporation.getInvestmentOffer();
        // If we've finished round 4, clear our raising capital flag.
<<<<<<< HEAD
        if (offer.round > 4)
            raisingCapital = 0;
        let willAccept = true;
        if (offer && offer.round <= 4) {
            log(ns, `Considering raising private capital round ${offer.round}. Offered ${mf(offer.funds)} for ${nf(offer.shares)} shares.`);
            // Make sure all employees are happy.
            let satisfied = allEmployeesSatisfied(ns);
            if (!satisfied) {
                let prefix = '    *';
                if (!willAccept)
                    prefix = '     ';
                log(ns, `${prefix}  Round ${offer.round} financing waiting on employee stats to stabilize.`);
                willAccept = false;
            }
=======
        if (offer.round > 4) raisingCapital = 0;
        let willAccept = true;
        const fundingBlockers = [];
        if (offer && offer.round <= 4) {
            log(ns, `Considering raising private capital round ${offer.round}. Offered ${mf(offer.funds)} for ${nf(offer.shares)} shares.`);

            // Make sure all employees are happy.
            let satisfied = allEmployeesSatisfied(ns);
            if (!satisfied) {
                fundingBlockers.push('employee-wellness');
                let prefix = '    *';
                if (!willAccept) prefix = '     ';
                log(ns, `${prefix}  Round ${offer.round} financing waiting on employee stats to stabilize.`);
                willAccept = false;
            }

>>>>>>> origin/main
            // Make sure we have filled a reasonable amount of our warehouses with materials.
            for (const division of getCorpDivisions(ns)) {
                let industry = getIndustry(division);
                for (const city of division.cities) {
                    if (!ns.corporation.hasWarehouse(division.name, city)) {
                        fundingBlockers.push('missing-warehouse:'+division.name+'/'+city);
                        let prefix = '    *';
                        if (!willAccept)
                            prefix = '     ';
                        logOnce(ns, `${prefix}  Round ${offer.round} financing waiting on ${division.name}/${city} warehouse.`);
                        willAccept = false;
                        continue;
                    }
                    let warehouse = ns.corporation.getWarehouse(division.name, city);
                    let warehouseSpaceRequiredForCycle = getReservedWarehouseSpace(ns, industry, division, city);
                    let warehouseSpaceAvailable = warehouse.size - warehouseSpaceRequiredForCycle - warehouse.sizeUsed;
                    if (warehouseSpaceAvailable > warehouseSpaceRequiredForCycle * 0.2) {
<<<<<<< HEAD
                        let prefix = '    *';
                        if (!willAccept)
                            prefix = '     ';
=======
                        fundingBlockers.push('warehouse-fill:'+division.name+'/'+city);
                        let prefix = '    *';
                        if (!willAccept) prefix = '     ';
>>>>>>> origin/main
                        log(ns, `${prefix}  Round ${offer.round} financing waiting on ${division.name} warehouses to gain materials.`);
                        willAccept = false;
                        break;
                    }
                }
            }
            // If we have a product division, make sure it has a maximum number of products before we accept the offer.
            for (const division of getCorpDivisions(ns)) {
                const maxProducts = getMaxProducts(ns, division.name);
                let industry = getIndustry(division);
                if (industry.makesProducts && division.products.length < maxProducts) {
<<<<<<< HEAD
                    let prefix = '    *';
                    if (!willAccept)
                        prefix = '     ';
=======
                    fundingBlockers.push('product-count:'+division.name);
                    let prefix = '    *';
                    if (!willAccept) prefix = '     ';
>>>>>>> origin/main
                    log(ns, `${prefix}  Round ${offer.round} financing waiting on ${division.name} division to create products (${division.products.length}/${maxProducts})`);
                    willAccept = false;
                }
                if (offer.round >= 4 && industry.makesProducts) {
                    // Wait for the last product to finish researching
                    let completeProducts = division.products
                        .map((prodName) => tryGetProduct(ns, division.name, prodName, getDivisionProductCity(division)))
                        .filter((prod) => prod && prod.developmentProgress >= 100);
                    if (completeProducts.length < maxProducts) {
<<<<<<< HEAD
                        let prefix = '    *';
                        if (!willAccept)
                            prefix = '     ';
=======
                        fundingBlockers.push('product-development:'+division.name);
                        let prefix = '    *';
                        if (!willAccept) prefix = '     ';
>>>>>>> origin/main
                        log(ns, `${prefix}  Round ${offer.round} financing waiting on ${division.name} division to complete products (${completeProducts.length}/${maxProducts})`);
                        willAccept = false;
                    }
                }
            }
            // TODO: Funding is proportional to revenue. We can cook the books so that revenue looks higher than it should by stockpiling goods, then selling them all at once.
<<<<<<< HEAD
            // Make sure we aren't spending money on materials when we get funding. Each time we come through the loop and would purchase, increment the counter. After 4 times, purchase.
            if (willAccept)
                raisingCapital++;
            else
                raisingCapital = 0;
=======

            // Make sure we aren't spending money on materials when we get funding. Each time we come through the loop and would purchase, increment the counter. After 4 times, purchase.
            if (willAccept) raisingCapital++;
            else raisingCapital = 0;

            try { ns.write('/Temp/corporation-funding-status.txt',JSON.stringify({pid:ns.pid,updated:Date.now(),round:offer.round,willAccept,raisingCapital,blockers:fundingBlockers}), 'w'); } catch {}
>>>>>>> origin/main
            // If we've passed all the checks, then accept the next round of funding.
            if (options['can-accept-funding'] && raisingCapital > 4 && !options.mock) {
                let success = ns.corporation.acceptInvestmentOffer();
                raisingCapital = 0;
<<<<<<< HEAD
                if (success)
                    log(ns, `WARNING: Accepted round ${offer.round} funding. Took ${mf(offer.funds)} for ${nf(offer.shares)} shares.`);
                else
                    log(ns, `ERROR: Tried to accept round ${offer.round} funding, but something went wrong.`);
            }
            else if (options['can-accept-funding'] && raisingCapital > 0) {
                log(ns, `SUCCESS: Raising capital in ${5 - raisingCapital} cycles.`);
            }
        }
        else {
=======
                if (success) log(ns, `WARNING: Accepted round ${offer.round} funding. Took ${mf(offer.funds)} for ${nf(offer.shares)} shares.`);
                else log(ns, `ERROR: Tried to accept round ${offer.round} funding, but something went wrong.`);
            } else if (options['can-accept-funding'] && raisingCapital > 0) {
                log(ns, `SUCCESS: Raising capital in ${5 - raisingCapital} cycles.`);
            }
        } else {
>>>>>>> origin/main
            // We're public, so we can't be raising capital.
            raisingCapital = 0;
        }
        // Finally, if we're out of private funding, we may as well go public
        offer = ns.corporation.getInvestmentOffer();
<<<<<<< HEAD
        if (options['can-go-public'] && !options.mock && offer.round > 4) {
            // Looks like we're out of private funding. Time to go public.
            log(ns, `SUCCESS: Private funding complete. Time to IPO. Selling ${options['issue-shares']} shares.`);
=======
        const profit=myCorporation.revenue-myCorporation.expenses;
        profitableSince=profit>0?(profitableSince||Date.now()):0;
        let earlyIpo=false;
        if(currentNode===3&&offer.round>=3&&offer.round<=4&&profit>0&&Date.now()-profitableSince>=300000){
            try{
                const reserve=options['reserve-amount']+extraReserve+estimateDevelopmentFundingNeed(ns);
                const ownership=Math.max(0,myCorporation.numShares-options['issue-shares'])/myCorporation.totalShares;
                const decision=bn3EarlyIpo({round:offer.round,profit,funds:myCorporation.funds,reserve,offerFunds:offer.funds,
                    ownership,stableMs:Date.now()-profitableSince,backlog:corporationHasDevelopmentBacklog(ns)});
                earlyIpo=decision.ready;
            }catch{} // Missing development data must not interrupt the existing funding route.
        }
        if (options['can-go-public'] && !options.mock && (offer.round > 4||earlyIpo)) {
            // Looks like we're out of private funding. Time to go public.
            log(ns, `SUCCESS: ${earlyIpo?'Profitable and funded BN3 corporation; remaining private offer is small relative to earnings.':'Private funding complete.'} Time to IPO. Issuing ${options['issue-shares']} shares.`);
>>>>>>> origin/main
            ns.corporation.goPublic(options['issue-shares']);
            // and set our dividend to 10%
            ns.corporation.issueDividends(0.1);
        }
<<<<<<< HEAD
    }
    else {
=======
    } else {
>>>>>>> origin/main
        // We're public, so we can't be raising capital.
        raisingCapital = 0;
        if (!options.mock && currentNode===3 && myCorporation.dividendRate===0 &&
            myCorporation.revenue>myCorporation.expenses && myCorporation.funds>=options['reserve-amount']+extraReserve+10e9 &&
            !corporationHasDevelopmentBacklog(ns)) {
            ns.corporation.issueDividends(0.1);
            log(ns,'Restored 10% dividends on profitable, adequately funded BN3 corporation.');
        }
        const issuedFunds = tryIssueNewSharesForGrowth(ns);
        if (issuedFunds > 0)
            myCorporation = ns.corporation.getCorporation();
        tryBuyBackShares(ns);
    }
}
<<<<<<< HEAD
=======


async function tryVictoryBribe(ns,focusedReserve=null){
    const corp=ns.corporation.getCorporation(),constants=getCorpConstants(ns);
    if(corp.valuation<constants.bribeThreshold||corp.revenue<=corp.expenses||!corp.divisions.length)return;
    const reserve=(focusedReserve===null?options['reserve-amount']+extraReserve+estimateDevelopmentFundingNeed(ns):focusedReserve)+Math.max(10e9,(corp.revenue-corp.expenses)*300);
    const surplus=Math.max(0,corp.funds-reserve);
    if(surplus<constants.bribeAmountPerReputation||(focusedReserve===null&&corporationHasDevelopmentBacklog(ns)))return;
    // Use the existing worker helper to avoid adding Singularity APIs to corporation RAM.
    const goal=await getNsDataThroughFile(ns,`(() => {
        const p=ns.getPlayer();
        if(!p.factions.includes("Daedalus")||ns.singularity.getOwnedAugmentations(true).includes("The Red Pill"))return null;
        return {gap:Math.max(0,ns.singularity.getAugmentationRepReq("The Red Pill")-ns.singularity.getFactionRep("Daedalus"))};
    })()`,"/Temp/corporation-bribe-goal.txt",[],false,1,50,true);
    if(!(goal?.gap>0))return;
    const amount=Math.min(goal.gap*constants.bribeAmountPerReputation,surplus*.10);
    if(amount>=constants.bribeAmountPerReputation&&ns.corporation.bribe("Daedalus",amount))
        log(ns,"SUCCESS: Corporate Daedalus bribe "+mf(amount)+" (approx "+nf(amount/constants.bribeAmountPerReputation)+" rep).");
}

>>>>>>> origin/main
function tryIssueNewSharesForGrowth(ns) {
    if (!options['can-issue-new-shares'])
        return 0;
    if (!myCorporation.public)
        return 0;
    if ((myCorporation.issueNewSharesCooldown || 0) > 0) {
        if (verbose)
            logOnce(ns, `INFO: Issue New Shares is on cooldown for ${nf(myCorporation.issueNewSharesCooldown)} game cycles.`);
        return 0;
    }
    if (!Number.isFinite(myCorporation.sharePrice) || myCorporation.sharePrice <= 0)
        return 0;
    const availableBudget = Math.max(0, myCorporation.funds - options['reserve-amount'] - extraReserve);
    const developmentNeed = estimateDevelopmentFundingNeed(ns);
    if (developmentNeed <= availableBudget)
        return 0;
    const fundingGap = developmentNeed - availableBudget;
    const amount = getNewShareIssueAmount(myCorporation, fundingGap, options['issue-new-shares-min-ownership']);
    if (amount <= 0) {
        logOnce(ns, `INFO: Skipping Issue New Shares: funding gap ${mf(fundingGap)}, ` +
            `ownership ${(myCorporation.numShares / myCorporation.totalShares * 100).toFixed(1)}%, ` +
            `min ${(options['issue-new-shares-min-ownership'] * 100).toFixed(1)}%.`);
        return 0;
    }
    try {
        const raised = ns.corporation.issueNewShares(amount);
        log(ns, `SUCCESS: Issued ${nf(amount)} new shares for ${mf(raised)} to fund corporation growth.`, 'success', true);
        return raised;
    }
    catch (e) {
        logOnce(ns, `WARNING: Failed to issue new shares: ${e}`);
        return 0;
    }
}
function tryBuyBackShares(ns) {
    if (!options['can-buy-back-shares'])
        return 0;
    if (!myCorporation.public)
        return 0;
    if (!Number.isFinite(myCorporation.sharePrice) || myCorporation.sharePrice <= 0)
        return 0;
    if ((myCorporation.issuedShares || 0) <= 0)
        return 0;
    const targetOwnership = clamp(Number(options['buyback-shares-target-ownership']), 0, 1);
    const currentOwnership = myCorporation.numShares / myCorporation.totalShares;
    if (!Number.isFinite(targetOwnership) || targetOwnership <= 0 || currentOwnership >= targetOwnership)
        return 0;
    const playerMoney = ns.getPlayer().money;
    const budgetFraction = clamp(Number(options['buyback-shares-budget-fraction']), 0, 1);
    const playerBudget = playerMoney * budgetFraction;
    if (!Number.isFinite(playerBudget) || playerBudget <= 0)
        return 0;
    const amount = getShareBuybackAmount(myCorporation, targetOwnership, playerBudget);
    if (amount <= 0) {
        if (verbose)
            logOnce(ns, `INFO: Skipping Buyback Shares: ownership ${(currentOwnership * 100).toFixed(1)}%, ` +
                `target ${(targetOwnership * 100).toFixed(1)}%, player budget ${mf(playerBudget)}.`);
        return 0;
    }
    const estimatedCost = estimateShareBuybackCost(myCorporation, amount);
    try {
        ns.corporation.buyBackShares(amount);
    }
    catch (e) {
        logOnce(ns, `WARNING: Failed to buy back shares: ${e}`);
    }
    return 0;
}
function estimateDevelopmentFundingNeed(ns) {
    let need = 0;
    const desiredDivisionCount = getDesiredDivisionCount();
    const existingIndustryNames = getExistingIndustryNames(ns);
    const missingIndustries = industries.filter((ind) => !existingIndustryNames.has(ind.name));
    missingIndustries.sort((a, b) => a.startupCost - b.startupCost);
    const missingDivisionSlots = Math.max(0, desiredDivisionCount - myCorporation.divisions.length);
    for (const industry of missingIndustries.slice(0, missingDivisionSlots))
        need += industry.startupCost + (industry.makesProducts ? minimumProductInvestment : 0);
    for (const division of getCorpDivisions(ns)) {
        for (const city of cities) {
            if (!division.cities.includes(city)) {
                need += getCorpConstants(ns).officeInitialCost;
                need += getCorpConstants(ns).warehouseInitialCost;
                continue;
            }
            if (!ns.corporation.hasWarehouse(division.name, city))
                need += getCorpConstants(ns).warehouseInitialCost;
            const office = ns.corporation.getOffice(division.name, city);
            const catchUpOfficeSize = getDivisionCatchUpOfficeSize(ns, division);
            const seats = Math.min(15, office.size, Math.max(0, catchUpOfficeSize - office.size));
            if (seats > 0)
                need += ns.corporation.getOfficeSizeUpgradeCost(division.name, city, seats);
            if (ns.corporation.hasWarehouse(division.name, city)) {
                const warehouse = ns.corporation.getWarehouse(division.name, city);
                if (warehouse.sizeUsed / warehouse.size > 0.85)
                    need += ns.corporation.getUpgradeWarehouseCost(division.name, city);
            }
        }
    }
    return need;
}
function trySellWeakDivisionForBetterIndustry(ns, budget) {
    if (options['no-expansion'])
        return 0;
    const desiredDivisionCount = getDesiredDivisionCount();
    if (myCorporation.divisions.length < desiredDivisionCount)
        return 0;
    if (myCorporation.divisions.length <= 1)
        return 0;
    const offer = ns.corporation.getInvestmentOffer();
    const readyForProductDivision = isReadyForProductDivision(myCorporation, offer);
    const existingIndustryNames = getExistingIndustryNames(ns);
    const missingIndustries = industries
        .filter((industry) => !existingIndustryNames.has(industry.name))
        .filter((industry) => readyForProductDivision || !industry.makesProducts)
        .sort((a, b) => getIndustryPreferenceRank(a.name) - getIndustryPreferenceRank(b.name) || a.startupCost - b.startupCost);
    if (missingIndustries.length === 0)
        return 0;
    const ownedDivisions = getCorpDivisions(ns)
        .map((division) => ({
        division,
        industry: getIndustry(division),
        rank: getIndustryPreferenceRank(getDivisionIndustryName(division)),
        profit: getDivisionProfit(division),
        saleValue: estimateDivisionSaleValue(ns, division),
    }))
        .filter((entry) => entry.rank >= desiredDivisionCount)
        .filter((entry) => isDivisionSafeToSell(ns, entry.division, entry.industry, entry.profit))
        .sort((a, b) => b.rank - a.rank || a.profit - b.profit);
    if (ownedDivisions.length === 0) {
        logOnce(ns, `INFO: Division selling enabled, but no undeveloped weak division is safe to sell.`);
        return 0;
    }
    for (const replacement of missingIndustries) {
        const replacementRank = getIndustryPreferenceRank(replacement.name);
        for (const saleCandidate of ownedDivisions) {
            if (replacementRank >= saleCandidate.rank)
                continue;
            const replacementCost = replacement.startupCost + (replacement.makesProducts ? minimumProductInvestment : 0);
            if (replacementCost > (budget + saleCandidate.saleValue) * 0.9)
                continue;
            try {
                ns.corporation.sellDivision(saleCandidate.division.name);
                fillSpaceQueue = fillSpaceQueue.filter((office) => !office.startsWith(`${saleCandidate.division.name}/`));
                log(ns, `SUCCESS: Sold weak division '${saleCandidate.division.name}' (${saleCandidate.industry.name}) ` +
                    `for about ${mf(saleCandidate.saleValue)} to free a slot for '${replacement.name}'.`, 'success', true);
                return saleCandidate.saleValue;
            }
            catch (e) {
                logOnce(ns, `WARNING: Failed to sell division '${saleCandidate.division.name}': ${e}`);
                return 0;
            }
        }
    }
    return 0;
}
function getIndustryPreferenceRank(industryName) {
    const rank = preferredIndustryOrder.indexOf(industryName);
    return rank >= 0 ? rank : preferredIndustryOrder.length;
}
function getStartupIndustryRank(industryName) {
    const rank = startupIndustryOrder.indexOf(industryName);
    return rank >= 0 ? rank : startupIndustryOrder.length;
}
function isDivisionSafeToSell(ns, division, industry, profit) {
    if (industry.makesProducts && division.products.length > 0)
        return false;
    if (getDivisionResearch(division) > 250)
        return false;
    const corporationProfit = Math.max(0, myCorporation.revenue - myCorporation.expenses);
    if (profit > 0 && profit > corporationProfit * 0.01)
        return false;
    for (const city of division.cities) {
        const office = ns.corporation.getOffice(division.name, city);
        if (office.size > 30 || office.numEmployees > 30)
            return false;
        if (ns.corporation.hasWarehouse(division.name, city)) {
            const warehouse = ns.corporation.getWarehouse(division.name, city);
            if (warehouse.size > 500)
                return false;
        }
    }
    return true;
}
function estimateDivisionSaleValue(ns, division) {
    const industry = getIndustry(division);
    let price = industry.startupCost;
    for (const city of division.cities) {
        if (city === 'Sector-12')
            continue;
        price += getCorpConstants(ns).officeInitialCost;
        if (ns.corporation.hasWarehouse(division.name, city))
            price += getCorpConstants(ns).warehouseInitialCost;
    }
    return price / 2;
}
function getNewShareIssueAmount(corporation, fundingGap, minOwnership) {
    const shareLotSize = 10e6;
    const maxGameShares = roundSharesDown(corporation.totalShares * 0.2, shareLotSize);
    const maxOwnershipShares = roundSharesDown(corporation.numShares / minOwnership - corporation.totalShares, shareLotSize);
    const maxShares = Math.min(maxGameShares, maxOwnershipShares);
    if (maxShares <= 0)
        return 0;
    // The game lowers share price during issuance, so use a conservative average proceeds estimate.
    const estimatedProceedsPerShare = corporation.sharePrice * 0.75;
    const neededShares = roundSharesUp(fundingGap / estimatedProceedsPerShare, shareLotSize);
    return Math.min(maxShares, neededShares);
}
function getShareBuybackAmount(corporation, targetOwnership, playerBudget) {
    const neededShares = Math.ceil(Math.max(0, corporation.totalShares * targetOwnership - corporation.numShares));
    const availableShares = Math.floor(Math.max(0, corporation.issuedShares || 0));
    const affordableShares = Math.floor(Math.max(0, playerBudget / estimateShareBuybackCostPerShare(corporation)));
    return Math.min(neededShares, availableShares, affordableShares, 1e14);
}
function estimateShareBuybackCost(corporation, shares) {
    return shares * estimateShareBuybackCostPerShare(corporation);
}
function estimateShareBuybackCostPerShare(corporation) {
    // The game charges a 10% premium and raises price while buying. Keep a small safety margin.
    return corporation.sharePrice * 1.15;
}
function roundSharesDown(shares, lotSize) {
    return Math.floor(Math.max(0, shares) / lotSize) * lotSize;
}
function roundSharesUp(shares, lotSize) {
    return Math.ceil(Math.max(0, shares) / lotSize) * lotSize;
}
function clamp(value, min, max) {
    if (!Number.isFinite(value))
        return min;
    return Math.min(max, Math.max(min, value));
}
/**
 * Do all employees have enough happiness, energy, and morale?
 * @param {NS} ns
 * @param {number} lowerLimit - minimum for all stats [0,1]
 * @returns {boolean}
 */
function allEmployeesSatisfied(ns, lowerLimit = 0.9995) {
    let allSatisfied = true;
    for (const division of getCorpDivisions(ns)) {
        for (const city of division.cities) {
            let office = ns.corporation.getOffice(division.name, city);
<<<<<<< HEAD
            if (office.numEmployees === 0)
                continue;
=======
            if (office.numEmployees === 0) continue;
>>>>>>> origin/main
            if (office.avgEnergy < office.maxEnergy * lowerLimit || office.avgMorale < office.maxMorale * lowerLimit) {
                allSatisfied = false;
                break;
            }
        }
    }
    return allSatisfied;
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
/**
 * Given a list of tasks, execute them in order.
 * @param {NS} ns
 * @param {Task[]} tasks
 * @param {number} budget
 * @param {boolean} keepSpending Should we keep spending money on items further down the list after hitting an item we can't afford?
 * @returns {number} the amount spent.
 */
async function runTasks(ns, tasks, budget, keepSpending = true) {
    const startingBudget = budget;
    for (const task of tasks) {
        let success = false;
        if (budget - task.cost > 0) {
            log(ns, `  Spending ${mf(task.cost)} on ${task.name}`);
            // Some of the ns.corporation calls we use are void functions, so treat a return value of undefined with no exception as a success.
            if (!options.mock)
                try {
<<<<<<< HEAD
                    const result = await task.run();
                    success = result === undefined ? true : Boolean(result);
                }
                catch (e) {
                    log(ns, `WARNING: Failed to execute ${task.name} - ${task.run}`);
                    log(ns, `WARNING: ${e}`);
                }
            if (success)
                budget -= task.cost;
        }
        if (!success && !keepSpending)
            break;
    }
    return startingBudget - budget;
}
=======
                    success = await task.run();
                    if (success == undefined) success = true;
                } catch (e) {
                    log(ns, `WARNING: Failed to execute ${task.name} - ${task.run}`);
                    log(ns, `WARNING: ${e}`);
                }
            if (success) budget -= task.cost;
        }
        if (!success && !keepSpending) break;
    }
    return startingBudget - budget;
}

>>>>>>> origin/main
/** @param {NS} ns **/
async function doInitialCorporateSetup(ns) {
    // No corporation yet, so create one. Try for a publicly funded corporation first (Only works in BN 3).
    if (options.mock) {
        log(ns, `Would like to create a corporation, but cannot because we are in mock mode. Nothing else to do.`);
        ns.exit();
    }
    let created = false;
    try {
        created = ns.corporation.createCorporation(options['corporation-name'], false);
        if (created)
            log(ns, `Founded seed-funded corporation ${options['corporation-name']}!`, 'info', true);
<<<<<<< HEAD
    }
    catch (err) {
        if (verbose)
            log(ns, `Seed-funded corporation creation unavailable: ${err}`);
=======
    } catch (err) {
        if (verbose) log(ns, `Seed-funded corporation creation unavailable: ${err}`);
>>>>>>> origin/main
    }
    if (!created) {
        let playerMoney = ns.getPlayer().money;
        let stockValue = await getStocksValue(ns);
        if (playerMoney < 150e9 && playerMoney + stockValue >= 150e9) {
            const pid = ns.run(getFilePath('stockmaster.js'), 1, '--liquidate');
            if (!pid) {
                log(ns, `ERROR: Could not launch stockmaster.js --liquidate to fund corporation. ` +
                    `Need ${mf(150e9)}, cash ${mf(playerMoney)}, stocks ${mf(stockValue)}.`, undefined, true);
                ns.exit();
            }
            log(ns, `Liquidating stocks to found self-funded corporation. Need ${mf(150e9)}, cash ${mf(playerMoney)}, stocks ${mf(stockValue)}.`, 'info', true);
            while (ns.isRunning(pid))
                await ns.sleep(100);
            playerMoney = ns.getPlayer().money;
            stockValue = await getStocksValue(ns);
        }
        if (playerMoney >= 150e9) {
            created = ns.corporation.createCorporation(options['corporation-name'], true);
            if (created)
                log(ns, `Founded self-funded corporation ${options['corporation-name']} for ${mf(150e9)}!`, 'info', true);
        }
        else {
            log(ns, `No corporation exists and self-funding is not affordable. Need ${mf(150e9)}, ` +
                `have cash ${mf(playerMoney)}, stocks ${mf(stockValue)}, net ${mf(playerMoney + stockValue)}.`, undefined, true);
            log(ns, `Exiting to free corporation API RAM; rerun when funding is available.`, undefined, true);
            ns.exit();
        }
    }
    if (!created) {
        log(ns, `ERROR: Failed to create corporation even though bootstrap appeared available. Exiting.`, undefined, true);
        ns.exit();
    }
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
/**
 * Create a bare bones new division, then use any remaining money to set it up.
 * @param {NS} ns
 * @param {*} newIndustry
 * @param {number} newDivisionBudget
 * @returns {boolean} true if we created the new division, false if not.
 */
async function doCreateNewDivision(ns, newIndustry, newDivisionBudget) {
<<<<<<< HEAD
    if (options['no-expansion'] || options['mock'])
        return false;
    myCorporation = ns.corporation.getCorporation();
    let numDivisions = myCorporation.divisions.length;
    ns.corporation.expandIndustry(newIndustry.name, newIndustry.name);
=======
    if (options['no-expansion'] || options['mock']) return false;
    myCorporation = ns.corporation.getCorporation();
    let numDivisions = myCorporation.divisions.length;

    ns.corporation.expandIndustry(newIndustry.name, newIndustry.name);

>>>>>>> origin/main
    myCorporation = ns.corporation.getCorporation();
    if (numDivisions === myCorporation.divisions.length) {
        log(ns, `ERROR: Failed to create new division! Expected to create '${newIndustry.name}'.`, 'error', true);
        ns.exit();
    }
    newDivisionBudget -= newIndustry.startupCost;
    log(ns, `Created division '${newIndustry.name}' for ${mf(newIndustry.startupCost)}.`);
    let newDivision = ns.corporation.getDivision(newIndustry.name);
<<<<<<< HEAD
    // Hire the first three employees in Sector-12
    fillSpaceQueue.push(`${newDivision.name}/Sector-12`);
    // Do the first round of purchasing now.
    await doManageDivision(ns, newDivision, newDivisionBudget);
    if (newDivision)
        return true;
    else
        return false;
}
=======

    // Hire the first three employees in Sector-12
    fillSpaceQueue.push(`${newDivision.name}/Sector-12`);

    // Do the first round of purchasing now.
    await doManageDivision(ns, newDivision, newDivisionBudget);
    if (newDivision) return true;
    else return false;
}

>>>>>>> origin/main
/**
 * Given an existing division, try to allocate our budget to growing the business.
 * @param {NS} ns
 * @param {Division} division division from ns.corporation.getDivision()
 * @param {number} budget amount we can spend
 * @returns {number} the amount we spent while managing this division.
 */
async function doManageDivision(ns, division, budget) {
    myCorporation = ns.corporation.getCorporation();
    const industry = getIndustry(division);
    budget = Math.max(0, budget);
    const totalBudget = budget;
<<<<<<< HEAD
    // We can't do much here without both the office and warehouse api.
    for (const api of ['Warehouse API', 'Office API']) {
        if (!hasUnlock(ns, api)) {
            if (verbose)
                log(ns, `Cannot manage division ${division.name} without unlocking '${api}'`);
=======

    // We can't do much here without both the office and warehouse api.
    for (const api of ['Warehouse API', 'Office API']) {
        if (!hasUnlock(ns, api)) {
            if (verbose) log(ns, `Cannot manage division ${division.name} without unlocking '${api}'`);
>>>>>>> origin/main
            return 0;
        }
    }
    /**
     * Take stock of the current state of this division. Just like at the corporate level,
     * collect some tasks that we'd like to do, then see what we can execute. Don't worry too
     * much about spending the whole budget. Anything we don't spend now will get passed on
     * to other divisions, or recycled in the next pass.
     */
<<<<<<< HEAD
    if (verbose)
        log(ns, '');
    if (verbose)
        log(ns, `Managing ${division.name} division with a budget of ${mf(budget)}.`);
    let spent = 0;
    let tasks = [];
=======
    if (verbose) log(ns, '');
    if (verbose) log(ns, `Managing ${division.name} division with a budget of ${mf(budget)}.`);
    let spent = 0;
    let tasks = [];

>>>>>>> origin/main
    // Can we expand to new cities?
    if (division.cities.length < cities.length) {
        // We aren't in all cities yet, so we want to expand.
        for (const city of cities) {
            if (!division.cities.includes(city)) {
                let cost = getCorpConstants(ns).officeInitialCost;
                if (cost < budget * 0.25) {
<<<<<<< HEAD
                    if (verbose)
                        log(ns, `Want to open new offices in ${city}.`);
                    tasks.push(new Task(`Expand ${division.name} to ${city}`, () => doExpandCity(ns, division.name, city), cost, 80));
                }
                else if (verbose)
                    log(ns, `WARNING: We would like to expand to ${city}, but it would cost ${mf(cost)} on our budget of ${mf(budget)}.`);
=======
                    if (verbose) log(ns, `Want to open new offices in ${city}.`);
                    tasks.push(new Task(`Expand ${division.name} to ${city}`, () => doExpandCity(ns, division.name, city), cost, 80));
                } else if (verbose) log(ns, `WARNING: We would like to expand to ${city}, but it would cost ${mf(cost)} on our budget of ${mf(budget)}.`);
>>>>>>> origin/main
            }
        }
    }
    // Go ahead and expand immediately, so we can buy other stuff for any new locations on this cycle.
    if (tasks.length > 0) {
        spent = await runTasks(ns, tasks, budget);
        budget -= spent;
        tasks = [];
    }
    // Update our status
    myCorporation = ns.corporation.getCorporation();
    division = ns.corporation.getDivision(division.name);
    let hasMarketTA2 = ns.corporation.hasResearched(division.name, 'Market-TA.II');
    // Warehouses are foundational for both material and product divisions. Buy
    // missing warehouses before products or ads can consume the whole budget.
    const warehouseBootstrapSpent = await buyMissingDivisionWarehouses(ns, division, budget);
    if (warehouseBootstrapSpent > 0) {
        spent += warehouseBootstrapSpent;
        budget -= warehouseBootstrapSpent;
        myCorporation = ns.corporation.getCorporation();
        division = ns.corporation.getDivision(division.name);
    }
    // Division wide tasks
    const officeCatchUpCities = getOfficeCatchUpCities(ns, division);
    const productRevenueBlocked = industry.makesProducts && (division.lastCycleRevenue || getReportedDivisionRevenue(division) || 0) <= 0;
    const productFoundationBlocked = productRevenueBlocked &&
        (division.products.length === 0 || officeCatchUpCities.length > 0);
    // Can we buy advertising? This is how we go exponential in our production industry.
    let adCount = ns.corporation.getHireAdVertCount(division.name);
    let adPrice = ns.corporation.getHireAdVertCost(division.name);
    if (productFoundationBlocked) {
        logOnce(ns, `INFO: Pausing advertising for ${division.name} until product foundation is funded.`);
    }
    else if (industry.makesProducts && adPrice < budget * 0.9) {
        tasks.push(new Task(`Buy advertising campaign #${adCount + 1} for ${division.name}`, () => ns.corporation.hireAdVert(division.name), adPrice, 60));
    }
    // Buy the first advertising campaign for non-product industries
    else if (adCount == 0 && adPrice < budget * 0.9) {
        // Buy one advertising campaign in material markets
        tasks.push(new Task(`Buy advertising campaign #${adCount + 1} for ${division.name}`, () => ns.corporation.hireAdVert(division.name), adPrice, 60));
    }
    // Consider buying more advertising. All industires with MarketTA2, or a second one for production industries.
    else if (hasMarketTA2 && adPrice < budget * 0.5) {
        tasks.push(new Task(`Buy advertising campaign #${adCount + 1} for ${division.name}`, () => ns.corporation.hireAdVert(division.name), adPrice, 20));
    }
<<<<<<< HEAD
=======

>>>>>>> origin/main
    // Should we spend any research?
    const productResearchPlan = industry.makesProducts
        ? ['uPgrade: Fulcrum', 'uPgrade: Capacity.I', 'uPgrade: Capacity.II']
        : [];
    const researchTypes = [...commonResearchPlan, ...productResearchPlan, ...growthResearchPlan];
    purchaseResearchPlan(ns, division, researchTypes);
    // If this is a production industry, see if we should be researching a new product.
    if (industry.makesProducts) {
        const maxProducts = getMaxProducts(ns, division.name);
        if (division.products.length === 0) {
            const foundationSpent = await bootstrapFirstProductFoundation(ns, division, budget);
            if (foundationSpent > 0) {
                spent += foundationSpent;
                budget -= foundationSpent;
                myCorporation = ns.corporation.getCorporation();
                division = ns.corporation.getDivision(division.name);
            }
        }
        let products = division.products
            .map((p) => tryGetProduct(ns, division.name, p, getDivisionProductCity(division)))
            .filter((product) => product !== null);
        const developmentBacklog = getProductCreationBacklog(ns, division);
        if (developmentBacklog.length > 0) {
            logOnce(ns, `INFO: Skipping product creation for ${division.name}; development backlog: ${developmentBacklog.slice(0, 4).join('; ')}.`);
        }
        else {
            let progress = products.map((p) => p.developmentProgress).filter((cmp) => cmp < 100)[0];
            if (progress == undefined)
                progress = 100;
            if (verbose)
                log(ns, `Projects: ${products.length}/${maxProducts}. Current project: ${nf(progress)}% complete.`);
            if (progress === 100) {
                // No product being researched. Consider creating a new one.
                if (division.products.length < maxProducts) {
                    // We're not full, so go ahead.
                    const productSpend = createNewProduct(ns, division, budget);
                    spent += productSpend;
                    budget -= productSpend;
                } // Discontinue an existing product for a new one if we're not raising capital.
                else {
                    // log(ns, `Considering creating a new product. rC: ${raisingCapital} eR: ${mf(extraReserve)}`);
                    if (raisingCapital === 0) {
                        if (extraReserve > 0 && myCorporation.funds > extraReserve) {
                            // We have enough money saved up. Time to ditch the product with the lowest budget.
                            products.sort((a, b) => budgetFromProductName(a.name) - budgetFromProductName(b.name));
                            let lowBudgetProduct = products[0];
                            if (lowBudgetProduct)
                                ns.corporation.discontinueProduct(division.name, lowBudgetProduct.name);
                            myCorporation = ns.corporation.getCorporation();
                        }
                        // Try to create the Product. If it fails, it will set a reserve for us.
                        const productSpend = createNewProduct(ns, division, budget);
                        spent += productSpend;
                        budget -= productSpend;
                    }
                }
            }
        }
    }
<<<<<<< HEAD
=======

>>>>>>> origin/main
    // Per city tasks.
    const catchUpOfficeSize = getDivisionCatchUpOfficeSize(ns, division);
    for (const city of division.cities) {
        // Can we expand any of our offices for more employees?
        let officeSize = ns.corporation.getOffice(division.name, city).size;
        let seats = 15; // Grow by officeSize when small, then by 15
        seats = Math.min(seats, officeSize);
        if (lateGameGrowthLimited)
            seats = Math.min(seats, catchUpOfficeSize - officeSize);
        let cost;
        if (seats <= 0) {
            // This city is already caught up enough for late-game maintenance.
        }
        else {
            cost = ns.corporation.getOfficeSizeUpgradeCost(division.name, city, seats);
            const officeBudgetShare = getOfficeBudgetShare(ns, industry, division, city);
            if (cost < budget * officeBudgetShare) {
                tasks.push(new Task(`Buy space for ${seats} more employees of ${division.name}/${city}`, () => upgradeOfficeSize(ns, division.name, city, seats), cost, getOfficeGrowthPriority(ns, industry, division, city)));
            }
            else {
                logOnce(ns, `INFO: Office catch-up waiting for budget: ${division.name}/${city} needs ${mf(cost)} ` +
                    `for ${seats} seats; division budget is ${mf(budget)}.`);
            }
        }
        // Can we expand our warehouse space?
        if (!ns.corporation.hasWarehouse(division.name, city)) {
            // We don't have a warehouse here. We should try to buy one in this city.
            cost = getCorpConstants(ns).warehouseInitialCost;
            if (cost < budget * 0.5) {
                tasks.push(new Task(`Buy warehouse ${division.name}/${city}`, () => ns.corporation.purchaseWarehouse(division.name, city), cost, 80));
            }
            // Anything else we want to do with a city requires a warehouse, so just skip to the next city.
            continue;
        }
<<<<<<< HEAD
=======

>>>>>>> origin/main
        // We have a warehouse. Can we expand it?
        let warehouse = ns.corporation.getWarehouse(division.name, city);
        // TODO: How much do we care about expanding the warehouse? We should base it on how much of an impact more materials would have.
        cost = ns.corporation.getUpgradeWarehouseCost(division.name, city);
        const warehouseBudgetShare = getWarehouseBudgetShare(ns, division, city, warehouse);
        if (cost < budget * warehouseBudgetShare) {
            tasks.push(new Task(`Buy warehouse space for ${division.name}/${city}`, () => ns.corporation.upgradeWarehouse(division.name, city), cost, 20));
        }
<<<<<<< HEAD
        // Turn on Smart Supply if we have it
        if (hasUnlock(ns, 'Smart Supply') && !warehouse.smartSupplyEnabled) {
            try {
                if (verbose)
                    log(ns, `Turning on Smart Supply for ${division.name}/${city}.`);
                ns.corporation.setSmartSupply(division.name, city, true);
            }
            catch (e) {
                log(ns, `ERROR: ${e}`);
            }
        }
        else if (!hasUnlock(ns, 'Smart Supply')) {
            // Try to emulate Smart Supply if we don't have it.
            // TODO: I don't think this is working.
            for (const materialName in industry.reqMats) {
                const requiredMaterialName = getCorporationMaterialName(materialName);
                const amtPerProduct = industry.reqMats[requiredMaterialName];
                if (amtPerProduct === undefined)
                    continue;
=======

        // Turn on Smart Supply if we have it
        if (hasUnlock(ns, 'Smart Supply') && !warehouse.smartSupplyEnabled) {
            try {
                if (verbose) log(ns, `Turning on Smart Supply for ${division.name}/${city}.`);
                ns.corporation.setSmartSupply(division.name, city, true);
            } catch (e) {
                log(ns, `ERROR: ${e}`);
            }
        } else if (!hasUnlock(ns, 'Smart Supply')) {
            // Try to emulate Smart Supply if we don't have it.
            // TODO: I don't think this is working.
            for (const requiredMaterialName in industry.reqMats) {
                let amtPerProduct = industry.reqMats[requiredMaterialName];
>>>>>>> origin/main
                let amtRequiredMaterial = 0;
                for (const producedMaterialName of industry.prodMats) {
                    let producedMaterial = ns.corporation.getMaterial(division.name, city, producedMaterialName);
                    let lastProduced = producedMaterial.productionAmount;
<<<<<<< HEAD
                    if (lastProduced < 1)
                        lastProduced = 1 * getDivisionProductionMult(division);
=======
                    if (lastProduced < 1) lastProduced = 1 * getDivisionProductionMult(division);
>>>>>>> origin/main
                    amtRequiredMaterial += lastProduced * amtPerProduct;
                }
                for (const productName of division.products) {
                    let lastProduced = getProductCityStats(ns, division.name, productName, city).produced;
<<<<<<< HEAD
                    if (lastProduced < 1)
                        lastProduced = 1 * getDivisionProductionMult(division);
=======
                    if (lastProduced < 1) lastProduced = 1 * getDivisionProductionMult(division);
>>>>>>> origin/main
                    amtRequiredMaterial += lastProduced * amtPerProduct;
                }
                const requiredMaterial = ns.corporation.getMaterial(division.name, city, requiredMaterialName);
                amtRequiredMaterial -= requiredMaterial.stored;
                amtRequiredMaterial = Math.max(0, amtRequiredMaterial);
                amtRequiredMaterial *= 10; // Produce 10 times per cycle
                // Set the buy amount for this city based on our calculations.
                ns.corporation.buyMaterial(division.name, city, requiredMaterialName, amtRequiredMaterial);
            }
        }
<<<<<<< HEAD
=======

>>>>>>> origin/main
        // Can we buy more materials given the space we currently have?
        // First, wait to cycle around to 'START' so we have a clean read on the warehouse levels.
        await sleepWhileNotInStartState(ns);
        // Calculate the required free space for a production cycle's worth of Material and products.
        let warehouseSpaceRequiredForCycle = getReservedWarehouseSpace(ns, industry, division, city);
<<<<<<< HEAD
        // We don't want to drive the corp too deeply negative with material purchases too soon, or
=======

        // We don't want to drive the corp too deeply negative with material purchases too soon, or 
>>>>>>> origin/main
        // else nothing else will ever be bought, and employees will never get happy.
        let freeSpace = warehouse.size - warehouse.sizeUsed;
        let warehouseSpaceAvailable = freeSpace - warehouseSpaceRequiredForCycle;
        let tolerance = warehouseSpaceRequiredForCycle * 0.01;
        let enoughSpace = warehouseSpaceAvailable >= tolerance; // Tiny safety margin
        const satisfied = allEmployeesSatisfied(ns);
        if ((budget > 0 || satisfied) && enoughSpace && raisingCapital === 0) {
            // We have a decent amount of space to fill.
<<<<<<< HEAD
            if (verbose)
                log(ns, `   ${division.name}/${city} warehouse: Wants +${nf(warehouseSpaceAvailable)} m² materials. ${nf(warehouseSpaceRequiredForCycle)} m² reserved.`);
=======
            if (verbose) log(ns, `   ${division.name}/${city} warehouse: Wants +${nf(warehouseSpaceAvailable)} m² materials. ${nf(warehouseSpaceRequiredForCycle)} m² reserved.`);
>>>>>>> origin/main
            for (const material of bonusMaterials) {
                if (industry.prodMats.includes(material))
                    continue; // Don't fill warehouse with a material this division makes.
                let amt = (industry.scaledMaterialBonus[material] * warehouseSpaceAvailable) / 4;
                // somewhat scale the amount we buy with our budget
                let scaleFactor = Math.log10(budget) - 11; // Don't go full speed until our budget is $100b or more.
                scaleFactor = Math.max(-2, scaleFactor);
                scaleFactor = Math.min(0, scaleFactor);
                let scale = Math.pow(10, scaleFactor);
                // Only scale if we're waiting on employees to get happy.
<<<<<<< HEAD
                if (!satisfied)
                    amt = scale * amt;
                ns.corporation.buyMaterial(division.name, city, material, amt);
            }
        }
        else {
=======
                if (!satisfied) amt = scale * amt;
                ns.corporation.buyMaterial(division.name, city, material, amt);
            }
        } else {
>>>>>>> origin/main
            // Make sure we're not buying anything -- we're either out of room or out of money.
            for (const material of bonusMaterials) {
                ns.corporation.buyMaterial(division.name, city, material, 0);
            }
        }
        // It's possible to get into a situation where we've grown production faster than warehouse space.
        if (warehouseSpaceAvailable < -tolerance) {
            // Start clearing things out.
<<<<<<< HEAD
            if (verbose)
                log(ns, `   ${division.name}/${city} warehouse: Wants to reserve ${nf(warehouseSpaceRequiredForCycle)} of ${nf(warehouse.size)} m², but only ${nf(freeSpace)} m² free! Selling some materials.`);
=======
            if (verbose) log(ns, `   ${division.name}/${city} warehouse: Wants to reserve ${nf(warehouseSpaceRequiredForCycle)} of ${nf(warehouse.size)} m², but only ${nf(freeSpace)} m² free! Selling some materials.`);
>>>>>>> origin/main
            for (const material of allMaterials) {
                let materialInfo = ns.corporation.getMaterial(division.name, city, material);
                let amt = materialInfo.stored;
                let sellAmt = amt * 0.025;
                ns.corporation.sellMaterial(division.name, city, material, sellAmt.toFixed(2), 'MP*0.80');
            }
<<<<<<< HEAD
        }
        else {
=======
        } else {
>>>>>>> origin/main
            // Make sure we reset. It should be safe to sell '0' here, because the things we want to sell will get reset in the price discovery loop.
            for (const material of allMaterials) {
                ns.corporation.sellMaterial(division.name, city, material, '0', 'MP');
            }
        }
    }
    // Figure out which tasks we can afford to run, and in which order.
    tasks.sort((a, b) => a.cost - b.cost).reverse();
    tasks.sort((a, b) => a.priority - b.priority).reverse();
    // Finally, run all the tasks we've collected.
    spent += await runTasks(ns, tasks, budget);
<<<<<<< HEAD
    if (spent > 0 && verbose)
        log(ns, `Spent ${mf(spent)} of our budget of ${mf(totalBudget)}.`);
=======
    if (spent > 0 && verbose) log(ns, `Spent ${mf(spent)} of our budget of ${mf(totalBudget)}.`);

>>>>>>> origin/main
    return spent;
}
async function bootstrapFirstProductFoundation(ns, division, budget) {
    const productCity = getDivisionProductCity(division);
    let spent = 0;
    if (!division.cities.includes(productCity))
        return 0;
    if (!ns.corporation.hasWarehouse(division.name, productCity)) {
        const cost = getCorpConstants(ns).warehouseInitialCost;
        if (cost < myCorporation.funds) {
            spent += await runTasks(ns, [
                new Task(`Buy product warehouse ${division.name}/${productCity}`, () => ns.corporation.purchaseWarehouse(division.name, productCity), cost, 100),
            ], Math.max(budget, cost), false);
        }
        else {
            logOnce(ns, `INFO: Skipping product creation for ${division.name}; product warehouse ${productCity} needs ${mf(cost)}, funds ${mf(myCorporation.funds)}.`);
        }
    }
    let office = ns.corporation.getOffice(division.name, productCity);
    if (office.size > office.numEmployees) {
        const hired = await fillOpenPositions(ns, division.name, productCity);
        if (hired > 0)
            log(ns, `Hired ${hired} product employee(s) for ${division.name}/${productCity}.`);
    }
    return spent;
}
function getMissingWarehouseCities(ns, division) {
    return division.cities.filter((city) => {
        try {
            return !ns.corporation.hasWarehouse(division.name, city);
        }
        catch {
            return false;
        }
    });
}
function getWarehouseCities(ns, division) {
    return division.cities.filter((city) => {
        try {
            return ns.corporation.hasWarehouse(division.name, city);
        }
        catch {
            return false;
        }
    });
}
async function buyMissingDivisionWarehouses(ns, division, budget) {
    const missingWarehouseCities = getMissingWarehouseCities(ns, division);
    if (missingWarehouseCities.length === 0)
        return 0;
    const cost = getCorpConstants(ns).warehouseInitialCost;
    const tasks = missingWarehouseCities.map((city) => new Task(`Buy warehouse ${division.name}/${city}`, () => ns.corporation.purchaseWarehouse(division.name, city), cost, 95));
    return await runTasks(ns, tasks, budget);
}
function getDivisionCatchUpOfficeSize(ns, division) {
    const officeSizes = division.cities.map((city) => ns.corporation.getOffice(division.name, city).size);
    const minOfficeSize = Math.min(...officeSizes);
    const maxOfficeSize = Math.max(...officeSizes);
    const baseTarget = Math.max(lateGameCatchUpOfficeSize, maxOfficeSize);
    const nextGrowthTarget = minOfficeSize >= baseTarget ? baseTarget + 15 : baseTarget;
    return Math.min(getDynamicOfficeSizeLimit(ns, division), nextGrowthTarget);
}
function getDynamicOfficeSizeLimit(ns, division) {
    const industry = getIndustry(division);
    const revenueScale = Math.max(0, Math.floor(Math.log10(Math.max(1, myCorporation.revenue)) - 21));
    const fundsScale = Math.max(0, Math.floor(Math.log10(Math.max(1, myCorporation.funds)) - 24));
    const scale = Math.max(revenueScale, fundsScale);
    let limit = lateGameBaseOfficeSizeLimit + scale * 500;
    if (industry.makesProducts)
        limit += 1000;
    return Math.min(lateGameMaxOfficeSizeLimit, Math.max(lateGameBaseOfficeSizeLimit, limit));
}
function getOfficeCatchUpCities(ns, division) {
    const catchUpOfficeSize = getDivisionCatchUpOfficeSize(ns, division);
    return division.cities.filter((city) => ns.corporation.getOffice(division.name, city).size < catchUpOfficeSize);
}
function getOfficeBudgetShare(ns, industry, division, city) {
    if (lateGameGrowthLimited)
        return 0.75;
    if (industry.makesProducts && city === getDivisionProductCity(division))
        return 0.85;
    if (industry.makesProducts)
        return 0.3;
    const divisionProfit = getDivisionProfit(division);
    if (divisionProfit > myCorporation.revenue * 0.05)
        return 0.55;
    return 0.35;
}
function getOfficeGrowthPriority(ns, industry, division, city) {
    if (industry.makesProducts && city === getDivisionProductCity(division))
        return 92;
    const catchUpOfficeSize = getDivisionCatchUpOfficeSize(ns, division);
    const officeSize = ns.corporation.getOffice(division.name, city).size;
    if (officeSize < catchUpOfficeSize * 0.5)
        return 88;
    return 72;
}
function getWarehouseBudgetShare(ns, division, city, warehouse) {
    const officeCatchUpCities = getOfficeCatchUpCities(ns, division);
    const usedRatio = warehouse.sizeUsed / warehouse.size;
    if (officeCatchUpCities.length > 0) {
        if (usedRatio > 0.95)
            return 0.2;
        if (usedRatio > 0.85)
            return 0.1;
        return 0;
    }
    if (usedRatio > 0.90)
        return 0.25;
    if (usedRatio > 0.75)
        return 0.15;
    if (usedRatio > 0.65)
        return 0.05;
    return 0;
}
function getCorporationDevelopmentBacklog(ns) {
    if (!hasUnlock(ns, 'Office API') || !hasUnlock(ns, 'Warehouse API'))
        return [];
    const backlog = [];
    for (const division of getCorpDivisions(ns)) {
        const missingCities = cities.filter((city) => !division.cities.includes(city));
        if (missingCities.length > 0)
            backlog.push(`${division.name} missing city ${missingCities[0]}`);
        const missingWarehouseCities = getMissingWarehouseCities(ns, division);
        if (missingWarehouseCities.length > 0)
            backlog.push(`${division.name} missing warehouse ${missingWarehouseCities[0]}`);
        const officeCatchUpCities = getOfficeCatchUpCities(ns, division);
        if (officeCatchUpCities.length > 0)
            backlog.push(`${division.name} office catch-up ${officeCatchUpCities[0]}`);
    }
    return backlog;
}
function getFirstProductDevelopmentBacklog(ns, division) {
    return getProductCreationBacklog(ns, division);
}
function getProductCreationBacklog(ns, division) {
    if (!hasUnlock(ns, 'Office API') || !hasUnlock(ns, 'Warehouse API'))
        return [];
    const productCity = getDivisionProductCity(division);
    const backlog = [];
    if (!division.cities.includes(productCity))
        backlog.push(`${division.name} missing product city ${productCity}`);
    else {
        if (!ns.corporation.hasWarehouse(division.name, productCity))
            backlog.push(`${division.name} missing product warehouse ${productCity}`);
        const office = ns.corporation.getOffice(division.name, productCity);
        if (office.numEmployees === 0)
            backlog.push(`${division.name} missing product employees ${productCity}`);
    }
    return backlog;
}
function corporationHasDevelopmentBacklog(ns) {
    return getCorporationDevelopmentBacklog(ns).length > 0;
}
/**
 * How much space do we need to leave fee in this warehouse for a full cycle of production?
 * @param {NS} ns
 * @param {Industry} industry
 * @param {Division} division
 * @param {string} city
 * @returns {number}
 */
function getReservedWarehouseSpace(ns, industry, division, city) {
    let rawMaterialSize = 0;
    let warehouseSpaceRequiredForCycle = 0;
    let maxProd = 0;
<<<<<<< HEAD
    // Products take the same space as what was used to create it.
    for (const materialName in industry.reqMats) {
        const matName = getCorporationMaterialName(materialName);
        const matAmt = industry.reqMats[matName];
        if (matAmt !== undefined)
            rawMaterialSize += matAmt * materialSizes[matName];
    }
    // Max production is based on a bunch of production multipliers.
    maxProd = getMaximumProduction(ns, division, city);
=======

    // Products take the same space as what was used to create it.
    for (const matName in industry.reqMats) {
        let matAmt = industry.reqMats[matName];
        rawMaterialSize += matAmt * materialSizes[matName];
    }

    // Max production is based on a bunch of production multipliers.
    maxProd = getMaximumProduction(ns, division, city);

>>>>>>> origin/main
    // How many materials could we produce? Material sizes are predefined.
    for (const matName of industry.prodMats) {
        warehouseSpaceRequiredForCycle += materialSizes[matName] * maxProd;
    }
<<<<<<< HEAD
=======

>>>>>>> origin/main
    if (industry.makesProducts) {
        const readableProducts = division.products
            .map((productName) => tryGetProduct(ns, division.name, productName, getDivisionProductCity(division)))
            .filter((product) => product !== null);
        const hasUnreadableProducts = readableProducts.length < division.products.length;
        const activeProductSlots = Math.max(division.products.length, readableProducts.some((product) => product.developmentProgress < 100) || hasUnreadableProducts ? 1 : 0);
        warehouseSpaceRequiredForCycle += activeProductSlots * maxProd * rawMaterialSize;
    }
<<<<<<< HEAD
    // We produce stuff 10 times per cycle
    warehouseSpaceRequiredForCycle *= 10;
    // If we don't have automatic price discovery, we'll need some extra free space.
    let hasMarketTA2 = ns.corporation.hasResearched(division.name, 'Market-TA.II');
    if (!hasMarketTA2)
        warehouseSpaceRequiredForCycle *= 3;
    else
        warehouseSpaceRequiredForCycle *= 1.5;
    return warehouseSpaceRequiredForCycle;
}
=======

    // We produce stuff 10 times per cycle
    warehouseSpaceRequiredForCycle *= 10;

    // If we don't have automatic price discovery, we'll need some extra free space.
    let hasMarketTA2 = ns.corporation.hasResearched(division.name, 'Market-TA.II');
    if (!hasMarketTA2) warehouseSpaceRequiredForCycle *= 3;
    else warehouseSpaceRequiredForCycle *= 1.5;

    return warehouseSpaceRequiredForCycle;
}

>>>>>>> origin/main
function getMaximumProduction(ns, division, city) {
    let office = ns.corporation.getOffice(division.name, city);
    let officeMult = getOfficeProductivity(office); // Workers
    let prodMult = getDivisionProductionMult(division); // Materials
    let corpMult = 1 + 0.03 * ns.corporation.getUpgradeLevel('Smart Factories'); // Corporate upgrades.
    let resMult = 1;
<<<<<<< HEAD
    if (ns.corporation.hasResearched(division.name, 'Drones - Assembly'))
        resMult *= 1.2;
    if (ns.corporation.hasResearched(division.name, 'Self-Correcting Assemblers'))
        resMult *= 1.1;
    let maxProd = officeMult * prodMult * corpMult * resMult;
    return maxProd;
}
=======
    if (ns.corporation.hasResearched(division.name, 'Drones - Assembly')) resMult *= 1.2;
    if (ns.corporation.hasResearched(division.name, 'Self-Correcting Assemblers')) resMult *= 1.1;
    let maxProd = officeMult * prodMult * corpMult * resMult;
    return maxProd;
}

>>>>>>> origin/main
/**
 * Try to create a new product for this division, with a budget at least twice the size of the last
 * one we bought. If we don't have enough money, or all our product slots are full,
 * then set a reserve for the desired amount.
 *
 * @param {NS} ns
 * @param {Division} division
 * @param {number} availableBudget
 * @returns amount of money spent, if any.
 */
function createNewProduct(ns, division, availableBudget = Infinity) {
    let wantToSpend = minimumProductInvestment;
    let spent = 0;
    const spentOnProducts = division.products
        .map((p) => budgetFromProductName(p))
        .filter((budget) => Number.isFinite(budget) && budget > 0)
        .sort((a, b) => b - a);
    if (division.products.length > 0) {
        const fallbackSpend = minimumProductInvestment * Math.pow(2, division.products.length - 1);
        const previousSpend = spentOnProducts.length > 0 ? (spentOnProducts[0] ?? 0) * 2 : 0;
        const revenueSpend = Number.isFinite(myCorporation.revenue) && myCorporation.revenue > 0 ? myCorporation.revenue * 100 : 0;
        wantToSpend = Math.max(previousSpend, fallbackSpend, revenueSpend, minimumProductInvestment);
    }
    if (!Number.isFinite(wantToSpend) || wantToSpend <= 0) {
        log(ns, `WARNING: Product budget for ${division.name} was invalid; falling back to ${mf(minimumProductInvestment)}.`);
        wantToSpend = minimumProductInvestment;
    }
    if (Number.isFinite(availableBudget)) {
        const productBudgetCap = Math.max(minimumProductInvestment, availableBudget * 0.5);
        if (wantToSpend > productBudgetCap) {
            if (verbose)
                log(ns, `Capping ${division.name} product budget from ${mf(wantToSpend)} to ${mf(productBudgetCap)} to keep division development moving.`);
            wantToSpend = productBudgetCap;
        }
    }
    let productname = `${getProductNamePrefix(division)}-${Math.log10(wantToSpend).toFixed(2)}`;
    try {
        ns.corporation.makeProduct(division.name, getDivisionProductCity(division), productname, wantToSpend / 2, wantToSpend / 2);
        log(ns, `Creating new product '${productname}' for ${mf(wantToSpend)}.`, 'info', true);
        spent += wantToSpend;
        extraReserve = 0;
<<<<<<< HEAD
    }
    catch (e) {
=======
    } catch (e) {
>>>>>>> origin/main
        const errorMessage = String(e);
        if (errorMessage.includes('already at the max products')) {
            extraReserve = 0;
            if (verbose)
                log(ns, `Skipping product creation for ${division.name}: product slots are full.`);
            return spent;
        }
        // Product reserves are soft; huge reserves can freeze office and warehouse catch-up.
        const reserveCap = Math.max(minimumProductInvestment, myCorporation.funds * 0.25);
        extraReserve = Math.min(wantToSpend, reserveCap);
        log(ns, `WARNING: Failed to create product for ${division.name}: ${e}`);
        log(ns, `Reserving budget of ${mf(extraReserve)} for next product.`);
    }
    return spent;
}
<<<<<<< HEAD
function getMaxProducts(ns, divisionName) {
    let maxProducts = 3;
    if (ns.corporation.hasResearched(divisionName, 'uPgrade: Capacity.I'))
        maxProducts++;
    if (ns.corporation.hasResearched(divisionName, 'uPgrade: Capacity.II'))
        maxProducts++;
    return maxProducts;
}
=======

function getMaxProducts(ns, divisionName) {
    let maxProducts = 3;
    if (ns.corporation.hasResearched(divisionName, 'uPgrade: Capacity.I')) maxProducts++;
    if (ns.corporation.hasResearched(divisionName, 'uPgrade: Capacity.II')) maxProducts++;
    return maxProducts;
}

>>>>>>> origin/main
/** @param {NS} ns */
async function sleepWhileNotInStartState(ns, waitForNext = false) {
    myCorporation = ns.corporation.getCorporation();
    if (waitForNext) {
        while (getCorpState(myCorporation) === 'START') {
<<<<<<< HEAD
            if (ns.corporation.nextUpdate)
                await ns.corporation.nextUpdate();
            else
                await ns.sleep(50);
=======
            if (ns.corporation.nextUpdate) await ns.corporation.nextUpdate();
            else await ns.sleep(50);
>>>>>>> origin/main
            myCorporation = ns.corporation.getCorporation();
        }
    }
    let lastState = 'Unknown';
    while (getCorpState(myCorporation) !== 'START') {
        const state = getCorpState(myCorporation);
        if (verbose && state !== lastState) {
            log(ns, `Waiting for corporation to move into the 'START' status. Currently: '${state}'.`);
            lastState = state;
        }
<<<<<<< HEAD
        if (ns.corporation.nextUpdate)
            await ns.corporation.nextUpdate();
        else
            await ns.sleep(50); // Better keep the sleep short, in case we're in catch-up mode.
=======
        if (ns.corporation.nextUpdate) await ns.corporation.nextUpdate();
        else await ns.sleep(50); // Better keep the sleep short, in case we're in catch-up mode.
>>>>>>> origin/main
        myCorporation = ns.corporation.getCorporation();
    }
    myCorporation = ns.corporation.getCorporation();
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
/**
 * Buy the specified number of seats, and hire employees to fill them.
 * @param {NS} ns
 * @param {string} divisionName
 * @param {string} city
 * @param {number} seats
 * @returns {boolean} returns true on success
 */
async function upgradeOfficeSize(ns, divisionName, city, seats) {
    // First buy the new seats.
    let success = false;
    try {
<<<<<<< HEAD
        if (seats > 0)
            ns.corporation.upgradeOfficeSize(divisionName, city, seats);
        success = true;
    }
    catch (e) {
        log(ns, `ERROR: Failed to upgrade office size by ${seats} seats in ${city}.`);
        log(ns, `ERROR: ${e}`);
    }
    if (!success)
        return false;
=======
        if (seats > 0) ns.corporation.upgradeOfficeSize(divisionName, city, seats);
        success = true;
    } catch (e) {
        log(ns, `ERROR: Failed to upgrade office size by ${seats} seats in ${city}.`);
        log(ns, `ERROR: ${e}`);
    }
    if (!success) return false;

>>>>>>> origin/main
    /**
     * Now that we have more office space, we need to hire and assign workers. Since
     * worker assignment takes a long time, add them to a queue and we'll handle it
     * later.
     */
    fillSpaceQueue.push(`${divisionName}/${city}`);
<<<<<<< HEAD
    return true;
}
=======

    return true;
}

>>>>>>> origin/main
async function fillOpenPositionsFromQueue(ns) {
    myCorporation = ns.corporation.getCorporation();
    fillSpaceQueue = [...new Set(fillSpaceQueue)]; // Unique
    let filledOffices = 0;
    let hiredEmployees = 0;
    while (fillSpaceQueue.length > 0) {
        let office = fillSpaceQueue.shift();
        if (office === undefined)
            continue;
        let divisionName = office.split('/')[0];
        let cityName = office.split('/')[1];
        if (divisionName === undefined || cityName === undefined)
            continue;
        const validCity = cities.find((city) => city === cityName);
        if (!validCity)
            continue;
        if (!corporationHasDivision(ns, divisionName)) {
            logOnce(ns, `INFO: Skipping stale hiring queue entry for missing division '${divisionName}'.`);
            continue;
        }
        const division = ns.corporation.getDivision(divisionName);
        if (!division.cities.includes(validCity)) {
            logOnce(ns, `INFO: Skipping stale hiring queue entry for missing office '${divisionName}/${cityName}'.`);
            continue;
        }
        const hired = await fillOpenPositions(ns, divisionName, validCity);
        if (hired > 0) {
            filledOffices++;
            hiredEmployees += hired;
        }
        myCorporation = ns.corporation.getCorporation();
    }
    if (filledOffices > 0)
        log(ns, `Hired ${hiredEmployees} employee(s) across ${filledOffices} office(s).`);
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
/**
 * Fill any open positions with employees.
 * @param {NS} ns
 * @param {string} divisionName
 * @param {string} cityName
 */
async function fillOpenPositions(ns, divisionName, cityName) {
    if (options.mock)
        return 0;
    if (!corporationHasDivision(ns, divisionName))
        return 0;
    const division = ns.corporation.getDivision(divisionName);
    if (!division.cities.includes(cityName))
        return 0;
    let office = ns.corporation.getOffice(divisionName, cityName);
    let openJobs = office.size - office.numEmployees;
    for (let i = 0; i < openJobs; i++) {
        ns.corporation.hireEmployee(divisionName, cityName);
    }
    office = ns.corporation.getOffice(divisionName, cityName);
    if (office.numEmployees > 0) {
<<<<<<< HEAD
        if (verbose)
            log(ns, `Assigning ${office.numEmployees} employees to work in ${divisionName}/${cityName}`);
        const industry = getIndustry(division);
        const isProductHeadquarters = industry.makesProducts && cityName === getDivisionProductCity(division);
        const assignments = getEmployeeAssignments(office.numEmployees, isProductHeadquarters);
=======
        if (verbose) log(ns, `Assigning ${office.numEmployees} employees to work in ${divisionName}/${cityName}`);
        const industry = getIndustry(division);
        const isProductHeadquarters = industry.makesProducts && cityName === getDivisionProductCity(division);
        const assignments = getEmployeeAssignments(office.numEmployees, isProductHeadquarters);

>>>>>>> origin/main
        // Release current assignments first. In Bitburner 3.x, increases can only consume Unassigned employees.
        for (const job of clearableJobs)
            await ns.corporation.setJobAssignment(divisionName, cityName, job, 0);
        for (const job of jobs)
            await ns.corporation.setJobAssignment(divisionName, cityName, job, assignments[job]);
    }
    return openJobs;
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
/**
 * Attempt to find a reasonablly stable price for each product. This will take several production cycles to stabilize.
 * @param {NS} ns
 */
async function doPriceDiscovery(ns) {
<<<<<<< HEAD
    if (verbose)
        log(ns, ``);
    if (verbose)
        log(ns, `Doing price discovery for products.`);
=======
    if (verbose) log(ns, ``);
    if (verbose) log(ns, `Doing price discovery for products.`);
>>>>>>> origin/main
    myCorporation = ns.corporation.getCorporation();
    for (const division of getCorpDivisions(ns)) {
        const industry = getIndustry(division);
        const warehouseCities = getWarehouseCities(ns, division);
        if (warehouseCities.length === 0) {
            if (industry.makesProducts)
                logOnce(ns, `INFO: ${division.name} has no revenue: no city has a warehouse yet.`);
            else if (verbose)
                log(ns, `Skipping price discovery for ${division.name}: no city has a warehouse yet.`);
            continue;
        }
        // If we have Market-TA.II researched, just let that work.
        let hasMarketTA2 = ns.corporation.hasResearched(division.name, 'Market-TA.II');
        if (hasMarketTA2) {
            for (const city of warehouseCities) {
                // Default prices
                industry.prodMats.forEach((material) => ns.corporation.sellMaterial(division.name, city, material, 'MAX', 'MP'));
<<<<<<< HEAD
                division.products.forEach((product) => ns.corporation.sellProduct(division.name, city, product, 'MAX', 'MP', false));
=======
                division.products.forEach((product) => ns.corporation.sellProduct(division.name, city, product, 'MAX', 'MP'));
>>>>>>> origin/main
                // Turn on automation.
                industry.prodMats.forEach((material) => ns.corporation.setMaterialMarketTA2(division.name, city, material, true));
                division.products.forEach((product) => ns.corporation.setProductMarketTA2(division.name, product, true));
            }
            if (industry.makesProducts)
                logProductRevenueStatus(ns, division, warehouseCities);
            // No need to do any other price discovery on this division.
            continue;
        }
<<<<<<< HEAD
=======

>>>>>>> origin/main
        // Materials are easy. Just sell them for Market price.
        for (const materialName of industry.prodMats) {
            for (const city of warehouseCities) {
                // MAX also sells any backlog accumulated during an earlier production or pricing bottleneck.
                ns.corporation.sellMaterial(division.name, city, materialName, 'MAX', 'MP');
            }
        }
<<<<<<< HEAD
=======

>>>>>>> origin/main
        // Go through each product, and see if the price needs to be adjusted. We can only
        // adjust the price on a per-product basis (desipe the UI letting you do it
        // manually, the API is busted.)
        let prevProductMultiplier = 1.0;
        for (const productName of division.products) {
            const productCity = getDivisionProductCity(division);
            if (!warehouseCities.includes(productCity)) {
                if (verbose)
                    log(ns, `Skipping price discovery for ${division.name}/${productName}: product city '${productCity}' has no warehouse yet.`);
                continue;
            }
            const product = tryGetProduct(ns, division.name, productName, productCity);
<<<<<<< HEAD
            if (!product)
                continue;
            if (product.developmentProgress < 100)
                continue;
=======
            if (!product) continue;
            if (product.developmentProgress < 100) continue;
>>>>>>> origin/main
            let sPrice = `${product.desiredSellPrice}`;
            // sPrice ought to be of the form 'MP * 123.45'. If not, we should use the price of the last product we calculated.
            let lastPriceMultiplier = parseProductPriceMultiplier(sPrice, prevProductMultiplier);
            let votes = [];
            for (const city of warehouseCities) {
                // Each city is going to "vote" for how they want the price to be manipulated.
                const cityStats = getProductCityStats(ns, division.name, productName, city);
                let qty = cityStats.qty;
                let produced = cityStats.produced;
                let sold = cityStats.sold;
                // if (verbose) log(ns, `${division.name}/${city}:${product.name} (qty, prod, sold): ${[qty, produced, sold].map((n) => nf(n))}`);
<<<<<<< HEAD
=======

>>>>>>> origin/main
                if (produced == sold && qty == 0) {
                    // We sold every item we produced. Vote to double the price.
                    votes.push(lastPriceMultiplier * 2);
                }
                // If we've accumulated a big stockpile, reduce our prices.
                else if (qty > produced * 100) {
                    votes.push(lastPriceMultiplier * 0.9);
<<<<<<< HEAD
                }
                else if (qty > produced * 40) {
                    votes.push(lastPriceMultiplier * 0.95);
                }
                else if (qty > produced * 20) {
=======
                } else if (qty > produced * 40) {
                    votes.push(lastPriceMultiplier * 0.95);
                } else if (qty > produced * 20) {
>>>>>>> origin/main
                    votes.push(lastPriceMultiplier * 0.98);
                }
                // Our stock levels must be good. If we sold less than production, then our price is probably high
                else if (sold < produced) {
                    let newMultiplier = lastPriceMultiplier;
                    if (sold <= produced * 0.5) {
                        newMultiplier *= 0.75; // Our price is very high.
<<<<<<< HEAD
                    }
                    else if (sold <= produced * 0.9) {
                        newMultiplier *= 0.95; // Our price is a bit high.
                    }
                    else {
=======
                    } else if (sold <= produced * 0.9) {
                        newMultiplier *= 0.95; // Our price is a bit high.
                    } else {
>>>>>>> origin/main
                        newMultiplier *= 0.99; // Our price is just barely high
                    }
                    votes.push(newMultiplier);
                }
                // If we sold more than production, then our price is probably low.
                else if (produced < sold) {
                    let newMultiplier = lastPriceMultiplier;
                    if (sold >= produced * 2) {
                        newMultiplier *= 2; // We sold way too much. Double the price.
<<<<<<< HEAD
                    }
                    else if (sold >= produced * 1.33) {
                        newMultiplier *= 1.05; // We sold a bit too much. Bring the price up a bit.
                    }
                    else {
=======
                    } else if (sold >= produced * 1.33) {
                        newMultiplier *= 1.05; // We sold a bit too much. Bring the price up a bit.
                    } else {
>>>>>>> origin/main
                        newMultiplier *= 1.01;
                    }
                    votes.push(newMultiplier);
                }
            } // end for-cities
            // All of the cities have voted. Use the lowest price that the cities have asked for.
            votes = votes.filter((vote) => Number.isFinite(vote) && vote > 0);
            if (votes.length == 0) {
                log(ns, `WARNING: No valid price votes for '${productName}'. Resetting price to MP.`);
                ns.corporation.sellProduct(division.name, productCity, productName, 'MAX', 'MP', true);
                prevProductMultiplier = 1.0;
                continue;
            }
            votes.sort((a, b) => a - b);
<<<<<<< HEAD
            let newMultiplier = Math.max(0.001, votes[0] ?? 1.0);
            let newPrice = `MP*${newMultiplier.toFixed(3)}`;
            // if (verbose) log(ns, `${prefix}Votes: ${votes.map((n) => nf(n)).join(', ')}.`);
            let sChange = percentChange(lastPriceMultiplier, newMultiplier);
            if (verbose)
                log(ns, `    Adjusting '${productName}' price from ${sPrice} to ${newPrice} (${sChange}).`);
            try {
                ns.corporation.sellProduct(division.name, productCity, productName, 'MAX', newPrice, true);
            }
            catch (err) {
=======
            let newMultiplier = Math.max(0.001, votes[0]);
            let newPrice = `MP*${newMultiplier.toFixed(3)}`;
            // if (verbose) log(ns, `${prefix}Votes: ${votes.map((n) => nf(n)).join(', ')}.`);
            let sChange = percentChange(lastPriceMultiplier, newMultiplier);
            if (verbose) log(ns, `    Adjusting '${productName}' price from ${sPrice} to ${newPrice} (${sChange}).`);
            try {
                ns.corporation.sellProduct(division.name, productCity, productName, 'MAX', newPrice, true);
            } catch (err) {
>>>>>>> origin/main
                log(ns, `WARNING: Failed to set '${productName}' price to ${newPrice}; resetting to MP. ${err}`);
                ns.corporation.sellProduct(division.name, productCity, productName, 'MAX', 'MP', true);
                newMultiplier = 1.0;
            }
            prevProductMultiplier = newMultiplier;
        } // end for-products
        logProductRevenueStatus(ns, division, warehouseCities);
    } // end for-divisions
    if (verbose)
        log(ns, ``);
}
<<<<<<< HEAD
function parseProductPriceMultiplier(price, fallback = 1.0) {
    if (typeof price != 'string')
        return fallback;
    const match = price.match(/MP\s*\*\s*([0-9]*\.?[0-9]+)/i);
    if (!match)
        return fallback;
    const multiplier = Number.parseFloat(match[1] ?? '');
=======

function parseProductPriceMultiplier(price, fallback = 1.0) {
    if (typeof price != 'string') return fallback;
    const match = price.match(/MP\s*\*\s*([0-9]*\.?[0-9]+(?:e[+-]?\d+)?)/i);
    if (!match) return fallback;
    const multiplier = Number.parseFloat(match[1]);
>>>>>>> origin/main
    return Number.isFinite(multiplier) && multiplier > 0 ? multiplier : fallback;
}
function logProductRevenueStatus(ns, division, warehouseCities) {
    if (division.products.length === 0) {
        const backlog = getFirstProductDevelopmentBacklog(ns, division);
        if (backlog.length > 0)
            logOnce(ns, `INFO: ${division.name} has no revenue: no product exists yet; blocked by ${backlog.slice(0, 3).join('; ')}.`);
        else
            logOnce(ns, `INFO: ${division.name} has no revenue: no product exists yet; waiting to start product development.`);
        return;
    }
    if ((division.lastCycleRevenue || 0) > 0)
        return;
    const productCity = getDivisionProductCity(division);
    for (const productName of division.products) {
        if (!warehouseCities.includes(productCity)) {
            logOnce(ns, `INFO: ${division.name}/${productName} has no revenue: product city '${productCity}' has no warehouse.`);
            continue;
        }
        const product = tryGetProduct(ns, division.name, productName, productCity);
        if (!product)
            continue;
        if (product.developmentProgress < 100) {
            const progressBucket = Math.floor(product.developmentProgress / 5) * 5;
            logOnce(ns, `INFO: ${division.name}/${productName} has no revenue yet: product development is about ${progressBucket}% complete.`);
            continue;
        }
        const stats = getProductCityStats(ns, division.name, productName, productCity);
        logOnce(ns, `INFO: ${division.name}/${productName} is complete but has no revenue yet: ` +
            `produced ${nf(stats.produced)}/s, sold ${nf(stats.sold)}/s, stored ${nf(stats.qty)}.`);
    }
}
<<<<<<< HEAD
function maintainEmployeeWellness(ns, budget) {
    if (options.mock || budget <= 0)
        return 0;
    let spent = 0;
    const teaCostPerEmployee = getCorpConstants(ns).teaCostPerEmployee;
    const offices = [];
    const divisions = getCorpDivisions(ns).sort((a, b) => Number(getIndustry(b).makesProducts) - Number(getIndustry(a).makesProducts));
=======

function maintainEmployeeWellness(ns, budget, includeDivision=()=>true) {
    if (options.mock || budget <= 0) return 0;
    let spent = 0;
    const teaCostPerEmployee = getCorpConstants(ns).teaCostPerEmployee;
    const offices = [];
    const divisions = getCorpDivisions(ns).filter(includeDivision).sort((a, b) => Number(getIndustry(b).makesProducts) - Number(getIndustry(a).makesProducts));
>>>>>>> origin/main
    for (const division of divisions) {
        const hasAutoBrew = ns.corporation.hasResearched(division.name, 'AutoBrew');
        const hasAutoParty = ns.corporation.hasResearched(division.name, 'AutoPartyManager');
        const orderedCities = [...division.cities].sort((a, b) => Number(b === getDivisionProductCity(division)) - Number(a === getDivisionProductCity(division)));
        for (const city of orderedCities) {
            const office = ns.corporation.getOffice(division.name, city);
<<<<<<< HEAD
            if (office.numEmployees > 0)
                offices.push({ division, city, office, hasAutoBrew, hasAutoParty });
        }
    }
    let teaOffices = 0;
    let partyOffices = 0;
    for (const { division, city, office, hasAutoBrew } of offices) {
        if (hasAutoBrew || office.avgEnergy >= office.maxEnergy * employeeWellnessThreshold)
            continue;
        const cost = teaCostPerEmployee * office.numEmployees;
        if (cost > budget - spent)
            continue;
=======
            if (office.numEmployees > 0) offices.push({ division, city, office, hasAutoBrew, hasAutoParty });
        }
    }

    let teaOffices = 0;
    let partyOffices = 0;
    for (const { division, city, office, hasAutoBrew } of offices) {
        if (hasAutoBrew || office.avgEnergy >= office.maxEnergy * employeeWellnessThreshold) continue;
        const cost = teaCostPerEmployee * office.numEmployees;
        if (cost > budget - spent) continue;
>>>>>>> origin/main
        if (ns.corporation.buyTea(division.name, city)) {
            spent += cost;
            teaOffices++;
        }
    }
    for (const { division, city, office, hasAutoParty } of offices) {
<<<<<<< HEAD
        if (hasAutoParty || office.avgMorale >= office.maxMorale * employeeWellnessThreshold)
            continue;
        const costPerEmployee = getPartyCostPerEmployee(office);
        const cost = costPerEmployee * office.numEmployees;
        if (cost > budget - spent)
            continue;
=======
        if (hasAutoParty || office.avgMorale >= office.maxMorale * employeeWellnessThreshold) continue;
        const costPerEmployee = getPartyCostPerEmployee(office);
        const cost = costPerEmployee * office.numEmployees;
        if (cost > budget - spent) continue;
>>>>>>> origin/main
        if (ns.corporation.throwParty(division.name, city, costPerEmployee) > 0) {
            spent += cost;
            partyOffices++;
        }
    }
    if (spent > 0)
        log(ns, `Employee wellness: spent ${mf(spent)} on tea for ${teaOffices} office(s) and parties for ${partyOffices} office(s).`);
    return spent;
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
function getPartyCostPerEmployee(office) {
    // OfficeSpace applies (morale + 10*x) * (1+x), where x = partyCost / $10m.
    // Aim 1% above the cap so a weak performance multiplier still reaches maximum morale.
    const morale = Math.max(0, office.avgMorale);
    const target = office.maxMorale * 1.01;
    const linear = morale + 10;
    const x = Math.max(0, (-linear + Math.sqrt(linear * linear - 40 * (morale - target))) / 20);
    return Math.ceil((x * 10e6) / 100e3) * 100e3;
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
function getEmployeeAssignments(employeeCount, isProductHeadquarters) {
    const weightedJobs = isProductHeadquarters
        ? [
            ['Engineer', 0.35],
            ['Management', 0.20],
            ['Research & Development', 0.20],
            ['Operations', 0.15],
            ['Business', 0.10],
        ]
        : [
            ['Operations', 0.30],
            ['Engineer', 0.30],
            ['Management', 0.20],
            ['Business', 0.10],
            ['Research & Development', 0.10],
        ];
<<<<<<< HEAD
    const assignments = {
        Operations: 0,
        Engineer: 0,
        'Research & Development': 0,
        Management: 0,
        Business: 0,
    };
=======
    const assignments = Object.fromEntries(jobs.map((job) => [job, 0]));
>>>>>>> origin/main
    const shares = weightedJobs.map(([job, weight], index) => {
        const exact = employeeCount * weight;
        const assigned = Math.floor(exact);
        assignments[job] = assigned;
        return { job, remainder: exact - assigned, index };
    });
    let employeesLeft = employeeCount - Object.values(assignments).reduce((sum, count) => sum + count, 0);
    shares.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
<<<<<<< HEAD
    for (let i = 0; i < employeesLeft; i++) {
        const share = shares[i];
        if (share)
            assignments[share.job]++;
    }
    return assignments;
}
function isReadyForProductDivision(corporation, offer) {
    return corporation.public || offer.round > 3;
}
function bootstrapEmployeeAutomationWithHashes(ns) {
    if (ns.getPlayer().money <= 100e6 || !(9 in dictSourceFiles))
        return;
=======
    for (let i = 0; i < employeesLeft; i++) assignments[shares[i].job]++;
    return assignments;
}

function isReadyForProductDivision(corporation, offer) {
    return corporation.public || offer.round > 3;
}

function bootstrapEmployeeAutomationWithHashes(ns) {
    if (ns.getPlayer().money <= 100e6 || !(9 in dictSourceFiles)) return;
>>>>>>> origin/main
    const bootstrapPlan = commonResearchPlan.slice(0, 3);
    let divisions = getCorpDivisions(ns);
    let researchNeeded = Math.max(...divisions.map((division) => getPendingResearchCost(ns, division, bootstrapPlan)), 0);
    let spentHashes = 0;
    let purchases = 0;
    while (researchNeeded > 0) {
        const hashesBefore = ns.hacknet.numHashes();
<<<<<<< HEAD
        if (!ns.hacknet.spendHashes('Exchange for Corporation Research'))
            break;
        const hashesAfter = ns.hacknet.numHashes();
        if (hashesAfter >= hashesBefore)
            break;
=======
        if (!ns.hacknet.spendHashes('Exchange for Corporation Research')) break;
        const hashesAfter = ns.hacknet.numHashes();
        if (hashesAfter >= hashesBefore) break;
>>>>>>> origin/main
        spentHashes += hashesBefore - hashesAfter;
        purchases++;
        researchNeeded -= 1000;
    }
    divisions = getCorpDivisions(ns);
    for (const division of divisions)
        purchaseResearchPlan(ns, division, bootstrapPlan);
    if (purchases > 0)
        log(ns, `Employee automation bootstrap: spent ${nf(spentHashes)} hashes for ${nf(purchases * 1000)} research in each existing division.`);
}
<<<<<<< HEAD
function getPendingResearchCost(ns, division, researchPlan) {
    let cost = 0;
    for (const researchType of researchPlan) {
        if (ns.corporation.hasResearched(division.name, researchType))
            continue;
        try {
            cost += ns.corporation.getResearchCost(division.name, researchType);
        }
        catch { }
    }
    return Math.max(0, cost - getDivisionResearch(division));
}
=======

function getPendingResearchCost(ns, division, researchPlan) {
    let cost = 0;
    for (const researchType of researchPlan) {
        if (ns.corporation.hasResearched(division.name, researchType)) continue;
        try {
            cost += ns.corporation.getResearchCost(division.name, researchType);
        } catch {}
    }
    return Math.max(0, cost - getDivisionResearch(division));
}

>>>>>>> origin/main
function purchaseResearchPlan(ns, division, researchPlan) {
    let researchToSpend = getDivisionResearch(ns.corporation.getDivision(division.name));
    for (const researchType of researchPlan) {
        let hasResearch = false;
        let cost = Infinity;
        try {
            hasResearch = ns.corporation.hasResearched(division.name, researchType);
            cost = ns.corporation.getResearchCost(division.name, researchType);
<<<<<<< HEAD
        }
        catch { }
        if (hasResearch)
            continue;
=======
        } catch {}
        if (hasResearch) continue;
>>>>>>> origin/main
        if (researchToSpend < cost) {
            if (verbose && cost !== Infinity)
                log(ns, `Saving ${nf(researchToSpend)} research for '${researchType}' at ${nf(cost)}.`);
            break;
        }
        log(ns, `INFO: Buying research project ${researchType} for ${nf(cost)} research points.`, 'info');
        ns.corporation.research(division.name, researchType);
        researchToSpend -= cost;
    }
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
/**
 * Expand to a new city and fill the newly-opened office positions.
 * @param {NS} ns
 * @param {string} divisionName
 * @param {string} cityName
 */
async function doExpandCity(ns, divisionName, cityName) {
    ns.corporation.expandCity(divisionName, cityName);
    fillSpaceQueue.push(`${divisionName}/${cityName}`);
    log(ns, `Expanded ${divisionName} to ${cityName}.`);
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
/**
 * Spend hashes on something, as long as we have hacknet servers unlocked and a bit of money in the bank.
 * @param {NS} ns
 * @param {string} spendOn 'Sell for Corporation Funds' | 'Exchange for Corporation Research'
 */
async function doSpendHashes(ns, spendOn) {
    // Make sure we have a decent amount of money ($100m) before spending hashes this way.
    if (ns.getPlayer().money > 100e6 && 9 in dictSourceFiles) {
        let spentHashes = 0;
        let shortName = spendOn;
<<<<<<< HEAD
        if (spendOn === 'Sell for Corporation Funds')
            shortName = '$1B of corporate funding';
        else if (spendOn === 'Exchange for Corporation Research')
            shortName = '1000 research for each corporate division';
=======
        if (spendOn === 'Sell for Corporation Funds') shortName = '$1B of corporate funding';
        else if (spendOn === 'Exchange for Corporation Research') shortName = '1000 research for each corporate division';
>>>>>>> origin/main
        do {
            let numHashes = ns.hacknet.numHashes();
            ns.hacknet.spendHashes(spendOn);
            spentHashes = numHashes - ns.hacknet.numHashes();
<<<<<<< HEAD
            if (spentHashes > 0)
                log(ns, `  Spent ${nf(Math.round(spentHashes / 100) * 100)} hashes on ${shortName}`, 'success');
        } while (spentHashes > 0);
    }
}
=======
            if (spentHashes > 0) log(ns, `  Spent ${nf(Math.round(spentHashes / 100) * 100)} hashes on ${shortName}`, 'success');
        } while (spentHashes > 0);
    }
}

>>>>>>> origin/main
/**
 * Log a message. Optionally, pop up a toast. Optionally, print to the terminal.
 * @param {NS} ns
 * @param {string} log message to log
 * @param {string} toastStyle
 * @param {boolean} printToTerminal
 */
<<<<<<< HEAD
function log(ns, log, toastStyle, printToTerminal = false) {
=======
function log(ns, log, toastStyle, printToTerminal) {
>>>>>>> origin/main
    ns.print(log);
    void ns.write(historyLogFile, `[${new Date().toLocaleTimeString()}] ${log}\n`, 'a');
    if (toastStyle)
        ns.toast(log, toastStyle);
    if (printToTerminal)
        ns.tprint(log);
}
function logOnce(ns, message, toastStyle, printToTerminal = false) {
    if (loggedMessages.has(message))
        return;
    loggedMessages.add(message);
    log(ns, message, toastStyle, printToTerminal);
}
/**
 * Assuming a product is named Industry-XX.XX, where XX.XX is the log10() of the budget.
 * @param {string} projectName
 * @returns {number} - the budget
 */
function budgetFromProductName(projectName) {
    let sExp = projectName.split('-')[1] ?? '';
    let exp = Number.parseFloat(sExp);
    let budget = Math.pow(10, exp);
    return Number.isFinite(budget) ? budget : 0;
}
<<<<<<< HEAD
=======

>>>>>>> origin/main
function getOfficeProductivity(office, forProduct = false) {
    const employeeProduction = office.employeeProductionByJob;
    const opProd = employeeProduction.Operations;
    const engrProd = employeeProduction.Engineer;
    const mgmtProd = employeeProduction.Management;
    const total = opProd + engrProd + mgmtProd;
<<<<<<< HEAD
    if (total <= 0)
        return 0;
    const mgmtFactor = 1 + mgmtProd / (1.2 * total);
    const prod = (Math.pow(opProd, 0.4) + Math.pow(engrProd, 0.3)) * mgmtFactor;
    const balancingMult = 0.05;
    if (forProduct)
        return 0.5 * balancingMult * prod;
    else
        return balancingMult * prod;
}
=======
    if (total <= 0) return 0;

    const mgmtFactor = 1 + mgmtProd / (1.2 * total);
    const prod = (Math.pow(opProd, 0.4) + Math.pow(engrProd, 0.3)) * mgmtFactor;
    const balancingMult = 0.05;

    if (forProduct) return 0.5 * balancingMult * prod;
    else return balancingMult * prod;
}

>>>>>>> origin/main
/**
 * Return the percentage change from from oldVal to NewVal.
 * @param {number} oldVal
 * @param {number} newVal
 * @returns {string} formatted as "+99.9%"
 */
function percentChange(oldVal, newVal) {
    let percentChange = (newVal / oldVal) * 100 - 100;
    let sChange = nf(percentChange) + '%';
<<<<<<< HEAD
    if (percentChange >= 0)
        sChange = '+' + sChange;
=======
    if (percentChange >= 0) sChange = '+' + sChange;
>>>>>>> origin/main
    return sChange;
}

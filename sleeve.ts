import type { NS } from './types/NetscriptDefinitions.js';
interface SleevePlayer {
    money: number;
    factions: string[];
    jobs?: Partial<Record<string, string>>;
}
type SleeveResetInfo = Pick<ReturnType<NS['getResetInfo']>, 'currentNode' | 'lastNodeReset'> & { lastAugReset?: number };
interface SleevePerson {
    shock: number;
    sync: number;
    memory: number;
    city: string;
    hp: { current: number; max: number };
    skills: Pick<ReturnType<NS['sleeve']['getSleeve']>['skills'], 'hacking' | 'strength' | 'defense' | 'dexterity' | 'agility' | 'charisma' | 'intelligence'>;
    mults: Partial<Record<string, number>> & { crime_success: number };
    exp?: Partial<Record<string, number>> | undefined;
}
interface SleeveCrimeStats {
    difficulty: number;
    time?: number;
    karma?: number;
    hacking_success_weight?: number;
    strength_success_weight?: number;
    defense_success_weight?: number;
    dexterity_success_weight?: number;
    agility_success_weight?: number;
    charisma_success_weight?: number;
}
type SleeveArg = string | number | boolean | undefined;
type SleeveTaskDecision = [string, string, SleeveArg[], string];
type SleeveTrainStat = 'strength' | 'defense' | 'dexterity' | 'agility';
type SleeveStudyStat = 'hacking' | 'charisma';

interface SleeveOptions {
    'min-shock-recovery': number;
    'shock-recovery': number;
    crime: string | null;
    'homicide-chance-threshold': number;
    'disable-gang-homicide-priority': boolean;
    'aug-budget': number;
    'buy-cooldown': number;
    'min-aug-batch': number;
    reserve: number | null;
    'disable-follow-player': boolean;
    'disable-training': boolean;
    'train-to-strength': number;
    'train-to-defense': number;
    'train-to-dexterity': number;
    'train-to-agility': number;
    'study-to-hacking': number;
    'study-to-charisma': number;
    'training-reserve': number | null;
    'training-cap-seconds': number;
    'disable-spending-hashes-for-gym-upgrades': boolean;
    'disable-spending-hashes-for-study-upgrades': boolean;
    'enable-bladeburner-team-building': boolean;
    'disable-bladeburner': boolean;
    'failed-bladeburner-contract-cooldown': number;
}

interface SleeveWorkInfo {
    type?: string;
    factionName?: string;
    companyName?: string;
    classType?: string;
}

interface SleeveAugmentation {
    name: string;
    cost: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseNumber(value: unknown): number {
    if (typeof value !== 'number') throw new TypeError('Expected a number from the game API.');
    return value;
}

function parseBoolean(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new TypeError('Expected a boolean from the game API.');
    return value;
}

function parseString(value: unknown): string {
    if (typeof value !== 'string') throw new TypeError('Expected text from the game API.');
    return value;
}

function parsePlayer(value: unknown): SleevePlayer {
    if (!isRecord(value) || typeof value['money'] !== 'number' || !Array.isArray(value['factions']) ||
        !value['factions'].every((entry: unknown) => typeof entry === 'string'))
        throw new TypeError('Invalid player information.');
    const factions = value['factions'].filter((entry): entry is string => typeof entry === 'string');
    const rawJobs = value['jobs'];
    const jobs: Partial<Record<string, string>> = {};
    if (isRecord(rawJobs)) for (const [company, job] of Object.entries(rawJobs)) if (typeof job === 'string') jobs[company] = job;
    return { money: value['money'], factions, ...(isRecord(rawJobs) ? { jobs } : {}) };
}

function parseReset(value: unknown): SleeveResetInfo {
    if (!isRecord(value) || typeof value['currentNode'] !== 'number' || typeof value['lastNodeReset'] !== 'number')
        throw new TypeError('Invalid reset information.');
    const lastAugReset = value['lastAugReset'];
    return { currentNode: value['currentNode'], lastNodeReset: value['lastNodeReset'], ...(typeof lastAugReset === 'number' ? { lastAugReset } : {}) };
}

function parseSleeve(value: unknown): SleevePerson {
    if (!isRecord(value) || typeof value['shock'] !== 'number' || typeof value['sync'] !== 'number' ||
        typeof value['memory'] !== 'number' || typeof value['city'] !== 'string' || !isRecord(value['hp']) || !isRecord(value['skills']))
        throw new TypeError('Invalid sleeve information.');
    const currentHp = value['hp']['current'], maxHp = value['hp']['max'];
    const skills = value['skills'];
    if (typeof currentHp !== 'number' || typeof maxHp !== 'number')
        throw new TypeError('Sleeve data did not include valid health and skill values.');
    const hacking = parseNumber(skills['hacking']), strength = parseNumber(skills['strength']);
    const defense = parseNumber(skills['defense']), dexterity = parseNumber(skills['dexterity']);
    const agility = parseNumber(skills['agility']), charisma = parseNumber(skills['charisma']);
    const intelligence = parseNumber(skills['intelligence']);
    if (!isRecord(value['mults'])) throw new TypeError('Sleeve data did not include multipliers.');
    const crimeSuccess = parseNumber(value['mults']['crime_success']);
    // Keep every numeric multiplier/exp field: the gang planner reads stat and stat_exp multipliers.
    const mults: Partial<Record<string, number>> = {};
    for (const [k, v] of Object.entries(value['mults'])) if (typeof v === 'number') mults[k] = v;
    const rawExp = value['exp'];
    const exp: Partial<Record<string, number>> = {};
    if (isRecord(rawExp)) for (const [k, v] of Object.entries(rawExp)) if (typeof v === 'number') exp[k] = v;
    return {
        shock: value['shock'], sync: value['sync'], memory: value['memory'], city: value['city'],
        hp: { current: currentHp, max: maxHp },
        skills: {
            hacking, strength, defense, dexterity, agility, charisma, intelligence,
        },
        mults: { ...mults, crime_success: crimeSuccess },
        ...(isRecord(rawExp) ? { exp } : {}),
    };
}

function parseSleeves(value: unknown): SleevePerson[] {
    if (!Array.isArray(value)) throw new TypeError('Expected sleeve data as an array.');
    return value.map(parseSleeve);
}

function parseSleeveAugs(value: unknown): SleeveAugmentation[] {
    if (!Array.isArray(value)) throw new TypeError('Expected sleeve augmentations as an array.');
    return value.map((entry: unknown) => {
        if (!isRecord(entry) || typeof entry['name'] !== 'string' || typeof entry['cost'] !== 'number')
            throw new TypeError('Invalid sleeve augmentation data.');
        return { name: entry['name'], cost: entry['cost'] };
    });
}

function parsePurchaseResult(value: unknown): { success: boolean; message?: string } {
    if (!isRecord(value) || typeof value['success'] !== 'boolean' ||
        (value['message'] !== undefined && typeof value['message'] !== 'string'))
        throw new TypeError('Invalid sleeve purchase result.');
    return value['message'] === undefined ? { success: value['success'] } : { success: value['success'], message: value['message'] };
}

function parseNumberRecord(value: unknown): Record<string, number> {
    if (!isRecord(value)) throw new TypeError('Expected numeric values in a game API record.');
    const result: Record<string, number> = {};
    for (const [key, entry] of Object.entries(value)) {
        if (typeof entry !== 'number') throw new TypeError('Game API record values must be numbers.');
        result[key] = entry;
    }
    return result;
}

function parseSleeveWork(value: unknown): SleeveWorkInfo {
    if (value === null) return {};
    if (!isRecord(value)) throw new TypeError('Invalid current work information.');
    const work: SleeveWorkInfo = {};
    for (const key of ['type', 'factionName', 'companyName', 'classType'] as const) {
        const entry = value[key];
        if (entry !== undefined) {
            if (typeof entry !== 'string') throw new TypeError('Current work fields must be text.');
            work[key] = entry;
        }
    }
    return work;
}

function parseCrimeStats(value: unknown): SleeveCrimeStats {
    if (!isRecord(value) || typeof value['difficulty'] !== 'number') throw new TypeError('Invalid crime statistics.');
    const result: SleeveCrimeStats = { difficulty: value['difficulty'] };
    for (const key of ['time', 'karma', 'hacking_success_weight', 'strength_success_weight', 'defense_success_weight', 'dexterity_success_weight', 'agility_success_weight', 'charisma_success_weight'] as const) {
        const entry = value[key];
        if (entry !== undefined) {
            if (typeof entry !== 'number') throw new TypeError(`Crime stat ${key} must be numeric.`);
            result[key] = entry;
        }
    }
    return result;
}

function query<T>(ns: NS, command: string, parser: (value: unknown) => T, fName: string | null = null, args: unknown[] = []): Promise<T> {
    return getNsDataThroughFile(ns, command, fName, args, false, 5, 50, false, parser);
}
import { log, getConfiguration, instanceCount, disableLogs, getActiveSourceFiles, getNsDataThroughFile, runCommand, formatMoney, formatDuration, optionalNumberOption, optionalStringOption, tryGetBitNodeMultipliers } from './helpers.js'
import { writeBenchmark } from './benchmark-policy.js';

const argsSchema = [
    ['min-shock-recovery', 97], // Minimum shock recovery before attempting to train or do crime (Set to 100 to disable, 0 to recover fully)
    ['shock-recovery', 0.05], // Set to a number between 0 and 1 to devote that ratio of time to periodic shock recovery (until shock is at 0)
    optionalStringOption('crime'), // If specified, sleeves will perform only this crime regardless of stats
    ['homicide-chance-threshold', 0.5], // Sleeves on crime will automatically start homicide once their chance of success exceeds this ratio
    ['disable-gang-homicide-priority', false], // By default, sleeves will do homicide to farm Karma until we're in a gang. Set this flag to disable this priority.
    ['aug-budget', 0.1], // Spend up to this much of current cash on augs per tick (Default is high, because these are permanent for the rest of the BN)
    ['buy-cooldown', 60 * 1000], // Must wait this may milliseconds before buying more augs for a sleeve
    ['min-aug-batch', 20], // Must be able to afford at least this many augs before we pull the trigger (or fewer if buying all remaining augs)
    optionalNumberOption('reserve'), // Reserve this much cash before determining spending budgets (defaults to contents of reserve.txt if not specified)
    ['disable-follow-player', false], // Set to true to disable having Sleeve 0 work for the same faction/company as the player to boost reputation gain rates
    ['disable-training', false], // Set to true to disable having sleeves workout at the gym (costs money)
    ['train-to-strength', 105], // Sleeves will go to the gym until they reach this much Str
    ['train-to-defense', 105], // Sleeves will go to the gym until they reach this much Def
    ['train-to-dexterity', 70], // Sleeves will go to the gym until they reach this much Dex
    ['train-to-agility', 70], // Sleeves will go to the gym until they reach this much Agi
    ['study-to-hacking', 25], // Sleeves will go to university until they reach this much Hak
    ['study-to-charisma', 25], // Sleeves will go to university until they reach this much Cha
    optionalNumberOption('training-reserve'), // Defaults to global reserve.txt. Can be set to a negative number to allow debt. Sleeves will not train if money is below this amount.
    ['training-cap-seconds', 2 * 60 * 60 /* 2 hours */], // Time since the start of the bitnode after which we will no longer attempt to train sleeves to their target "train-to" settings
    ['disable-spending-hashes-for-gym-upgrades', false], // Set to true to disable spending hashes on gym upgrades when training up sleeves.
    ['disable-spending-hashes-for-study-upgrades', false], // Set to true to disable spending hashes on study upgrades when smarting up sleeves.
    ['enable-bladeburner-team-building', false], // Set to true to have one sleeve support the main sleeve, and another do recruitment. Otherwise, they will just do more "Infiltrate Synthoids"
    ['disable-bladeburner', false], // Set to true to disable having sleeves workout at the gym (costs money)
    ['failed-bladeburner-contract-cooldown', 30 * 60 * 1000], // Default 30 minutes: time to wait after failing a bladeburner contract before we try again
] as const;

const interval = 1000; // Update (tick) this often to check on sleeves and recompute their ideal task
let lastSleeveBenchmark=0;
const rerollTime = 61000; // How often we re-roll for each sleeve's chance to be randomly placed on shock recovery
const statusUpdateInterval = 10 * 60 * 1000; // Log sleeve status this often, even if their task hasn't changed
const trainingReserveFile = '/Temp/sleeves-training-reserve.txt';
const cityTravelCost = 200000;
const bn8CashReserve = 25e6;
const works = ['security', 'field', 'hacking']; // When doing faction work, we prioritize physical work since sleeves tend towards having those stats be highest
const trainStats: SleeveTrainStat[] = ['strength', 'defense', 'dexterity', 'agility'];
const trainSmarts: SleeveStudyStat[] = ['hacking', 'charisma'];
const sleeveBbContractNames = ["Tracking", "Bounty Hunter", "Retirement"];
const minBbContracts = 2; // There should be this many contracts remaining before sleeves attempt them
const minBbProbability = 0.99; // Player chance should be this high before sleeves attempt contracts
const waitForContractCooldown = 60 * 1000; // 1 minute - Cooldown when contract count or probability gets too low
const covenantFactionName = "The Covenant";
// Bitburner v3.0.1 profiles for sleeves running without Singularity.
const fallbackCrimeStats: Record<string, SleeveCrimeStats & { time: number; karma: number }> = {
    Homicide: { time: 3000, karma: 3, difficulty: 1, strength_success_weight: 2,
        defense_success_weight: 2, dexterity_success_weight: 0.5, agility_success_weight: 0.5 },
    Mug: { time: 4000, karma: 0.25, difficulty: 0.2, strength_success_weight: 1.5,
        defense_success_weight: 0.5, dexterity_success_weight: 1.5, agility_success_weight: 0.5 },
    Shoplift: { time: 2000, karma: 0.1, difficulty: 0.05,
        dexterity_success_weight: 1, agility_success_weight: 1 },
};


let cachedCrimeStats: Record<string, SleeveCrimeStats | undefined> = {};
let bitNodeCrimeSuccess = 1;
let workByFaction: Record<string, number> = {};
let task: string[] = [];
let lastStatusUpdateTime: number[] = [];
let lastPurchaseTime: number[] = [];
let lastPurchaseStatusUpdate: string[] = [];
let availableAugs: Array<SleeveAugmentation[] | undefined> = [];
let cacheExpiry: number[] = [];
let shockChance: number[] = [];
let lastRerollTime: number[] = [];
let bladeburnerCooldown: number[] = [];
let lastSleeveHp: Array<number | undefined> = [];
let lastSleeveShock: Array<number | undefined> = [];
let numSleeves = 0;
let ownedSourceFiles: Record<number, number> = {};
let earnedSourceFiles: Record<number, number> = {};
let playerInGang = false;
let playerInBladeburner = false;
let bladeburnerCityChaos = 0;
let bladeburnerContractChances: Record<string, number> = {};
let bladeburnerContractCounts: Record<string, number> = {};
let followPlayerSleeve: number | undefined;
let options: SleeveOptions;

export function autocomplete(data: { flags: (schema: Array<[string, string | number | boolean | string[] | null]>) => unknown }, _args: string[]): string[] {
    Reflect.apply(data.flags, data, [argsSchema]);
    return [];
}

/** @param {NS} ns **/
export async function main(ns: NS): Promise<void> {
    const runOptions: SleeveOptions | null = getConfiguration(ns, argsSchema);
    if (!runOptions || await instanceCount(ns) > 1) return; // Prevent multiple instances of this script from being started, even with different args.
    options = runOptions; // We don't set the global "options" until we're sure this is the only running instance
    disableLogs(ns, ['getServerMoneyAvailable']);
    // Ensure the global state is reset (e.g. after entering a new bitnode)
    task = [], lastStatusUpdateTime = [], lastPurchaseTime = [], lastPurchaseStatusUpdate = [], availableAugs = [],
        cacheExpiry = [], shockChance = [], lastRerollTime = [], bladeburnerCooldown = [], lastSleeveHp = [], lastSleeveShock = [];
    workByFaction = {}, cachedCrimeStats = {};
    playerInGang = playerInBladeburner = false;
    // Ensure we have access to sleeves
    ownedSourceFiles = await getActiveSourceFiles(ns);
    earnedSourceFiles = await getActiveSourceFiles(ns, false);
    if (!(10 in ownedSourceFiles))
        return ns.tprint("WARNING: You cannot run sleeve.js until you do BN10.");
    gangNodeMults = numberMap(await tryGetBitNodeMultipliers(ns));
    bitNodeCrimeSuccess = gangNodeMults['CrimeSuccessRate'] ?? 1;
    // Start the main loop
    while (true) {
        try { await mainLoop(ns); }
        catch (err: unknown) {
            log(ns, `WARNING: sleeve.js Caught (and suppressed) an unexpected error in the main loop:\n` +
                (err instanceof Error ? err.stack || '' : '') + (typeof err === 'string' ? err : err instanceof Error ? err.message : JSON.stringify(err)), false, 'warning');
        }
        await ns.sleep(interval);
    }
}

/** @param {NS} ns
 * Purchases augmentations for sleeves */
async function manageSleeveAugs(ns: NS, i: number, budget: number): Promise<number> {
    // Retrieve and cache the set of available sleeve augs (cached temporarily, but not forever, in case rules around this change)
    let sleeveAugs = availableAugs[i];
    if (sleeveAugs == null || Date.now() > (cacheExpiry[i] ?? 0)) {
        cacheExpiry[i] = Date.now() + 60000;
        sleeveAugs = (await query(ns, `ns.sleeve.getSleevePurchasableAugs(ns.args[0])`, parseSleeveAugs, null, [i]))
            .sort((a, b) => a.cost - b.cost);
        availableAugs[i] = sleeveAugs;
    }
    if (sleeveAugs.length == 0) return 0;

    const cooldownLeft = Math.max(0, options['buy-cooldown'] - (Date.now() - (lastPurchaseTime[i] || 0)));
    const [batchCount, batchCost] = sleeveAugs.reduce<[number, number]>(([n, c], aug) => c + aug.cost <= budget ? [n + 1, c + aug.cost] : [n, c], [0, 0]);
    const purchaseUpdate = `sleeve ${i} can afford ${batchCount.toFixed(0).padStart(2)}/${sleeveAugs.length.toFixed(0).padEnd(2)} remaining augs ` +
        `(cost ${formatMoney(batchCost)} of ${formatMoney(sleeveAugs.reduce((t, aug) => t + aug.cost, 0))}).`;
    if (lastPurchaseStatusUpdate[i] != purchaseUpdate)
        log(ns, `INFO: With budget ${formatMoney(budget)}, ${(lastPurchaseStatusUpdate[i] = purchaseUpdate)} ` +
            `(Min batch size: ${options['min-aug-batch']}, Cooldown: ${formatDuration(cooldownLeft)})`);
    if (cooldownLeft == 0 && batchCount > 0 && ((batchCount >= sleeveAugs.length - 1) || batchCount >= options!['min-aug-batch'])) { // Don't require the last aug it's so much more expensive
        let strAction = `Purchase ${batchCount}/${sleeveAugs.length} augmentations for sleeve ${i} at total cost of ${formatMoney(batchCost)}`;
        let toPurchase = sleeveAugs.splice(0, batchCount);
        if (await query(ns, `ns.args.slice(1).reduce((s, aug) => s && ns.sleeve.purchaseSleeveAug(ns.args[0], aug), true)`, parseBoolean,
            '/Temp/sleeve-purchase.txt', [i, ...toPurchase.map(a => a.name)])) {
            log(ns, `SUCCESS: ${strAction}`, true, 'success');
            [lastSleeveHp[i], lastSleeveShock[i]] = [undefined, undefined]; // Sleeve stats are reset on installation of augs, so forget saved health info
        } else log(ns, `ERROR: Failed to ${strAction}`, true, 'error');
        lastPurchaseTime[i] = Date.now();
        return batchCost; // Even if we think we failed, return the predicted cost so if the purchase did go through, we don't end up over-budget
    }
    return 0;
}

/** @param {NS} ns
 * @returns {Promise<Player>} the result of ns.getPlayer() */
async function getPlayerInfo(ns: NS): Promise<SleevePlayer> {
    return await query(ns, `ns.getPlayer()`, parsePlayer);
}

/** @param {NS} ns
 * @returns {Promise<Task>} */
async function getCurrentWorkInfo(ns: NS): Promise<SleeveWorkInfo> {
    return await query(ns, 'ns.singularity.getCurrentWork()', parseSleeveWork);
}

/** @param {NS} ns
 * @returns {Promise<ResetInfo>} */
async function getResetInfo(ns: NS): Promise<SleeveResetInfo> {
    return await query(ns, 'ns.getResetInfo()', parseReset);
}

function getEffectiveReserve(resetInfo: SleeveResetInfo, reserve: number): number {
    return resetInfo.currentNode == 8 ? Math.max(reserve || 0, bn8CashReserve) : reserve;
}

function canAffordSleeveSpend(playerInfo: SleevePlayer, reserve: number, spend = 0): boolean {
    return playerInfo.money - spend > reserve;
}

/** @param {NS} ns
 * @param {number} numSleeves
 * @returns {Promise<SleevePerson[]>} */
async function getAllSleeves(ns: NS, numSleeves: number): Promise<SleevePerson[]> {
    return await query(ns, `ns.args.map(i => ns.sleeve.getSleeve(i))`, parseSleeves,
        `/Temp/sleeve-getSleeve-all.txt`, [...Array(numSleeves).keys()]);
}

/** @param {NS} ns
 * @param {number} sleeveNumber
 * @param {number} currentMemory
 * @param {number} budget
 * @returns {Promise<number>} */
async function getAffordableMemoryUpgradeAmount(ns: NS, sleeveNumber: number, currentMemory: number, budget: number): Promise<number> {
    let low = 0;
    let high = 100 - currentMemory;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        const cost = await query(ns, 'ns.sleeve.getMemoryUpgradeCost(ns.args[0], ns.args[1])', parseNumber, null, [sleeveNumber, mid]);
        if (cost <= budget) low = mid;
        else high = mid - 1;
    }
    return low;
}

/** @param {NS} ns
 * @param {Player} playerInfo
 * @param {ResetInfo} resetInfo
 * @param {number} reserve
 * @param {number} currentSleeveCount
 * @param {SleevePerson[]} sleeveInfo
 * @returns {Promise<{spent: number, numSleeves: number, sleeveInfo: SleevePerson[]}>} */
async function manageSleeveInfrastructure(ns: NS, playerInfo: SleevePlayer, resetInfo: SleeveResetInfo, reserve: number, currentSleeveCount: number, sleeveInfo: SleevePerson[]): Promise<{ spent: number; numSleeves: number; sleeveInfo: SleevePerson[] }> {
    if (resetInfo.currentNode != 10 || !playerInfo.factions.includes(covenantFactionName))
        return { spent: 0, numSleeves: currentSleeveCount, sleeveInfo };

    let spent = 0;
    let numSleeves = currentSleeveCount;
    let sleeves = sleeveInfo;
    // BN10 reserve is meant to protect Covenant sleeve purchases from other scripts, not from sleeve.js itself.
    let availableMoney = playerInfo.money - (resetInfo.currentNode == 10 ? 0 : reserve);
    const targetSleeveCount = Math.min(8, 6 + (earnedSourceFiles[10] || 0));

    while (numSleeves < targetSleeveCount) {
        const cost = await query(ns, 'ns.sleeve.getSleeveCost()', parseNumber);
        if (!Number.isFinite(cost) || cost > availableMoney) break;
        const result = await query(ns, 'ns.sleeve.purchaseSleeve()', parsePurchaseResult);
        if (!result?.success) {
            log(ns, `WARNING: Failed to purchase an additional sleeve: ${result?.message || "unknown error"}`, false, 'warning');
            return { spent, numSleeves, sleeveInfo: sleeves };
        }
        spent += cost;
        availableMoney -= cost;
        numSleeves++;
        log(ns, `SUCCESS: Purchased sleeve ${numSleeves - 1} from ${covenantFactionName} for ${formatMoney(cost)}.`, true, 'success');
        sleeves = await getAllSleeves(ns, numSleeves);
    }

    for (let i = 0; i < numSleeves && availableMoney > 0; i++) {
        const sleeve = sleeves[i];
        if (!sleeve) continue;
        const memoryMissing = 100 - sleeve.memory;
        if (memoryMissing <= 0) continue;
        const amount = await getAffordableMemoryUpgradeAmount(ns, i, sleeve.memory, availableMoney);
        if (amount <= 0) continue;
        const cost = await query(ns, 'ns.sleeve.getMemoryUpgradeCost(ns.args[0], ns.args[1])', parseNumber, null, [i, amount]);
        const result = await query(ns, 'ns.sleeve.upgradeMemory(ns.args[0], ns.args[1])', parsePurchaseResult, null, [i, amount]);
        if (!result?.success) {
            log(ns, `WARNING: Failed to upgrade sleeve ${i} memory by ${amount}: ${result?.message || "unknown error"}`, false, 'warning');
            continue;
        }
        spent += cost;
        availableMoney -= cost;
        sleeve.memory += amount;
        log(ns, `SUCCESS: Upgraded sleeve ${i} memory by ${amount} to ${sleeve.memory}/100 for ${formatMoney(cost)}.`, true, 'success');
    }

    return { spent, numSleeves, sleeveInfo: sleeves };
}

/** @param {NS} ns
 * Main loop that gathers data, checks on all sleeves, and manages them. */
async function mainLoop(ns: NS): Promise<void> {
    // Update info
    numSleeves = await query(ns, `ns.sleeve.getNumSleeves()`, parseNumber);
    const playerInfo = await getPlayerInfo(ns);
    const resetInfo = await getResetInfo(ns);
    // If we have not yet detected that we are in bladeburner, do that now (unless disabled)
    if (!options['disable-bladeburner'] && !playerInBladeburner)
        playerInBladeburner = await query(ns, 'ns.bladeburner.inBladeburner()', parseBoolean);
    const playerWorkInfo = await getCurrentWorkInfo(ns);
    if (!playerInGang) playerInGang = !(2 in ownedSourceFiles) ? false : await query(ns, 'ns.gang.inGang()', parseBoolean);
    let globalReserve = Number(ns.read("reserve.txt") || 0);
    const reserve = getEffectiveReserve(resetInfo, options['reserve'] ?? globalReserve);
    const trainingReserve = getEffectiveReserve(resetInfo, Number(options['training-reserve'] ||
        (promptedForTrainingBudget ? ns.read(trainingReserveFile) : undefined) || globalReserve));
    // Estimate the cost of sleeves training over the next time interval to see if (ignoring income) we would drop below our reserve.
    const costByNextLoop = interval / 1000 * task.filter(t => t.startsWith("train")).length * 12000; // TODO: Training cost/sec seems to be a bug. Should be 1/5 this ($2400/sec)
    // Get time in current bitnode (to cap how long we'll train sleeves)
    const timeInBitnode = Date.now() - resetInfo.lastNodeReset
    let canTrain = !options['disable-training'] &&
        // To avoid training forever when mults are crippling, stop training if we've been in the bitnode a certain amount of time
        (options['training-cap-seconds'] * 1000 > timeInBitnode) &&
        // Don't train if we have no money (unless player has given permission to train into debt)
        (playerInfo.money - costByNextLoop) > trainingReserve;
    // If any sleeve is training at the gym, see if we can purchase a gym upgrade to help them
    if (canTrain && task.some(t => t?.startsWith("train")) && !options['disable-spending-hashes-for-gym-upgrades'])
        if (await query(ns, 'ns.hacknet.spendHashes("Improve Gym Training")', parseBoolean, '/Temp/spend-hashes-on-gym.txt'))
            log(ns, `SUCCESS: Bought "Improve Gym Training" to speed up Sleeve training.`, false, 'success');
    if (canTrain && task.some(t => t?.startsWith("study")) && !options['disable-spending-hashes-for-study-upgrades'])
        if (await query(ns, 'ns.hacknet.spendHashes("Improve Studying")', parseBoolean, '/Temp/spend-hashes-on-study.txt'))
            log(ns, `SUCCESS: Bought "Improve Studying" to speed up Sleeve studying.`, false, 'success');
    if (playerInBladeburner && (7 in ownedSourceFiles)) {
        const bladeburnerCity = await query(ns, `ns.bladeburner.getCity()`, parseString);
        bladeburnerCityChaos = await query(ns, `ns.bladeburner.getCityChaos(ns.args[0])`, parseNumber, null, [bladeburnerCity]);
        // There is currently no way to get sleeve chance, so assume it is the same as player chance for now. (EDIT: This is a terrible assumption)
        bladeburnerContractChances = await query(ns,
            'Object.fromEntries(ns.args.map(c => [c, ns.bladeburner.getActionEstimatedSuccessChance("Contracts", c)[0]]))',
            parseNumberRecord, '/Temp/sleeve-bladeburner-success-chances.txt', sleeveBbContractNames);
        bladeburnerContractCounts = await query(ns,
            'Object.fromEntries(ns.args.map(c => [c, ns.bladeburner.getActionCountRemaining("Contracts", c)]))',
            parseNumberRecord, '/Temp/sleeve-bladeburner-contract-counts.txt', sleeveBbContractNames);
    } else
        bladeburnerCityChaos = 0, bladeburnerContractChances = {}, bladeburnerContractCounts = {};

    // Update all sleeve information. In BN10, first spend on permanent sleeve capacity / memory before temporary sleeve augs.
    let sleeveInfo = await getAllSleeves(ns, numSleeves);
    const infrastructureResult = await manageSleeveInfrastructure(ns, playerInfo, resetInfo, reserve, numSleeves, sleeveInfo);
    numSleeves = infrastructureResult.numSleeves;
    sleeveInfo = infrastructureResult.sleeveInfo;
    let budget = Math.max(0, playerInfo.money - reserve - infrastructureResult.spent) * options['aug-budget'];
    // Defer optional sleeve upgrades after the gang is established in BN3.
    if(resetInfo.currentNode===3&&playerInGang)budget=0;

    // If not disabled, set the "follow player" sleeve to be the first sleeve with 0 shock
    followPlayerSleeve = options['disable-follow-player'] ? -1 : undefined;
    for (let i = 0; i < numSleeves; i++) { // Hack below: Prioritize sleeves doing bladeburner contracts, don't have them follow player
        const sleeve = sleeveInfo[i];
        if (sleeve?.shock == 0 && (i < i || i > 3 || !playerInBladeburner))
            followPlayerSleeve ??= i; // Skips assignment if previously assigned
    }
    followPlayerSleeve ??= 0; // If all have shock, use the first sleeve

    if(Date.now()-(lastSleeveBenchmark||0)>=(resetInfo.currentNode===3?60000:300000)){
        lastSleeveBenchmark=Date.now();
        writeBenchmark(ns,{event:"sleeve_progress",sleeves:sleeveInfo.map((s,i)=>({i,shock:s.shock,sync:s.sync,skills:s.skills,task:task[i]}))},"sleeve",resetInfo);
    }
    const shockPlan=await getGangShockPlan(ns,resetInfo,sleeveInfo,playerInfo,trainingReserve);
    sleeveRepFactions = [];
    if (gangHasNoValue() && (4 in ownedSourceFiles) && !options.crime) {
        try {
            const found = await getNsDataThroughFile(ns, `(() => {
                const owned = new Set(ns.singularity.getOwnedAugmentations(true)), skip = new Set(JSON.parse(ns.args[0]));
                return ns.getPlayer().factions.filter(f => !skip.has(f)).map(f => {
                    const rep = ns.singularity.getFactionRep(f);
                    const gaps = ns.singularity.getAugmentationsFromFaction(f)
                        .filter(a => a !== "NeuroFlux Governor" && !owned.has(a))
                        .map(a => ns.singularity.getAugmentationRepReq(a) - rep).filter(g => g > 0);
                    return { f, gap: gaps.length ? Math.min(...gaps) : -1 };
                }).filter(x => x.gap > 0).sort((a, b) => a.gap - b.gap).map(x => x.f);
            })()`, '/Temp/sleeve-rep-factions.txt',
                [JSON.stringify(["Shadows of Anarchy", "Bladeburners", playerWorkInfo.type == "FACTION" ? playerWorkInfo.factionName : ""])]);
            if (Array.isArray(found)) sleeveRepFactions = found.filter((f): f is string => typeof f === 'string');
        } catch { sleeveRepFactions = []; }
    }
    for (let i = 0; i < numSleeves; i++) {
        let sleeve = sleeveInfo[i]; // For convenience, merge all sleeve stats/info into one object
        if (!sleeve) continue;
        // Manage sleeve augmentations (if available)
        if (sleeve.shock == 0 && budget > 0) // No augs are available until shock is 0
            budget -= await manageSleeveAugs(ns, i, budget);

        // Decide what we think the sleeve should be doing for the next little while
        let [designatedTask, command, args, statusUpdate] =
            await pickSleeveTask(ns, playerInfo, playerWorkInfo, resetInfo, i, sleeve, canTrain, trainingReserve, shockPlan);

        // After picking sleeve tasks, take a note of the sleeve's health at the end of the prior loop so we can detect failures
        [lastSleeveHp[i], lastSleeveShock[i]] = [sleeve.hp.current, sleeve.shock];

        // Set the sleeve's new task if it's not the same as what they're already doing.
        let assignSuccess = undefined;
        if (task[i] != designatedTask)
            assignSuccess = await setSleeveTask(ns, i, designatedTask, command, args);

        // For certain tasks, log a periodic status update.
        if (statusUpdate && (assignSuccess === true || (
            assignSuccess === undefined && (Date.now() - (lastStatusUpdateTime[i] ?? 0)) > statusUpdateInterval))) {
            log(ns, `INFO: Sleeve ${i} is ${assignSuccess === undefined ? '(still) ' : ''}${statusUpdate} `);
            lastStatusUpdateTime[i] = Date.now();
        }
    }
}

// Expected-value replay of v3.0.1 sleeve work. Offline processing uses the same
// work functions, but stores elapsed cycles and consumes at most 15 per call.
// Never mutate live sleeve state or pretend the game has an offline forecast API.
const gangStats=["strength","defense","dexterity","agility"] as const;
type GangStat = typeof gangStats[number];
const gangStatNames: readonly string[]=gangStats;
const gangWeightKeys={strength:"strength_success_weight",defense:"defense_success_weight",dexterity:"dexterity_success_weight",agility:"agility_success_weight"} as const satisfies Record<GangStat, keyof SleeveCrimeStats>;
const gangCrimes=["Homicide","Mug","Shoplift"] as const;
type GangCrime = typeof gangCrimes[number];
type GangCrimeStats = SleeveCrimeStats & { time: number; karma: number };
const gangCrimeBaseXp: Record<GangCrime, readonly number[]>={Homicide:[2,2,2,2],Mug:[3,3,3,3],Shoplift:[0,0,2,2]};
const gangWeights=[2,2,.5,.5];
const gangBlock=1800,gangStep=60,gangHorizon=48*3600;
/** Read a fixed-width (4 stat) vector entry; indices are always in range. */
const ix=(values: readonly number[],j: number): number=>values[j]??0;
const gangSkill=(xp: number,mult: number): number=>Math.max(1,Math.floor(mult*(32*Math.log(Math.max(0,xp)+534.6)-200)));
const gangInt=(intel: number,weight: number): number=>1+weight*Math.pow(Math.max(0,intel),.8)/600;
type NumberMap = Partial<Record<string, number>>;
/** Gym stat the player is training right now ('str'|'def'|'dex'|'agi'), or null when not at a gym.
 * Synchronized sleeves share their gym XP with the player, so they can speed up a combat-stat gate. */
export function playerGymStat(work: { type?: string; classType?: string } | null | undefined): string | null {
    if (work?.type !== "CLASS") return null;
    const stat = String(work.classType ?? "").toLowerCase().slice(0, 3);
    return ["str", "def", "dex", "agi"].includes(stat) ? stat : null;
}
/** True when the player is studying hacking at a university (e.g. a Daedalus hacking-level rush).
 * Synchronized sleeves share their study XP with the player, so they can speed that up too. */
export function playerStudiesHacking(work: { type?: string; classType?: string } | null | undefined): boolean {
    return work?.type === "CLASS" && /^(algorithms|study computer science)$/i.test(String(work.classType ?? ""));
}

/** Planner input: live sleeve data, optionally enriched with Formulas.exe gym rates. */
export interface GangSleeveInput {
    shock: number; sync: number; city: string;
    skills: SleevePerson['skills'];
    mults: NumberMap;
    exp?: NumberMap | undefined;
    gymRates?: number[] | undefined;
    gymCost?: number | undefined;
}
interface GangSimSleeve {
    i: number; shock: number; sync: number; intel: number; hacking: number; charisma: number; crimeMult: number;
    mult: number[]; exp: number[]; levels: number[]; xpMult: number[]; gym: number[]; gymCost: number; city: string;
}
type GangRoute = { recovery: number; training: number; portion: number };
type GangFirstBlock = { karmaGain: number; sleeves: { i: number; shock: number; combat: number[] }[] };
type GangRouteResult = GangRoute & { actions: string[]; firstBlock: GangFirstBlock | null; etaSeconds: number | null; earned: number };
export type GangProgression = { actions: string[]; etaSeconds: number | null; route: string; alternatives: (GangRoute & { etaSeconds: number | null; earned: number })[] } & Partial<GangRouteResult>;
type GangShockPlan = Pick<GangProgression, 'actions' | 'route'> & Partial<Omit<GangProgression, 'actions' | 'route'>> & { until: number };
function numberMap(value: object): NumberMap {
    const result: NumberMap={};
    for(const [k,v] of Object.entries(value))if(typeof v==="number")result[k]=v;
    return result;
}
function gangCrimeRate(s: GangSimSleeve,crime: GangCrime,stats: GangCrimeStats,node: NumberMap){
    const weighted=gangStats.reduce((v,k,j)=>v+(stats[gangWeightKeys[k]]||0)*ix(s.levels,j),0)+
        (stats.hacking_success_weight||0)*s.hacking+(stats.charisma_success_weight||0)*s.charisma+.025*s.intel;
    const chance=Math.max(0,Math.min(1,weighted/975/stats.difficulty*s.crimeMult*(node['CrimeSuccessRate']??1)*gangInt(s.intel,1)));
    return {crime,chance,rate:1000*Math.abs(stats.karma)/stats.time*chance*s.sync};
}
function gangBestCrime(s: GangSimSleeve,crimes: Record<GangCrime, GangCrimeStats>,node: NumberMap){
    return gangCrimes.map(c=>gangCrimeRate(s,c,crimes[c],node)).reduce((a,b)=>b.rate>a.rate?b:a);
}
/** The planner needs all three karma crimes; missing statistics are an error, as before. */
function requireGangCrimes(crimes: Partial<Record<string, SleeveCrimeStats | undefined>>): Record<GangCrime, GangCrimeStats> {
    const read=(c: GangCrime): GangCrimeStats=>{
        const stats=crimes[c];
        if(!stats||stats.time===undefined||stats.karma===undefined)throw new TypeError(`No complete crime statistics are available for ${c}.`);
        return {...stats,time:stats.time,karma:stats.karma};
    };
    return {Homicide:read("Homicide"),Mug:read("Mug"),Shoplift:read("Shoplift")};
}
/** Pure rolling-horizon planner. Compare initial training/recovery blocks followed
 * by karma work, including expected failed-crime XP and doubly shock-scaled shared XP.
 * Cohort actions stay fixed for each 30-minute block; the model advances in 60s steps. */
export function chooseGangProgression({sleeves,karma,node={},crimes=fallbackCrimeStats,cashBudget=0,
    maxShock=97,allowRecovery=true,allowTraining=true,externalRate=0}: {sleeves: readonly GangSleeveInput[]; karma: number; node?: NumberMap;
    crimes?: Partial<Record<string, SleeveCrimeStats | undefined>>; cashBudget?: number; maxShock?: number; allowRecovery?: boolean;
    allowTraining?: boolean; externalRate?: number}): GangProgression {
    const remaining=Math.max(0,54000+karma);
    const initial: GangSimSleeve[]=sleeves.map((s,i)=>{
        const mult=gangStats.map(k=>(s.mults[k]??1)*(node[k.charAt(0).toUpperCase()+k.slice(1)+"LevelMultiplier"]??1));
        const exp=gangStats.map((k,j)=>Math.max(0,s.exp?.[k]??Math.exp((s.skills[k]/Math.max(ix(mult,j),1e-9)+200)/32)-534.6));
        const xpMult=gangStats.map(k=>s.mults[k+"_exp"]??1);
        return {i,shock:s.shock,sync:s.sync/100,intel:s.skills.intelligence,hacking:s.skills.hacking,charisma:s.skills.charisma,
            crimeMult:s.mults['crime_success']??1,mult,exp,levels:gangStats.map(k=>s.skills[k]),xpMult,
            gym:s.gymRates??xpMult.map(m=>10*m),gymCost:s.gymCost??2400,city:s.city};
    });
    if(!remaining||!initial.length)return {actions:[],etaSeconds:0,route:"complete",alternatives:[]};
    const crimeStats=requireGangCrimes(crimes);
    const usable=initial.filter(s=>s.sync>=1).length;
    // Reserve the full cost of the proposed training period, not just the next loop.
    const trainable=allowTraining&&cashBudget>0&&usable>0;
    const routes: GangRoute[]=[{recovery:0,training:0,portion:1}];
    for(const duration of [1800,3600,7200,14400]){
        if(allowRecovery)for(const portion of [.5,1])routes.push({recovery:duration,training:0,portion});
        if(trainable)for(const portion of [.5,1])routes.push({recovery:0,training:duration,portion});
    }
    if(allowRecovery&&trainable)for(const recovery of [1800,7200,14400])
        for(const training of [1800,7200])routes.push({recovery,training,portion:1});
    function simulate(route: GangRoute): GangRouteResult {
        const ss=initial.map(s=>({...s,exp:[...s.exp],levels:[...s.levels]}));
        let earned=0,cash=cashBudget,actions: string[]=[],first: string[]=[],firstBlock: GangFirstBlock | null=null,t=0;
        for(;t<gangHorizon;t+=gangStep){
            if(t%gangBlock===0){
                actions=ss.map(s=>s.sync<1?"sync":s.shock>maxShock?"recover":"crime");
                const eligible=ss.filter(s=>actions[s.i]==="crime");
                const n=Math.ceil(eligible.length*route.portion);
                if(t<route.recovery){
                    for(const s of eligible.filter(s=>s.shock>0).sort((a,b)=>b.shock-a.shock).slice(0,n))actions[s.i]="recover";
                }else if(t<route.recovery+route.training){
                    // Assign complementary gym stats by marginal weighted skill improvement.
                    // Include the other trainees' shared XP to avoid everyone choosing one stat.
                    const added=[0,0,0,0];
                    for(const s of eligible.sort((a,b)=>a.shock-b.shock).slice(0,n)){
                        const travel=s.city==="Sector-12"?0:200000,price=s.gymCost*gangBlock+travel;
                        if(cash<price)continue;
                        let best=0,score=-Infinity;
                        for(let j=0;j<4;j++){
                            const xp=ix(s.exp,j)+ix(added,j)*(1-s.shock/100);
                            const delta=ix(s.gym,j)*(1-s.shock/100)*gangBlock;
                            const value=ix(gangWeights,j)*(gangSkill(xp+delta,ix(s.mult,j))-gangSkill(xp,ix(s.mult,j)));
                            if(value>score){score=value;best=j;}
                        }
                        if(!(score>0))continue;
                        actions[s.i]="gym:"+gangStats[best];
                        added[best]=ix(added,best)+ix(s.gym,best)*(1-s.shock/100)*gangBlock*s.sync;
                        cash-=price;s.city="Sector-12";
                    }
                }
                if(t===0)first=actions.slice();
            }
            // A crime may change to a better karma-rate crime as levels rise.
            const gains=ss.map(()=>[0,0,0,0]);
            let rate=Math.max(0,externalRate);
            for(const s of ss){
                const assigned=actions[s.i]??"crime";
                const a=assigned==="recover"&&s.shock<=0?"crime":assigned,passive=.0005*gangInt(s.intel,.75);
                const nextShock=Math.max(0,s.shock-passive*(a==="recover"?3:1)*gangStep);
                const effectiveness=1-(s.shock+nextShock)/200;
                s.shock=nextShock;
                if(a==="sync")continue; // Uncertain sync ETA: conservative exclusion.
                if(a==="recover")continue;
                const gain=gains[s.i];
                if(!gain)continue;
                if(a.startsWith("gym:")){
                    const j=gangStatNames.indexOf(a.slice(4));
                    gain[j]=ix(s.gym,j)*effectiveness*gangStep;
                }else{
                    const best=gangBestCrime(s,crimeStats,node);
                    rate+=best.rate;
                    const attempts=1000*gangStep/crimeStats[best.crime].time;
                    const expected=.25+.75*best.chance;
                    const base=gangCrimeBaseXp[best.crime];
                    for(let j=0;j<4;j++)gain[j]=ix(base,j)*ix(s.xpMult,j)*(node['CrimeExpGain']??1)*effectiveness*attempts*expected;
                }
            }
            // Game applies source shock before sharing, and recipient shock again.
            for(const s of ss)for(let j=0;j<4;j++){
                let xp=ix(gains[s.i]??[],j);
                for(const other of ss)if(other.i!==s.i)xp+=ix(gains[other.i]??[],j)*other.sync*(1-s.shock/100);
                s.exp[j]=ix(s.exp,j)+xp;s.levels[j]=gangSkill(ix(s.exp,j),ix(s.mult,j));
            }
            if(t+gangStep===gangBlock)firstBlock={karmaGain:Math.min(remaining,earned+rate*gangStep),
                sleeves:ss.map(s=>({i:s.i,shock:s.shock,combat:s.levels.slice()}))};
            if(earned+rate*gangStep>=remaining&&rate>0)
                return {...route,actions:first,firstBlock,etaSeconds:t+(remaining-earned)/rate,earned:remaining};
            earned+=rate*gangStep;
        }
        return {...route,actions:first,firstBlock,etaSeconds:null,earned};
    }
    const alternatives=routes.map(simulate);
    const baseline=alternatives[0];
    alternatives.sort((a,b)=>(a.etaSeconds??Infinity)-(b.etaSeconds??Infinity)||b.earned-a.earned||
        a.recovery+a.training-b.recovery-b.training);
    // Keep the simple crime route unless the forecast shows a meaningful win.
    let best=alternatives[0];
    if(!best||!baseline)throw new Error("Gang progression planner produced no routes.");
    if(baseline.etaSeconds!==null&&(best.etaSeconds===null||baseline.etaSeconds-best.etaSeconds<Math.max(300,.03*baseline.etaSeconds)))best=baseline;
    return {...best,route:best.recovery?"recover"+(best.training?"+gym":"")+"-then-crime":best.training?"gym-then-crime":"crime",
        alternatives:alternatives.map(({recovery,training,portion,etaSeconds,earned})=>({recovery,training,portion,etaSeconds,earned}))};
}
type GangShockSample = { nodeStart: number; at: number; karma: number; rate: number };
let gangShockSample: GangShockSample | null=null,gangShockPlan: GangShockPlan | null=null,gangNodeMults: NumberMap={};
/** BN8 (GangSoftcap 0, GangUniqueAugs 0): a gang earns nothing and offers no augs, so gang karma is wasted sleeve time. */
function gangHasNoValue(): boolean {
    return Number(gangNodeMults['GangSoftcap'] ?? 1) <= 0 && Number(gangNodeMults['GangUniqueAugs'] ?? 1) <= 0;
}
/** Joined factions with unowned augs, nearest rep gap first (excluding the player's own work faction). Refreshed each loop. */
let sleeveRepFactions: string[] = [];
async function getGangShockPlan(ns: NS,reset: SleeveResetInfo,sleeves: readonly SleevePerson[],player: SleevePlayer,trainingReserve: number): Promise<GangShockPlan | null> {
    if(!sleeves.length||reset.currentNode===2||playerInGang||!(2 in ownedSourceFiles)||options.crime||
        options["disable-gang-homicide-priority"]||ns.heart.break()<=-54000||gangHasNoValue()){
        gangShockSample=gangShockPlan=null;return null;
    }
    if(reset.currentNode===10&&ns.heart.break()>-90)return null;
    const now=Date.now(),karma=ns.heart.break();
    if(gangShockSample?.nodeStart!==reset.lastNodeReset){gangShockSample=null;gangShockPlan=null;}
    if(!gangShockSample)gangShockSample={nodeStart:reset.lastNodeReset,at:now,karma,rate:0};
    if(now-gangShockSample.at>=60000){
        const rate=Math.max(0,1000*(gangShockSample.karma-karma)/(now-gangShockSample.at));
        gangShockSample={nodeStart:reset.lastNodeReset,at:now,karma,rate:gangShockSample.rate>0?.5*(gangShockSample.rate+rate):rate};
    }
    const close=gangShockSample.rate>0&&(54000+karma)/gangShockSample.rate<600;
    if(gangShockPlan&&now<gangShockPlan.until&&!close&&gangShockPlan.actions.length===sleeves.length)return gangShockPlan;
    if(close&&gangShockPlan?.route==="near-gate"&&now<gangShockPlan.until)return gangShockPlan;
    if(close)return gangShockPlan={route:"near-gate",actions:sleeves.map(()=> "crime"),until:now+60000};
    // Only these three crimes are needed for the early karma route. Use real
    // game crime stats when available, including current BitNode multipliers.
    const firstSleeve=sleeves[0];
    if(firstSleeve)for(const c of gangCrimes)await calculateCrimeChance(ns,firstSleeve,c);
    const inputs: GangSleeveInput[]=sleeves.map(s=>({...s}));
    // Obtain current gym hash multipliers, prices and disabled-XP effects via
    // Formulas.exe when available. Source fallback is Powerhouse's 10 XP/s.
    if(ns.fileExists("Formulas.exe","home")&&!options["disable-training"]){
        try{
            const rates=await getNsDataThroughFile(ns,`ns.args.map(i=>{const s=ns.sleeve.getSleeve(i);
                const g=["str","def","dex","agi"].map(k=>ns.formulas.work.gymGains(s,k,ns.enums.LocationName.Sector12PowerhouseGym));
                return {gymRates:g.map((x,j)=>5*x[["strExp","defExp","dexExp","agiExp"][j]]),gymCost:Math.max(0,-5*g[0].money)};})`,
                "/Temp/sleeve-gang-gym-rates.txt",inputs.map((_,i)=>i));
            if(Array.isArray(rates))for(let i=0;i<inputs.length;i++){
                const rate: unknown=rates[i], input=inputs[i];
                if(!input||!isRecord(rate))continue;
                const gymRates=rate['gymRates'],gymCost=rate['gymCost'];
                if(Array.isArray(gymRates)&&gymRates.every((x): x is number=>typeof x==="number"&&Number.isFinite(x))){
                    input.gymRates=gymRates;
                    // Object.assign copied gymCost as-is; keep that for numeric values.
                    if(typeof gymCost==="number")input.gymCost=gymCost;
                }
            }
        }catch{}
    }
    const cashBudget=Math.max(0,player.money-trainingReserve);
    const plan=chooseGangProgression({sleeves:inputs,karma,node:gangNodeMults,crimes:cachedCrimeStats,cashBudget,
        maxShock:options["min-shock-recovery"],allowRecovery:options["shock-recovery"]>0,
        allowTraining:!options["disable-training"]&&options["training-cap-seconds"]>0});
    gangShockPlan={...plan,until:now+gangBlock*1000};
    try{writeBenchmark(ns,{event:"sleeve_gang_progression_plan",karma,observedRate:gangShockSample.rate,...gangShockPlan,
        sleeves:inputs.map(s=>({shock:s.shock,sync:s.sync,skills:s.skills,exp:s.exp,gymRates:s.gymRates}))},"sleeve",reset);}catch{}
    return gangShockPlan;
}

/** Picks the best task for a sleeve, and returns the information to assign and give status updates for that task.
 * @param {NS} ns
 * @param {Player} playerInfo
 * @param {{ type: "COMPANY"|"FACTION"|"CLASS"|"CRIME", cyclesWorked: number, crimeType: string, classType: string, location: string, companyName: string, factionName: string, factionWorkType: string }} playerWorkInfo
 * @param {ResetInfo} resetInfo
 * @param {SleevePerson} sleeve
 * @returns {Promise<[string, string, any[], string]>} a 4-tuple of task name, command, args, and status message */
async function pickSleeveTask(ns: NS, playerInfo: SleevePlayer, playerWorkInfo: SleeveWorkInfo, resetInfo: SleeveResetInfo, i: number, sleeve: SleevePerson, canTrain: boolean, trainingReserve: number, shockPlan: GangShockPlan | null = null): Promise<SleeveTaskDecision> {
    // Initialize sleeve dicts on first loop
    if (lastSleeveHp[i] === undefined) lastSleeveHp[i] = sleeve.hp.current;
    if (lastSleeveShock[i] === undefined) lastSleeveShock[i] = sleeve.shock;
    // Must synchronize first iif you haven't maxed memory on every sleeve
    if (sleeve.sync < 100)
        return ["synchronize", `ns.sleeve.setToSynchronize(ns.args[0])`, [i], `syncing... ${sleeve.sync.toFixed(2)}%`];
    // Opt to do shock recovery if above the --min-shock-recovery threshold
    if(resetInfo.currentNode===3&&playerInGang&&sleeve.shock>0&&
        !(playerInfo.factions.includes("Daedalus")&&i===followPlayerSleeve&&sleeve.shock<20))
        return shockRecoveryTask(sleeve,i,"BN3: permanent shock recovery before optional company work");
    if (sleeve.shock > options['min-shock-recovery'])
        return shockRecoveryTask(sleeve, i, `shock is above ${options['min-shock-recovery'].toFixed(0)}% (--min-shock-recovery)`);
    // The gang planner owns tasks until the karma gate is reached. Do not
    // reapply the legacy training cap or random shock lottery to its decisions.
    if(shockPlan?.actions?.[i]){
        const a=shockPlan.actions[i];
        if(a==="recover"&&sleeve.shock>0)return shockRecoveryTask(sleeve,i,"gang ETA planner: "+shockPlan.route);
        if(a.startsWith("gym:")&&!options["disable-training"]){
            const stat=a.slice(4),gym=ns.enums.LocationName.Sector12PowerhouseGym;
            const travel=sleeve.city!==ns.enums.CityName.Sector12?cityTravelCost:0;
            // Recheck the live reserve each loop, including simultaneous trainers.
            if(canAffordSleeveSpend(playerInfo,trainingReserve,travel+12000*numSleeves)){
                if(travel&&!await getNsDataThroughFile(ns,'ns.sleeve.travel(ns.args[0], ns.args[1])',null,[i,ns.enums.CityName.Sector12]))
                    return await crimeTask(ns,await bestKarmaCrime(ns,sleeve)||"Homicide",i,sleeve,"gym travel unavailable");
                return ["train "+stat+" ("+gym+")","ns.sleeve.setToGymWorkout(ns.args[0], ns.args[1], ns.args[2])",
                    [i,gym,stat.slice(0,3)],"gang ETA planner: "+shockPlan.route];
            }
        }
        return await crimeTask(ns,await bestKarmaCrime(ns,sleeve)||"Homicide",i,sleeve,"gang ETA planner: "+shockPlan.route);
    }
    // To time-balance between being useful and recovering from shock more quickly - sleeves have a random chance to be put
    // on shock recovery. To avoid frequently interrupting tasks that take a while to complete, only re-roll every so often.
    if (sleeve.shock > 0 && options['shock-recovery'] > 0) {
        if (shockChance[i] === undefined || Date.now() - (lastRerollTime[i] || 0) >= rerollTime) {
            shockChance[i] = Math.random();
            lastRerollTime[i] = Date.now();
        }
        if (shockChance[i] < options['shock-recovery'])
            return shockRecoveryTask(sleeve, i, `there is a ${(options['shock-recovery'] * 100).toFixed(1)}% chance (--shock-recovery) of picking this task every minute until fully recovered.`);
    }
    // In BN10, meet the short Syndicate karma gate in parallel with the player's gym/infiltration work.
    // Preserve synchronization, shock policy and explicit crime overrides; release immediately at -90.
    if (resetInfo.currentNode === 10 && !playerInfo.factions.includes("The Syndicate") &&
        !playerInfo.jobs?.['CIA'] && !playerInfo.jobs?.['NSA'] && !options.crime &&
        ns.heart.break() > -90 && 4 in ownedSourceFiles) {
        const best = await bestKarmaCrime(ns, sleeve);
        if (best)
            return await crimeTask(ns, best, i, sleeve, "Syndicate invitation requires -90 player karma");
    }
    // Gang karma survives augmentation installs; use ready sleeves before optional training.
    // Leave low-chance sleeves training, and respect shock/sync and explicit crime overrides.
    const needsGangKarma = resetInfo.currentNode !== 2 && !playerInGang && !gangHasNoValue() &&
        !options['disable-gang-homicide-priority'] && !options.crime &&
        (2 in ownedSourceFiles) && ns.heart.break() > -54000;
    if (needsGangKarma && (!canTrain ||
        (await calculateCrimeChance(ns, sleeve, "Homicide")) >= options['homicide-chance-threshold'])) {
        const crime = await bestKarmaCrime(ns, sleeve);
        return await crimeTask(ns, crime ?? "Homicide", i, sleeve, "gang karma is a priority; sleeve is ready");
    }
    // Post-gang BN3: all synchronized sleeves should advance the victory route.
    // One follows the active rep target; the others donate study XP to the player.
    // The game's ordinary two-hour training limit is irrelevant after this milestone.
    if(resetInfo.currentNode===3&&playerInGang&&!options.crime&&sleeve.shock===0){
        if(i===followPlayerSleeve){
            let target=null;
            try{target=JSON.parse(ns.read("/Temp/work-for-factions-rep-target.txt")||"null");}catch{}
            const now=Date.now();
            const faction=target?.status==="active"&&target.lastAugReset===resetInfo.lastAugReset&&now>=target.updated&&
                now-target.updated<300000&&target.remainingRep>0&&playerInfo.factions.includes(target.factionName)&&
                target.factionName!=="Slum Snakes"?target.factionName:
                playerWorkInfo.type==="FACTION"?playerWorkInfo.factionName:null;
            if(faction){
                const work=works[workByFaction[faction]??2];
                workByFaction[faction]??=2;
                return ["work for faction '"+faction+"' ("+work+")","ns.sleeve.setToFactionWork(ns.args[0], ns.args[1], ns.args[2])",
                    [i,faction,work],"supporting active faction reputation target"];
            }
        }
        // Sleeve class XP also reaches the player, scaled by synchronization.
        // Preserve actual cash reserves and a generous buffer for the next loop.
        if(!options["disable-training"]&&playerInfo.money>Math.max(10e6,trainingReserve+1e6)){
            const city=ns.enums.CityName.Volhaven,univ=ns.enums.LocationName.VolhavenZBInstituteOfTechnology;
            if(sleeve.city!==city){
                const moved=await getNsDataThroughFile(ns,'ns.sleeve.travel(ns.args[0], ns.args[1])',null,[i,city]);
                if(!moved)return await crimeTask(ns,"Mug",i,sleeve,"waiting for university travel");
            }
            return ["study hacking ("+univ+")","ns.sleeve.setToUniversityCourse(ns.args[0], ns.args[1], ns.args[2])",
                [i,univ,ns.enums.UniversityClassType.algorithms],"contributing synchronized hacking XP to player"];
        }
    }
    // BN8 short install cycles: sleeve stats reset at every install, so rep toward the next batch beats training.
    // Each synchronized sleeve takes its own faction (one sleeve per faction); the follow sleeve keeps helping the player.
    if (gangHasNoValue() && sleeveRepFactions.length && !(i == followPlayerSleeve && playerWorkInfo.type == "FACTION")) {
        const slot = playerWorkInfo.type == "FACTION" && followPlayerSleeve !== undefined && followPlayerSleeve >= 0 && i > followPlayerSleeve ? i - 1 : i;
        const faction = sleeveRepFactions[slot];
        if (faction) {
            const work = works[workByFaction[faction] || 0];
            return [`work for faction '${faction}' (${work})`, `ns.sleeve.setToFactionWork(ns.args[0], ns.args[1], ns.args[2])`,
                [i, faction, work], `earning rep with ${faction} for the next short install cycle (${work} work).`];
        }
    }
    // Train if our sleeve's physical stats aren't where we want them
    if (canTrain) {
        const univClasses = {
            "hacking": ns.enums.UniversityClassType.algorithms,
            "charisma": ns.enums.UniversityClassType.leadership
        };
        let untrainedStats = trainStats.filter(stat => sleeve.skills[stat] < options[`train-to-${stat}`]);
        let untrainedSmarts = trainSmarts.filter(smart => sleeve.skills[smart] < options[`study-to-${smart}`]);

        // prioritize physical training
        if (untrainedStats.length > 0) {
            const firstUntrainedStat = untrainedStats[0]!;
            if (resetInfo.currentNode != 8 && playerInfo.money < 5E6 && !promptedForTrainingBudget)
                await promptForTrainingBudget(ns); // If we've never checked, see if we can train into debt.
            if (sleeve.city != ns.enums.CityName.Sector12) {
                if (!canAffordSleeveSpend(playerInfo, trainingReserve, cityTravelCost))
                    return shockRecoveryTask(sleeve, i, `BN8 cash reserve blocks travel for paid gym training`);
                log(ns, `Moving Sleeve ${i} from ${sleeve.city} to Sector-12 so that they can study at Powerhouse Gym.`);
                await query(ns, 'ns.sleeve.travel(ns.args[0], ns.args[1])', parseBoolean, null, [i, ns.enums.CityName.Sector12]);
            }
            var trainStat = untrainedStats.reduce((min, s) => sleeve.skills[s] < sleeve.skills[min] ? s : min, firstUntrainedStat);
            var gym = ns.enums.LocationName.Sector12PowerhouseGym;
            return [
                `train ${trainStat} (${gym})`,
                `ns.sleeve.setToGymWorkout(ns.args[0], ns.args[1], ns.args[2])`,
                [i, gym, trainStat.slice(0, 3)], // Gym expects the short form stat names ('str', 'def', 'dex', 'agi')
                `training ${trainStat}... ${sleeve.skills[trainStat]}/${(options[`train-to-${trainStat}`])}`
            ];
            // if we're tough enough, flip over to studying to improve the mental stats
        } else if (untrainedSmarts.length > 0) {
            const firstUntrainedSmart = untrainedSmarts[0]!;
            if (resetInfo.currentNode != 8 && playerInfo.money < 5E6 && !promptedForTrainingBudget)
                await promptForTrainingBudget(ns); // check we can go into training debt
            if (sleeve.city != ns.enums.CityName.Volhaven) {
                if (!canAffordSleeveSpend(playerInfo, trainingReserve, cityTravelCost))
                    return shockRecoveryTask(sleeve, i, `BN8 cash reserve blocks travel for paid studying`);
                log(ns, `Moving Sleeve ${i} from ${sleeve.city} to Volhaven so that they can study at ZB Institute.`);
                await query(ns, 'ns.sleeve.travel(ns.args[0], ns.args[1])', parseBoolean, null, [i, ns.enums.CityName.Volhaven]);
            }
            var trainSmart = untrainedSmarts.reduce((min, s) => sleeve.skills[s] < sleeve.skills[min] ? s : min, firstUntrainedSmart);
            var univ = ns.enums.LocationName.VolhavenZBInstituteOfTechnology;
            var course = univClasses[trainSmart];
            return [
                `study ${trainSmart} (${univ})`,
                `ns.sleeve.setToUniversityCourse(ns.args[0], ns.args[1], ns.args[2])`,
                [i, univ, course],
                `studying ${trainSmart}... ${sleeve.skills[trainSmart]}/${(options[`study-to-${trainSmart}`])}`
            ];
        }
    }
    // If player is currently working for faction or company rep, a sleeve can help him out (Note: Only one sleeve can work for a faction)
    if (i == followPlayerSleeve && playerWorkInfo.type == "FACTION") {
        // TODO: We should be able to borrow logic from work-for-factions.js to have more sleeves work for useful factions / companies
        // We'll cycle through work types until we find one that is supported. TODO: Auto-determine the most productive faction work to do.
        const faction = playerWorkInfo.factionName ?? '';
        const work = works[workByFaction[faction] || 0];
        return [
            `work for faction '${faction}' (${work})`,
            `ns.sleeve.setToFactionWork(ns.args[0], ns.args[1], ns.args[2])`,
            [i, faction, work],
            `helping earn rep with faction ${faction} by doing ${work} work.`
        ];
    } // Same as above if player is currently working for a megacorp
    if (i == followPlayerSleeve && playerWorkInfo.type == "COMPANY" && !(resetInfo.currentNode===3&&playerInGang)) {
        const companyName = playerWorkInfo.companyName;
        return [
            `work for company '${companyName}'`,
            `ns.sleeve.setToCompanyWork(ns.args[0], ns.args[1])`,
            [i, companyName],
            `helping earn rep with company ${companyName}.`
        ];
    }
    // If the sleeve finished training, continue gang karma until the gate is met.
    // Unlike player crimes, failed sleeve crimes do not award karma in v3.0.1.
    if (needsGangKarma) {
        const crime = await bestKarmaCrime(ns, sleeve);
        return await crimeTask(ns, crime ?? "Homicide", i, sleeve, "we want gang karma");
    }
    // The player is gym-training a combat stat (e.g. a faction's combat gate): sleeve gym XP is shared with the player
    // (scaled by sync), which beats the Bladeburner fallback tasks below when the player is not doing Bladeburner work.
    const gymStat = playerGymStat(playerWorkInfo);
    if (gymStat && !options['disable-training'] && !options.crime) {
        const gym = ns.enums.LocationName.Sector12PowerhouseGym;
        const travel = sleeve.city !== ns.enums.CityName.Sector12 ? cityTravelCost : 0;
        if (canAffordSleeveSpend(playerInfo, trainingReserve, travel + 12000 * numSleeves) &&
            (!travel || await getNsDataThroughFile(ns, 'ns.sleeve.travel(ns.args[0], ns.args[1])', null, [i, ns.enums.CityName.Sector12])))
            return [`train ${gymStat} (${gym})`, `ns.sleeve.setToGymWorkout(ns.args[0], ns.args[1], ns.args[2])`,
                [i, gym, gymStat], `sharing gym XP with the player, who is training ${gymStat}`];
    }
    // Same for university study (the player studies Algorithms while rushing hacking levels, e.g. for Daedalus).
    if (playerStudiesHacking(playerWorkInfo) && !options['disable-training'] && !options.crime) {
        const univ = ns.enums.LocationName.VolhavenZBInstituteOfTechnology;
        const travel = sleeve.city !== ns.enums.CityName.Volhaven ? cityTravelCost : 0;
        if (canAffordSleeveSpend(playerInfo, trainingReserve, travel + 12000 * numSleeves) &&
            (!travel || await getNsDataThroughFile(ns, 'ns.sleeve.travel(ns.args[0], ns.args[1])', null, [i, ns.enums.CityName.Volhaven])))
            return [`study hacking (${univ})`, `ns.sleeve.setToUniversityCourse(ns.args[0], ns.args[1], ns.args[2])`,
                [i, univ, ns.enums.UniversityClassType.algorithms], `sharing study XP with the player, who is studying hacking`];
    }
    // If the player is in bladeburner, and has already unlocked gangs with Karma, generate contracts and operations
    if (playerInBladeburner) {
        // Hack: Without paying much attention to what's happening in bladeburner, pre-assign a variety of tasks by sleeve index
        const bbTasks: Array<[string, string]> = [
            // Note: Sleeve 0 might still be used for faction work (unless --disable-follow-player is set), so don't assign them a 'unique' task
            /*0*/options['enable-bladeburner-team-building'] ? ["Support main sleeve", ''] : ["Infiltrate Synthoids", ''],
            // Note: Each contract type can only be performed by one sleeve at a time (similar to working for factions)
            /*1*/["Take on contracts", "Retirement"], /*2*/["Take on contracts", "Bounty Hunter"], /*3*/["Take on contracts", "Tracking"],
            // Other bladeburner work can be duplicated, but tackling a variety is probably useful. Overrides occur below
            /*4*/["Infiltrate Synthoids", ''], /*5*/["Diplomacy", ''], /*6*/["Field Analysis", ''],
            /*7*/options['enable-bladeburner-team-building'] ? ["Recruitment", ''] : ["Infiltrate Synthoids", '']
        ];
        let [action, contractName] = bbTasks[i] ?? ['Infiltrate Synthoids', ''];
        const contractChance = bladeburnerContractChances[contractName] ?? 1;
        const contractCount = bladeburnerContractCounts[contractName] ?? Infinity;
        const onCooldown = () => Date.now() <= (bladeburnerCooldown[i] ?? 0); // Function to check if we're on cooldown
        // Detect if the sleeve recently failed the task. If so, put them on a "cooldown" before trying again
        const previousHp = lastSleeveHp[i] ?? sleeve.hp.current;
        const previousShock = lastSleeveShock[i] ?? sleeve.shock;
        if (sleeve.hp.current < previousHp || sleeve.shock > previousShock) {
            bladeburnerCooldown[i] = Date.now() + options['failed-bladeburner-contract-cooldown'];
            log(ns, `Sleeve ${i} appears to have recently failed its designated bladeburner task '${action} - ${contractName}' ` +
                `(HP ${previousHp.toFixed(1)} -> ${sleeve.hp.current.toFixed(1)}, ` +
                `Shock: ${previousShock.toFixed(2)} -> ${sleeve.shock.toFixed(2)}). ` +
                `Will try again in ${formatDuration(options['failed-bladeburner-contract-cooldown'])}`);
        } // If the contract success chance appears too low, or there are insufficient contracts remaining, smaller cooldown
        else if (!onCooldown() && (contractChance <= minBbProbability || contractCount < minBbContracts)) {
            bladeburnerCooldown[i] = Date.now() + waitForContractCooldown;
            log(ns, `Delaying sleeve ${i} designated bladeburner task '${action} - ${contractName}' - ` +
                (contractCount < minBbContracts ? `Insufficient contract count (${contractCount} < ${minBbContracts})` :
                    `Player chance is too low (${(contractChance * 100).toFixed(2)}% < ${(minBbProbability * 100)}%). `) +
                `Will try again in ${formatDuration(waitForContractCooldown)}`);
        }
        // As current city chaos gets progressively bad, assign more and more sleeves to Diplomacy to help get it under control
        if (bladeburnerCityChaos > (10 - i) * 10) // Later sleeves are first to get assigned, sleeve 0 is last at 100 chaos.
            [action, contractName] = ["Diplomacy", ''];
        // If the sleeve is on cooldown ,do not perform their designated bladeburner task
        else if (onCooldown()) { // When on cooldown from a failed task, recover shock if applicable, or else add contracts
            if (sleeve.shock > 0) return shockRecoveryTask(sleeve, i, `bladeburner task is on cooldown`);
            [action, contractName] = ["Infiltrate Synthoids", '']; // Fall-back to something long-term useful
        }
        return [`Bladeburner ${action} ${contractName || ''}`.trimEnd(),
        /*   */ `ns.sleeve.setToBladeburnerAction(ns.args[0], ns.args[1], ns.args[2])`, [i, action, contractName ?? ''],
        /*   */ `doing ${action}${contractName ? ` - ${contractName}` : ''} in Bladeburner.`];
    }
    // If there's nothing more productive to do (above) and there's still shock, prioritize recovery
    if (sleeve.shock > 0)
        return shockRecoveryTask(sleeve, i, `there appears to be nothing better to do`);
    // Finally, do crime for Karma. Pick the best crime based on success chances
    var crime = options.crime || ((await calculateCrimeChance(ns, sleeve, "Homicide")) >= options['homicide-chance-threshold'] ? 'Homicide' : 'Mug');
    return await crimeTask(ns, crime, i, sleeve, `there appears to be nothing better to do`);
}

/** Helper to prepare the shock recovery task
 * @param {SleevePerson} sleeve */
function shockRecoveryTask(sleeve: SleevePerson, i: number, reason: string): SleeveTaskDecision {
    return [`recover from shock`, `ns.sleeve.setToShockRecovery(ns.args[0])`, [i],
    /*   */ `recovering from shock (${sleeve.shock.toFixed(2)}%) beacause ${reason}...`];
}

/** Helper to prepare the crime task
 * @param {NS} ns
 * @param {SleevePerson} sleeve
 * @returns {Promise<[string, string, any[], string]>} a 4-tuple of task name, command, args, and status message */
async function crimeTask(ns: NS, crime: string, i: number, sleeve: SleevePerson, reason: string): Promise<SleeveTaskDecision> {
    const successChance = await calculateCrimeChance(ns, sleeve, crime);
    return [`commit ${crime}`, `ns.sleeve.setToCommitCrime(ns.args[0], ns.args[1])`, [i, crime],
    /*   */ `committing ${crime} with chance ${(successChance * 100).toFixed(2)}% because ${reason}` +
    /*   */ (options.crime || crime == "Homicide" ? '' : // If auto-criming, user may be curious how close we are to switching to homicide
    /*   */     ` (Note: Homicide chance would be ${((await calculateCrimeChance(ns, sleeve, "Homicide")) * 100).toFixed(2)}%)`)];
}


/** Sets a sleeve to its designated task, with some extra error handling logic for working for factions.
 * @param {NS} ns
 * @param {number} i - Sleeve number
 * @param {string} designatedTask - string describing the designated task
 * @param {string} command - dynamic command to initiate this work
 * @param {any[]} args - arguments consumed by the dynamic command
 * */
async function setSleeveTask(ns: NS, i: number, designatedTask: string, command: string, args: SleeveArg[]): Promise<boolean> {
    let strAction = `Set sleeve ${i} to ${designatedTask}`;
    try { // Assigning a task can throw an error rather than simply returning false. We must suppress this
        if (await query(ns, command, parseBoolean, `/Temp/sleeve-${command.slice(10, command.indexOf("("))}.txt`, args)) {
            task[i] = designatedTask;
            log(ns, `SUCCESS: ${strAction}`);
            return true;
        }
    } catch { }
    // If assigning the task failed...
    lastRerollTime[i] = 0;
    // If working for a faction, it's possible he current work isn't supported, so try the next one.
    if (designatedTask.startsWith('work for faction')) {
        const factionArg = args[1]; // Hack: Not obvious, but the second argument will be the faction name in this case.
        const faction = typeof factionArg === 'string' ? factionArg : '';
        let nextWorkIndex = (workByFaction[faction] || 0) + 1;
        if (nextWorkIndex >= works.length) {
            log(ns, `WARN: Failed to ${strAction}. None of the ${works.length} work types appear to be supported. Will loop back and try again.`, true, 'warning');
            nextWorkIndex = 0;
        } else
            log(ns, `INFO: Failed to ${strAction} - work type may not be supported. Trying the next work type (${works[nextWorkIndex]})`);
        workByFaction[faction] = nextWorkIndex;
    } else if (designatedTask.startsWith('Bladeburner')) { // Bladeburner action may be out of operations
        bladeburnerCooldown[i] = Date.now(); // There will be a cooldown before this task is assigned again.
    } else
        log(ns, `ERROR: Failed to ${strAction}`, true, 'error');
    return false;
}

let promptedForTrainingBudget = false;
/** @param {NS} ns
 * For when we are at risk of going into debt while training with sleeves.
 * Contains some fancy logic to spawn an external script that will prompt the user and wait for an answer. */
async function promptForTrainingBudget(ns: NS): Promise<void> {
    if (promptedForTrainingBudget) return;
    promptedForTrainingBudget = true;
    await ns.write(trainingReserveFile, '', "w");
    if (options['training-reserve'] === null && !options['disable-training'])
        await runCommand(ns, `let ans = await ns.prompt("Do you want to let sleeves put you in debt while they train?"); \n` +
            `await ns.write("${trainingReserveFile}", ans ? '-1E100' : '0', "w")`, '/Temp/sleeves-training-reserve-prompt.js');
}

async function bestKarmaCrime(ns: NS, sleeve: SleevePerson): Promise<string | null> {
    // Failed sleeve crimes award no karma. Sync scales every option equally for this sleeve.
    let bestCrime: string | null = null;
    let bestRate = 0;
    for (const crime of Object.keys(fallbackCrimeStats)) {
        const chance = await calculateCrimeChance(ns, sleeve, crime);
        const stats = cachedCrimeStats[crime];
        const karma = stats?.karma ?? 0, time = stats?.time ?? Infinity;
        const rate = Math.abs(karma) * chance / time;
        if (rate > bestRate) {
            bestCrime = crime;
            bestRate = rate;
        }
    }
    return bestCrime;
}

/** Calculate the v3.0.1 success chance for a sleeve and crime. */
async function calculateCrimeChance(ns: NS, sleeve: SleevePerson, crimeName: string): Promise<number> {
    const crimeStats = cachedCrimeStats[crimeName] ??= 4 in ownedSourceFiles
        ? await query(ns, `ns.singularity.getCrimeStats(ns.args[0])`, parseCrimeStats, null, [crimeName])
        : fallbackCrimeStats[crimeName];
    if (!crimeStats) throw new TypeError(`No crime statistics are available for ${crimeName}.`);
    const intelligence = sleeve.skills.intelligence;
    let chance =
        (crimeStats.hacking_success_weight || 0) * sleeve.skills.hacking +
        (crimeStats.strength_success_weight || 0) * sleeve.skills.strength +
        (crimeStats.defense_success_weight || 0) * sleeve.skills.defense +
        (crimeStats.dexterity_success_weight || 0) * sleeve.skills.dexterity +
        (crimeStats.agility_success_weight || 0) * sleeve.skills.agility +
        (crimeStats.charisma_success_weight || 0) * sleeve.skills.charisma +
        0.025 * intelligence;
    chance /= 975;
    chance /= crimeStats.difficulty;
    chance *= sleeve.mults.crime_success;
    chance *= bitNodeCrimeSuccess;
    chance *= 1 + Math.pow(intelligence, 0.8) / 600;
    return Math.min(chance, 1);
}


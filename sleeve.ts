import type { NS } from './types/NetscriptDefinitions.js';
interface SleevePlayer {
    money: number;
    factions: string[];
}
type SleeveResetInfo = Pick<ReturnType<NS['getResetInfo']>, 'currentNode' | 'lastNodeReset'>;
interface SleevePerson {
    shock: number;
    sync: number;
    memory: number;
    city: string;
    hp: { current: number; max: number };
    skills: Pick<ReturnType<NS['sleeve']['getSleeve']>['skills'], 'hacking' | 'strength' | 'defense' | 'dexterity' | 'agility' | 'charisma'>;
}
interface SleeveCrimeStats {
    difficulty: number;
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
    return { money: value['money'], factions };
}

function parseReset(value: unknown): SleeveResetInfo {
    if (!isRecord(value) || typeof value['currentNode'] !== 'number' || typeof value['lastNodeReset'] !== 'number')
        throw new TypeError('Invalid reset information.');
    return { currentNode: value['currentNode'], lastNodeReset: value['lastNodeReset'] };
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
    return {
        shock: value['shock'], sync: value['sync'], memory: value['memory'], city: value['city'],
        hp: { current: currentHp, max: maxHp },
        skills: {
            hacking, strength, defense, dexterity, agility, charisma,
        },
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
    for (const key of ['type', 'factionName', 'companyName'] as const) {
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
    for (const key of ['hacking_success_weight', 'strength_success_weight', 'defense_success_weight', 'dexterity_success_weight', 'agility_success_weight', 'charisma_success_weight'] as const) {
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
import { log, getConfiguration, instanceCount, disableLogs, getActiveSourceFiles, getNsDataThroughFile, runCommand, formatMoney, formatDuration, optionalNumberOption, optionalStringOption } from './helpers.js'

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

let cachedCrimeStats: Record<string, SleeveCrimeStats | undefined> = {};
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

    // If not disabled, set the "follow player" sleeve to be the first sleeve with 0 shock
    followPlayerSleeve = options['disable-follow-player'] ? -1 : undefined;
    for (let i = 0; i < numSleeves; i++) { // Hack below: Prioritize sleeves doing bladeburner contracts, don't have them follow player
        const sleeve = sleeveInfo[i];
        if (sleeve?.shock == 0 && (i < i || i > 3 || !playerInBladeburner))
            followPlayerSleeve ??= i; // Skips assignment if previously assigned
    }
    followPlayerSleeve ??= 0; // If all have shock, use the first sleeve

    for (let i = 0; i < numSleeves; i++) {
        let sleeve = sleeveInfo[i]; // For convenience, merge all sleeve stats/info into one object
        if (!sleeve) continue;
        // Manage sleeve augmentations (if available)
        if (sleeve.shock == 0) // No augs are available augs until shock is 0
            budget -= await manageSleeveAugs(ns, i, budget);

        // Decide what we think the sleeve should be doing for the next little while
        let [designatedTask, command, args, statusUpdate] =
            await pickSleeveTask(ns, playerInfo, playerWorkInfo, resetInfo, i, sleeve, canTrain, trainingReserve);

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

/** Picks the best task for a sleeve, and returns the information to assign and give status updates for that task.
 * @param {NS} ns
 * @param {Player} playerInfo
 * @param {{ type: "COMPANY"|"FACTION"|"CLASS"|"CRIME", cyclesWorked: number, crimeType: string, classType: string, location: string, companyName: string, factionName: string, factionWorkType: string }} playerWorkInfo
 * @param {ResetInfo} resetInfo
 * @param {SleevePerson} sleeve
 * @returns {Promise<[string, string, any[], string]>} a 4-tuple of task name, command, args, and status message */
async function pickSleeveTask(ns: NS, playerInfo: SleevePlayer, playerWorkInfo: SleeveWorkInfo, resetInfo: SleeveResetInfo, i: number, sleeve: SleevePerson, canTrain: boolean, trainingReserve: number): Promise<SleeveTaskDecision> {
    // Initialize sleeve dicts on first loop
    if (lastSleeveHp[i] === undefined) lastSleeveHp[i] = sleeve.hp.current;
    if (lastSleeveShock[i] === undefined) lastSleeveShock[i] = sleeve.shock;
    // Must synchronize first iif you haven't maxed memory on every sleeve
    if (sleeve.sync < 100)
        return ["synchronize", `ns.sleeve.setToSynchronize(ns.args[0])`, [i], `syncing... ${sleeve.sync.toFixed(2)}%`];
    // Opt to do shock recovery if above the --min-shock-recovery threshold
    if (sleeve.shock > options['min-shock-recovery'])
        return shockRecoveryTask(sleeve, i, `shock is above ${options['min-shock-recovery'].toFixed(0)}% (--min-shock-recovery)`);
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
    if (i == followPlayerSleeve && playerWorkInfo.type == "COMPANY") {
        const companyName = playerWorkInfo.companyName;
        return [
            `work for company '${companyName}'`,
            `ns.sleeve.setToCompanyWork(ns.args[0], ns.args[1])`,
            [i, companyName],
            `helping earn rep with company ${companyName}.`
        ];
    }
    // If gangs are available, prioritize homicide until we've got the requisite -54K karma to unlock them
    if (!playerInGang && !options['disable-gang-homicide-priority'] && (2 in ownedSourceFiles) && ns.heart.break() > -54000)
        return await crimeTask(ns, 'Homicide', i, sleeve, 'we want gang karma'); // Ignore chance - even a failed homicide generates more Karma than every other crime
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
    var crime = options.crime || (await calculateCrimeChance(ns, sleeve, "Homicide")) >= options['homicide-chance-threshold'] ? 'Homicide' : 'Mug';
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

/** @param {NS} ns
 * @param {SleevePerson} sleeve
 * Calculate the chance a sleeve has of committing homicide successfully. */
async function calculateCrimeChance(ns: NS, sleeve: SleevePerson, crimeName: string): Promise<number> {
    // If not in the cache, retrieve this crime's stats
    const crimeStats = cachedCrimeStats[crimeName] ?? (cachedCrimeStats[crimeName] = (4 in ownedSourceFiles ?
        await query(ns, `ns.singularity.getCrimeStats(ns.args[0])`, parseCrimeStats, null, [crimeName]) :
        // Hack: To support players without SF4, hard-code values as of the current release
        crimeName == "Homicide" ? { difficulty: 1, strength_success_weight: 2, defense_success_weight: 2, dexterity_success_weight: 0.5, agility_success_weight: 0.5 } :
            crimeName == "Mug" ? { difficulty: 0.2, strength_success_weight: 1.5, defense_success_weight: 0.5, dexterity_success_weight: 1.5, agility_success_weight: 0.5, } :
                undefined));
    if (!crimeStats) throw new TypeError(`No crime statistics are available for ${crimeName}.`);
    let chance =
        (crimeStats.hacking_success_weight || 0) * sleeve.skills.hacking +
        (crimeStats.strength_success_weight || 0) * sleeve.skills.strength +
        (crimeStats.defense_success_weight || 0) * sleeve.skills.defense +
        (crimeStats.dexterity_success_weight || 0) * sleeve.skills.dexterity +
        (crimeStats.agility_success_weight || 0) * sleeve.skills.agility +
        (crimeStats.charisma_success_weight || 0) * sleeve.skills.charisma;
    chance /= 975;
    chance /= crimeStats.difficulty;
    return Math.min(chance, 1);
}


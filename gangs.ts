import type { AutocompleteData, NS } from '@ns';
import {
    log, getConfiguration, instanceCount, getNsDataThroughFile, getActiveSourceFiles, runCommand, tryGetBitNodeMultipliers,
    formatMoney, formatNumberShort, formatDuration
} from './helpers.js'

import { bn3GangBudget, gangSpendBudget } from './victory-policy.js';
import { writeBenchmark } from './benchmark-policy.js';
type ResetInfo = Pick<Awaited<ReturnType<NS['getResetInfo']>>, 'currentNode' | 'lastNodeReset'>;
interface GangGenInfo {
    faction: string; isHacking: boolean; moneyGainRate: number; power: number; respect: number; respectGainRate: number;
    territory: number; territoryClashChance: number; wantedLevel: number; wantedLevelGainRate: number;
    territoryWarfareEngaged: boolean; equipmentCostMult: number;
}
type GangOtherInfoObject = Pick<ReturnType<NS['gang']['getAllGangInformation']>[string], 'power' | 'territory'>;
type GangTaskStats = Pick<ReturnType<NS['gang']['getTaskStats']>,
    'name' | 'baseRespect' | 'baseWanted' | 'baseMoney' | 'hackWeight' | 'strWeight' | 'defWeight' |
    'dexWeight' | 'agiWeight' | 'chaWeight' | 'difficulty' | 'territory'>;
type GangMemberInfo = Pick<ReturnType<NS['gang']['getMemberInformation']>,
    'name' | 'task' | 'hack' | 'str' | 'def' | 'dex' | 'agi' | 'cha' | 'upgrades' | 'augmentations' | 'earnedRespect'>;
type GangAscensionResult = NonNullable<ReturnType<NS['gang']['getAscensionResult']>>;
type GangPrimaryStat = 'hack' | 'str' | 'def' | 'dex' | 'agi';
type GangEquipmentStats = ReturnType<NS['gang']['getEquipmentStats']>;
type ConfigScalar = string | number | boolean;
interface GangOptions {
    'training-percentage': number; 'no-training': boolean; 'no-auto-ascending': boolean;
    'ascend-multi-threshold': number; 'ascend-multi-threshold-spacing': number; 'min-training-ticks': number;
    reserve: ConfigScalar | null; 'augmentations-budget': ConfigScalar | null; 'equipment-budget': ConfigScalar | null;
    'money-focus': boolean; 'reputation-focus': boolean;
}
type CrimeFocus = 'money' | 'respect' | 'both money and respect';
type ObjectiveRates = { money: number; respect: number; wanted: number };
type ObjectiveTask = ObjectiveRates & { name: string };
type GangAutocompleteData = Omit<AutocompleteData, 'flags'> & {
    flags(schema: readonly (readonly [string, string | number | boolean | string[] | null])[]): unknown;
};

interface GangEquipment { name: string; type: string; cost: number; stats: GangEquipmentStats; }
interface GangPurchase { member: string; type: string; equipmentName: string; cost: number; }

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberField(record: Record<string, unknown>, key: string): number {
    const value = record[key];
    if (typeof value !== 'number') throw new TypeError(`Gang API field ${key} must be a number.`);
    return value;
}

function requiredValue<T>(record: Record<string, T>, key: string): T {
    const value = record[key];
    if (value === undefined) throw new TypeError(`Gang data is missing ${key}.`);
    return value;
}

function requiredArrayItem<T>(values: T[], index: number): T {
    const value = values[index];
    if (value === undefined) throw new TypeError(`Gang data is missing item ${index}.`);
    return value;
}

function stringField(record: Record<string, unknown>, key: string): string {
    const value = record[key];
    if (typeof value !== 'string') throw new TypeError(`Gang API field ${key} must be text.`);
    return value;
}

function booleanField(record: Record<string, unknown>, key: string): boolean {
    const value = record[key];
    if (typeof value !== 'boolean') throw new TypeError(`Gang API field ${key} must be boolean.`);
    return value;
}

function numberArrayField(record: Record<string, unknown>, key: string): string[] {
    const value = record[key];
    if (!Array.isArray(value) || !value.every((entry): entry is string => typeof entry === 'string'))
        throw new TypeError(`Gang API field ${key} must be a text list.`);
    return value;
}

function parseResetInfo(value: unknown): ResetInfo {
    if (!isRecord(value)) throw new TypeError('Invalid reset information.');
    return { currentNode: numberField(value, 'currentNode'), lastNodeReset: numberField(value, 'lastNodeReset') };
}

function parseGangInfo(value: unknown): GangGenInfo {
    if (!isRecord(value)) throw new TypeError('Invalid gang information.');
    return {
        faction: stringField(value, 'faction'),
        isHacking: booleanField(value, 'isHacking'), moneyGainRate: numberField(value, 'moneyGainRate'),
        power: numberField(value, 'power'), respect: numberField(value, 'respect'), respectGainRate: numberField(value, 'respectGainRate'),
        territory: numberField(value, 'territory'), territoryClashChance: numberField(value, 'territoryClashChance'),
        wantedLevel: numberField(value, 'wantedLevel'), wantedLevelGainRate: numberField(value, 'wantedLevelGainRate'),
        territoryWarfareEngaged: booleanField(value, 'territoryWarfareEngaged'), equipmentCostMult: numberField(value, 'equipmentCostMult'),
    };
}

function parseGangOtherInfo(value: unknown): GangOtherInfoObject {
    if (!isRecord(value)) throw new TypeError('Invalid other gang information.');
    return { power: numberField(value, 'power'), territory: numberField(value, 'territory') };
}

function parseGangTaskStats(value: unknown): GangTaskStats {
    if (!isRecord(value) || !isRecord(value['territory'])) throw new TypeError('Invalid gang task information.');
    return {
        name: stringField(value, 'name'), baseRespect: numberField(value, 'baseRespect'), baseWanted: numberField(value, 'baseWanted'),
        baseMoney: numberField(value, 'baseMoney'), hackWeight: numberField(value, 'hackWeight'), strWeight: numberField(value, 'strWeight'),
        defWeight: numberField(value, 'defWeight'), dexWeight: numberField(value, 'dexWeight'), agiWeight: numberField(value, 'agiWeight'),
        chaWeight: numberField(value, 'chaWeight'), difficulty: numberField(value, 'difficulty'),
        territory: { money: numberField(value['territory'], 'money'), respect: numberField(value['territory'], 'respect'), wanted: numberField(value['territory'], 'wanted') },
    };
}

function parseGangMember(value: unknown): GangMemberInfo {
    if (!isRecord(value)) throw new TypeError('Invalid gang member information.');
    return {
        name: stringField(value, 'name'), task: stringField(value, 'task'),
        hack: numberField(value, 'hack'), str: numberField(value, 'str'), def: numberField(value, 'def'),
        dex: numberField(value, 'dex'), agi: numberField(value, 'agi'), cha: numberField(value, 'cha'),
        upgrades: numberArrayField(value, 'upgrades'), augmentations: numberArrayField(value, 'augmentations'),
        earnedRespect: numberField(value, 'earnedRespect'),
    };
}

function parseNumberRecord(value: unknown): Record<string, number> {
    if (!isRecord(value)) throw new TypeError('Expected a numeric Gang API record.');
    const result: Record<string, number> = {};
    for (const [key, entry] of Object.entries(value)) {
        if (typeof entry !== 'number') throw new TypeError(`Gang API value ${key} must be numeric.`);
        result[key] = entry;
    }
    return result;
}

function parseStringArray(value: unknown): string[] {
    if (!Array.isArray(value) || !value.every((entry): entry is string => typeof entry === 'string'))
        throw new TypeError('Expected a text list from the Gang API.');
    return value;
}

function parseNumber(value: unknown): number {
    if (typeof value !== 'number') throw new TypeError('Expected a number from the Gang API.');
    return value;
}

function parseGangRecord<T>(value: unknown, parseItem: (item: unknown) => T): Record<string, T> {
    if (!isRecord(value)) throw new TypeError('Expected a record from the Gang API.');
    const result: Record<string, T> = {};
    for (const [key, entry] of Object.entries(value)) result[key] = parseItem(entry);
    return result;
}

function parseGangEquipmentStats(value: unknown): GangEquipmentStats {
    return parseNumberRecord(value);
}

function parseAscensionResult(value: unknown): GangAscensionResult | null | undefined {
    if (value === null || value === undefined) return value;
    if (!isRecord(value)) throw new TypeError('Invalid gang ascension result.');
    return {
        respect: numberField(value, 'respect'), hack: numberField(value, 'hack'), str: numberField(value, 'str'),
        def: numberField(value, 'def'), dex: numberField(value, 'dex'), agi: numberField(value, 'agi'), cha: numberField(value, 'cha'),
    };
}

function parseBooleanArray(value: unknown): boolean[] {
    if (!Array.isArray(value) || !value.every((entry): entry is boolean => typeof entry === 'boolean'))
        throw new TypeError('Invalid gang purchase results.');
    return value;
}

async function query<T>(ns: NS, command: string, parseResult: (value: unknown) => T, fName: string | null = null, args: unknown[] | null = []): Promise<T> {
    return getNsDataThroughFile(ns, command, fName, args, false, 5, 50, false, parseResult);
}

async function getGangInfoDict<T>(ns: NS, elements: string[], gangFunction: string, parseItem: (value: unknown) => T): Promise<Record<string, T>> {
    return getNsDataThroughFile(ns, `Object.fromEntries(ns.args.map(o => [o, ns.gang.${gangFunction}(o)]))`,
        `/Temp/gang-${gangFunction}.txt`, elements, false, 5, 50, false, value => parseGangRecord(value, parseItem));
}

function parseBoolean(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new TypeError('Expected a boolean from the Gang API.');
    return value;
}

function parseString(value: unknown): string {
    if (typeof value !== 'string') throw new TypeError('Expected text from the Gang API.');
    return value;
}

function parsePlayerMoney(value: unknown): { money: number } {
    if (!isRecord(value)) throw new TypeError('Invalid player information.');
    return { money: numberField(value, 'money') };
}

function errorMessage(error: unknown): string {
    return typeof error === 'string' ? error : String((isRecord(error) ? error['message'] : undefined) || JSON.stringify(error));
}

// Global config
const updateInterval = 200; // We can improve our timing by updating more often than gang stats do (which is every 2 seconds for stats, every 20 seconds for territory)
const wantedPenaltyThreshold = 0.0001; // Don't let the wanted penalty get worse than this
const balancedMoneyWeight = 1 / 1000; // In balanced mode, value $1000/tick the same as one respect/tick
const offStatCostPenalty = 50; // Equipment that doesn't contribute to our main stats suffers a percieved cost penalty of this multiple
const defaultMaxSpendPerTickTransientEquipment = 0.002; // If the --equipment-budget is not specified, spend up to this percent of non-reserved cash on temporary upgrades (equipment)
const defaultMaxSpendPerTickPermanentEquipment = 0.2; // If the --augmentation-budget is not specified, spend up to this percent of non-reserved cash on permanent member upgrades

// Territory-related variables
const gangsByPower = ["Speakers for the Dead", "The Dark Army", "The Syndicate", "Tetrads", "Slum Snakes", /* Hack gangs don't scale as far */ "The Black Hand", /* "NiteSec" Been there, not fun. */]
const territoryEngageThreshold = 0.98; // Minimum WORST opponent win chance, not average.
let lastGangLoss=0;
function safeGangWarfare({node,worstChance,members,now,lastLoss,finished}: {node: number; worstChance: number; members: Pick<GangMemberInfo, 'def'>[]; now: number; lastLoss: number; finished: boolean}): boolean {
    return !finished&&node!==3&&members.length>=6&&worstChance>=territoryEngageThreshold&&
        now-lastLoss>=300000&&members.filter(m=>m.def>=1000).length>=3;
}
function safeWarfareAssignment(member: Pick<GangMemberInfo, 'def'>, info: Pick<GangGenInfo, 'territoryClashChance' | 'territoryWarfareEngaged'>, node: number): boolean {
    // At zero clash chance, safely accumulate power. If clashes are possible,
    // never expose BN3 members, or vulnerable members in other nodes.
    return node!==3&&(info.territoryClashChance===0&&!info.territoryWarfareEngaged||member.def>=1000);
}
let territoryTickDetected = false;
let territoryTickTime = 20000; // Est. milliseconds until territory *ticks*. Can vary if processing offline time
let territoryTickWaitPadding = 200; // Start waiting this many milliseconds before we think territory will tick, in case it ticks early (increases automatically after misfires)
let consecutiveTerritoryDetections = 0; // Used to reduce padding if things get back on track.
let territoryNextTick: number | null = null; // The next time territory will tick
let isReadyForNextTerritoryTick = false;
let warfareFinished = false;
let lastTerritoryPower: number | null = 0;
let lastOtherGangInfo: Record<string, GangOtherInfoObject> | null = null;
let lastLoopTime: number | null = null;

// Crime activity-related variables
const crimes = ["Mug People", "Deal Drugs", "Strongarm Civilians", "Run a Con", "Armed Robbery", "Traffick Illegal Arms", "Threaten & Blackmail", "Human Trafficking", "Terrorism",
    "Ransomware", "Phishing", "Identity Theft", "DDoS Attacks", "Plant Virus", "Fraud & Counterfeiting", "Money Laundering", "Cyberterrorism"];
let pctTraining = 0.20;
let multGangSoftcap = 0.0;
let allTaskNames: string[] = [];
let allTaskStats: Record<string, GangTaskStats> = {};
let assignedTasks: Record<string, string> = {}; // Each member will independently attempt to scale up the crime they perform until they are ineffective or we start generating wanted levels
let lastMemberReset: Record<string, number> = {}; // Tracks when each member last ascended

// Global state
let resetInfo: ResetInfo = { currentNode: 0, lastNodeReset: 0 }; // Information about the current bitnode
let ownedSourceFiles: Record<number, number> = {};
let myGangFaction = "";
let isHackGang = false;
let is4sBought = false;
let strWantedReduction = '';
let requiredRep = 0;
let myGangMembers: string[] = [];
let equipments: GangEquipment[] = [];
let importantStats: GangPrimaryStat[] = [];

let options: GangOptions = {
    'training-percentage': 0.05, 'no-training': false, 'no-auto-ascending': false,
    'ascend-multi-threshold': 1.05, 'ascend-multi-threshold-spacing': 0.05, 'min-training-ticks': 10,
    reserve: null, 'augmentations-budget': null, 'equipment-budget': null, 'money-focus': false, 'reputation-focus': false,
};
const argsSchema = [
    ['training-percentage', 0.05], // Spend this percent of time randomly training gang members versus doing crime
    ['no-training', false], // Don't train unless all other tasks generate no gains or the member ascended recently (--min-training-ticks)
    ['no-auto-ascending', false], // Don't ascend members
    ['ascend-multi-threshold', 1.05], // Ascend member #12 if a primary stat multi would increase by more than this amount
    ['ascend-multi-threshold-spacing', 0.05], // Members will space their acention multis by this amount to ensure they are ascending at different rates
    // Note: given the above two defaults, members would ascend at multis [1.6, 1.55, 1.50, ..., 1.1, 1.05] once you have 12 members.
    ['min-training-ticks', 10], // Require this many ticks of training after ascending or recruiting to rebuild stats
    ['reserve', null], // Reserve this much cash before determining spending budgets (defaults to contents of reserve.txt if not specified)
    ['augmentations-budget', null], // Percentage of non-reserved cash to spend per tick on permanent member upgrades (If not specified, uses defaultMaxSpendPerTickPermanentEquipment)
    ['equipment-budget', null], // Percentage of non-reserved cash to spend per tick on permanent member upgrades (If not specified, uses defaultMaxSpendPerTickTransientEquipment)
    ['money-focus', false], // Always optimize gang crimes for maximum monetary gain. Is otherwise balanced.
    ['reputation-focus', false], // Always optimize gang crimes for maximum reputation gain. Is otherwise balanced.
 ] as const;

export function autocomplete(data: GangAutocompleteData, _args: string[]): string[] {
    data.flags(argsSchema);
    return [];
}

/** @param {NS} ns **/
export async function main(ns: NS): Promise<string | void> {
    const runOptions = getConfiguration(ns, argsSchema);
    if (!runOptions || await instanceCount(ns) > 1) return; // Prevent multiple instances of this script from being started, even with different args.
    options = runOptions; // We don't set the global "options" until we're sure this is the only running instance
    ownedSourceFiles = await getActiveSourceFiles(ns);
    const sf2Level = ownedSourceFiles[2] || 0;
    if (sf2Level == 0)
        return log(ns, "ERROR: You have no yet unlocked gangs. Script should not be run...");

    await initialize(ns);
    log(ns, "Starting main loop...");
    while (true) {
        try { await mainLoop(ns); }
        catch (err) {
            log(ns, `WARNING: gangs.js Caught (and suppressed) an unexpected error in the main loop:\n` +
                errorMessage(err), false, 'warning');
        }
        await ns.sleep(updateInterval);
    }
}

/** @param {NS} ns
 * One-time setup actions. **/
async function initialize(ns: NS): Promise<void> {
    ns.disableLog('ALL');
    pctTraining = options['no-training'] ? 0 : options['training-percentage'];

    let loggedWaiting = false;
    is4sBought = false;
    resetInfo = await query(ns, 'ns.getResetInfo()', parseResetInfo);
    const bitNode = resetInfo.currentNode;
    let haveJoinedAGang = false;
    while (!haveJoinedAGang) {
        try {
            haveJoinedAGang = await query(ns, 'ns.gang.inGang()', parseBoolean);
            if (haveJoinedAGang) break;
            if (!loggedWaiting) {
                log(ns, `Waiting to be in a gang. Will create the highest faction gang as soon as it is available...`);
                loggedWaiting = true;
            }
            if (bitNode == 2 || ns.heart.break() <= -54000)
                await runCommand(ns, `ns.args.forEach(g => ns.gang.createGang(g))`, '/Temp/gang-createGang.js', gangsByPower);
        }
        catch (err) {
            log(ns, `WARNING: gangs.js Caught (and suppressed) an unexpected error while waiting to join a gang:\n` +
                errorMessage(err), false, 'warning');
        }
        await ns.sleep(1000);
    }
    const playerData = await query(ns, 'ns.getPlayer()', parsePlayerMoney);
    log(ns, "Collecting gang information...");
    const myGangInfo = await query(ns, 'ns.gang.getGangInformation()', parseGangInfo);
    if(resetInfo.currentNode===3&&myGangInfo.territoryWarfareEngaged)await runCommand(ns,'ns.gang.setTerritoryWarfare(false)',null);
    myGangFaction = myGangInfo.faction;
    if (loggedWaiting)
        log(ns, `SUCCESS: Created gang ${myGangFaction} (At ${formatDuration(Date.now() - resetInfo.lastNodeReset)} into BitNode)`, true, 'success');
    isHackGang = myGangInfo.isHacking;
    strWantedReduction = isHackGang ? "Ethical Hacking" : "Vigilante Justice";
    importantStats = isHackGang ? ["hack"] : ["str", "def", "dex", "agi"];
    territoryNextTick = null;
    lastTerritoryPower = null;
    lastOtherGangInfo = null;
    territoryTickDetected = isReadyForNextTerritoryTick = warfareFinished = false;
    territoryTickWaitPadding = updateInterval;

    // If possible, determine how much rep we would need to get the most expensive unowned augmentation
    const sf4Level = ownedSourceFiles[4] || 0;
    requiredRep = 2.5e6;
    if (sf4Level == 0)
        log(ns, `INFO: SF4 required to get gang augmentation info. Defaulting to assuming ~2.5 million rep is desired.`);
    else {
        try {
            if (sf4Level < 3)
                log(ns, `WARNING: This script makes use of singularity functions, which are quite expensive before you have SF4.3. ` +
                    `Unless you have a lot of free RAM for temporary scripts, you may get runtime errors.`);
            const augmentationNames = await query(ns, `ns.singularity.getAugmentationsFromFaction(ns.args[0])`, parseStringArray, null, [myGangFaction]);
            const ownedAugmentations = await query(ns, `ns.singularity.getOwnedAugmentations(true)`, parseStringArray, '/Temp/player-augs-purchased.txt');
            const dictAugRepReqs = await getDict(ns, augmentationNames, 'singularity.getAugmentationRepReq', '/Temp/aug-repreqs.txt', parseNumber);
            // Due to a bug, gangs appear to provide "The Red Pill" even when it's unavailable (outside of BN2), so ignore this one.
            requiredRep = augmentationNames.filter(aug => !ownedAugmentations.includes(aug) && aug != "The Red Pill").reduce((max, aug) => Math.max(max, requiredValue(dictAugRepReqs, aug)), -1);
            log(ns, `Highest augmentation reputation cost is ${formatNumberShort(requiredRep)}`);
        } catch {
            log(ns, `WARNING: Failed to get augmentation info despite having SF4.${sf4Level}. This may be due to you having insufficient RAM to launch the temporary scripts. ` +
                `Proceeding with the default assumption that ~2.5 million rep is desired.`);
        }
    }

    // Initialize equipment information
    // This is done in an extremely convoluted way so that we can ram-dodge while retaining type informatin
    const equipmentNames = await (/**@returns{Promise<string[]>}*/() =>
        query(ns, 'ns.gang.getEquipmentNames()', parseStringArray))();
    const dictEquipmentTypes = await (/**@returns{Promise<{[gangMember: string]: string;}>}*/() =>
        getGangInfoDict(ns, equipmentNames, 'getEquipmentType', parseString))();
    const dictEquipmentCosts = await (/**@returns{Promise<{[gangMember: string]: number;}>}*/() =>
        getGangInfoDict(ns, equipmentNames, 'getEquipmentCost', parseNumber))();
    const dictEquipmentStats = await (/**@returns{Promise<{[gangMember: string]: EquipmentStats;}>}*/() =>
        getGangInfoDict(ns, equipmentNames, 'getEquipmentStats', parseGangEquipmentStats))();
    equipments = equipmentNames.map((equipmentName) => ({
        name: equipmentName,
        type: requiredValue(dictEquipmentTypes, equipmentName),
        cost: requiredValue(dictEquipmentCosts, equipmentName),
        stats: requiredValue(dictEquipmentStats, equipmentName),
    })).sort((a, b) => a.cost - b.cost);
    //log(ns, JSON.stringify(equipments));
    // Initialize information about gang members and crimes
    allTaskNames = await query(ns, 'ns.gang.getTaskNames()', parseStringArray)
    allTaskStats = await getGangInfoDict(ns, allTaskNames, 'getTaskStats', parseGangTaskStats);
    multGangSoftcap = (await tryGetBitNodeMultipliers(ns)).GangSoftcap;
    myGangMembers = await query(ns, 'ns.gang.getMemberNames()', parseStringArray);
    const dictMembers = await (/**@returns{Promise<{[gangMember: string]: GangMemberInfo;}>}*/() =>
        getGangInfoDict(ns, myGangMembers, 'getMemberInformation', parseGangMember))();
    for (const member of Object.values(dictMembers)) // Initialize the current activity of each member
        assignedTasks[member.name] = (member.task && !["Unassigned","Territory Warfare"].includes(member.task)) ? member.task : ("Train " + (isHackGang ? "Hacking" : "Combat"));
    await updateMemberActivities(ns,dictMembers); // Clear stale warfare tasks before any further work.
    while (myGangMembers.length < 3) await doRecruitMember(ns); // We should be able to recruit our first three members immediately (for free)
    // Peform all updates / actions normally performed on territory tick (every 20 seconds) once before starting the main loop
    lastLoopTime = Date.now()
    await onTerritoryTick(ns, myGangInfo);
    lastTerritoryPower = myGangInfo.power;
}

/** @param {NS} ns
 * Executed every `interval` **/
async function mainLoop(ns: NS): Promise<void> {
    if (territoryNextTick === null || lastLoopTime === null)
        throw new Error('Territory tick timing was not initialized.');
    // Update gang information (specifically monitoring gang power to see when territory ticks)
    const myGangInfo = await query(ns, 'ns.gang.getGangInformation()', parseGangInfo);
    const thisLoopStart = Date.now();
    if(resetInfo.currentNode===3){
        if(myGangInfo.territoryWarfareEngaged)await runCommand(ns,'ns.gang.setTerritoryWarfare(false)',null);
        if(thisLoopStart-lastLoopTime>=20000){lastLoopTime=thisLoopStart;await onTerritoryTick(ns,myGangInfo);}
        return;
    }
    if (!territoryTickDetected) { // Detect the first territory tick by watching for other gang's territory power to update.
        const otherGangInfo = await getOtherGangInformation(ns); // Returns dict of { [gangName]: { "power": Number, "territory": Number } }
        if (lastOtherGangInfo != null && JSON.stringify(otherGangInfo) != JSON.stringify(lastOtherGangInfo)) {
            territoryNextTick = lastLoopTime + territoryTickTime;
            territoryTickDetected = true;
            log(ns, `INFO: Others gangs power updated (sometime in the past ${formatDuration(thisLoopStart - lastLoopTime)}. ` +
                `Will start waiting for next tick in: ${formatDuration(territoryNextTick - thisLoopStart - territoryTickWaitPadding)}`, false);
        } else if (lastOtherGangInfo == null)
            log(ns, `INFO: Waiting to detect territory to tick. (Waiting for other gangs' power to update.) Will check every ${formatDuration(updateInterval)}...`);
        lastOtherGangInfo = otherGangInfo;
    }
    // If territory is close to ticking, quick - set everyone to do "territory warfare"! Once we hit 100% territory, there's no need to keep swapping members to warfare
    if (!warfareFinished && !isReadyForNextTerritoryTick && (thisLoopStart + updateInterval + territoryTickWaitPadding >= territoryNextTick)) { // Start 1 second early to be safe
        isReadyForNextTerritoryTick = true;
        await updateMemberActivities(ns, null, "Territory Warfare", myGangInfo);
    }
    // Detect if territory power has been updated in the last tick (or if we have no power, assume it has ticked and we just haven't generated power yet)
    if ((isReadyForNextTerritoryTick && myGangInfo.power != lastTerritoryPower) || (thisLoopStart > territoryNextTick + 5000 /* Wait up to 5 additional seconds in case time was wonkey */)) {
        await onTerritoryTick(ns, myGangInfo); //Do most things only once per territory tick
        isReadyForNextTerritoryTick = false;
        lastTerritoryPower = myGangInfo.power;
    } else if (isReadyForNextTerritoryTick) {
        const previousPower = lastTerritoryPower == null ? "unknown" : formatNumberShort(lastTerritoryPower);
        log(ns, `INFO: Waiting for territory to tick. (Waiting for gang power to change from ${previousPower}. ETA: ${formatDuration(territoryNextTick - thisLoopStart)}`);
    }
    lastLoopTime = thisLoopStart; // Due to periodic lag, we must track the last time we checked, can't assume it was `updateInterval` ago.
}

/** @param {NS} ns
 * Do some things only once per territory tick **/
async function onTerritoryTick(ns: NS, myGangInfo: GangGenInfo): Promise<void> {
    if (lastLoopTime === null) throw new Error('Gang loop timing was not initialized.');
    territoryNextTick = lastLoopTime + territoryTickTime / (ns.gang.getBonusTime() > 0 ? 5 : 1); // Reset the time the next tick will occur
    if(resetInfo.currentNode===3){/* no territory scheduling in BN3 */}
    else if (lastTerritoryPower != myGangInfo.power || lastTerritoryPower == null) {
        const previousPower = lastTerritoryPower == null ? "unknown" : formatNumberShort(lastTerritoryPower);
        log(ns, `Territory power updated from ${previousPower} to ${formatNumberShort(myGangInfo.power)}.`)
        consecutiveTerritoryDetections++;
        if (consecutiveTerritoryDetections > 5 && territoryTickWaitPadding > updateInterval)
            territoryTickWaitPadding = Math.max(updateInterval, territoryTickWaitPadding - updateInterval);
    } else if (!warfareFinished) {
        log(ns, `WARNING: Power stats weren't updated, assuming we've lost track of territory tick`, false,
            consecutiveTerritoryDetections == 0 ? 'warning' : undefined); // Only pop-up a warning if this happens two territory ticks in a row (or more)
        consecutiveTerritoryDetections = 0;
        territoryTickWaitPadding = Math.min(2000, territoryTickWaitPadding + updateInterval); // Start waiting earlier to account for observed lag.
        territoryNextTick -= updateInterval; // Prep for the next tick a little earlier, in case we just lagged behind the tick by a bit.
        territoryTickDetected = false;
        lastOtherGangInfo = null;
    }

    // Detect loss before recruiting a replacement.
    const previousMembers=myGangMembers.slice();
    myGangMembers = await query(ns, 'ns.gang.getMemberNames()', parseStringArray);
    const lost=previousMembers.filter(name=>!myGangMembers.includes(name));
    if(lost.length){
        lastGangLoss=Date.now();
        await runCommand(ns,'ns.gang.setTerritoryWarfare(false)',null);
        for(const name of lost){delete assignedTasks[name];delete lastMemberReset[name];}
        writeBenchmark(ns,{event:"gang_member_loss",members:lost,respect:myGangInfo.respect,territory:myGangInfo.territory,power:myGangInfo.power},"gangs",resetInfo);
    }
    const canRecruit = await query(ns, 'ns.gang.canRecruitMember()', parseBoolean);
    if (canRecruit)
        await doRecruitMember(ns) // Recruit new members if available
    const dictMembers = await getGangInfoDict(ns, myGangMembers, 'getMemberInformation', parseGangMember);
    if (!options['no-auto-ascending']) await tryAscendMembers(ns,dictMembers,myGangInfo);
    // Avoid using stale pre-ascension stats for task or purchase decisions.
    if(resetInfo.currentNode===3)Object.assign(dictMembers,await getGangInfoDict(ns,myGangMembers,'getMemberInformation',parseGangMember));
    await tryUpgradeMembers(ns, dictMembers); // Upgrade members if possible
    await enableOrDisableWarfare(ns, myGangInfo,dictMembers); // Update whether we should be participating in gang warfare
    const optStat = await getCrimeFocus(ns, myGangInfo);
    // There's a chance we do training instead of work for this next tick. If training, we primarily train our main stat, with a small chance to train less-important stats
    // Money-focused gangs already gain task-relevant experience from crimes. Avoid idling the entire gang for random training;
    // newly recruited or ascended members still receive mandatory training in optimizeGangCrime.
    const task = resetInfo.currentNode===3||optStat == "money" || Math.random() >= pctTraining ? null :
        "Train " + (Math.random() < 0.1 ? "Charisma" : Math.random() < (isHackGang ? 0.1 : 0.9) ? "Combat" : "Hacking")
    await updateMemberActivities(ns, dictMembers, task); // Set everyone working on the next activity
    if (!task) await optimizeGangCrime(ns, resetInfo.currentNode===3?parseGangInfo(await getNsDataThroughFile(ns,'ns.gang.getGangInformation()')):await waitForGameUpdate(ns, myGangInfo), optStat);  // Finally, see if we can improve rep gain rates by micro-optimizing individual member crimes
}

/** @param {NS} ns
 * @param {{[gangMember: string]: GangMemberInfo;}} dictMemberInfo
 * @param {string} forceTask
 * @param {GangGenInfo} myGangInfo
 * Consolidated logic for telling members what to do **/
async function updateMemberActivities(ns: NS, dictMemberInfo: Record<string, GangMemberInfo> | null = null, forceTask: string | null = null, myGangInfo: GangGenInfo | null = null): Promise<void> {
    const dictMembers = dictMemberInfo || (await getGangInfoDict(ns, myGangMembers, 'getMemberInformation', parseGangMember));
    const workOrders = [];
    for (const member of Object.values(dictMembers)) { // Set the desired activity of each member
        const fallback="Train "+(isHackGang?"Hacking":"Combat");
        let task = forceTask || assignedTasks[member.name] || fallback;
        if(task==="Territory Warfare"&&(!myGangInfo||!safeWarfareAssignment(member,myGangInfo,resetInfo.currentNode)))
        {const assigned=assignedTasks[member.name];task=assigned&&assigned!=="Territory Warfare"?assigned:fallback;}
        if (member.task != task) workOrders.push({ name: member.name, task }); // Only bother with the API call if this isn't their current task
    }
    if (workOrders.length == 0) return;
    // Set the activities in bulk using a ram-dodging script
    if (await query(ns, `JSON.parse(ns.args[0]).reduce((success, m) => success && ns.gang.setMemberTask(m.name, m.task), true)`,
        parseBoolean, '/Temp/gang-set-member-tasks.txt', [JSON.stringify(workOrders)]))
        log(ns, `INFO: Assigned ${workOrders.length}/${Object.keys(dictMembers).length} gang member tasks (${workOrders.map(o => o.task).filter((v, i, self) => self.indexOf(v) === i).join(", ")})`)
    else
        log(ns, `ERROR: Failed to set member task of one or more members: ` + JSON.stringify(workOrders), false, 'error');
}

/** @param {NS} ns
 * @param {GangGenInfo} myGangInfo
 * Logic to assign tasks that maximize rep gain rate without wanted gain getting out of control **/
async function optimizeGangCrime(ns: NS, myGangInfo: GangGenInfo, optStat: CrimeFocus | null = null): Promise<void> {
    const dictMembers = await getGangInfoDict(ns, myGangMembers, 'getMemberInformation', parseGangMember);
    // Tolerate our wanted level increasing, as long as reputation increases several orders of magnitude faster and we do not currently have a penalty more than -0.01%
    let currentWantedPenalty = getWantedPenalty(myGangInfo) - 1;
    // Near-perfect wanted suppression consumes too many productive slots in BN3.
    const penaltyLimit=resetInfo.currentNode===3?.01:wantedPenaltyThreshold;
    // Note, until we have ~200 respect, the best way to recover from wanted penalty is to focus on gaining respect, rather than doing vigilante work.
    let wantedGainTolerance = currentWantedPenalty < -1.1 * penaltyLimit && myGangInfo.wantedLevel >= (1.1 + myGangInfo.respect / 1000) &&
        myGangInfo.respect > 200 ? -0.01 * myGangInfo.wantedLevel /* Recover from wanted penalty */ :
        currentWantedPenalty < -0.9 * penaltyLimit && myGangInfo.wantedLevel >= (1.1 + myGangInfo.respect / 10000) ? 0 /* Sustain */ :
            Math.max(myGangInfo.respectGainRate / 1000, myGangInfo.wantedLevel / 10) /* Allow wanted to increase at a manageable rate */;
    optStat ??= await getCrimeFocus(ns, myGangInfo);
    // Pre-compute how every gang member will perform at every task
    const memberTaskRates: Record<string, ObjectiveTask[]> = Object.fromEntries(Object.values(dictMembers).map(m => [m.name, allTaskNames.map(taskName => ({
        name: taskName,
        respect: computeRepGains(myGangInfo, taskName, m),
        money: calculateMoneyGains(myGangInfo, taskName, m),
        wanted: computeWantedGains(myGangInfo, taskName, m),
    })).filter(task => task.wanted <= 0 || task.money > 0 || task.respect > 0)])); // Completely remove tasks that offer no gains, but would generate wanted levels
    const getObjectiveGain = (task: Pick<ObjectiveRates, 'money' | 'respect'>) => getGangObjectiveGain(task, optStat);
    // Train recent recruits/ascensions and genuinely weak members, not half
    // the roster forever. Established members can earn recruitment respect.
    const development=new Set<string>();
    if(resetInfo.currentNode===3&&!options['no-training']){
        const strength=(m: GangMemberInfo): number=>importantStats.reduce((n,k)=>n+Math.max(0,m[k]||0),0)/importantStats.length;
        const ranked=Object.values(dictMembers).sort((a,b)=>strength(a)-strength(b));
        const top=ranked[ranked.length-1];const best=top?strength(top):0;
        const floor=Math.max(100,Math.min(300,best*.65));
        for(const m of ranked)if(Date.now()-(lastMemberReset[m.name]||0)<options['min-training-ticks']*territoryTickTime||
            strength(m)<floor)development.add(m.name);
        // Restrict the optimizer's search itself, including its wanted-recovery pass.
        for(const name of development)memberTaskRates[name]=(memberTaskRates[name]??[]).filter(t=>t.name==="Train "+(isHackGang?"Hacking":"Combat"));
    }
    // Sort every member's tasks by the same objective used to compare complete assignments.
    Object.values(memberTaskRates).forEach(tasks => tasks.sort((a, b) => getObjectiveGain(b) - getObjectiveGain(a)));
    //ns.print(memberTaskRates);

    // Run "the algorithm"
    const start = Date.now(); // Time the algorithms
    const currentWantedAcceptable = myGangInfo.wantedLevelGainRate <= wantedGainTolerance;
    let bestTaskAssignments: Record<string, ObjectiveTask> | null = null, bestWanted = currentWantedAcceptable ? myGangInfo.wantedLevelGainRate : Number.POSITIVE_INFINITY;
    let bestTotalGain = development.size||!currentWantedAcceptable ? -1 : // Forget our past achievements, we're gaining wanted levels too fast right now
        getObjectiveGain({ respect: myGangInfo.respectGainRate, money: myGangInfo.moneyGainRate }); // Must do better than the current gain rate if it's within our wanted threshold
    for (let shuffle = 0; shuffle < (resetInfo.currentNode===3?20:100); shuffle++) { // We can discover more optimal results by greedy-optimizing gang members in a different order. Try a few.
        let proposedTasks: Record<string, ObjectiveTask> = {}, totalWanted = 0, totalGain = 0;
        shuffleArray(myGangMembers.slice()).forEach((member, index) => {
            const taskRates = requiredValue(memberTaskRates, member);
            if (taskRates.length === 0) throw new TypeError(`No usable gang tasks for ${member}.`);
            // "Greedy" optimize one member at a time, but as we near the end of the list, we can no longer expect future members to make for wanted increases
            const sustainableTasks = (index < myGangMembers.length - 2) ? taskRates : taskRates.filter(c => (totalWanted + c.wanted) <= wantedGainTolerance);
            // Find the crime with the best gain (If we can't generate value for any tasks, then we should only be training)
            const currentBestTask = requiredArrayItem(taskRates, 0);
            const bestTask = getObjectiveGain(currentBestTask) == 0 || (Date.now() - (lastMemberReset[member] || 0) < options['min-training-ticks'] * territoryTickTime) ?
                taskRates.find(t => t.name === ("Train " + (isHackGang ? "Hacking" : "Combat"))) :
                (totalWanted > wantedGainTolerance || sustainableTasks.length == 0) ? taskRates.find(t => t.name === strWantedReduction) : sustainableTasks[0];
            if (!bestTask) throw new TypeError(`No suitable gang task for ${member}.`);
            [proposedTasks[member], totalWanted, totalGain] = [bestTask, totalWanted + bestTask.wanted, totalGain + getObjectiveGain(bestTask)];
        });
        // If we're above the wanted threshold, buy back wanted capacity with the least objective loss.
        let infiniteLoop = 9999;
        while (totalWanted > wantedGainTolerance && Object.values(proposedTasks).some(t => t.name !== strWantedReduction)) {
            const wantedExcess = totalWanted - wantedGainTolerance;
            const replacements = Object.entries(proposedTasks).flatMap(([member, currentTask]) => requiredValue(memberTaskRates, member)
                .filter(candidate => candidate.wanted < currentTask.wanted)
                .map(candidate => ({
                    member, candidate,
                    wantedReduction: currentTask.wanted - candidate.wanted,
                    gainLoss: getObjectiveGain(currentTask) - getObjectiveGain(candidate),
                })));
            if (replacements.length == 0) break;
            // Prefer the smallest absolute loss that solves the remaining excess. Otherwise, use the best loss/reduction tradeoff.
            const sufficientReplacements = replacements.filter(r => r.wantedReduction >= wantedExcess);
            const replacement = (sufficientReplacements.length > 0 ? sufficientReplacements : replacements).reduce<(typeof replacements)[number] | null>((best, candidate) => {
                if (best == null) return candidate;
                const candidateCost = sufficientReplacements.length > 0 ? candidate.gainLoss : candidate.gainLoss / candidate.wantedReduction;
                const bestCost = sufficientReplacements.length > 0 ? best.gainLoss : best.gainLoss / best.wantedReduction;
                return candidateCost < bestCost || (candidateCost == bestCost && candidate.gainLoss < best.gainLoss) ? candidate : best;
            }, null);
            if (replacement === null) break;
            const oldTask = requiredValue(proposedTasks, replacement.member);
            proposedTasks[replacement.member] = replacement.candidate;
            totalWanted -= replacement.wantedReduction;
            totalGain += getObjectiveGain(replacement.candidate) - getObjectiveGain(oldTask);
            if (infiniteLoop-- <= 0) throw "Infinite Loop!";
        }
        //log(ns, `Optimal task assignments:. Wanted: ${totalWanted.toPrecision(3)}, Gain: ${formatNumberShort(totalGain)}`);
        // Save the new new task assignments only if it's the best gain result we've seen for the value we're trying to optimize, or the closest we've come to meeting our wanted tolerance
        if (totalWanted <= wantedGainTolerance && totalGain > bestTotalGain)
            [bestTaskAssignments, bestTotalGain, bestWanted] = [proposedTasks, totalGain, totalWanted];
        else if (totalWanted > wantedGainTolerance && bestWanted > wantedGainTolerance && totalWanted < bestWanted)
            [bestTaskAssignments, bestWanted] = [proposedTasks, totalWanted];
    }
    const elapsed = Date.now() - start;
    // Determine whether any changes need to be made
    if (bestTaskAssignments != null && myGangMembers.some(m => assignedTasks[m] !== requiredValue(bestTaskAssignments, m).name)) {
        myGangMembers.forEach(m => assignedTasks[m] = requiredValue(bestTaskAssignments, m).name); // Update work orders for all members
        const oldGangInfo = myGangInfo;
        await updateMemberActivities(ns, dictMembers);
        const [optWanted, optRespect, optMoney] = myGangMembers.map(m => requiredValue(bestTaskAssignments, m)).reduce<[number, number, number]>(([w, r, m], t) => [w + t.wanted, r + t.respect, m + t.money], [0, 0, 0]);
        if (optWanted != oldGangInfo.wantedLevelGainRate || optRespect != oldGangInfo.respectGainRate || optMoney != oldGangInfo.moneyGainRate)
            myGangInfo = await waitForGameUpdate(ns, oldGangInfo);
        log(ns, `SUCCESS: Optimized gang member crimes for ${optStat} with wanted gain tolerance ${wantedGainTolerance.toPrecision(2)} (${elapsed} ms). ` +
            `Wanted: ${oldGangInfo.wantedLevelGainRate.toPrecision(3)} -> ${myGangInfo.wantedLevelGainRate.toPrecision(3)}, ` +
            `Rep: ${formatNumberShort(oldGangInfo.respectGainRate)} -> ${formatNumberShort(myGangInfo.respectGainRate)}, Money: ${formatMoney(oldGangInfo.moneyGainRate)} -> ${formatMoney(myGangInfo.moneyGainRate)}`);
        // Check that our calculations (which we stole from game source code) are about right
        const rateMismatch = (actual: number, predicted: number) => Math.abs(actual - predicted) / Math.max(1e-9, Math.abs(actual), Math.abs(predicted)) > 0.01;
        if (resetInfo.currentNode!==3&&(rateMismatch(myGangInfo.wantedLevelGainRate, optWanted) || rateMismatch(myGangInfo.respectGainRate, optRespect) || rateMismatch(myGangInfo.moneyGainRate, optMoney)))
            log(ns, `WARNING: Calculated new rates would be Rep:${formatNumberShort(optRespect)} Wanted: ${optWanted.toPrecision(3)} Money: ${formatMoney(optMoney)}` +
                `but they are Rep:${formatNumberShort(myGangInfo.respectGainRate)} Wanted: ${myGangInfo.wantedLevelGainRate.toPrecision(3)} Money: ${formatMoney(myGangInfo.moneyGainRate)}`, false, 'warning');
    } else if(resetInfo.currentNode!==3)
        log(ns, `INFO: Determined all ${myGangMembers.length} gang member assignments are already optimal for ${optStat} with wanted gain tolerance ${wantedGainTolerance.toPrecision(2)} (${elapsed} ms).`);
    // Fail-safe: If we somehow over-shot and are generating wanted levels, strategically assign members to vigilante to fix it
    if (myGangInfo.wantedLevelGainRate > wantedGainTolerance) await fixWantedGainRate(ns, myGangInfo, wantedGainTolerance, optStat);
}

/** Determine whether the gang currently needs reputation, money, or a balance of both. */
async function getCrimeFocus(ns: NS, myGangInfo: GangGenInfo): Promise<CrimeFocus> {
    if (options['reputation-focus']) return "respect";
    if (options['money-focus']) return "money";
    if(resetInfo.currentNode===3)return "respect";
    const playerData = await query(ns, 'ns.getPlayer()', parsePlayerMoney);
    // Without SF4, estimate gang faction reputation from respect. The estimate is conservative because it ignores spent/lost respect.
    let factionRep = -1;
    if ((ownedSourceFiles[4] ?? 0) > 0) {
        try { factionRep = await query(ns, `ns.singularity.getFactionRep(ns.args[0])`, parseNumber, null, [myGangFaction]); }
        catch { log(ns, 'INFO: Error suppressed. Falling back to estimating current gang faction rep.'); }
    }
    if (factionRep == -1) factionRep = myGangInfo.respect / 75;
    if (factionRep > requiredRep) return "money";
    return playerData.money > 1E11 || myGangInfo.respect < 9000 ? "respect" : "both money and respect";
}

/** @param {NS} ns
 * Logic to reduce crime tiers when we're generating a wanted level **/
async function fixWantedGainRate(ns: NS, myGangInfo: GangGenInfo, wantedGainTolerance = 0, optStat: CrimeFocus = "money"): Promise<void> {
    let lastWantedLevelGainRate = myGangInfo.wantedLevelGainRate;
    log(ns, `WARNING: Generating wanted levels (${lastWantedLevelGainRate.toPrecision(3)}/sec > ${wantedGainTolerance.toPrecision(3)}/sec), ` +
        `temporarily assigning the least-profitable wanted generators to ${strWantedReduction}...`, false, 'warning');
    const dictMembers = await getGangInfoDict(ns, myGangMembers, 'getMemberInformation', parseGangMember);
    const vigilanteCandidates = myGangMembers.filter(member => crimes.includes(assignedTasks[member] ?? '')).map(member => {
        const memberInfo = requiredValue(dictMembers, member);
        const currentTask = requiredValue(assignedTasks, member);
        const currentRates = {
            respect: computeRepGains(myGangInfo, currentTask, memberInfo),
            money: calculateMoneyGains(myGangInfo, currentTask, memberInfo),
            wanted: computeWantedGains(myGangInfo, currentTask, memberInfo),
        };
        const vigilanteRates = {
            respect: computeRepGains(myGangInfo, strWantedReduction, memberInfo),
            money: calculateMoneyGains(myGangInfo, strWantedReduction, memberInfo),
            wanted: computeWantedGains(myGangInfo, strWantedReduction, memberInfo),
        };
        const wantedReduction = currentRates.wanted - vigilanteRates.wanted;
        const objectiveLoss = getGangObjectiveGain(currentRates, optStat) - getGangObjectiveGain(vigilanteRates, optStat);
        return { member, objectiveLoss, wantedReduction, costPerWanted: objectiveLoss / Math.max(1e-9, wantedReduction) };
    }).sort((a, b) => a.costPerWanted - b.costPerWanted || a.objectiveLoss - b.objectiveLoss);
    for (const { member } of vigilanteCandidates) {
        assignedTasks[member] = strWantedReduction;
        await updateMemberActivities(ns);
        const wantedLevelGainRate = (myGangInfo = await waitForGameUpdate(ns, myGangInfo)).wantedLevelGainRate;
        if (wantedLevelGainRate <= wantedGainTolerance) return;
        if (lastWantedLevelGainRate == wantedLevelGainRate)
            log(ns, `Warning: Attempt to rollback crime of ${member} to ${assignedTasks[member]} resulted in no change in wanted level gain rate ` +
                `(${lastWantedLevelGainRate.toPrecision(3)})`, false, 'warning');
        lastWantedLevelGainRate = wantedLevelGainRate;
    }
}

function getGangObjectiveGain(task: Pick<ObjectiveRates, 'money' | 'respect'>, optStat: CrimeFocus): number {
    return optStat == "both money and respect" ? task.money * balancedMoneyWeight + task.respect : task[optStat];
}

/** @param {NS} ns
 * Recruit new members if available **/
async function doRecruitMember(ns: NS): Promise<void> {
    let i = 0, newMemberName;
    do { newMemberName = `Thug ${++i}`; } while (myGangMembers.includes(newMemberName) || myGangMembers.includes(newMemberName + " Understudy"));
    if (i < myGangMembers.length) newMemberName += " Understudy"; // Pay our respects to the deceased
    if (await query(ns, `ns.gang.canRecruitMember() && ns.gang.recruitMember(ns.args[0])`, parseBoolean, '/Temp/gang-recruit-member.txt', [newMemberName])) {
        myGangMembers.push(newMemberName);
        assignedTasks[newMemberName] = "Train " + (isHackGang ? "Hacking" : "Combat");
        lastMemberReset[newMemberName] = Date.now();
        log(ns, `SUCCESS: Recruited a new gang member "${newMemberName}"!`, false, 'success');
    } else {
        log(ns, `ERROR: Failed to recruit a new gang member "${newMemberName}"!`, false, 'error');
    }
}

/** @param {NS} ns
 * Check if any members are deemed worth ascending to increase a stat multiplier **/
async function tryAscendMembers(ns: NS, dictMembers: Record<string, GangMemberInfo> = {}, info: Pick<GangGenInfo, 'respect'> = { respect: 0 }): Promise<void> {
    const dictAscensionResults = await getGangInfoDict(ns, myGangMembers, 'getAscensionResult', parseAscensionResult);
    if(resetInfo.currentNode===3){
        const now=Date.now();
        // Preserve recruitment capital. Wait for a meaningful multiplier gain
        // instead of repeatedly resetting otherwise productive members.
        if(Object.values(lastMemberReset).some(t=>now-t<300000))return;
        const maxRespectLoss=Math.max(0,info.respect*(myGangMembers.length<12?.03:.10));
        const candidates=myGangMembers.map(name=>({name,result:dictAscensionResults[name],m:dictMembers[name]}))
            .filter(x=>x.result&&x.m&&importantStats.some(k=>(x.result?.[k]??0)>=1.45)&&x.m.earnedRespect<=maxRespectLoss)
            .sort((a,b)=>Math.max(...importantStats.map(k=>b.result?.[k]??0))-Math.max(...importantStats.map(k=>a.result?.[k]??0)));
        const best=candidates[0];if(!best)return;
        const result=await query(ns,'ns.gang.ascendMember(ns.args[0])',parseAscensionResult,null,[best.name]);
        if(result){lastMemberReset[best.name]=now;assignedTasks[best.name]="Train "+(isHackGang?"Hacking":"Combat");
            writeBenchmark(ns,{event:"gang_ascension",member:best.name,result,earnedRespect:best.m?.earnedRespect},"gangs",resetInfo);}
        return;
    }
    for (let i = 0; i < myGangMembers.length; i++) {
        const member = myGangMembers[i];
        if (member === undefined) continue;
        // First members are given the largest threshold, so that early on when they are our only members, they are more stable
        const ascMultiThreshold = options['ascend-multi-threshold'] + (11 - i) * options['ascend-multi-threshold-spacing'];
        const ascResult = dictAscensionResults[member];
        if (!ascResult || !importantStats.some(stat => ascResult[stat] >= ascMultiThreshold))
            continue;
        if (undefined !== (await query(ns, `ns.gang.ascendMember(ns.args[0])`, parseAscensionResult, null, [member]))) {
            log(ns, `SUCCESS: Ascended member ${member} to increase multis by ${importantStats.map(s => `${s} -> ${ascResult[s].toFixed(2)}x`).join(", ")}`, false, 'success');
            lastMemberReset[member] = Date.now();
        }
        else
            log(ns, `ERROR: Attempt to ascended member ${member} failed. Go investigate!`, false, 'error');
    }
}

/** @param {NS} ns
 * @param {{[gangMember: string]: GangMemberInfo;}} dictMembers
 * Upgrade any missing equipment / augmentations of members if we have the budget for it **/
async function tryUpgradeMembers(ns: NS, dictMembers: Record<string, GangMemberInfo>): Promise<void> {
    // Update equipment costs to take into account discounts
    const dictEquipmentCosts = await getGangInfoDict(ns, equipments.map(e => e.name), 'getEquipmentCost', parseNumber);
    equipments.forEach(e => e.cost = requiredValue(dictEquipmentCosts, e.name))
    // Upgrade members, spending no more than x% of our money per tick (and respecting the global reseve)
    const purchaseOrder = [];
    const playerData = await query(ns, 'ns.getPlayer()', parsePlayerMoney);
    const homeMoney = playerData.money - (options['reserve'] != null ? Number(options['reserve']) : Number(ns.read("reserve.txt") || 0));
    const maxBudget = 0.99; // Note: To avoid rounding issues and micro-spend race-conditions, only allow budgeting up to 99% of money per tick
    const explicitEquipmentBudget = options['equipment-budget'] != null;
    const explicitAugmentationBudget = options['augmentations-budget'] != null;
    let budget = Math.min(maxBudget, explicitEquipmentBudget ? Number(options['equipment-budget']) : defaultMaxSpendPerTickTransientEquipment) * homeMoney;
    let augBudget = Math.min(maxBudget, explicitAugmentationBudget ? Number(options['augmentations-budget']) : defaultMaxSpendPerTickPermanentEquipment) * homeMoney;
    // Hack: Default aug budget is cut by 1/100 in a few situations (TODO: Add more, like when BitnodeMults are such that gang income is severely nerfed)
    if (!is4sBought)
        is4sBought = await query(ns, `ns.stock.has4SDataTixApi()`, parseBoolean);
    if (!is4sBought || resetInfo.currentNode === 8) {
        if (explicitEquipmentBudget && explicitAugmentationBudget) {
            // Explicit budgets are assumed to come from the caller's BN strategy. Keep the conservative fallback only for defaults.
        } else if (explicitEquipmentBudget) {
            augBudget /= 100;
        } else if (explicitAugmentationBudget) {
            budget /= 100;
        } else {
            budget /= 100;
            augBudget /= 100;
        }
    }
    if(resetInfo.currentNode===3){
        // Do not continually replace equipment lost on ascension.
        budget=0;
        // Both gang spending categories share a cumulative income-based ceiling.
        let sources=null;
        try{sources=await getNsDataThroughFile(ns,'ns.getMoneySources().sinceInstall','/Temp/gang-income-budget.txt',[],false,1,50,true);}catch{}
        const remaining=bn3GangBudget(sources,Math.max(0,homeMoney));
        augBudget=Math.min(augBudget,remaining);
        budget=Math.min(budget,remaining*.25);
    } else if(resetInfo.currentNode!==2&&resetInfo.currentNode!==8){
        // Members lose equipment on ascension; uncapped re-buys ate 35-60% of BN7 hacking income.
        let sources=null;
        try{sources=await getNsDataThroughFile(ns,'ns.getMoneySources().sinceInstall','/Temp/gang-income-budget.txt',[],false,1,50,true);}catch{}
        const remaining=gangSpendBudget(sources);
        augBudget=Math.min(augBudget,remaining);
        budget=Math.min(budget,remaining);
    }
    // Find out what outstanding equipment can be bought within our budget
    for (const equip of equipments) {
        if (augBudget <= 0) break;
        for (const member of Object.values(dictMembers)) { // Get this equip for each member before considering the next most expensive equip
            if (augBudget <= 0) break;
            // Bit of a hack: Inflate the "cost" of equipment that doesn't contribute to our main stats so that we don't purchase them unless we have ample cash
            let percievedCost = equip.cost * (Object.keys(equip.stats).some(stat => importantStats.some(i => stat.includes(i))) ? 1 : offStatCostPenalty);
            if (percievedCost > augBudget) continue;
            if (equip.type != "Augmentation" && percievedCost > budget) continue;
            if (!member.upgrades.includes(equip.name) && !member.augmentations.includes(equip.name)) {
                purchaseOrder.push({ member: member.name, type: equip.type, equipmentName: equip.name, cost: equip.cost });
                budget -= equip.cost;
                augBudget -= equip.cost;
            }
        }
    }
    await doUpgradePurchases(ns, purchaseOrder);
}

/** @param {NS} ns
 * Spawn a temporary taask to upgrade members. **/
async function doUpgradePurchases(ns: NS, purchaseOrder: GangPurchase[]): Promise<void> {
    if (purchaseOrder.length == 0) return;
    const totalCost = purchaseOrder.reduce((t, e) => t + e.cost, 0);
    const getOrderSummary = (items: GangPurchase[]) => items.map(o => `${o.member} ${o.type}: "${o.equipmentName}"`).join(", ");
    const orderOutcomes = await query(ns, `JSON.parse(ns.args[0]).map(o => ns.gang.purchaseEquipment(o.member, o.equipmentName))`,
        parseBooleanArray, '/Temp/gang-upgrade-members.txt', [JSON.stringify(purchaseOrder)]);
    const succeeded: GangPurchase[] = [], failed: GangPurchase[] = [];
    for (let i = 0; i < orderOutcomes.length; i++) {
        const order = requiredArrayItem(purchaseOrder, i);
        (requiredArrayItem(orderOutcomes, i) ? succeeded : failed).push(order);
    }
    if (succeeded.length == purchaseOrder.length)
        log(ns, `SUCCESS: Purchased ${purchaseOrder.length} gang member upgrades for ${formatMoney(totalCost)}:\n${getOrderSummary(succeeded)}`, false, 'success');
    else
        log(ns, `WARNING: Failed to purchase one or more gang upgrades totalling ${formatMoney(totalCost)} (Insufficient funds?).` +
            `\n  Failed: ${getOrderSummary(failed)}\n  Succeeded: ${getOrderSummary(succeeded)}`, false, 'error');
}

let sequentialMisfires = 0;

/** Helper to wait for the game to update stats (typically 2 seconds per cycle)
 * @param {NS} ns
 * @param {GangGenInfo} oldGangInfo
 * @returns {Promise<GangGenInfo>} **/
async function waitForGameUpdate(ns: NS, oldGangInfo: GangGenInfo): Promise<GangGenInfo> {
    if (!myGangMembers.some(member => !requiredValue(assignedTasks, member).includes("Train")))
        return oldGangInfo; // Ganginfo will never change if all members are training, so don't wait for an update
    const maxWaitTime = 2500;
    const waitInterval = 100;
    const start = Date.now()
    let latestGangInfo = oldGangInfo;
    while (Date.now() < start + maxWaitTime) {
        latestGangInfo = await query(ns, 'ns.gang.getGangInformation()', parseGangInfo);
        if (JSON.stringify(latestGangInfo) != JSON.stringify(oldGangInfo)) {
            sequentialMisfires = 0;
            return latestGangInfo;
        }
        await ns.sleep(Math.min(waitInterval, start + maxWaitTime - Date.now()));
    }
    sequentialMisfires++;
    log(ns, `WARNING: Max wait time ${maxWaitTime} exceeded while waiting for old gang info to update.\n${JSON.stringify(oldGangInfo)}\n===\n${JSON.stringify(latestGangInfo)}`,
        false, sequentialMisfires < 2 ? undefined : 'warning'); // Only pop-up an alert if this happens twice in a row (or more)
    territoryTickDetected = false;
    return latestGangInfo;
}

/** Checks whether we should be engaging in warfare based on our gang power and that of other gangs.
 * @param {NS} ns
 * @param {GangGenInfo} myGangInfo **/
async function enableOrDisableWarfare(ns: NS, myGangInfo: GangGenInfo, dictMembers: Record<string, GangMemberInfo> = {}): Promise<void> {
    warfareFinished = Math.round(myGangInfo.territory * 2 ** 20) / 2 ** 20 /* Handle API imprecision */ >= 1;
    if (warfareFinished && !myGangInfo.territoryWarfareEngaged) return; // No need to engage once we hit 100%
    const otherGangs = await getOtherGangInformation(ns); // Returns dict of { [gangName]: { "power": Number, "territory": Number } }
    let lowestWinChance = 1, totalWinChance = 0, totalActiveGangs = 0;
    let lowestWinChanceGang = "";
    for (const otherGang in otherGangs) {
        const gangInfo = requiredValue(otherGangs, otherGang);
        if (gangInfo.territory == 0 || otherGang == myGangFaction) continue; // *New* Don't have to worry about battling a gang if it has 0 territory
        const winChance = myGangInfo.power / (myGangInfo.power + gangInfo.power)
        if (winChance <= lowestWinChance) lowestWinChanceGang = otherGang;
        totalActiveGangs++, totalWinChance += winChance, lowestWinChance = Math.min(lowestWinChance, winChance);
    }
    // Turn on territory warfare only if we have a better than <territoryEngageThreshold>% chance of beating our random opponent
    const averageWinChance = totalWinChance / totalActiveGangs;
    const shouldEngage = totalActiveGangs>0&&safeGangWarfare({node:resetInfo.currentNode,worstChance:lowestWinChance,
        members:Object.values(dictMembers),now:Date.now(),lastLoss:lastGangLoss,finished:warfareFinished});
    writeBenchmark(ns,{event:"gang_progress",members:Object.values(dictMembers).map(m=>({name:m.name,task:m.task,def:m.def,earnedRespect:m.earnedRespect})),
        respect:myGangInfo.respect,respectRate:myGangInfo.respectGainRate,moneyRate:myGangInfo.moneyGainRate,
        territory:myGangInfo.territory,power:myGangInfo.power,worstChance:lowestWinChance,clashChance:myGangInfo.territoryClashChance,
        engaged:myGangInfo.territoryWarfareEngaged,shouldEngage},"gangs",resetInfo);
    if (shouldEngage != myGangInfo.territoryWarfareEngaged) {
        log(ns, (warfareFinished ? 'SUCCESS' : 'INFO') + `: Toggling participation in territory warfare to ${shouldEngage}. Our power: ${formatNumberShort(myGangInfo.power)}. ` +
            (!warfareFinished ? `Lowest win chance is ${(100 * lowestWinChance).toFixed(2)}% with ${lowestWinChanceGang} (power ${formatNumberShort(otherGangs[lowestWinChanceGang]?.power)}). ` +
                `Average win chance ${(100 * averageWinChance).toFixed(2)}% across ${totalActiveGangs} active gangs.` :
                'We have destroyed all other gangs and earned 100% territory'), false, warfareFinished ? 'info' : 'success');
        await runCommand(ns, `ns.gang.setTerritoryWarfare(ns.args[0])`, null, [shouldEngage]);
    }
}

// Ram-dodging helper to get gang information for each item in a list
async function getOtherGangInformation(ns: NS): Promise<Record<string, GangOtherInfoObject>> {
    return query(ns, `Object.fromEntries(Object.entries(ns.gang.getAllGangInformation()).filter(([gangName]) => gangName !== ns.args[0]))`,
        value => parseGangRecord(value, parseGangOtherInfo), null, [myGangFaction]);
}

async function getDict<T>(ns: NS, elements: string[], nsFunction: string, fileName: string, parseItem: (value: unknown) => T): Promise<Record<string, T>> {
    return getNsDataThroughFile(ns, `Object.fromEntries(ns.args.map(o => [o, ns.${nsFunction}(o)]))`, fileName, elements,
        false, 5, 50, false, value => parseGangRecord(value, parseItem));
}

/** Gang calcs shamefully stolen from https://github.com/bitburner-official/bitburner-src/blob/dev/src/Gang/GangMember.ts **/
/** @param {GangTaskStats} task
 * @param {GangMemberInfo} memberInfo **/
function getStatWeight(task: GangTaskStats, memberInfo: GangMemberInfo): number {
    return (task.hackWeight / 100) * memberInfo["hack"] + // Need to quote to avoid paying RAM for ns.hack -_-
        (task.strWeight / 100) * memberInfo.str +
        (task.defWeight / 100) * memberInfo.def +
        (task.dexWeight / 100) * memberInfo.dex +
        (task.agiWeight / 100) * memberInfo.agi +
        (task.chaWeight / 100) * memberInfo.cha;
}

let getWantedPenalty = (myGangInfo: GangGenInfo): number => myGangInfo.respect / (myGangInfo.respect + myGangInfo.wantedLevel);
let getTerritoryPenalty = (myGangInfo: GangGenInfo): number => (0.2 * myGangInfo.territory + 0.8) * multGangSoftcap;

/** @param {GangGenInfo} myGangInfo
 * @param {string} currentTask
 * @param {GangMemberInfo} memberInfo **/
function computeRepGains(myGangInfo: GangGenInfo, currentTask: string, memberInfo: GangMemberInfo): number {
    const task = allTaskStats[currentTask];
    if (!task) throw new TypeError(`Unknown gang task: ${currentTask}`);
    const statWeight = getStatWeight(task, memberInfo) - 4 * task.difficulty;
    if (task.baseRespect === 0 || statWeight <= 0) return 0;
    const territoryMult = Math.max(0.005, Math.pow(myGangInfo.territory * 100, task.territory.respect) / 100);
    if (isNaN(territoryMult) || territoryMult <= 0) return 0;
    const respectMult = getWantedPenalty(myGangInfo);
    const territoryPenalty = getTerritoryPenalty(myGangInfo);
    //console.log(`statWeight: ${statWeight} task.difficulty: ${task.difficulty} territoryMult: ${territoryMult} territoryPenalty: ${territoryPenalty} myGangInfo.respect ${myGangInfo.respect} myGangInfo.wanted ${myGangInfo.wanted} respectMult: ${respectMult}`);
    return Math.pow(11 * task.baseRespect * statWeight * territoryMult * respectMult, territoryPenalty);
}

/** @param {GangGenInfo} myGangInfo
 * @param {string} currentTask
 * @param {GangMemberInfo} memberInfo **/
function computeWantedGains(myGangInfo: GangGenInfo, currentTask: string, memberInfo: GangMemberInfo): number {
    const task = allTaskStats[currentTask];
    if (!task) throw new TypeError(`Unknown gang task: ${currentTask}`);
    const statWeight = getStatWeight(task, memberInfo) - 3.5 * task.difficulty;
    if (task.baseWanted === 0 || statWeight <= 0) return 0;
    const territoryMult = Math.max(0.005, Math.pow(myGangInfo.territory * 100, task.territory.wanted) / 100);
    if (isNaN(territoryMult) || territoryMult <= 0) return 0;
    return (task.baseWanted < 0) ? 0.4 * task.baseWanted * statWeight * territoryMult :
        Math.min(100, (7 * task.baseWanted) / Math.pow(3 * statWeight * territoryMult, 0.8));
}

/** @param {GangGenInfo} myGangInfo
 * @param {string} currentTask
 * @param {GangMemberInfo} memberInfo **/
function calculateMoneyGains(myGangInfo: GangGenInfo, currentTask: string, memberInfo: GangMemberInfo): number {
    const task = allTaskStats[currentTask];
    if (!task) throw new TypeError(`Unknown gang task: ${currentTask}`);
    const statWeight = getStatWeight(task, memberInfo) - 3.2 * task.difficulty;
    if (task.baseMoney === 0 || statWeight <= 0) return 0;
    const territoryMult = Math.max(0.005, Math.pow(myGangInfo.territory * 100, task.territory.money) / 100);
    if (isNaN(territoryMult) || territoryMult <= 0) return 0;
    const respectMult = getWantedPenalty(myGangInfo);
    const territoryPenalty = getTerritoryPenalty(myGangInfo);
    return Math.pow(5 * task.baseMoney * statWeight * territoryMult * respectMult, territoryPenalty);
}

/** Helps us not get caught in cycles by reducing gang member crime tiers in a random order */
function shuffleArray<T>(array: T[]): T[] {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const left = array[i], right = array[j];
        if (left === undefined || right === undefined) continue;
        array[i] = right;
        array[j] = left;
    }
    return array;
}

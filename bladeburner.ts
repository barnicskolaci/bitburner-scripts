import { log, disableLogs, getConfiguration, instanceCount, getNsDataThroughFile, getFilePath, getActiveSourceFiles, formatNumberShort, formatDuration } from './helpers.js'
import type { AutocompleteData, NS } from '@ns';

interface BladeburnerPlayer {
    factions: string[];
    skills: Pick<ReturnType<NS['getPlayer']>['skills'], 'strength' | 'defense' | 'dexterity' | 'agility'>;
}
type BladeburnerReset = Pick<ReturnType<NS['getResetInfo']>, 'currentNode' | 'lastNodeReset'>;
type ActionChance = [number, number];
// Parsed from a temp-script result; only compared as strings and passed back through a dynamic script, so keep it untied to the 3.0.2 action-name unions.
type CurrentBladeburnerAction = { type: string; name: string };
interface BladeburnerOptions {
    'success-threshold': number;
    'chaos-recovery-threshold': number;
    'max-chaos': number;
    'toast-upgrades': boolean;
    'toast-operations': boolean;
    'toast-relocations': boolean;
    'low-stamina-pct': number;
    'high-stamina-pct': number;
    'training-limit': number;
    'update-interval': number;
    'ignore-busy-status': boolean;
    'allow-raiding-highest-pop-city': boolean;
    'reserved-action-count': number;
    'disable-spending-hashes': boolean;
}

const cityNames = ["Sector-12", "Aevum", "Volhaven", "Chongqing", "New Tokyo", "Ishima"];
const antiChaosOperation = "Stealth Retirement Operation"; // Note: Faster and more effective than Diplomacy at reducing city chaos
const simulacrumAugName = "The Blade's Simulacrum"; // This augmentation lets you do bladeburner actions while busy
const bladeburnerJoinStatRequirement = 100;
const bladeburnerJoinWaitLogInterval = 60 * 1000;

// In general, we will buy the skill upgrade with the next highest cost, but to tweak the priority of various skills,
// we use the following configuration to change their relative cost. Higher number means lower priority
// Note: Ideally we could emphasize Tracer "early-game" and Digital Observer "late-game", but this is too much of a pain to solve for
const costAdjustments: Record<string, number> = {
    "Overclock": 0.8, // Speed up contracts/operations. More important now that sleeves remove the operation count bottleneck
    "Reaper": 1.2, // Combat boost. Early effect is paltry (because stats are so low), will get plenty of points late game
    "Evasive Systems": 1.2, // Dex/Agi boost. Mildly deprioritized for same reasoning as above.
    "Cloak": 1.5, // Cheap, and stealth ends up with plenty of boost, so we don't need to invest in Cloak as much.
    "Hyperdrive": 2, // Improves stats gained, but not Rank gained. Less useful if training outside of BB
    "Tracer": 2, // Only boosts Contract success chance, which are relatively easy to begin with.
    "Cyber's Edge": 5, // Boosts stamina, but contract counts are much more limiting than stamina, so isn't really needed
    "Hands of Midas": 10 // Improves money gain. It is assumed that Bladeburner will *not* be a main source of income
};
const readNumber = (dict: Record<string, number>, key: string): number => dict[key] ?? 0;
const readChance = (dict: Record<string, ActionChance>, key: string): ActionChance => dict[key] ?? [0, 0];

// Some bladeburner info gathered at startup and cached
let skillNames: string[] = [];
let generalActionNames: string[] = [];
let contractNames: string[] = [];
let operationNames: string[] = [];
let remainingBlackOpsNames: string[] = [];
let blackOpsRanks: Record<string, number> = {};
let inFaction = false, haveSimulacrum = false, lastBlackOpComplete = false, lowStaminaTriggered = false;
let timesTrained = 0, currentTaskEndTime = 0, maxRankNeeded = 0, lastAssignedTask: string | null = null;
let ownedSourceFiles: Record<number, number> = {};
let player: BladeburnerPlayer;
let resetInfo: BladeburnerReset;
let options: BladeburnerOptions;

const argsSchema = [
    ['success-threshold', 0.99], // Attempt the best action whose minimum chance of success exceeds this threshold
    ['chaos-recovery-threshold', 50], // Prefer to do "Stealth Retirement" operations to reduce chaos when it reaches this number
    ['max-chaos', 100], // If chaos exceeds this amount in every city, we will reluctantly resort to diplomacy to reduce it.
    ['toast-upgrades', false], // Set to true to toast each time a skill is upgraded
    ['toast-operations', false], // Set to true to toast each time we switch operations
    ['toast-relocations', false], // Set to true to toast each time we change cities
    ['low-stamina-pct', 0.5], // Switch to no-stamina actions when we drop below this stamina percent
    ['high-stamina-pct', 0.6], // Switch back to stamina-consuming actions when we rise above this stamina percent
    ['training-limit', 50], // Don't bother training more than this many times, since Training is slow and earns no rank
    ['update-interval', 2000], // How often to refresh bladeburner status
    ['ignore-busy-status', false], // If set to true, we will attempt to do bladeburner tasks even if we are currently busy and don't have The Blade's Simulacrum
    ['allow-raiding-highest-pop-city', false], // Set to true, we will allow Raid to be used even in our highest-population city (disabled by default)
    ['reserved-action-count', 200], // Some operation types are "reserved" for chaos reduction / population estimate increase. Start by reserving this many, reduced automatically as we approach maxRankNeeded
    ['disable-spending-hashes', false], // Set to true to not spawn spend-hacknet-hashes.js to spend hashes on bladeburner
] as const;

function parseNumber(value: unknown): number {
    if (typeof value !== 'number') throw new TypeError('Expected a numeric Bladeburner API result');
    return value;
}

function parseBoolean(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new TypeError('Expected a boolean Bladeburner API result');
    return value;
}

function parseString(value: unknown): string {
    if (typeof value !== 'string') throw new TypeError('Expected a string Bladeburner API result');
    return value;
}

function parseStringArray(value: unknown): string[] {
    if (!Array.isArray(value) || !value.every((entry: unknown) => typeof entry === 'string'))
        throw new TypeError('Expected a string array from the Bladeburner API');
    return value;
}

function parseNumberPair(value: unknown): ActionChance {
    if (!Array.isArray(value) || value.length !== 2 || typeof value[0] !== 'number' || typeof value[1] !== 'number')
        throw new TypeError('Expected two numeric values from the Bladeburner API');
    return [value[0], value[1]];
}

function parseStamina(value: unknown): [number, number] {
    return parseNumberPair(value);
}

function parseCurrentAction(value: unknown): CurrentBladeburnerAction | null {
    if (value === null) return null;
    if (!isRecord(value) || typeof value['type'] !== 'string' || typeof value['name'] !== 'string')
        throw new TypeError('Expected a current Bladeburner action or null');
    return { type: value['type'], name: value['name'] };
}

function parseBladeburnerPlayer(value: unknown): BladeburnerPlayer {
    if (!isRecord(value)) throw new TypeError('Expected player information from the game API');
    const skills = value['skills'];
    if (!isRecord(skills)) throw new TypeError('Expected player skills from the game API');
    return {
        factions: parseStringArray(value['factions']),
        skills: {
            strength: parseNumber(skills['strength']),
            defense: parseNumber(skills['defense']),
            dexterity: parseNumber(skills['dexterity']),
            agility: parseNumber(skills['agility']),
        },
    };
}

function parseBladeburnerReset(value: unknown): BladeburnerReset {
    if (!isRecord(value) || typeof value['currentNode'] !== 'number' || typeof value['lastNodeReset'] !== 'number')
        throw new TypeError('Expected reset information from the game API');
    return { currentNode: value['currentNode'], lastNodeReset: value['lastNodeReset'] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRecord<T>(value: unknown, parseValue: (entry: unknown) => T): Record<string, T> {
    if (!isRecord(value)) throw new TypeError('Expected an object from a Bladeburner data query');
    const result: Record<string, T> = {};
    for (const [key, entry] of Object.entries(value)) result[key] = parseValue(entry);
    return result;
}

function parseNullableNumber(value: unknown): number | null {
    return value === null ? null : parseNumber(value);
}
function errorMessage(err: unknown): string {
    if (typeof err === 'string') return err;
    if (err instanceof Error) return err.message;
    if (isRecord(err) && typeof err['message'] === 'string') return err['message'];
    return JSON.stringify(err);
}
export function autocomplete(data: AutocompleteData, _args: string[]): string[] {
    Reflect.apply(data.flags, data, [argsSchema]);
    return [];
}

/** @param {NS} ns */
export async function main(ns: NS): Promise<void> {
    const runOptions: BladeburnerOptions | null = getConfiguration(ns, argsSchema);
    if (!runOptions || await instanceCount(ns) > 1) return; // Prevent multiple instances of this script from being started, even with different args.
    options = runOptions; // We don't set the global "options" until we're sure this is the only running instance
    disableLogs(ns, ['sleep'])
    player = await getNsDataThroughFile(ns, 'ns.getPlayer()', null, [], false, 5, 50, false, parseBladeburnerPlayer);
    resetInfo = await getNsDataThroughFile(ns, 'ns.getResetInfo()', null, [], false, 5, 50, false, parseBladeburnerReset);
    // Ensure we have access to bladeburner
    ownedSourceFiles = await getActiveSourceFiles(ns);
    //if (!(6 in ownedSourceFiles) && resetInfo.currentNode != 7) // NOTE: Despite the SF6 description, it seems you don't need SF6
    //    return log(ns, "ERROR: You have not yet unlocked bladeburner outside of BNs 6 & 7 (need SF6)", true, 'error');
    if (!(7 in ownedSourceFiles))
        { log(ns, "ERROR: You have not yet unlocked the bladeburner API (need SF7 or to be in BN7)", true, 'error'); return; }
    if (resetInfo.currentNode == 8)
        { log(ns, "ERROR: Bladeburner is completely disabled in Bitnode 8 :`(\nHappy stonking", true, 'error'); return; }
    // Ensure we've joined bladeburners before proceeding further
    if (!(await beingInBladeburner(ns))) return;
    // Gather one-time info such as contract and operation names
    await gatherBladeburnerInfo(ns);
    // Start the main loop which monitors stats and changes activities as needed
    while (true) {
        try { await mainLoop(ns); }
        catch (err) {
            log(ns, `WARNING: bladeburner.js Caught (and suppressed) an unexpected error in the main loop:\n` +
                errorMessage(err), false, 'warning');
        }
        const nextTaskComplete = currentTaskEndTime - Date.now();
        await ns.sleep(Math.min(options['update-interval'], nextTaskComplete > 0 ? nextTaskComplete : Number.MAX_VALUE));
    }
}

// Calculate how long we've been in the current bitnode
function getTimeInBitnode(): number { return Date.now() - resetInfo.lastNodeReset; }

// Ram dodging helper to execute a parameterless bladeburner function
const getBBInfo = async <T>(ns: NS, parseValue: (value: unknown) => T, strFunction: string, ...args: (string | number)[]): Promise<T> => {
    const result: unknown = await getNsDataThroughFile(ns, `ns.bladeburner.${strFunction}`, null, args);
    return parseValue(result);
};
// Ram-dodging helper to get information for each item in a list (bit hacky). Temp script will be created such that
// the first argument recieved is an array of values to map, and any additional arguments are appended afterwards.
// The strFunction should contain a '%' sign indicating where the elements from the list should be mapped to a single call.
const getBBDict = async <T>(ns: NS, strFunction: string, elements: string[], parseValue: (value: unknown) => T,
    ...args: (string | number)[]): Promise<Record<string, T>> => {
    const result: unknown = await getNsDataThroughFile(ns,
        `Object.fromEntries(JSON.parse(ns.args[0]).map(e => [e, ns.bladeburner.${strFunction.replace('%', 'e')}]))`,
        `/Temp/bladeburner-${strFunction.split('(')[0]}-all.txt`, [JSON.stringify(elements), ...args]);
    return parseRecord(result, parseValue);
};
// Helper for dual-parameter bladeburner functions e.g. getActionCountRemaining(actionType, action)
const getBBDictByActionType = async <T>(ns: NS, strFunction: string, actionType: string, elements: string[],
    parseValue: (value: unknown) => T): Promise<Record<string, T>> =>
    await getBBDict(ns, `${strFunction}(ns.args[1], %)`, elements, parseValue, actionType);

/** @param {NS} ns
 * Gather all one-time bladeburner info using ram-dodging scripts. */
async function gatherBladeburnerInfo(ns: NS): Promise<void> {
    skillNames = await getBBInfo(ns, parseStringArray, 'getSkillNames()');
    generalActionNames = await getBBInfo(ns, parseStringArray, 'getGeneralActionNames()');
    contractNames = (await getBBInfo(ns, parseStringArray, 'getContractNames()')).reverse(); // Reversed to put in order of highest rep to lowest
    operationNames = (await getBBInfo(ns, parseStringArray, 'getOperationNames()')).reverse(); // Reversed to put in order of highest rep to lowest
    // Blackops data is a bit special, each can be completed one time, they should be done in order
    const blackOpsNames = await getBBInfo(ns, parseStringArray, 'getBlackOpNames()');
    blackOpsRanks = await getBBDict(ns, 'getBlackOpRank(%)', blackOpsNames, parseNumber);
    const blackOpsToBeDone = await getBBDictByActionType(ns, 'getActionCountRemaining', "Black Operations", blackOpsNames, parseNumber);
    remainingBlackOpsNames = blackOpsNames.filter(n => blackOpsToBeDone[n] === 1)
        .sort((b1, b2) => (blackOpsRanks[b1] ?? 0) - (blackOpsRanks[b2] ?? 0));
    const blackOpsEta = await getBlackOpsEtaSummary(ns);
    log(ns, `There are ${remainingBlackOpsNames.length} remaining BlackOps operations to complete in order${blackOpsEta}:\n` +
        remainingBlackOpsNames.map(n => `${n} (${blackOpsRanks[n]})`).join(", "));
    maxRankNeeded = blackOpsRanks[remainingBlackOpsNames[remainingBlackOpsNames.length - 1] ?? ''] ?? 0;
    // Check if we have the aug that lets us do bladeburner while otherwise busy
    haveSimulacrum = !(4 in ownedSourceFiles) ? true : // If player doesn't have SF4, we cannot check, so hope for the best.
        await getNsDataThroughFile(ns, `ns.singularity.getOwnedAugmentations().includes("${simulacrumAugName}")`, '/Temp/bladeburner-hasSimulacrum.txt', [], false, 5, 50, false, parseBoolean);
    // Initialize some flags that may change over time
    lastAssignedTask = null;
    lastBlackOpComplete = false; // Flag will track whether we've notified the user that the last black-op is ready
    lowStaminaTriggered = false; // Flag will track whether we've previously switched to stamina recovery to reduce noise
    timesTrained = 0; // Count of how many times we've trained (capped at --training-limit)
    currentTaskEndTime = 0; // When set to a date, we will not assign new tasks until that date.
    inFaction = player.factions.includes("Bladeburners"); // Whether we've joined the Bladeburner faction yet
}

async function getBlackOpsEtaSummary(ns: NS): Promise<string> {
    if (remainingBlackOpsNames.length == 0) return '';
    const rank = await getBBInfo(ns, parseNumber, 'getRank()');
    const nextBlackOp = remainingBlackOpsNames[0];
    const finalBlackOp = remainingBlackOpsNames[remainingBlackOpsNames.length - 1];
    const rankRate = await estimateBladeburnerRankPerMs(ns);
    if (nextBlackOp === undefined || finalBlackOp === undefined) return '';
    if (!Number.isFinite(rankRate) || rankRate <= 0)
        return `. Current rank ${formatNumberShort(rank)}; ETA unavailable until a rank-gaining action is viable`;

    const nextRankGap = Math.max(0, (blackOpsRanks[nextBlackOp] ?? 0) - rank);
    const finalRankGap = Math.max(0, (blackOpsRanks[finalBlackOp] ?? 0) - rank);
    const blackOpDurations = await getBBDictByActionType(ns, 'getActionTime', "Black Operations", remainingBlackOpsNames, parseNumber);
    const remainingBlackOpsTime = Object.values(blackOpDurations).reduce((sum, value) => sum + (Number(value) || 0), 0);
    return `. Current rank ${formatNumberShort(rank)}; next ETA ${formatDuration(nextRankGap / rankRate)}; final ETA ~${formatDuration(finalRankGap / rankRate + remainingBlackOpsTime)}`;
}

async function estimateBladeburnerRankPerMs(ns: NS): Promise<number> {
    const candidateActions = contractNames.concat(operationNames, ["Field Analysis"]);
    const actionTypes: Record<string, string> = Object.fromEntries(candidateActions.map(action => [action,
        contractNames.includes(action) ? "Contracts" :
            operationNames.includes(action) ? "Operations" : "General"]));
    const limitedActions = contractNames.concat(operationNames);
    const countsByType: Record<string, Record<string, number>> = {
        Contracts: await getBBDictByActionType(ns, 'getActionCountRemaining', "Contracts", contractNames, parseNumber),
        Operations: await getBBDictByActionType(ns, 'getActionCountRemaining', "Operations", operationNames, parseNumber),
    };
    let bestRankPerMs = 0;
    for (const action of candidateActions) {
        const actionType = actionTypes[action];
        if (actionType === undefined) continue;
        if (limitedActions.includes(action) && (countsByType[actionType]?.[action] ?? 0) <= 0)
            continue;
        const rankGain = await getBBInfo(ns, parseNumber, `getActionRepGain(ns.args[0], ns.args[1])`, actionType, action);
        const duration = await getBBInfo(ns, parseNumber, `getActionTime(ns.args[0], ns.args[1])`, actionType, action);
        const chance = actionType == "General" ? [1, 1] :
            await getBBInfo(ns, parseNumberPair, `getActionEstimatedSuccessChance(ns.args[0], ns.args[1])`, actionType, action);
        const rankPerMs = (Number(rankGain) || 0) * Math.max(0, Number(chance?.[0]) || 0) / Math.max(1, Number(duration) || 0);
        bestRankPerMs = Math.max(bestRankPerMs, rankPerMs);
    }
    return bestRankPerMs;
}

// Helpers to determine the the dict keys with the lowest/highest value (returns an array [key, minValue] for destructuring)
const getMinKeyValue = (dict: Record<string, number>, filteredKeys: string[] | null = null): [string, number] => {
    const keys = filteredKeys || Object.keys(dict);
    const firstKey = keys[0];
    if (firstKey === undefined) return ['', Number.MAX_VALUE];
    return keys.slice(1).reduce<[string, number]>(([key, min], candidate) => {
        const value = dict[candidate];
        return value !== undefined && value < min ? [candidate, value] : [key, min];
    }, [firstKey, dict[firstKey] ?? Number.MAX_VALUE]);
};
const getMaxKeyValue = (dict: Record<string, number>, filteredKeys: string[] | null = null): [string, number] => {
    const keys = filteredKeys || Object.keys(dict);
    const firstKey = keys[0];
    if (firstKey === undefined) return ['', -Number.MAX_VALUE];
    return keys.slice(1).reduce<[string, number]>(([key, max], candidate) => {
        const value = dict[candidate];
        return value !== undefined && value > max ? [candidate, value] : [key, max];
    }, [firstKey, dict[firstKey] ?? -Number.MAX_VALUE]);
};

/** @param {NS} ns
 * The main loop that decides what we should be doing in bladeburner. */
async function mainLoop(ns: NS): Promise<void> {
    // Get player's updated rank
    const rank = await getBBInfo(ns, parseNumber, 'getRank()');
    // Ensure we're in the bladeburner faction ASAP
    if (!inFaction) await tryJoinFaction(ns, rank);
    // Spend any un-spent skill points
    await spendSkillPoints(ns);
    // See if we are able to do bladeburner work
    if (!(await canDoBladeburnerWork(ns))) return;

    // NEXT STEP: Gather data needed to determine what and where to work
    // If any blackops have been completed, remove them from the list of remaining blackops
    const blackOpsToBeDone = await getBBDictByActionType(ns, 'getActionCountRemaining', "Black Operations", remainingBlackOpsNames, parseNumber);
    remainingBlackOpsNames = remainingBlackOpsNames.filter(n => blackOpsToBeDone[n] === 1);
    const nextBlackOp: string | null = remainingBlackOpsNames[0] ?? null;
    // If we have completed the last bladeburner operation notify the user that they can leave the BN
    if (nextBlackOp == null && !lastBlackOpComplete) {
        const msg = `Bladeburner has completed the last BlackOp! (At ${formatDuration(getTimeInBitnode())}). ` +
            `You can destroy the Bitnode on the Bladeburner > BlackOps tab.`;
        log(ns, `SUCCESS: ${msg}`, true, 'success');
        ns.alert(msg);
        lastBlackOpComplete = true;
    }

    // Gather the count of available contracts / operations
    const contractCounts = await getBBDictByActionType(ns, 'getActionCountRemaining', "Contracts", contractNames, parseNumber);
    const operationCounts = await getBBDictByActionType(ns, 'getActionCountRemaining', "Operations", operationNames, parseNumber);
    // Define a helper that gets the count for an action based only on the name (type is auto-determined)
    const getCount = (actionName: string): number => contractNames.includes(actionName) ? (contractCounts[actionName] ?? 0) :
        operationNames.includes(actionName) ? (operationCounts[actionName] ?? 0) :
            generalActionNames.includes(actionName) ? Number.POSITIVE_INFINITY :
                remainingBlackOpsNames.includes(actionName) ? 1 : 0;
    // Create some quick-reference collections of action names that are limited in count and/or reserved for special purpose
    const limitedActions = operationNames.concat(contractNames);
    if (nextBlackOp) limitedActions.unshift(nextBlackOp);
    const populationActions = ["Undercover Operation", "Investigation", "Tracking"];
    const reservedActions = ["Raid", "Stealth Retirement Operation"].concat(populationActions
        // Only reserve these actions if their count is below the configured reserve amount, scaled down as we approach our final rank (stop reserving at 99% of max rank)
        .filter(a => getCount(a) <= (options['reserved-action-count'] * (1 - rank / (0.99 * maxRankNeeded)))));
    if (nextBlackOp && rank < readNumber(blackOpsRanks, nextBlackOp)) reservedActions.push(nextBlackOp); // Remove blackop from "available actions" if we have insufficient rank.
    const unreservedActions = limitedActions.filter(o => !reservedActions.includes(o));
    //log(ns, 'Unreserved Action Counts: ' + unreservedActions.map(a => `${a}: ${getCount(a)}`).join(", ")); // Debug log to see what unreserved actions remain
    //log(ns, 'Reserved Action Counts: ' + reservedActions.map(a => `${a}: ${getCount(a)}`).join(", ")); // Debug log to see what unreserved actions remain

    // NEXT STEP: Determine which city to work in
    // Get the population, communities, and chaos in each city
    const populationByCity = await getBBDict(ns, 'getCityEstimatedPopulation(%)', cityNames, parseNumber);
    const communitiesByCity = await getBBDict(ns, 'getCityCommunities(%)', cityNames, parseNumber);
    const chaosByCity = await getBBDict(ns, 'getCityChaos(%)', cityNames, parseNumber);
    let goToCity: string | undefined, population = 0, travelReason = '', goingRaiding = false;

    // SPECIAL CASE: GO TO LOWEST-POPULATION CITY
    // If the only operations left to us are "Raid" (reduces population by a %, which, counter-intuitively, is bad for us),
    // thrash the city with the lowest population (but still having some communities to enable Raid).
    if (getCount("Raid") > 0 && unreservedActions.every(c => getCount(c) == 0)) {
        const raidableCities = cityNames.filter(c => readNumber(communitiesByCity, c) > 0); // Cities with at least one community
        // Only allow Raid if we would not be raiding our highest-population city (need to maintain at least one)
        const [highestPopCity, _] = getMaxKeyValue(populationByCity, cityNames);
        goingRaiding = raidableCities.length > 0 && (raidableCities[0] != highestPopCity || options['allow-raiding-highest-pop-city']);
        if (goingRaiding) { // Select the raid-able city with the smallest population
            [goToCity, population] = getMinKeyValue(populationByCity, raidableCities);
            travelReason = `Lowest population (${formatNumberShort(population)}) city with communities (${readNumber(communitiesByCity, goToCity)}) to use up ${getCount("Raid")} Raid operations`;
        }// else log(ns, `INFO: Cannot use up raid operations because there are ${raidableCities.length} cities with communities. ` +
        //    `(--allow-raiding-highest-pop-city is set to ${options['allow-raiding-highest-pop-city']})`);
    }
    // SPECIAL CASE: GO TO HIGHEST-CHAOS CITY
    if (!goToCity && unreservedActions.every(c => getCount(c) == 0)) {
        let [maxChaosCity, maxChaos] = getMaxKeyValue(chaosByCity, cityNames);
        // If all we have left is "Stealth Retirement Operation", switch to the city with the most chaos (if it's a decent amount), and use them up.
        if (getCount("Stealth Retirement Operation") && maxChaos > options['chaos-recovery-threshold']) {
            goToCity = maxChaosCity;
            travelReason = `Highest-chaos (${maxChaos.toFixed(1)}) city to use up Stealth Retirement Operations`;
        } else if (maxChaos > options['max-chaos']) {
            goToCity = maxChaosCity;
            travelReason = `Nothing better to do, and city chaos ${maxChaos.toFixed(1)} is above --max-chaos threshold ${options['max-chaos']} - should use Diplomacy`;
        }
    } // Also, if we have nothing to do (even no Stealth Retirement), but chaos is above 'max-chaos' in some city, switch to it to do Diplomacy

    // GENERAL CASE: GO TO HIGHEST-POPULATION CITY
    if (!goToCity) { // Otherwise, cities with higher populations give better operation chances
        // Try to narrow down the cities we wish to work in to the ones with no chaos penalties
        let acceptableCities = cityNames.filter(city => readNumber(chaosByCity, city) <= options['chaos-recovery-threshold']);
        // Pick the city (within chaos thresholds) with the highest population to maximize success chance.
        // If no city is within thresholds, the largest population city will be picked regardless of chaos
        [goToCity, population] = getMaxKeyValue(populationByCity, acceptableCities.length > 0 ? acceptableCities : cityNames);
        travelReason = `Highest population (${formatNumberShort(population)}) city, with chaos ${readNumber(chaosByCity, goToCity).toFixed(1)}` +
            (acceptableCities.length == 0 ? ` (all cities above chaos threshold of ${options['chaos-recovery-threshold']})` : '');
    }
    if (goToCity === undefined) return;

    let currentCity = await getBBInfo(ns, parseString, 'getCity()');
    // Change cities if we aren't blocked on our last task, and found a better city to work in
    if (currentCity != goToCity && Date.now() > currentTaskEndTime && (await switchToCity(ns, goToCity, travelReason)))
        currentCity = goToCity;

    // Gather the success chance of contracts (based on our current city)
    const contractChances = await getBBDictByActionType(ns, 'getActionEstimatedSuccessChance', "Contracts", contractNames, parseNumberPair);
    const operationChances = await getBBDictByActionType(ns, 'getActionEstimatedSuccessChance', "Operations", operationNames, parseNumberPair);
    const blackOpsChance: ActionChance = nextBlackOp === null || rank < readNumber(blackOpsRanks, nextBlackOp) ? [0, 0] : // Insufficient rank for blackops means chance is zero
        readChance(await getBBDictByActionType(ns, 'getActionEstimatedSuccessChance', "Black Operations", [nextBlackOp], parseNumberPair), nextBlackOp);
    // Define some helpers for determining min/max chance for each action
    const getChance = (actionName: string): ActionChance => contractNames.includes(actionName) ? readChance(contractChances, actionName) :
        operationNames.includes(actionName) ? readChance(operationChances, actionName) :
            generalActionNames.includes(actionName) ? [1, 1] : nextBlackOp == actionName ? blackOpsChance : [0, 0];
    const minChance = (actionName: string): number => getChance(actionName)[0];
    const maxChance = (actionName: string): number => getChance(actionName)[1];

    // NEXT STEP: Pick the action we should be working on.
    let bestActionName: string | undefined, reason = '';
    const actionSummaryString = (action: string) => `Success Chance: ${(100 * minChance(action)).toFixed(1)}%` +
        (maxChance(action) - minChance(action) < 0.001 ? '' : ` to ${(100 * maxChance(action)).toFixed(1)}%`) + `, Remaining: ${getCount(action)}`

    // Trigger stamina recovery if we drop below our --low-stamina-pct configuration, and remain trigered until we've recovered to --high-stamina-pct
    const stamina = await getBBInfo(ns, parseStamina, `getStamina()`); // Returns [current, max];
    const staminaPct = stamina[0] / stamina[1];
    lowStaminaTriggered = staminaPct < options['low-stamina-pct'] || lowStaminaTriggered && staminaPct < options['high-stamina-pct'];
    // If we are suffering a stamina penalty, perform an action that consumes no stamina
    if (lowStaminaTriggered) {
        bestActionName = readNumber(chaosByCity, currentCity) > options['max-chaos'] ? "Diplomacy" : "Field Analysis";
        reason = `Stamina is low: ${(100 * staminaPct).toFixed(1)}% < ${(100 * options['low-stamina-pct']).toFixed(1)}%`
    } // If current city chaos is greater than our threshold, keep it low with "Stealth Retirement" if odds are good
    else if (readNumber(chaosByCity, currentCity) > options['chaos-recovery-threshold'] && getCount(antiChaosOperation) > 0 && minChance(antiChaosOperation) > 0.99) {
        bestActionName = antiChaosOperation;
        reason = `Chaos is high: ${readNumber(chaosByCity, currentCity).toFixed(2)} > ${options['chaos-recovery-threshold']} (--chaos-recovery-threshold) ${actionSummaryString(bestActionName)}`;
    } // If current city chaos is very high, we should be very wary of the snowballing effects, and try to reduce it.
    else if (readNumber(chaosByCity, currentCity) > options['max-chaos']) {
        bestActionName = getCount(antiChaosOperation) > 0 && minChance(antiChaosOperation) > 0.8 ? antiChaosOperation : "Diplomacy";
        reason = `Out of ${antiChaosOperation}s, and chaos ${readNumber(chaosByCity, currentCity).toFixed(2)} is higher than --max-chaos ${options['max-chaos']}`;
    } // If we've previously detemined we will be raiding the lowest-population city
    else if (goingRaiding && maxChance("Raid") > options['success-threshold']) { // Special-case: Ignore min-chance. Population estimate turns bad as we decimate it, but doesn't seem to affect success.
        bestActionName = "Raid";
        reason = `Only remaining Operations. ${actionSummaryString(bestActionName)}`;
    } else { // Otherwise, pick the "highest-tier" action we can confidently perform, which should lead to the fastest rep-gain.
        // Note: Candidate actions will be maintained in order of highest-rep to lowest-rep earning, so we can pick the first after filtering.
        let candidateActions = limitedActions;
        // We should deal with population uncertainty if its causing some mission to be on the verge of our success threshold
        let populationUncertain = candidateActions.some(a => maxChance(a) > options['success-threshold'] && minChance(a) < options['success-threshold']);
        // If current population uncertainty is such that some actions have a maxChance of ~100%, but not a minChance of ~100%,
        //   focus on actions that improve the population estimate, otherwise, reserve these actions for later
        // TODO: "Field Analysis" is the only population action that scales with player stats, so we should calculate and sort by
        //       "effectiveness per second" of each and see which is the most worthwhile way of improving the population estimate.
        candidateActions = populationUncertain ? populationActions : unreservedActions;
        // Filter out candidates with no contract counts remaining
        candidateActions = candidateActions.filter(a => getCount(a) > 0);
        //log(ns, `The following actions are available: ${candidateActions}`); // Debug log to see what candidate actions are

        // Pick the first candidate action with a minimum chance of success that exceeds our --success-threshold
        if (!populationUncertain)
            bestActionName = candidateActions.filter(a => minChance(a) > options['success-threshold'] && getCount(a) >= 1)[0];
        else // Special case for when population uncertainty is high - proceed so long as max chance is high enough
            bestActionName = candidateActions.filter(a => maxChance(a) > options['success-threshold'] && getCount(a) >= 1)[0];

        if (!bestActionName) // If there were none, allow us to fall-back to an action with a minimum chance >50%, and maximum chance > threshold
            bestActionName = candidateActions.filter(a => minChance(a) > 0.5 && maxChance(a) > options['success-threshold'] && getCount(a) >= 1)[0];
        if (bestActionName) // If we found something to do, log details about its success chance range
            reason = actionSummaryString(bestActionName);

        // If there were no operations/contracts, resort to a "General" action which always have 100% chance, but take longer and gives less reward
        if (!bestActionName) {
            if (populationUncertain) { // Lower population uncertainty
                bestActionName = "Field Analysis";
                reason = `High population uncertainty in ${currentCity}`;
            } // If all (non-reserved) operation counts are 0, and chaos isn't too high, Incite Violence to get more work (logic above should subsequently reduce chaos)
            else if (unreservedActions.every(a => getCount(a) == 0) && cityNames.every(c => readNumber(chaosByCity, c) < options['max-chaos'])) {
                bestActionName = "Incite Violence";
                let [maxChaosCity, maxChaos] = getMaxKeyValue(chaosByCity, cityNames);
                reason = `No work available, and max city chaos is ${maxChaos.toFixed(1)} in ${maxChaosCity}, ` +
                    `which is less than --max-chaos threshold ${options['max-chaos']}`;
            } // Otherwise, consider training
            else if (unreservedActions.some(a => maxChance(a) < options['success-threshold']) && // Only if we aren't at 100% chance for everything
                staminaPct > options['high-stamina-pct'] && timesTrained < options['training-limit']) { // Only if we have plenty of stamina and have barely trained
                timesTrained += options['update-interval'] / 30000; // Take into account the training time (30 seconds) vs how often this code is called
                bestActionName = "Training";
                reason = `Nothing better to do, times trained (${timesTrained.toFixed(0)}) < --training-limit (${options['training-limit']}), and ` +
                    `actions are below success threshold: ` + unreservedActions.filter(a => maxChance(a) < options['success-threshold'])
                        .map(a => `${a} (${(100 * maxChance(a)).toFixed(1)}%)`).join(", ");
            } else { // Otherwise, Field Analysis
                bestActionName = "Field Analysis"; // Gives a little rank, and improves population estimate. Best we can do when there's nothing else.
                reason = `Nothing better to do`;
            }
        }
        // NOTE: We never "Recruit". Community consensus is that team mates die too readily, and have minimal impact on success.
        // NOTE: We don't use the "Hyperbolic Regeneration Chamber". We are cautious enough that we should never need healing.
    }

    // Detect our current action (API returns an object like { "type":"Operations", "name":"Investigation" })
    const currentAction = await getBBInfo(ns, parseCurrentAction, `getCurrentAction()`);
    // Special case: If the user has manually kicked off the last BlackOps, don't interrupt it, let it be our last task
    const legacyBlackOpLookup: unknown = Reflect.get(remainingBlackOpsNames, Number(remainingBlackOpsNames) - 1);
    if (currentAction && currentAction.name == legacyBlackOpLookup) lastAssignedTask = currentAction.name;
    // Warn the user if it looks like a task was interrupted by something else (user activity or bladeburner automation). Ignore if our last assigned task has run out of actions.
    if (lastAssignedTask && lastAssignedTask != currentAction?.name && getCount(lastAssignedTask) > 0) {
        log(ns, `WARNING: The last task this script assigned was "${lastAssignedTask}", but you're now doing "${currentAction?.name || '(nothing)'}". ` +
            `Have you been using Bladeburner Automation? If so, try typing "automate dis" in the Bladeburner Console.`, false, 'warning');
    } else if (currentAction?.name) {
        const currentDuration = await getBBInfo(ns, parseNumber, `getActionTime(ns.args[0], ns.args[1])`, currentAction.type, currentAction.name);
        if (!lastAssignedTask) { // Leave a log acknowledging if we just started up and there was an activity already underway.
            log(ns, `INFO: At startup, Bladeburner was already doing "${currentAction?.name}", ` +
                (bestActionName != currentAction.name ? `but we would prefer to do "${bestActionName}", so we will be switching.` :
                    `which is what we were planning to do, so we will leave the current task alone.`));
            lastAssignedTask = bestActionName;
        }
        // Normally, we don't switch tasks if our previously assigned task hasn't had time to complete once.
        // EXCEPTION: Early after a reset, this time is LONG, and in a few seconds it may be faster to just stop and restart it.
        if (currentDuration < currentTaskEndTime - Date.now()) {
            log(ns, `INFO: ${bestActionName == currentAction.name ? 'Restarting' : 'Cancelling'} action "${currentAction.name}" because its new duration ` +
                `is less than the time remaining (${formatDuration(currentDuration)} < ${formatDuration(currentTaskEndTime - Date.now())})`);
        } else if (Date.now() < currentTaskEndTime || bestActionName == currentAction.name) return;
    } // Otherwise prior action was stopped or ended and no count remain, so we should start a new one regardless of expected currentTaskEndTime

    // Change actions if we're not currently doing the desired action
    const bestActionType = nextBlackOp == bestActionName ? "Black Operations" : contractNames.includes(bestActionName) ? "Contracts" :
        operationNames.includes(bestActionName) ? "Operations" : "General";
    const success = await getBBInfo(ns, parseBoolean, `startAction(ns.args[0], ns.args[1])`, bestActionType, bestActionName);
    const expectedDuration = await getBBInfo(ns, parseNumber, `getActionTime(ns.args[0], ns.args[1])`, bestActionType, bestActionName);
    log(ns, (success ? `INFO: Switched to Bladeburner ${bestActionType} "${bestActionName}" (${reason}). ETA: ${formatDuration(expectedDuration)}` :
        `ERROR: Failed to switch to Bladeburner ${bestActionType} "${bestActionName}" (Count: ${getCount(bestActionName)}, ` +
        `ETA: ${formatDuration(expectedDuration)}, Details: ${reason})`),
        !success, success ? (options['toast-operations'] ? 'info' : undefined) : 'error');
    // Ensure we perform this new action at least once before interrupting it
    lastAssignedTask = bestActionName;
    currentTaskEndTime = !success ? 0 : Date.now() + expectedDuration + 10; // Pad this a little to ensure we don't interrupt it.
}

/** @param {NS} ns
 * Helper to switch cities. */
async function switchToCity(ns: NS, city: string, reason: string): Promise<boolean> {
    const success = await getBBInfo(ns, parseBoolean, `switchCity(ns.args[0])`, city);
    log(ns, (success ? 'INFO: Switched' : 'ERROR: Failed to switch') + ` to Bladeburner city "${city}" (${reason})`,
        !success, success ? (options['toast-relocations'] ? 'info' : undefined) : 'error');
    return success;
}

/** @param {NS} ns
 * Decides how to spend skill points. */
async function spendSkillPoints(ns: NS): Promise<void> {
    while (true) { // Loop until we determine there's nothing left to spend skill points on
        const unspent = await getBBInfo(ns, parseNumber, 'getSkillPoints()');
        if (unspent == 0) return;
        const skillLevels = await getBBDict(ns, 'getSkillLevel(%)', skillNames, parseNumber);
        const skillCosts = await getBBDict(ns, 'getSkillUpgradeCost(%)', skillNames, parseNullableNumber);
        // Find the next lowest skill cost
        let skillToUpgrade: string | undefined, minPercievedCost = Number.MAX_SAFE_INTEGER;
        for (const skillName of skillNames) {
            // Workaround: Next v2.6.0 API is supposed to return 'Infinity' for skills that can't be upgraded but this comes back as null
            let percievedCost = (skillCosts[skillName] ?? Number.POSITIVE_INFINITY) * (costAdjustments[skillName] || 1);
            // Bitburner pre-2.6.0 workaround: Overclock is capped at lvl 90, but the cost makes it seem upgradable
            if (skillName === "Overclock" && skillLevels[skillName] == 90) percievedCost = Number.POSITIVE_INFINITY;
            if (percievedCost < minPercievedCost)
                [skillToUpgrade, minPercievedCost] = [skillName, percievedCost];
        }
        // If the percieved or actual cost of the next best upgrade is too high, save our remaining points for later
        if (skillToUpgrade === undefined || minPercievedCost > unspent || (skillCosts[skillToUpgrade] ?? null) === null || (skillCosts[skillToUpgrade] ?? Number.POSITIVE_INFINITY) > unspent) return;
        // Otherwise, purchase the upgrade
        if (await getBBInfo(ns, parseBoolean, `upgradeSkill(ns.args[0])`, skillToUpgrade))
            log(ns, `SUCCESS: Upgraded Bladeburner skill ${skillToUpgrade}`, false, options['toast-upgrades'] ? 'success' : undefined);
        else
            log(ns, `WARNING: Something went wrong while trying to upgrade Bladeburner skill ${skillToUpgrade}. ` +
                `Currently have ${unspent} SP, upgrade should cost ${skillCosts[skillToUpgrade]} SP.`, false, 'warning');
        await ns.sleep(10);
    }
}

/** @param {NS} ns
 * Helper to try and join the Bladeburner faction ASAP. */
async function tryJoinFaction(ns: NS, rank: number): Promise<void> {
    if (inFaction) return;
    if (rank >= 25 && await getBBInfo(ns, parseBoolean, 'joinBladeburnerFaction()')) {
        log(ns, 'SUCCESS: Joined the Bladeburner Faction!', false, 'success');
        inFaction = true;
    } else if (rank >= 25)
        log(ns, `WARNING: Failed to join the Bladeburner faction despite rank of ${rank.toFixed(1)}`, false, 'warning');
}

let lastCanWorkCheckIdle = true;

/** @param {NS} ns
 * Helper to see if we are able to do bladeburner work */
async function canDoBladeburnerWork(ns: NS): Promise<boolean> {
    if (options['ignore-busy-status'] || haveSimulacrum) return true;
    // Check if the player is busy doing something else
    const busy = await getNsDataThroughFile(ns, 'ns.singularity.isBusy()');
    if (!busy) return lastCanWorkCheckIdle = true;
    if (lastCanWorkCheckIdle)
        log(ns, `WARNING: Cannot perform Bladeburner actions because the player is busy ` +
            `and hasn't installed the augmentation "${simulacrumAugName}"...`, false, 'warning');
    return lastCanWorkCheckIdle = false;
}

function hasBladeburnerJoinStats(): boolean {
    return player.skills.strength >= bladeburnerJoinStatRequirement &&
        player.skills.defense >= bladeburnerJoinStatRequirement &&
        player.skills.dexterity >= bladeburnerJoinStatRequirement &&
        player.skills.agility >= bladeburnerJoinStatRequirement;
}

function bladeburnerJoinStatsStatus(): string {
    return `Str: ${player.skills.strength}, Def: ${player.skills.defense}, ` +
        `Dex: ${player.skills.dexterity}, Agi: ${player.skills.agility}`;
}

function shouldWaitForBladeburnerJoinStats(): boolean {
    return resetInfo.currentNode == 6 || resetInfo.currentNode == 7;
}

/** @param {NS} ns
 * Ensure we're in the Bladeburner division.
 * @returns {Promise<boolean>} true if Bladeburner is ready to manage */
async function beingInBladeburner(ns: NS): Promise<boolean> {
    // Ensure we're in the Bladeburner division. If not, wait until we've joined it.
    let lastJoinWaitLog = 0;
    while (!(await getBBInfo(ns, parseBoolean, 'inBladeburner()'))) {
        try {
            if (!hasBladeburnerJoinStats()) {
                const status = bladeburnerJoinStatsStatus();
                if (!shouldWaitForBladeburnerJoinStats()) {
                    log(ns, `INFO: Not starting Bladeburner yet in BN${resetInfo.currentNode}; physical stats must reach ` +
                        `${bladeburnerJoinStatRequirement} before joining. Current ${status}. Exiting to free RAM.`, true, 'info');
                    return false;
                }
                if (Date.now() - lastJoinWaitLog >= bladeburnerJoinWaitLogInterval) {
                    log(ns, `Waiting for physical stats >=${bladeburnerJoinStatRequirement} to join bladeburner ` +
                        `(Currently ${status})`);
                    lastJoinWaitLog = Date.now();
                }
            } else if (await getBBInfo(ns, parseBoolean, 'joinBladeburnerDivision()')) {
                let message = `SUCCESS: Joined Bladeburner (At ${formatDuration(getTimeInBitnode())} into BitNode)`;
                if (9 in ownedSourceFiles && options['disable-spending-hashes'])
                    message += ' --disable-spending-hashes is set, but consider running the following command to give it a boost:\n' +
                        'run spend-hacknet-hashes.js --spend-on Exchange_for_Bladeburner_Rank --spend-on Exchange_for_Bladeburner_SP --liquidate';
                log(ns, message, true, 'success');
                await dismissBladeburnerCinematic(ns);
                break;
            } else
                log(ns, 'WARNING: Failed to joined Bladeburner despite physical stats. Will try again...', false, 'warning');
            player = await getNsDataThroughFile(ns, 'ns.getPlayer()', null, [], false, 5, 50, false, parseBladeburnerPlayer);
        }
        catch (err) {
            log(ns, `WARNING: bladeburner.js Caught (and suppressed) an unexpected error while waiting to join bladeburner, but will keep going:\n` +
                errorMessage(err), false, 'warning');
        }
        await ns.sleep(5000);
    }
    log(ns, "INFO: We are in Bladeburner. Starting main loop...")
    await dismissBladeburnerCinematic(ns, 1000);
    // If not disabled, launch an external script to spend hashes on bladeburner rank
    if (!(9 in ownedSourceFiles)) return true; // Hacknet not unlocked
    if (options['disable-spending-hashes'])
        return !!log(ns, `INFO: Not spending hashes on bladeburner (--disable-spending-hashes flag is set)`) || true;
    const fPath = getFilePath('spend-hacknet-hashes.js');
    const args = ['--spend-on', 'Exchange_for_Bladeburner_Rank', '--spend-on', 'Exchange_for_Bladeburner_SP', '--liquidate'];
    if (ns.run(fPath, { preventDuplicates: true }, ...args))
        log(ns, `INFO: Launched '${fPath}' to gain Bladeburner Rank and Skill Points more quickly (Can be disabled with --disable-spending-hashes)`)
    else
        log(ns, `WARNING: Failed to launch '${fPath}' (already running?)`)
    return true;
}

async function dismissBladeburnerCinematic(ns: NS, timeoutMs = 35000): Promise<boolean> {
    const started = Date.now();
    try {
        const doc: Document = eval("document");
        const bodyText = doc.body?.innerText || doc.body?.textContent || "";
        if (!isBladeburnerCinematicText(bodyText)) return false;
        while (Date.now() - started < timeoutMs) {
            const continueButton = Array.from(doc.querySelectorAll("button"))
                .find(btn => btn.textContent?.trim() == "Continue ...");
            if (continueButton) {
                continueButton.click();
                log(ns, `INFO: Dismissed blocking Bladeburner cinematic.`);
                return true;
            }
            await ns.sleep(250);
        }
        log(ns, `WARNING: Bladeburner cinematic is open, but the Continue button did not appear yet.`, false, 'warning');
    } catch { /* UI is not available in all contexts. */ }
    return false;
}

function isBladeburnerCinematicText(text: string): boolean {
    return text.includes("Synthoid Uprising") ||
        (text.includes("OmniTek Incorporated") && text.includes("Synthoids")) ||
        text.includes("Bladeburners divisions");
}

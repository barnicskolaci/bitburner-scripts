import { writeBenchmark } from './benchmark-policy.js';
import type { NS } from '@ns';
import type { BackgroundCombatPlan } from './progression-investment-policy.js';
import { readSleeveFunding } from './infrastructure-policy.js';
import { readDemand, recordDemand, chooseRewardLocation, inspectionPauseRemaining } from './infiltration-reward-policy.js';
import { infiltrationCombatFloor, chooseCombatInvestment, balancedCombatTargets, backgroundCombatStopReason, boundedBackgroundCombatEnabled } from './progression-investment-policy.js';
import {
    instanceCount, getConfiguration, getNsDataThroughFile, getFilePath, getActiveSourceFiles, tryGetBitNodeMultipliers,
    formatDuration, formatMoney, formatNumberShort, disableLogs, log, getErrorInfo, tail, devConsole, getStocksValue, waitForProcessToComplete
} from './helpers.js'
import { usesDaedalusVictoryPriority, usesRedPillPriority, shouldPrioritizeDaedalus, bn3VictoryPreparation, bn3ProgressionGain } from './victory-policy.js';
import { evaluateDaedalusEligibility } from './daedalus-eligibility-policy.js';
import { reputationForFavor } from './favor-policy.js';
import { bestFactionWorkRate, focusPenaltyFor } from './faction-work-rate-policy.js';
import { isNeuroFluxLeftoverPolicy } from './neuroflux-policy.js';
import { companyPromotionCandidates, estimateCompanyUnlock, companyFavorAfterReset, rankCompanyUnlocks, selectCompanyJob } from './company-policy.js';
import { dismissIdleNotification } from './ui-idle.js';
import { chooseParallelRepTarget, prioritizeCompanyContinuity, parallelWorkCompatible } from './parallel-policy.js';
import type { ParallelRepTarget } from './parallel-policy.js';
import {
    companyInviteHackRequirement,
    shouldDeferCompanyFaction as shouldDeferCompanyFactionPolicy,
    shouldDeferNetburners as shouldDeferNetburnersPolicy,
    shouldDeferSilhouette as shouldDeferSilhouettePolicy,
} from './faction-invitation-policy.js';
import {
    assessMandatoryInvite as assessMandatoryInvitePolicy,
    estimateInviteCrimeMs as estimateInviteCrimeMsPolicy,
    getFactionInviteBudgetMs as getFactionInviteBudgetMsPolicy,
    shouldDeferOptionalCombatTraining as shouldDeferOptionalCombatTrainingPolicy,
} from './faction-invite-effort-policy.js';
import { buildGymTrainingPlan, calculateExpForSkill as calculateExpForSkillPolicy, chooseTrainingGym, estimateGymTrainingMs, requiredTrainingFunds } from './combat-training-policy.js';
import {
    canHandleRepInfiltrationDifficulty as canHandleRepInfiltrationDifficultyPolicy,
    compareRepInfiltrationTargets as compareRepInfiltrationTargetsPolicy,
    estimateInfiltrationRunTimeMs as estimateInfiltrationRunTimePolicy,
    estimateBlendedTrainingInfiltrationEtaMs as estimateBlendedTrainingInfiltrationEtaPolicy,
    estimateRepInfiltrationEtaMs as estimateRepInfiltrationEtaPolicy,
    getRepInfiltrationTargetStats as getRepInfiltrationTargetStatsPolicy,
    observeInfiltrationRun,
    rankInfiltrationTrainingCandidates,
} from './infiltration-rep-policy.js';
import type { InfiltrationRunResult, RepInfiltrationTarget } from './infiltration-rep-policy.js';

type WorkFactionOptions = NonNullable<ReturnType<typeof getConfiguration<typeof argsSchema>>>;
type CompanySpecificConfig = { name: string; companyName?: string; statModifier?: number; repRequiredForFaction?: number };
type ParallelRepInputs = { owned: string[]; rep: Record<string, number> };
type FactionParallelRepTarget = ParallelRepTarget & { faction: string };
type PlayerSkillsSnapshot = {
    hacking: number; strength: number; defense: number; dexterity: number; agility: number; charisma: number;
    [skill: string]: number;
};
type PlayerMultipliersSnapshot = {
    hacking: number; hacking_exp: number; charisma: number; charisma_exp: number;
    faction_rep: number; company_rep: number;
    strength: number; strength_exp: number; defense: number; defense_exp: number;
    dexterity: number; dexterity_exp: number; agility: number; agility_exp: number;
    [multiplier: string]: number;
};
type PlayerSnapshot = {
    city: string;
    exp: Record<string, number>;
    factions: string[];
    hp: { current: number; max: number };
    jobs: Record<string, string | undefined>;
    money: number;
    mults: PlayerMultipliersSnapshot;
    numPeopleKilled: number;
    skills: PlayerSkillsSnapshot;
};
type FactionWorkType = NS['enums']['FactionWorkType'][keyof NS['enums']['FactionWorkType']];
type CompanyUnlockRow = {
    faction: string; company: string; rep: number; favor: number; backdoored: boolean;
    exclusive: number; shared: number; order: number; etaMs: number | null;
    initialRate: number | null; target: number | null; favorAfterReset: number;
};
type CompanyPositionSnapshot = { name: string; field: string; nextPosition: string | null; salary: number; requiredReputation: number; requiredSkills: Record<string, number> };
type CompanyPositionsSnapshot = CompanyPositionSnapshot[];
type LocationPrepResult = {
    requestedCity?: string; company?: string; beforeCity?: string; beforeWork?: CurrentWorkSnapshot | null;
    stopped?: boolean; travelAttempted?: boolean; travelResult?: boolean | null; cityAfterTravel?: string;
    opened: boolean; afterCity?: string; afterWork?: CurrentWorkSnapshot | null;
    blocked?: string; error?: string;
};
type CrimeStatsSnapshot = { time: number; money: number; karma: number; kills: number };
type CompanyUnlockInputs = Record<string, { rep: number; favor: number }>;
type IdleCrimeChoice = { crime: 'Mug' | 'Homicide'; stats: { time: number; karma: number }; chance: number };
type ResetSnapshot = Pick<ReturnType<NS['getResetInfo']>, 'currentNode' | 'lastAugReset' | 'lastNodeReset'>;
type BitNodeMultiplierSnapshot = ReturnType<NS['getBitNodeMultipliers']>;
type CurrentWorkSnapshot = { type?: string; classType?: string; location?: string; companyName?: string; factionName?: string; crimeType?: string; augmentation?: string; cyclesWorked?: number };
type MoneyGateStatus = { factionName: string; requirement: number; cash: number; stockValue: number; netWorth: number; missing: number };
type FactionRepTargetStatus = {
    status: 'active' | 'complete' | 'deferred';
    factionName?: string | undefined;
    targetRep?: number;
    method?: string;
    infiltrationLocation?: string | null;
    infiltrationCity?: string;
    currentRep?: number;
    remainingRep?: number;
    etaMs?: number | null;
    reason?: string;
    highestRepAug?: number;
    forceBestAug?: boolean;
    forceRep?: boolean | number;
    remainingRuns?: number;
    repPerRun?: number;
    travelNeeded?: boolean;
    [key: string]: unknown;
};
type AutocompleteData = { flags(schema: readonly unknown[]): void };
type FactionRepGoal = { name: string; requiredRep: number; cost: number };
type CompanyWorkSnapshot = { companyName: string; job: string | undefined };
type GraftWorkSnapshot = { augmentation?: string | undefined };
type FactionOptionsLike = Record<string, unknown>;
type CombatStat = 'strength' | 'defense' | 'dexterity' | 'agility';
type GymStat = 'str' | 'def' | 'dex' | 'agi';
type TrainingStat = CombatStat | 'hacking' | 'charisma';
type GymTrainingPlan = Omit<ReturnType<typeof buildGymTrainingPlan>, 'stats'> & {
    stats: { stat: CombatStat; gymStat: GymStat; current: number; etaMs: number }[];
};
type WorkBackgroundCombatPlan = Omit<BackgroundCombatPlan, 'gymStat'> & { gymStat: GymStat; startSkill: number; started: number };
type InfiltrationSnapshot = RepInfiltrationTarget & {
    location?: { city?: string | null; name?: string | null } | null;
    reward?: { tradeRep?: number | null; sellCash?: number | null } | null;
    marketPlan?: { etaMs?: number | null; nextReward?: number | null; runs?: number | null; waitMs?: number | null } | null;
    maxClearanceLevel?: number | null;
    startingSecurityLevel?: number | null;
};
type LocatedInfiltrationSnapshot = InfiltrationSnapshot & { location: { city: string; name: string } };
type RepRewardInfiltrationSnapshot = LocatedInfiltrationSnapshot & { reward: { tradeRep: number; sellCash?: number | null } };
type CashRewardInfiltrationSnapshot = LocatedInfiltrationSnapshot & { reward: { sellCash: number; tradeRep?: number | null } };
type InfiltrationTrainingTarget = {
    location: RepRewardInfiltrationSnapshot;
    requiredCombatStat: number;
    trainingTimeMs: number;
    totalEtaMs: number;
    blendedEtaMs: number;
    currentBestEtaMs: number;
};
type PossibleInfiltrationLocation = { name: string; city: string };
type MoneyInfiltrationScanResult = {
    hasLocalMoneyTarget?: boolean;
    bestLocalMoneyTarget?: LocatedInfiltrationSnapshot | null;
    fundingGap?: number;
};
type InfiltrationRunnerResult = {
    success: boolean;
    launched?: boolean;
    reason?: string | undefined;
    durationMs?: number;
    marketStart?: number;
    watchdog?: unknown;
    solverPerformance?: unknown;
    quotedRep?: number | null;
    quotedCash?: number | null;
    marketObservation?: unknown;
};
type HealResult =
    | { healed: false; reason: string; currentHp: number; maxHp: number; money: number; cost: number }
    | { healed: true; reason: string; currentHp: number; maxHp: number; moneyBefore: number; moneyAfter: number; cost: number; afterHp: { current: number; max: number } };
function isCombatStat(value: string): value is CombatStat {
    return value === 'strength' || value === 'defense' || value === 'dexterity' || value === 'agility';
}

function isGymStat(value: string): value is GymStat {
    return value === 'str' || value === 'def' || value === 'dex' || value === 'agi';
}

function hasInfiltrationLocation(value: InfiltrationSnapshot): value is LocatedInfiltrationSnapshot {
    const location = value.location;
    return !!location && typeof location.city === 'string' && typeof location.name === 'string';
}

function hasTradeRepReward(value: LocatedInfiltrationSnapshot): value is RepRewardInfiltrationSnapshot {
    return typeof value.reward?.tradeRep === 'number';
}

function hasCashReward(value: LocatedInfiltrationSnapshot): value is CashRewardInfiltrationSnapshot {
    return typeof value.reward?.sellCash === 'number';
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseNumberRecord(value: unknown, description: string): Record<string, number> {
    if (!isRecord(value) || !Object.values(value).every(entry => typeof entry === 'number'))
        throw new Error(`The ${description} snapshot has an invalid shape.`);
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, Number(entry)]));
}

function parseParallelRepInputs(value: unknown): ParallelRepInputs {
    if (!isRecord(value)) throw new Error('The parallel reputation snapshot is not an object.');
    return {
        owned: parseStringArray(value['owned'], 'owned augmentation list'),
        rep: parseNumberRecord(value['rep'], 'faction reputation'),
    };
}

function parseBooleanRecord(value: unknown, description: string): Record<string, boolean> {
    if (!isRecord(value) || !Object.values(value).every(entry => typeof entry === 'boolean'))
        throw new Error(`The ${description} snapshot has an invalid shape.`);
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, Boolean(entry)]));
}

function requireRecordNumber(record: Record<string, number>, key: string, description: string): number {
    const value = record[key];
    if (typeof value !== 'number') throw new Error(`The ${description} field ${key} is missing.`);
    return value;
}

function requireRecordValue<T>(record: Record<string, T>, key: string, description: string): T {
    const value = record[key];
    if (value === undefined) throw new Error(`The ${description} entry ${key} is missing.`);
    return value;
}

function factionAugmentations(faction: string): string[] {
    return requireRecordValue(dictFactionAugs, faction, 'faction augmentation data');
}

function augmentationStats(stats: Record<string, Record<string, number>>, augmentation: string): Record<string, number> {
    return requireRecordValue(stats, augmentation, 'augmentation stat data');
}

function augmentationRepRequirement(requirements: Record<string, number>, augmentation: string): number {
    return requireRecordValue(requirements, augmentation, 'augmentation reputation data');
}

function augmentationPrice(prices: Record<string, number>, augmentation: string): number {
    return requireRecordValue(prices, augmentation, 'augmentation price data');
}

function parseStringArray(value: unknown, description: string): string[] {
    if (!Array.isArray(value) || !value.every(entry => typeof entry === 'string'))
        throw new Error(`The ${description} snapshot has an invalid shape.`);
    return value;
}

function parseNumber(value: unknown, description: string): number {
    if (typeof value !== 'number') throw new Error(`The ${description} result is not a number.`);
    return value;
}

function parseBoolean(value: unknown, description: string): boolean {
    if (typeof value !== 'boolean') throw new Error(`The ${description} result is not a boolean.`);
    return value;
}

function parseStringOrNull(value: unknown): string | null {
    if (value === null || typeof value === 'string') return value;
    throw new Error('The dynamic string result has an invalid shape.');
}

function parseInviteCrimeStats(value: unknown): { time: number; kills: number; karma: number } {
    if (!isRecord(value) || typeof value['time'] !== 'number' || typeof value['kills'] !== 'number' || typeof value['karma'] !== 'number')
        throw new Error('The dynamic crime statistics result has an invalid shape.');
    return { time: value['time'], kills: value['kills'], karma: value['karma'] };
}

function parseCrimeStats(value: unknown): CrimeStatsSnapshot {
    if (!isRecord(value) || typeof value['time'] !== 'number' || typeof value['money'] !== 'number' ||
        typeof value['karma'] !== 'number' || typeof value['kills'] !== 'number')
        throw new Error('The crime statistics result has an invalid shape.');
    return { time: value['time'], money: value['money'], karma: value['karma'], kills: value['kills'] };
}

function parseCompanyUnlockInputs(value: unknown): CompanyUnlockInputs {
    if (!isRecord(value)) throw new Error('The company unlock inputs are not an object.');
    return Object.fromEntries(Object.entries(value).map(([company, state]) => {
        if (!isRecord(state) || typeof state['rep'] !== 'number' || typeof state['favor'] !== 'number')
            throw new Error(`The company unlock inputs for ${company} are invalid.`);
        return [company, { rep: state['rep'], favor: state['favor'] }];
    }));
}

function parseCompanyPositions(value: unknown): CompanyPositionSnapshot[] {
    if (!Array.isArray(value)) throw new Error('The company positions result is not an array.');
    return value.map((entry: unknown) => {
        if (!isRecord(entry) || typeof entry['name'] !== 'string' || typeof entry['field'] !== 'string' ||
            !(typeof entry['nextPosition'] === 'string' || entry['nextPosition'] === null) ||
            typeof entry['salary'] !== 'number' || typeof entry['requiredReputation'] !== 'number' || !isRecord(entry['requiredSkills']) ||
            !Object.values(entry['requiredSkills']).every(skill => typeof skill === 'number'))
            throw new Error('A company position entry has an invalid shape.');
        return { name: entry['name'], field: entry['field'], nextPosition: entry['nextPosition'], salary: entry['salary'],
            requiredReputation: entry['requiredReputation'], requiredSkills: Object.fromEntries(Object.entries(entry['requiredSkills']).map(([skill, value]) => [skill, Number(value)])) };
    });
}

function parseIdleCrimeChoices(value: unknown): IdleCrimeChoice[] {
    if (!Array.isArray(value)) throw new Error('The idle crime options are not an array.');
    return value.map((entry: unknown) => {
        if (!isRecord(entry) || (entry['crime'] !== 'Mug' && entry['crime'] !== 'Homicide') || !isRecord(entry['stats']) ||
            typeof entry['stats']['time'] !== 'number' || typeof entry['stats']['karma'] !== 'number' || typeof entry['chance'] !== 'number')
            throw new Error('An idle crime option has an invalid shape.');
        return { crime: entry['crime'], stats: { time: entry['stats']['time'], karma: entry['stats']['karma'] }, chance: entry['chance'] };
    });
}

function parseLocationPrepResult(value: unknown): LocationPrepResult {
    if (!isRecord(value) || typeof value['opened'] !== 'boolean') throw new Error('The infiltration location preparation result has an invalid shape.');
    const stringFields = ['requestedCity', 'company', 'beforeCity', 'cityAfterTravel', 'afterCity', 'blocked', 'error'];
    for (const field of stringFields) if (value[field] !== undefined && typeof value[field] !== 'string') throw new Error(`Invalid ${field} in location preparation result.`);
    for (const field of ['stopped', 'travelAttempted', 'travelResult'] as const)
        if (value[field] !== undefined && value[field] !== null && typeof value[field] !== 'boolean') throw new Error(`Invalid ${field} in location preparation result.`);
    const work = (entry: unknown): CurrentWorkSnapshot | null | undefined => {
        if (entry === undefined || entry === null) return entry;
        if (!isRecord(entry)) throw new Error('Invalid work snapshot in location preparation result.');
        const result: CurrentWorkSnapshot = {};
        for (const field of ['type', 'classType', 'location', 'companyName', 'factionName', 'crimeType'] as const) {
            if (entry[field] !== undefined) {
                if (typeof entry[field] !== 'string') throw new Error(`Invalid ${field} in work snapshot.`);
                result[field] = entry[field];
            }
        }
        return result;
    };
    const result: LocationPrepResult = { opened: value['opened'] };
    const beforeWork = work(value['beforeWork']);
    const afterWork = work(value['afterWork']);
    if (beforeWork !== undefined) result.beforeWork = beforeWork;
    if (afterWork !== undefined) result.afterWork = afterWork;
    if (typeof value['requestedCity'] === 'string') result.requestedCity = value['requestedCity'];
    if (typeof value['company'] === 'string') result.company = value['company'];
    if (typeof value['beforeCity'] === 'string') result.beforeCity = value['beforeCity'];
    if (typeof value['cityAfterTravel'] === 'string') result.cityAfterTravel = value['cityAfterTravel'];
    if (typeof value['afterCity'] === 'string') result.afterCity = value['afterCity'];
    if (typeof value['blocked'] === 'string') result.blocked = value['blocked'];
    if (typeof value['error'] === 'string') result.error = value['error'];
    if (typeof value['stopped'] === 'boolean') result.stopped = value['stopped'];
    if (typeof value['travelAttempted'] === 'boolean') result.travelAttempted = value['travelAttempted'];
    if (typeof value['travelResult'] === 'boolean' || value['travelResult'] === null) result.travelResult = value['travelResult'];
    return result;
}

function parsePossibleInfiltrationLocations(value: unknown): PossibleInfiltrationLocation[] {
    if (!Array.isArray(value)) throw new Error('The infiltration location list is not an array.');
    return value.map((entry: unknown) => {
        if (!isRecord(entry) || typeof entry['name'] !== 'string' || typeof entry['city'] !== 'string')
            throw new Error('An infiltration location entry has an invalid shape.');
        return { name: entry['name'], city: entry['city'] };
    });
}

function parseInfiltrationSnapshot(value: unknown): InfiltrationSnapshot {
    if (!isRecord(value)) throw new Error('An infiltration detail entry is not an object.');
    const location = value['location'];
    if (location !== undefined && location !== null && (!isRecord(location) ||
        (location['name'] !== undefined && typeof location['name'] !== 'string') ||
        (location['city'] !== undefined && typeof location['city'] !== 'string')))
        throw new Error('An infiltration location detail has an invalid shape.');
    const reward = value['reward'];
    if (reward !== undefined && reward !== null && (!isRecord(reward) ||
        (reward['tradeRep'] !== undefined && reward['tradeRep'] !== null && typeof reward['tradeRep'] !== 'number') ||
        (reward['sellCash'] !== undefined && reward['sellCash'] !== null && typeof reward['sellCash'] !== 'number')))
        throw new Error('An infiltration reward detail has an invalid shape.');
    const marketPlan = value['marketPlan'];
    if (marketPlan !== undefined && marketPlan !== null && (!isRecord(marketPlan) ||
        ['etaMs', 'nextReward', 'runs', 'waitMs'].some(field => marketPlan[field] !== undefined && marketPlan[field] !== null && typeof marketPlan[field] !== 'number')))
        throw new Error('An infiltration market plan has an invalid shape.');
    for (const field of ['difficulty', 'maxClearanceLevel', 'startingSecurityLevel'] as const) {
        if (value[field] !== undefined && value[field] !== null && typeof value[field] !== 'number')
            throw new Error(`An infiltration ${field} field has an invalid shape.`);
    }
    return {
        ...(location === null || isRecord(location) ? { location: location === null ? null : {
            ...(typeof location['city'] === 'string' ? { city: location['city'] } : {}),
            ...(typeof location['name'] === 'string' ? { name: location['name'] } : {}),
        } } : {}),
        ...(reward === null || isRecord(reward) ? { reward: reward === null ? null : {
            ...(typeof reward['tradeRep'] === 'number' || reward['tradeRep'] === null ? { tradeRep: reward['tradeRep'] } : {}),
            ...(typeof reward['sellCash'] === 'number' || reward['sellCash'] === null ? { sellCash: reward['sellCash'] } : {}),
        } } : {}),
        ...(marketPlan === null || isRecord(marketPlan) ? { marketPlan: marketPlan === null ? null : {
            ...(typeof marketPlan['etaMs'] === 'number' || marketPlan['etaMs'] === null ? { etaMs: marketPlan['etaMs'] } : {}),
            ...(typeof marketPlan['nextReward'] === 'number' || marketPlan['nextReward'] === null ? { nextReward: marketPlan['nextReward'] } : {}),
            ...(typeof marketPlan['runs'] === 'number' || marketPlan['runs'] === null ? { runs: marketPlan['runs'] } : {}),
            ...(typeof marketPlan['waitMs'] === 'number' || marketPlan['waitMs'] === null ? { waitMs: marketPlan['waitMs'] } : {}),
        } } : {}),
        ...(typeof value['difficulty'] === 'number' || value['difficulty'] === null ? { difficulty: value['difficulty'] } : {}),
        ...(typeof value['maxClearanceLevel'] === 'number' || value['maxClearanceLevel'] === null ? { maxClearanceLevel: value['maxClearanceLevel'] } : {}),
        ...(typeof value['startingSecurityLevel'] === 'number' || value['startingSecurityLevel'] === null ? { startingSecurityLevel: value['startingSecurityLevel'] } : {}),
    };
}

function parseNumberTuple4(value: unknown, description: string): [number, number, number, number] {
    if (!Array.isArray(value) || value.length !== 4 || !value.every(entry => typeof entry === 'number'))
        throw new Error(`The ${description} result has an invalid shape.`);
    return [parseNumber(value[0], description), parseNumber(value[1], description),
        parseNumber(value[2], description), parseNumber(value[3], description)];
}

function parseStringArrayRecord(value: unknown, description: string): Record<string, string[]> {
    if (!isRecord(value)) throw new Error(`The ${description} snapshot is not a record.`);
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, parseStringArray(entry, `${description} entry ${key}`)]));
}

function parseNumberRecordRecord(value: unknown, description: string): Record<string, Record<string, number>> {
    if (!isRecord(value)) throw new Error(`The ${description} snapshot is not a record.`);
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, parseNumberRecord(entry, `${description} entry ${key}`)]));
}

function parseResetSnapshot(value: unknown): ResetSnapshot {
    if (!isRecord(value) || typeof value['currentNode'] !== 'number' ||
        typeof value['lastAugReset'] !== 'number' || typeof value['lastNodeReset'] !== 'number')
        throw new Error('The dynamic reset snapshot has an invalid shape.');
    return { currentNode: value['currentNode'], lastAugReset: value['lastAugReset'], lastNodeReset: value['lastNodeReset'] };
}

function parseCurrentWorkSnapshot(value: unknown): CurrentWorkSnapshot {
    if (value === null) return {};
    if (!isRecord(value)) throw new Error('The dynamic current-work snapshot has an invalid shape.');
    const result: CurrentWorkSnapshot = {};
    for (const key of ['type', 'classType', 'location', 'companyName', 'factionName', 'crimeType', 'augmentation'] as const) {
        const field = value[key];
        if (field !== undefined && typeof field !== 'string') throw new Error(`The dynamic current-work field ${key} has an invalid shape.`);
        if (typeof field === 'string') result[key] = field;
    }
    const cyclesWorked = value['cyclesWorked'];
    if (typeof cyclesWorked === 'number') result.cyclesWorked = cyclesWorked;
    return result;
}

async function getNsDataValidated<T>(
    ns: NS, command: string, file: string | null, args: unknown[] | null, parser: (value: unknown) => T,
): Promise<T> {
    return await getNsDataThroughFile(ns, command, file, args, null, null, null, null, parser);
}

function parsePlayerSnapshot(value: unknown): PlayerSnapshot {
    if (!isRecord(value) || typeof value['city'] !== 'string' || typeof value['money'] !== 'number' ||
        typeof value['numPeopleKilled'] !== 'number' || !isRecord(value['hp']) ||
        typeof value['hp']['current'] !== 'number' || typeof value['hp']['max'] !== 'number' ||
        !isRecord(value['jobs']) || !Object.values(value['jobs']).every(job => typeof job === 'string') ||
        !Array.isArray(value['factions']) || !value['factions'].every(faction => typeof faction === 'string'))
        throw new Error('The dynamic player snapshot has an invalid shape.');
    const exp = parseNumberRecord(value['exp'], 'player experience');
    const skills = parseNumberRecord(value['skills'], 'player skills');
    const multipliers = parseNumberRecord(value['mults'], 'player multipliers');
    const requiredSkills = ['hacking', 'strength', 'defense', 'dexterity', 'agility', 'charisma'];
    const requiredMultipliers = ['hacking', 'hacking_exp', 'charisma', 'charisma_exp', 'faction_rep', 'company_rep',
        'strength', 'strength_exp', 'defense', 'defense_exp', 'dexterity', 'dexterity_exp', 'agility', 'agility_exp'];
    if (!requiredSkills.every(skill => typeof skills[skill] === 'number') ||
        !requiredMultipliers.every(multiplier => typeof multipliers[multiplier] === 'number'))
        throw new Error('The dynamic player skill or multiplier snapshot is incomplete.');
    const factions = parseStringArray(value['factions'], 'player faction list');
    return {
        city: value['city'], exp, factions,
        hp: { current: value['hp']['current'], max: value['hp']['max'] },
        jobs: Object.fromEntries(Object.entries(value['jobs']).map(([company, job]) => [company, typeof job === 'string' ? job : undefined])),
        money: value['money'], mults: { ...multipliers, hacking: requireRecordNumber(multipliers, 'hacking', 'player multiplier'),
            hacking_exp: requireRecordNumber(multipliers, 'hacking_exp', 'player multiplier'),
            charisma: requireRecordNumber(multipliers, 'charisma', 'player multiplier'),
            charisma_exp: requireRecordNumber(multipliers, 'charisma_exp', 'player multiplier'),
            faction_rep: requireRecordNumber(multipliers, 'faction_rep', 'player multiplier'),
            company_rep: requireRecordNumber(multipliers, 'company_rep', 'player multiplier'),
            strength: requireRecordNumber(multipliers, 'strength', 'player multiplier'),
            strength_exp: requireRecordNumber(multipliers, 'strength_exp', 'player multiplier'),
            defense: requireRecordNumber(multipliers, 'defense', 'player multiplier'),
            defense_exp: requireRecordNumber(multipliers, 'defense_exp', 'player multiplier'),
            dexterity: requireRecordNumber(multipliers, 'dexterity', 'player multiplier'),
            dexterity_exp: requireRecordNumber(multipliers, 'dexterity_exp', 'player multiplier'),
            agility: requireRecordNumber(multipliers, 'agility', 'player multiplier'),
            agility_exp: requireRecordNumber(multipliers, 'agility_exp', 'player multiplier') },
        numPeopleKilled: value['numPeopleKilled'],
        skills: { ...skills, hacking: requireRecordNumber(skills, 'hacking', 'player skill'),
            strength: requireRecordNumber(skills, 'strength', 'player skill'),
            defense: requireRecordNumber(skills, 'defense', 'player skill'),
            dexterity: requireRecordNumber(skills, 'dexterity', 'player skill'),
            agility: requireRecordNumber(skills, 'agility', 'player skill'),
            charisma: requireRecordNumber(skills, 'charisma', 'player skill') },
    };
}
let options: WorkFactionOptions;
const workForFactionsVersion = "2026-12-02-graft-parallel.1";
const factionRepHashTargetFile = "/Temp/work-for-factions-rep-target.txt";
const factionRepTargetHistoryFile = "/Temp/work-for-factions-rep-target-history.txt";
const factionWorkIdleStatusFile = "/Temp/work-for-factions-idle-status.txt";
const argsSchema = [
    ['first', []], // Grind rep with these factions first. Also forces a join of this faction if we normally wouldn't (e.g. no desired augs or all augs owned)
    ['skip', []], // Don't work for these factions
    ['o', false], // Immediately grind company factions for rep after getting their invite, rather than first getting all company invites we can
    ['desired-stats', []], // Factions will be removed from our 'early-faction-order' once all augs with these stats have been bought out
    ['desired-augs', []], // The augmentations will keep a faction in our 'early-faction-order' regardless of whether they have any --desired-stats
    ['no-tail-windows', false], // Set to true to prevent the default behaviour of opening a tail window any time we initiate focused player work.
    ['tail-x', -1], // Optional tail window x position in screen pixels. Set both tail-x and tail-y to pin the window.
    ['tail-y', -1], // Optional tail window y position in screen pixels. Set both tail-x and tail-y to pin the window.
    ['tail-width', -1], // Optional tail window width in pixels.
    ['tail-height', -1], // Optional tail window height in pixels.
    ['no-focus', false], // Disable doing work that requires focusing (crime), and forces study/faction/company work to be non-focused (even if it means incurring a penalty)
    ['no-studying', false], // Disable studying.
    ['pay-for-studies-threshold', 200000], // Only be willing to pay for our studies if we have this much money
    ['training-stat-per-multi-threshold', 100], // Heuristic: Estimate that we can train this many levels for every mult / exp_mult we have in a reasonable amount of time.
    ['no-coding-contracts', false], // Disable purchasing coding contracts for reputation
    ['no-crime', false], // Disable doing crimes at all. (Also disabled with --no-focus)
    ['no-company-work', false], // Disable standalone company grinds
    ['bounded-background-combat', false], // Independent of parallel company work and gang-rush mode.
    ['parallel-progression', false], // Opt-in: background company work and infiltration during gym training.
    ['crime-focus', false], // Useful in crime-focused BNs when you want to focus on crime related factions
    ['fast-crimes-only', false], // Assasination and Heist are so slow, I can see people wanting to disable them just so they can interrupt at will.
    ['max-faction-invite-minutes', 0], // Optional combat invite focus budget; 0 uses 60 min in BN10, 120 min elsewhere.
    ['min-homicide-chance-for-kills', 0.25], // Below this Homicide success chance, use safer crimes to build stats/karma instead of wasting cycles on low-probability kills.
    ['invites-only', false], // Just work to get invites, don't work for augmentations / faction rep
    ['prioritize-invites', false], // Prioritize working for as many invites as is practical before starting to grind for faction reputation
    ['get-invited-to-every-faction', false], // You want to be in every faction? You got it!
    ['karma-threshold-for-gang-invites', -40000], // Prioritize working for gang invites once we have this much negative Karma
    ['allow-active-gang-reputation', false], // Opt in to spending player focus on gang reputation.
    ['disable-treating-gang-as-sole-provider-of-its-augs', false], // Set to true if you still want to grind for rep with factions that only have augs your gang provides
    ['infiltrate-for-money-under', 0], // If set, use company infiltration for money until this cash threshold is reached
    ['max-infiltration-difficulty', 3.2], // Keep a safety margin under the game's 3.5 hard lock and favor stability over greed.
    ['infiltration-debug', false], // Enable dev-console infiltration diagnostics. Disabled by default to keep normal automation quiet.
    ['cross-city-background-training', true], // Start gym training in a gym city before travelling to a different city for infiltration.
    ['disable-cross-city-background-training', false], // Disable cross-city background gym training.
    ['no-bladeburner-check', false], // By default, will avoid working if bladeburner is active and "The Blade's Simulacrum" isn't installed
    ['singularity-confirmed', false], // Internal: parent orchestration already verified Singularity access.
] as const;

// By default, consider these augs worth working towards regardless of whether they match one of the '--desired-stats'
const default_desired_augs = ["The Red Pill", "CashRoot Starter Kit", "The Blade's Simulacrum", "Neuroreceptor Management Implant"];
const strNF = "NeuroFlux Governor";

export function isDesiredFactionAugmentation(name: string, stats: Record<string, number> | null | undefined,
    desiredStats: readonly string[], desiredAugs: readonly string[]): boolean {
    if (desiredAugs.includes(name) || desiredStats.length === 0) return true;
    if (!stats) return false;
    const changedStats = Object.entries(stats).filter(([, multiplier]) => multiplier !== 1);
    return changedStats.length === 0 || changedStats.some(([key]) => desiredStats.some(stat => key.includes(stat)));
}

export function chooseFactionRepMilestone(goals: readonly FactionRepGoal[], currentRep: number, owned: ReadonlySet<string>): FactionRepGoal | null {
    return goals.filter(goal => Number.isFinite(goal.requiredRep) && goal.requiredRep > currentRep && !owned.has(goal.name))
        .sort((a, b) => a.requiredRep - b.requiredRep || a.cost - b.cost)[0] ?? null;
}

export function usesIncrementalFactionRepTargets(node: number, config: FactionOptionsLike, faction: string): boolean {
    return (node === 10 || usesDaedalusVictoryPriority(node)) && faction !== "Daedalus" && faction !== "The Covenant" &&
        !config['crime-focus'] && !config['invites-only'] && !config['prioritize-invites'] && !config['get-invited-to-every-faction'];
}

// Note: The way the game source encodes job requirements is: [1, 26, 49, 149] (for example), and all then all faction-related
//       companies get a stat modifier of "+224", except a few which have "+249". Rather than replicate those gross numbers,
//       I would just store those job stat requirements as [225, 250, 275, 375] below. I then keep track of the few companies
//       which require +25 on all stat requirements. Don't worry, I make up for it by being convoluted in other ways...
const companySpecificConfigs: CompanySpecificConfig[] = [
    { name: "NWO", statModifier: 25 },
    { name: "MegaCorp", statModifier: 25 },
    { name: "ECorp", statModifier: 25 },
    { name: "Fulcrum Secret Technologies", companyName: "Fulcrum Technologies" }, // Special snowflake
    { name: "Silhouette", companyName: "TBD", repRequiredForFaction: 1.0e7 } // Hack: 3.2e6 should be enough rep to get the CTO position, but once
    // we hit this rep we might break out of the work loop before getting the final promotion, so we keep working until we get the faction invite.
]
const jobs = [ // Job stat requirements for a company with a base stat modifier of +224 (modifier of all megacorps except the ones above which are 25 higher)
    {
        name: "IT",
        reqRep: [0e0, 7e3, 35e3, 175e3],
        reqHck: [225, 250, 375, 475], // v3.0.1: [1,26,151,251] + 224
        reqCha: [0e0, 0e0, 275, 300], // [0,  0, 51,  76] + 224
        repMult: [0.9, 1.1, 1.3, 1.4], chaWeight: [0.10, 0.15, 0.20, 0.20]
    },
    {
        name: "Software",
        reqRep: [0e0, 8e3, 4e4, 2e5, 4e5, 8e5, 16e5, 32e5],
        reqHck: [225, 275, 475, 625, 725, 725, 825, 975],   // [1, 51, 251, 401, 501, 501, 601, 751] + 224
        reqCha: [0e0, 0e0, 275, 375, 475, 475, 625, 725],   // [0,  0,  51, 151, 251, 251, 401, 501] + 224
        repMult: [0.9, 1.1, 1.3, 1.5, 1.6, 1.6, 1.75, 2.0], chaWeight: [0.15,0.15,0.20,0.25,0.25,0.25,0.30,0.35]
    },
]
const factions = ["Illuminati", "Daedalus", "The Covenant", "ECorp", "MegaCorp", "Bachman & Associates", "Blade Industries", "NWO", "Clarke Incorporated", "OmniTek Incorporated",
    "Four Sigma", "KuaiGong International", "Fulcrum Secret Technologies", "BitRunners", "The Black Hand", "NiteSec", "Aevum", "Chongqing", "Ishima", "New Tokyo", "Sector-12",
    "Volhaven", "Speakers for the Dead", "The Dark Army", "The Syndicate", "Silhouette", "Tetrads", "Slum Snakes", "Netburners", "Tian Di Hui", "CyberSec", "Shadows of Anarchy"];
const passiveInfiltrationFactions = ["Shadows of Anarchy"]; // Gains reputation passively from any infiltration, not via direct faction work/reward targeting.
const shadowsOfAnarchy = "Shadows of Anarchy";
const soaWksHarmonizer = "SoA - phyzical WKS harmonizer";
const cannotWorkForFactions = ["Church of the Machine God", "Bladeburners"]
// These factions should ideally be completed in this order
const preferredEarlyFactionOrder = [
    "Sector-12", // CashRoot Starter Kit is a cheap unique early aug and worth forcing before other city factions
    "Shadows of Anarchy", // Join early, then let normal infiltration for other factions/money passively raise its reputation
    "Netburners", // Improve hash income, which is useful or critical for almost all BNs
    "Tian Di Hui", "Aevum", // These give all the company_rep and faction_rep bonuses early game
    "Daedalus", // Once we have all faction_rep boosting augs, there's no reason not to work towards Daedalus as soon as it's available/feasible so we can buy Red Pill
    "CyberSec", /* Quick, and NightSec aug depends on an aug from here */ "NiteSec", "Tetrads", // Cha augs to speed up earning company promotions
    "Bachman & Associates", // Boost company/faction rep for future augs
    "BitRunners", // Fast source of some unique hack augs
    "Fulcrum Secret Technologies", // Will be removed if hack level is too low to backdoor their server
    "ECorp", // More cmp_rep augs, and some strong hack ones as well
    "The Black Hand", // Fastest sources of hacking augs after the above companies
    "The Dark Army", // Unique cmp_rep aug TODO: Can it sensibly be gotten before megacorps? Requires 300 all combat stats.
    "Clarke Incorporated", "OmniTek Incorporated", "NWO", // More hack augs from companies
    "Chongqing", // Unique Source of big 1.4x hack exp boost (Can only join if not in e.g. Aevum as well)
];
// This is an approximate order of most useful augmentations left to offer, assuming all early-game factions have been cleaned out
const preferredCompanyFactionOrder = [
    "Bachman & Associates", // Augs boost company_rep by 1.65, faction_rep by 1.50. Lower rep-requirements than ECorp augs, so should be a priority to speed up future resets
    "ECorp", // Offers 2.26 multi worth of company_rep and major hacking stat boosts (1.51 hack / 1.54 exp / 1.43 success / 3.0 grow / 2.8 money / 1.25 speed), but high rep reqs
    "Clarke Incorporated", // Biggest boost to hacking after above factions (1.38)
    "OmniTek Incorporated", // Next big boost to hacking after above factions (1.20) (NWO is bigger, but this has lower Cha reqs.)
    "NWO", // Biggest boost to hacking after above factions (1.26)
    "Blade Industries", // Mostly redundant after Ecorp - provides remaining hack-related augs (1.10 money, 1.03 speed)
    "MegaCorp", // Offers 1 unique aug boosting all physical traits by 1.35
    "KuaiGong International", // 1.40 to agility, defense, strength
    "Fulcrum Secret Technologies", // Big boosts to company_rep and hacking, but requires high hack level to backdoor their server, so might have to be left until later
    "Four Sigma", // No unique augs, but note that if accessible early on, Fulcrum + Four Sigma is a one-two punch to get all company rep boosting augs in just 2 factions
]
// Order in which to focus on crime factions. Start with the hardest-to-earn invites, assume we will skip to next best if not achievable.
const preferredCrimeFactionOrder = ["Slum Snakes", "Tetrads", "Speakers for the Dead", "The Syndicate", "The Dark Army", "The Covenant", "Daedalus", "Netburners", "NiteSec", "The Black Hand"];
const bn3DefaultSkippedCrimeRepFactions = ["Tetrads", "Speakers for the Dead", "The Syndicate", "The Dark Army", "The Covenant"];
// Gang factions in order of ease-of-invite. If gangs are available, as we near 54K Karma to unlock gangs (as per --karma-threshold-for-gang-invites), we will attempt to get into any/all of these.
const desiredGangFactions = ["Slum Snakes", "The Syndicate", "The Dark Army", "Speakers for the Dead"];
// Previously this was needed because you couldn't work for any gang factions once in a gang, but that was changed.
const allGangFactions = ["Speakers for the Dead", "The Dark Army", "The Syndicate", "Tetrads", "Slum Snakes", "The Black Hand", "NiteSec"];

const loopSleepInterval = 5000; // 5 seconds
const infiltrationHospitalizedRetryDelay = 250;
const statusUpdateInterval = 60 * 1000; // 1 minute (outside of this, minor updates in e.g. stats aren't logged)
const checkForNewPrioritiesInterval = 10 * 60 * 1000; // 10 minutes. Interrupt whatever we're doing and check whether we could be doing something more useful.
const shortFactionRepTargetRefreshBypassEta = 15 * 60 * 1000;
const shortFactionRepTargetRefreshBypassRuns = 12;
const waitForFactionInviteTime = 30 * 1000; // The game will only issue one new invite every 25 seconds, so if you earned two by travelling to one city, might have to wait a while
const infiltrationTravelFailedLocationCooldown = 60 * 1000; // Avoid spam-retrying a location we currently cannot travel to.
const infiltrationActiveLockFile = "/Temp/work-for-factions-infiltration-active.txt";
const minAdaptiveInfiltrationDifficulty = 1.0;
const lowMoneyInfiltrationDifficulty = 2.5;
const repInfiltrationDifficultyCap = 3.35;
const cityTravelCost = 200000;
const bn8CashReserve = 25e6;
const bn8StockBackedTrainingReserve = 100e6;
const stockBackedTrainingReserve = 10e6;
const silhouetteStatDeferralMargin = 100;
const maxOptionalCombatTrainingEtaMs = 8 * 60 * 60 * 1000;
const maxCombatInviteTrainingEtaMs = 2 * 60 * 60 * 1000;
const maxFinalNeuroFluxRepTopUp = 25000;

let shouldFocus: boolean; // Whether we should focus on work or let it be backgrounded (based on whether "Neuroreceptor Management Implant" is owned, or "--no-focus" is specified)
// And a bunch of globals because managing state and encapsulation is hard.
let redPillRepRequirement: number | null = null;
let hasFocusPenalty: boolean, hasSimulacrum: boolean, hasRedPillPurchased: boolean, fulcrumHackReq: number, playerInBladeburner: boolean, wasGrafting: boolean, currentBitnode: number, bn3FirstInstallPending: boolean, shouldExitForBladeburner: boolean;
let dictSourceFiles: Record<number, number>, dictFactionFavors: Record<string, number>, dictFactionAugs: Record<string, string[]>, playerGang: string | null, mainLoopStart: number, scope: number, numJoinedFactions: number, lastTravel: number, crimeCount: number;
let currentLastAugReset = 0;
let currentLastNodeReset: number | null = null;
const benchmarkTargetSamples = new Map<string, number>();
let firstFactions: string[], skipFactions: string[], completedFactions: string[], softCompletedFactions: string[], mostExpensiveAugByFaction: Record<string, number>, mostExpensiveDesiredAugByFaction: Record<string, number>, mostExpensiveDesiredAugCostByFaction: Record<string, number>;
let neuroFluxRepReq = 0;
let companyDesiredAugs: Record<string, string[]> = {};
let companyRankingCache: { key: string; ts: number; order: string[] } | null = null;
let factionRepGoals: Record<string, FactionRepGoal[]> = {};
let parallelCompanyFaction: string | null = null;
let lastParallelCompanyCheck = 0;
let nextParallelTrainingAttempt = 0;
let scriptPid: number | "?" = "?";
let recentHospitalizedLocations: Record<string, number> = {};
let recentFactionInviteDeferrals: Record<string, number> = {};
let moneyGateStatus: MoneyGateStatus | null = null;
let lastMoneyGateStatus = "";
let lastMoneyGateStatusUpdate = 0;
let bitNodeMults: BitNodeMultiplierSnapshot;
let netburnersEligibility = { nodes: 0, levels: 0, ram: 0, cores: 0, ready: false };
let lastMoneyFallbackStatus = "";
let lastNoFactionInfiltrationTargetStatus = "";
let lastNoFactionInfiltrationTargetStatusUpdate = 0;
let lastInfiltrationConsoleStatus = "";
let lastMoneyInfiltrationConsoleStatus = "";
let observedInfiltrationRunTimeByLocation: Record<string, number> = {};
let observedInfiltrationReliability: Record<string, number> = {};
let lastNothingToDoStatus = "";
let lastNothingToDoStatusUpdate = 0;
let loopHadDeferredInvite = false;
let loopHadPrioritizeInviteSkippedRep = false;
let lastLoopHadDeferredInvite = false;

function shouldDeferSilhouette(player: PlayerSnapshot) {
    return shouldDeferSilhouettePolicy(player, options['no-company-work'], jobs, companySpecificConfigs, silhouetteStatDeferralMargin);
}

function shouldDeferNetburners(player: PlayerSnapshot) {
    return shouldDeferNetburnersPolicy(player, requiredHackByFaction["Netburners"] || 0);
}

function deferFactionInvite(ns: NS, factionName: string, message: string, cooldownMs = 5 * 60 * 1000) {
    loopHadDeferredInvite = true;
    const now = Date.now();
    const lastLog = recentFactionInviteDeferrals[factionName] ?? 0;
    if (now - lastLog >= cooldownMs) {
        recentFactionInviteDeferrals[factionName] = now;
        benchmarkWork(ns, "faction_invite_deferred", { faction: factionName, reason: message });
        ns.print(message);
    }
    return "deferred";
}

function printNothingToDoStatus(ns: NS, status: string, cooldownMs = statusUpdateInterval) {
    const now = Date.now();
    if (status == lastNothingToDoStatus && now - lastNothingToDoStatusUpdate < cooldownMs)
        return;
    lastNothingToDoStatus = status;
    lastNothingToDoStatusUpdate = now;
    ns.print(status);
}

function writeFactionWorkIdleStatus(ns: NS, resetInfo: ResetSnapshot, reason: string, detail = "") {
    benchmarkWork(ns, "faction_idle", { reason, detail });
    ns.write(factionWorkIdleStatusFile, JSON.stringify({
        reason,
        detail,
        updated: Date.now(),
        lastAugReset: resetInfo.lastAugReset,
        currentBitnode,
    }), "w");
}

// PROGRESSION-HUD-V1

function recordFocusStop(ns: NS, type: string, key: string, until: string | number) {
    const file = "/Temp/focus-stop.txt";
    const data = JSON.stringify({
        pid: ns.pid, type, key, until
    });

    if (ns.read(file) !== data) {
        ns.write(file, data, "w");
        benchmarkWork(ns, "focus_transition", { type, key, until });
    }
}

// BENCHMARK-V2: decision inputs and measured rates; telemetry is non-authoritative.
function benchmarkWork(ns: NS, event: string, fields: Record<string, unknown>) {
    try {
        writeBenchmark(ns, {
            schema: 1, event, ts: Date.now(), node: currentBitnode,
            nodeStart: currentLastNodeReset, augStart: currentLastAugReset, pid: ns.pid, ...fields
        }, "work-for-factions");
    } catch {}
}

function writeFactionRepTargetStatus(ns: NS, status: FactionRepTargetStatus): void {
    const entry = {
        ...status,
        updated: Date.now(),
        lastAugReset: currentLastAugReset,
        currentBitnode,
        pid: ns.pid,
    };
    ns.write(factionRepHashTargetFile, JSON.stringify(entry), "w");
    // Log initial observations, status/method changes and periodic progress, not every polling tick.
    try {
        const method = entry.method ?? (entry.infiltrationLocation ? "infiltration" : "unspecified");
        const key = JSON.stringify([entry.lastAugReset, entry.factionName, entry.targetRep,
            entry.status, method, entry.infiltrationLocation ?? null]);
        const prior = benchmarkTargetSamples.get(key);
        if (prior == null || entry.updated - prior >= 60000) {
            benchmarkTargetSamples.set(key, entry.updated);
            benchmarkWork(ns, "faction_work_target", { ...entry, method });
        }
    } catch {}

    let history = [];
    try {
        const parsed = JSON.parse(ns.read(factionRepTargetHistoryFile) || "[]");
        if (Array.isArray(parsed)) history = parsed;
    } catch { history = []; }
    history = history
        .filter(target => target?.lastAugReset == currentLastAugReset)
        .filter(target => !(target.factionName == entry.factionName &&
            Number(target.targetRep) == Number(entry.targetRep)));
    history.push(entry);
    history.sort((a, b) => Number(b.updated || 0) - Number(a.updated || 0));
    ns.write(factionRepTargetHistoryFile, JSON.stringify(history.slice(0, 20)), "w");
}

function exitAfterDeferredInviteOnlyPass(ns: NS) {
    if (!loopHadDeferredInvite || breakToMainLoop()) return false;
    if (loopHadPrioritizeInviteSkippedRep) return false;
    printNothingToDoStatus(ns, `INFO: Some higher-priority faction invites are deferred. ` +
        `Checking lower-priority faction work before idling.`, 5 * statusUpdateInterval);
    return false;
}

function recordMoneyGateStatus(factionName: string, requirement: number, cash: number, stockValue: number): MoneyGateStatus | undefined {
    const netWorth = cash + stockValue;
    const missing = Math.max(0, requirement - netWorth);
    if (isBn8() && moneyGateStatus?.factionName == "Daedalus" && factionName != "Daedalus")
        return;
    if (isBn8() && factionName == "Daedalus")
        return moneyGateStatus = { factionName, requirement, cash, stockValue, netWorth, missing };
    if (!moneyGateStatus || missing < moneyGateStatus.missing)
        moneyGateStatus = { factionName, requirement, cash, stockValue, netWorth, missing };
}

function printMoneyGateStatus(ns: NS): void {
    if (moneyGateStatus === null) return;
    const statusPrefix = isBn8() && moneyGateStatus.factionName == "Daedalus" ?
        `INFO: BN8 Daedalus/TRP cash push is waiting for net-worth growth.` :
        `INFO: Waiting for cash/stock growth for money-gated faction invites.`;
    const targetLabel = isBn8() && moneyGateStatus.factionName == "Daedalus" ? "Target" : "Closest";
    const status = `${statusPrefix} ${targetLabel}: "${moneyGateStatus.factionName}" needs ${formatMoney(moneyGateStatus.requirement)}; ` +
        `cash ${formatMoney(moneyGateStatus.cash)}, stock ${formatMoney(moneyGateStatus.stockValue)}, ` +
        `missing net worth ${formatMoney(moneyGateStatus.missing)}.`;
    if (status == lastMoneyGateStatus && Date.now() - lastMoneyGateStatusUpdate < 5 * statusUpdateInterval)
        return;
    lastMoneyGateStatus = status;
    lastMoneyGateStatusUpdate = Date.now();
    ns.print(`${status} Sleeping for 30 seconds.`);
}

function isCompanyInviteFaction(factionName: string): boolean {
    return preferredCompanyFactionOrder.includes(factionName) || factionName === "Silhouette";
}

function getCompanyInviteHackRequirement(factionName: string): number {
    return companyInviteHackRequirement(factionName, jobs, companySpecificConfigs);
}

function shouldDeferCompanyFaction(player: PlayerSnapshot, factionName: string): boolean {
    if (!isCompanyInviteFaction(factionName) || player.factions.includes(factionName))
        return false;
    return shouldDeferCompanyFactionPolicy(player, factionName, getCompanyInviteHackRequirement(factionName),
        options['no-company-work'], usesDaedalusVictoryPriority(currentBitnode), fulcrumHackReq);
}

function canPursueFaction(player: PlayerSnapshot, factionName: string): boolean {
    if (getPrecludingJoinedFaction(player.factions, factionName))
        return false;
    if (isBn8() && factionName != "Daedalus" && (player.factions.includes("Daedalus") || hasRedPillPurchased))
        return false;
    if (isCompanyInviteFaction(factionName) && factionName !== "Silhouette")
        return !shouldDeferCompanyFaction(player, factionName);
    if (factionName === "Silhouette")
        return !shouldDeferSilhouette(player);
    if (factionName === "Netburners")
        return !shouldDeferNetburners(player);
    return true;
}

function getPrecludingJoinedFaction(joinedFactions: string[], factionName: string): string | null | undefined {
    if (["Aevum", "Sector-12"].includes(factionName))
        return ["Chongqing", "New Tokyo", "Ishima", "Volhaven"].find(f => joinedFactions.includes(f));
    if (["Chongqing", "New Tokyo", "Ishima"].includes(factionName))
        return ["Aevum", "Sector-12", "Volhaven"].find(f => joinedFactions.includes(f));
    if (factionName == "Volhaven")
        return ["Aevum", "Sector-12", "Chongqing", "New Tokyo", "Ishima"].find(f => joinedFactions.includes(f));
    return null;
}

function shouldBypassPrioritizeInvitesForFaction(factionName: string): boolean {
    if (bn3FirstInstallPending && factionName == "Sector-12") return true;
    if (currentBitnode == 3 && factionName == "Sector-12" && !skipFactions.includes("Sector-12") &&
        (mostExpensiveAugByFaction["Sector-12"] || -1) > 0)
        return true;
    return currentBitnode == 3 && options['crime-focus'] && factionName == "Slum Snakes";
}

function shouldTreatGraftingAsBackground(factionName: string | null = null): boolean {
    return ![6,7,8].includes(currentBitnode);
}

function shouldFinishFactionRepTargetBeforePriorityRefresh(etaMs: number | null, remainingRuns: number | null): boolean {
    return (Number(etaMs) > 0 && Number(etaMs) <= shortFactionRepTargetRefreshBypassEta) ||
        (Number(remainingRuns) > 0 && Number(remainingRuns) <= shortFactionRepTargetRefreshBypassRuns);
}

export function autocomplete(data: AutocompleteData, args: string[]): string[] {
    data.flags(argsSchema);
    const lastFlag = args.length > 1 ? args[args.length - 2] : null;
    if (lastFlag == "--first" || lastFlag == "--skip")
        return factions.map(f => f.replaceAll(' ', '_')).sort();
    return [];
}

// Bit of an ugly afterthought, but this is all over the place to break out of whatever we're doing and return to the main loop.
const breakToMainLoop = () => Date.now() > mainLoopStart + checkForNewPrioritiesInterval;

/** @param {NS} ns */
export async function main(ns: NS) {
    const runOptions = getConfiguration(ns, argsSchema);
    if (!runOptions || await instanceCount(ns) > 1) return; // Prevent multiple instances of this script from being started, even with different args.
    options = runOptions; // We don't set the global "options" until we're sure this is the only running instance
    scriptPid = ns.pid;
    disableLogs(ns, ['sleep']);
    ns.rm(factionRepHashTargetFile);
    ns.rm("/Temp/focus-stop.txt");
    ns.atExit(() => ns.rm(factionRepHashTargetFile));
    log(ns, `INFO: work-for-factions.js version ${workForFactionsVersion}`, true, 'info');
    if (!options['no-tail-windows']) {
        tail(ns);
        applyTailLayout(ns);
        ns.atExit(() => ns.ui.closeTail(ns.pid));
    }

    // Reset globals whose value can persist between script restarts in weird situations
    lastTravel = crimeCount = currentBitnode = 0;
    playerInBladeburner = wasGrafting = bn3FirstInstallPending = false;
    recentHospitalizedLocations = {};
    lastMoneyFallbackStatus = lastNoFactionInfiltrationTargetStatus = "";
    lastNoFactionInfiltrationTargetStatusUpdate = 0;
    lastInfiltrationConsoleStatus = lastMoneyInfiltrationConsoleStatus = "";
    observedInfiltrationRunTimeByLocation = {};
    observedInfiltrationReliability = {};
    // Process configuration options
    firstFactions = (options['first'] || []).map(f => f.replaceAll('_', ' ')); // Factions that end up in this list will be prioritized and joined regardless of their augmentations available.
    options.skip = (options.skip || []).map(f => f.replaceAll('_', ' '));
    // Default desired-stats if none were specified
    if (options['desired-stats'].length == 0)
        options['desired-stats'] = options['crime-focus'] ? ['str', 'def', 'dex', 'agi', 'faction_rep', 'hacknet', 'crime'] :
            ['hacking', 'faction_rep', 'company_rep', 'charisma', 'hacknet', 'crime_money']
    // Default desired-augs if none were specified
    if (options['desired-augs'].length == 0)
        options['desired-augs'] = default_desired_augs;

    // Log some of the options in effect
    ns.print(`--desired-stats matching: ${options['desired-stats'].join(", ")}`);
    ns.print(`--desired-augs: ${options['desired-augs'].join(", ")}`);
    ns.print(`--max-infiltration-difficulty: ${options['max-infiltration-difficulty']} (reduced only when travel is unaffordable)`);
    if (firstFactions.length > 0) ns.print(`--first factions: ${firstFactions.join(", ")}`);
    if (options.skip.length > 0) ns.print(`--skip factions: ${options.skip.join(", ")}`);
    if (options['fast-crimes-only']) ns.print(`--fast-crimes-only`);

    // Find out whether the user can use this script
    dictSourceFiles = await getActiveSourceFiles(ns); // Find out what source files the user has unlocked
    let singularityAvailable = options['singularity-confirmed'] || 4 in dictSourceFiles;
    if (!singularityAvailable)
        return log(ns, "INFO: Skipping faction work automation because Singularity access (SF4) is not unlocked.");
    if (!(4 in dictSourceFiles))
        dictSourceFiles[4] = 3;
    else if (dictSourceFiles[4] < 3)
        log(ns, `WARNING: Singularity functions are much more expensive with lower levels of SF4 (you have SF4.${dictSourceFiles[4]}). ` +
            `You may encounter RAM issues with and have to wait until you have more RAM available to run this script successfully.`, false, 'warning');

    let loadingComplete = false; // In the event of suboptimal RAM conditions, keep trying to start until we succeed
    while (!loadingComplete) {
        try {
            await loadStartupData(ns);
            loadingComplete = true;
        } catch (err) {
            log(ns, 'WARNING: work-for-factions.js caught an unhandled error while starting up. Trying again in 5 seconds...\n' + getErrorInfo(err), false, 'warning');
            await ns.sleep(loopSleepInterval);
        }
    }

    mainLoopStart = Date.now();
    scope = 0;
    while (true) { // After each loop, we will repeat all prevous work "strategies" to see if anything new has been unlocked, and add one more "strategy" to the queue
        try {
            const loopResult = await mainLoop(ns);
            if (loopResult == "deferred-idle" || loopResult == "bladeburner-idle" || loopResult == "nothing-actionable-idle") {
                await enforceBackgroundCombatPlan(ns, null, true);
                if(loopResult!=="bladeburner-idle" && await tryIdleProgression(ns)){
                    // Poll the karma gate during the idle wait rather than leaving the crime running.
                    for(let i=0;i<6;i++){
                        await ns.sleep(5000);
                        if(ns.read(idleGangCrimeFile)&&await releaseCompletedGangCrime(ns,await getResetInfoRd(ns)))break;
                    }
                    continue;
                }
                return;
            }
        } catch (err) {
            log(ns, 'WARNING: work-for-factions.js caught an unhandled error in its main loop. Trying again in 5 seconds...\n' + getErrorInfo(err), false, 'warning');
            await ns.sleep(loopSleepInterval);
            scope--; // Cancel out work scope increasing on the next iteration.
        }
        await ns.sleep(1); // Infinite loop protection in case somehow we loop without doing any meaningful work
    }
}

/** @param {NS} ns */
async function loadStartupData(ns: NS) {
    const playerInfo = await getPlayerInfo(ns);
    currentBitnode = (await getResetInfoRd(ns)).currentNode;
    const allKnownFactions = factions.concat(playerInfo.factions.filter(f => !factions.includes(f)));
    bitNodeMults = await tryGetBitNodeMultipliers(ns);

    // Get some faction and augmentation information to decide what remains to be purchased
    dictFactionFavors = await getNsDataValidated(ns, dictCommand('ns.singularity.getFactionFavor(o)'), '/Temp/getFactionFavors.txt', allKnownFactions,
        value => parseNumberRecord(value, 'faction favors'));
    dictFactionAugs = await getNsDataValidated(ns, dictCommand('ns.singularity.getAugmentationsFromFaction(o)'), '/Temp/getAugmentationsFromFactions.txt', allKnownFactions,
        value => parseStringArrayRecord(value, 'faction augmentation lists'));
    if (dictFactionAugs[shadowsOfAnarchy])
        dictFactionAugs[shadowsOfAnarchy] = factionAugmentations(shadowsOfAnarchy).filter(a => a == soaWksHarmonizer);
    const augmentationNames = [...new Set(Object.values(dictFactionAugs).flat())];
    const dictAugRepReqs = await getNsDataValidated(ns, dictCommand('ns.singularity.getAugmentationRepReq(o)'), '/Temp/getAugmentationRepReqs.txt', augmentationNames,
        value => parseNumberRecord(value, 'augmentation reputation requirements'));
    const dictAugPrices = await getNsDataValidated(ns, dictCommand('ns.singularity.getAugmentationPrice(o)'), '/Temp/getAugmentationPrices.txt', augmentationNames,
        value => parseNumberRecord(value, 'augmentation prices'));
    const dictAugStats = await getNsDataValidated(ns, dictCommand('ns.singularity.getAugmentationStats(o)'), '/Temp/getAugmentationStats.txt', augmentationNames,
        value => parseNumberRecordRecord(value, 'augmentation stats'));
    neuroFluxRepReq = Number(dictAugRepReqs[strNF]) || 0;
    redPillRepRequirement = Number(dictAugRepReqs["The Red Pill"]) || null;
    const installedAugmentations = await getNsDataValidated(ns, `ns.singularity.getOwnedAugmentations()`, '/Temp/player-augs-installed.txt', null,
        value => parseStringArray(value, 'installed augmentations'));
    const purchasedAugmentations = await getNsDataValidated(ns, `ns.singularity.getOwnedAugmentations(true)`, '/Temp/player-augs-purchased.txt', null,
        value => parseStringArray(value, 'purchased augmentations'));
    bn3FirstInstallPending = currentBitnode == 3 && installedAugmentations.filter(aug => aug != strNF).length == 0;
    await refreshNetburnersEligibility(ns);
    // Based on what augmentations we own, we can change our own behaviour (e.g. whether to allow work to steal focus)
    hasFocusPenalty = !installedAugmentations.includes("Neuroreceptor Management Implant"); // Check if we have an augmentation that lets us not have to focus at work (always nicer if we can background it)
    shouldFocus = !options['no-focus'] && hasFocusPenalty; // Focus at work for the best rate of rep gain, unless focus activities are disabled via command line
    hasSimulacrum = installedAugmentations.includes("The Blade's Simulacrum");
    hasRedPillPurchased = purchasedAugmentations.includes("The Red Pill");

    // Find out if we're in a gang
    const gangInfo = await getGangInfo(ns);
    playerGang = gangInfo ? gangInfo.faction : null;
    if(currentBitnode===3&&playerGang&&options['crime-focus']){
        options['crime-focus']=false;
        options['prioritize-invites']=false;
        options['desired-stats']=['hacking','faction_rep'];
        ns.print("BN3: gang established; leaving crime/invite rush for hacking augmentations.");
    }
    if (playerGang && !options['disable-treating-gang-as-sole-provider-of-its-augs']) {
        // Whatever augmentations the gang provides are so easy to get from them, might as well ignore any other factions that have them.
        const gangRep = await getFactionReputation(ns, playerGang);
        const gangAugs = factionAugmentations(playerGang).filter(a => (dictAugRepReqs[a] ?? Number.NaN) <= gangRep);
        const protectedGangAugs = new Set(options['desired-augs'].filter(aug => !installedAugmentations.includes(aug)));
        ns.print(`Your gang ${playerGang} provides easy access to ${gangAugs.length} augs. Ignoring these augs from the original factions that provide them` +
            (protectedGangAugs.size > 0 ? `, except uninstalled desired augs: ${[...protectedGangAugs].join(", ")}.` : `.`));
        for (const faction of allKnownFactions.filter(f => f != playerGang)) {
            if (currentBitnode == 3 && faction == "Sector-12")
                continue;
            dictFactionAugs[faction] = factionAugmentations(faction).filter(a => !gangAugs.includes(a) || protectedGangAugs.has(a));
        }
    }

    // Treat "awaiting install" augmentations as still relevant for faction progression in the current reset.
    const isRelevantAug = (aug: string) => aug !== strNF && !installedAugmentations.includes(aug);
    const lateBn3 = (bn3VictoryPreparation(currentBitnode, new Set(installedAugmentations).size, bitNodeMults?.DaedalusAugsRequirement ?? Number.NaN) ||
        (usesDaedalusVictoryPriority(currentBitnode) && installedAugmentations.includes("The Red Pill"))) && !options['crime-focus'];
    const isDesiredAug = (aug: string) => isRelevantAug(aug) && (lateBn3 ?
        aug === 'The Red Pill' || Number(dictAugStats[aug]?.['hacking'] ?? 1) > 1 || Number(dictAugStats[aug]?.['hacking_exp'] ?? 1) > 1 :
        isDesiredFactionAugmentation(aug, dictAugStats[aug], options['desired-stats'], options['desired-augs']));

    companyDesiredAugs = Object.fromEntries(allKnownFactions.map(f => [f,factionAugmentations(f).filter(a=>isDesiredAug(a)&&!purchasedAugmentations.includes(a))]));
    factionRepGoals = Object.fromEntries(allKnownFactions.map(f => [f, (companyDesiredAugs[f] ?? []).map(name => ({
        name, requiredRep: dictAugRepReqs[name] ?? Number.NaN, cost: dictAugPrices[name] ?? Number.NaN
    }))]));
    companyRankingCache = null;
    parallelCompanyFaction = null;
    lastParallelCompanyCheck = 0;
    mostExpensiveAugByFaction = Object.fromEntries(allKnownFactions.map(f => [f,
        factionAugmentations(f).filter(isRelevantAug)
            .reduce((max, aug) => Math.max(max, augmentationRepRequirement(dictAugRepReqs, aug)), -1)]));
    //ns.print("Most expensive unowned aug by faction: " + JSON.stringify(mostExpensiveAugByFaction));
    // TODO: Detect when the most expensive aug from two factions is the same - only need it from the first one. (Update lists and remove 'afforded' augs?)
    mostExpensiveDesiredAugByFaction = Object.fromEntries(allKnownFactions.map(f => [f,
        factionAugmentations(f).filter(isDesiredAug)
            .reduce((max, aug) => Math.max(max, augmentationRepRequirement(dictAugRepReqs, aug)), -1)]));
    mostExpensiveDesiredAugCostByFaction = Object.fromEntries(allKnownFactions.map(f => [f,
        factionAugmentations(f).filter(isDesiredAug)
            .reduce((max, aug) => Math.max(max, augmentationPrice(dictAugPrices, aug)), -1)]));
    //ns.print("Most expensive desired aug by faction: " + JSON.stringify(mostExpensiveDesiredAugByFaction));

    // Filter out factions who have no augs (or tentatively filter those with no desirable augs) unless otherwise configured. The exception is
    // we will always filter the most-precluding city factions, (but not ["Chongqing", "New Tokyo", "Ishima"], which can all be joined simultaneously)
    // TODO: Think this over more. need to filter e.g. chonquing if volhaven is incomplete...
    const filterableFactions = (options['get-invited-to-every-faction'] ? ["Aevum", "Sector-12", "Volhaven"] : allKnownFactions);
    // Unless otherwise configured, we will skip factions with no remaining augmentations
    completedFactions = filterableFactions.filter(fac => mostExpensiveAugByFaction[fac] == -1);
    softCompletedFactions = filterableFactions.filter(fac => mostExpensiveDesiredAugByFaction[fac] == -1 && !completedFactions.includes(fac));
    const bn3CrimeRepSkips = currentBitnode == 3 && options['crime-focus'] && !options['get-invited-to-every-faction'] ?
        bn3DefaultSkippedCrimeRepFactions : [];
    skipFactions = options.skip.concat(bn3CrimeRepSkips).concat(cannotWorkForFactions).concat(completedFactions).filter(fac => !firstFactions.includes(fac));
    if (bn3CrimeRepSkips.length > 0)
        ns.print(`BN3 crime-focus: skipping long combat/crime faction rep grinds by default: ${bn3CrimeRepSkips.filter(f => !firstFactions.includes(f)).join(", ")}`);
    if (completedFactions.length > 0)
        ns.print(`${completedFactions.length} factions will be skipped (for having no remaining relevant augs): ${completedFactions.join(", ")}`);
    if (softCompletedFactions.length > 0)
        ns.print(`${softCompletedFactions.length} factions will initially be skipped (all desired augs purchased): ${softCompletedFactions.join(", ")}`);

    // TODO: If --prioritize-invites is set, we should have a preferred faction order that puts easiest-invites-to-earn at the front (e.g. all city factions)
    numJoinedFactions = playerInfo.factions.length;
    fulcrumHackReq = await getServerRequiredHackLevel(ns, "fulcrumassets");
}

let lastMainLoopMessage = "";

/** @param {NS} ns */
async function mainLoop(ns: NS) {
    if (inspectionPauseRemaining() > 0) { await ns.sleep(Math.min(5000, inspectionPauseRemaining())); return; }
    if (!breakToMainLoop() && !lastLoopHadDeferredInvite) scope++; // Increase scope only after a clean no-work pass.
    lastLoopHadDeferredInvite = false;
    loopHadDeferredInvite = false;
    loopHadPrioritizeInviteSkippedRep = false;
    shouldExitForBladeburner = false;
    scope = Math.min(scope, 9);
    mainLoopStart = Date.now();
    // If changing our loop scope, log a message
    const loopMessage = `INFO: Currently work scope is anything <= priority level: ${scope}`;
    if (loopMessage != lastMainLoopMessage)
        ns.print((lastMainLoopMessage = loopMessage));

    // Update information that may have changed since our last loop
    const player = await getPlayerInfo(ns);
    const resetInfo = await getResetInfoRd(ns);
    currentBitnode = resetInfo.currentNode;
    currentLastAugReset = resetInfo.lastAugReset;
    currentLastNodeReset = resetInfo.lastNodeReset;
    await releaseCompletedGangCrime(ns,resetInfo);
    const sleeveGoal=readSleeveFunding(ns);
    if(sleeveGoal){
        // Only pursue Covenant membership if still missing. Once joined, never
        // start another reputation grind while permanent purchases are pending.
        const work=await getCurrentWorkInfo(ns);
        if(!player.factions.includes("The Covenant")&&work.type!=="GRAFTING"){
            await earnFactionInvite(ns,"The Covenant");
        }else if(player.money+Math.max(0,Number(sleeveGoal.stocks))<sleeveGoal.target&&(bitNodeMults?.InfiltrationMoney||0)>0){
            const location=await pickBestMoneyInfiltrationLocation(ns,player.money,
                {fundingGap:Math.max(0,sleeveGoal.target-player.money-Number(sleeveGoal.stocks))});
            if(location&&(location.reward?.sellCash??0)>0&&!isLocationCoolingDown(location.location.name)){
                const result=await runInfiltrationRunner(ns,location.location.city,location.location.name,null,true,true,location,null,
                    work.type==="GRAFTING"?work.augmentation:null);
                recordObservedInfiltrationRunTime(location,result);
                if(result.launched)await healAfterInfiltrationIfNeeded(ns,"Covenant funding");
                if(!result.success&&result.launched)noteFailedInfiltration(location,result.reason);
            }
        }
        writeFactionWorkIdleStatus(ns,resetInfo,"bn10-sleeve-funding","Covenant permanent sleeve purchases take priority over faction reputation.");
        await ns.sleep(loopSleepInterval);
        return;
    }
    await stopBn8PaidWorkIfCashIsLow(ns, player);
    await enforceBackgroundCombatPlan(ns, player);
    // A restarted worker clears the HUD marker. Recover any orphaned gym work in
    // ordinary automated progression before selecting a new explicit activity.
    if(adaptiveBackgroundCombatEnabled()&&!readBackgroundCombatPlan(ns)&&!ns.read("/Temp/focus-stop.txt")){
        const orphan=await getCurrentWorkInfo(ns);
        if(orphan.type==="CLASS"&&typeof orphan.classType === 'string'&&typeof orphan.location === 'string'&&isGymStat(orphan.classType)){
            if(await stopMatchingBackgroundGym(ns,orphan.classType,orphan.location))
                benchmarkWork(ns,"adaptive_combat_end",{reason:"orphaned-gym-work",gymStat:orphan.classType});
        }
    }
    if (player.factions.length > numJoinedFactions) { // If we've recently joined a new faction, reset our work scope
        scope = 1; // Back to basics until we've satisfied all highest-priority work
        numJoinedFactions = player.factions.length;
    }
    // Immediately accept any outstanding faction invitations for factions we want to earn rep with soon
    // TODO: If check if we would qualify for an invite to any factions just by travelling, and do so to start earning passive rep
    const invites = await checkFactionInvites(ns);
    const invitesToAccept = options['get-invited-to-every-faction'] || options['prioritize-invites'] ?
        invites.filter(f => !skipFactions.includes(f)) :
        invites.filter(f => !skipFactions.includes(f) && !softCompletedFactions.includes(f));
    for (const invite of invitesToAccept)
        await tryJoinFaction(ns, invite);
    await closeTransientGameWindows(ns);
    // Grafting occupies focus, not infiltration. Run a dedicated safe path before
    // gang invites, training, company work or any other action that can replace it.
    const graftWork=await getCurrentWorkInfo(ns);
    if(graftWork.type==="GRAFTING"){
        wasGrafting=true;
        if(shouldTreatGraftingAsBackground()&&!options['invites-only']&&!options['get-invited-to-every-faction'])
            await tryGraftBackgroundInfiltration(ns,graftWork);
        await ns.sleep(loopSleepInterval);
        return;
    }
    // Get some information about gangs (if unlocked)
    if (2 in dictSourceFiles) {
        if (!playerGang) { // Check if we've joined a gang since our last iteration
            const gangInfo = await getGangInfo(ns);
            playerGang = gangInfo ? gangInfo.faction : null;
            // If we've only just now joined a gang, we have to reload startup data, because the augs offered by our gang faction has now changed.
            if (playerGang) {await releaseCompletedGangCrime(ns,resetInfo);await loadStartupData(ns);}
        }
        if (ns.heart.break() <= options['karma-threshold-for-gang-invites']) { // Start trying to earn gang faction invites if we're close to unlocking gangs
            if (!playerGang) {
                log(ns, `INFO: We are nearing the Karma required to unlock gangs (${formatNumberShort(ns.heart.break())} / -54K). Prioritize earning gang faction invites.`);
                for (const factionName of desiredGangFactions)
                    await earnFactionInvite(ns, factionName);
            }
        }
    }
    // If something outside of this script is stealing player focus, decide whether to allow it
    if (await isValidInterruption(ns)) {
        if (shouldExitForBladeburner) {
            writeFactionWorkIdleStatus(ns, resetInfo, "bladeburner-active", "Faction work yielded to active Bladeburner work.");
            return "bladeburner-idle";
        }
        return (await ns.sleep(loopSleepInterval));
    }
    // If we recently grafted an augmentation, it might be one that changes our behaviour, so re-load startup data
    if (wasGrafting) {
        await loadStartupData(ns);
        wasGrafting = false;
    }
    if (!shouldPrioritizeDaedalus(currentBitnode, player.factions, hasRedPillPurchased) &&
        options['infiltrate-for-money-under'] > 0 && player.money < options['infiltrate-for-money-under']) {
        await workForInfiltrationMoney(ns, options['infiltrate-for-money-under']);
        return;
    }
    await refreshNetburnersEligibility(ns);
    moneyGateStatus = null;
    if(usesDaedalusVictoryPriority(currentBitnode)&&hasRedPillPurchased&&
        !options['invites-only']&&!options['get-invited-to-every-faction']&&!options['crime-focus']){
        let plan=null;try{plan=JSON.parse(ns.read("/Temp/world-daemon-plan.txt")||"null");}catch{}
        const fresh=plan?.nodeStart===resetInfo.lastNodeReset&&plan?.augStart===resetInfo.lastAugReset&&
            Date.now()>=plan.ts&&Date.now()-plan.ts<=180000;
        if(fresh&&plan.target>0&&player.skills.hacking>=plan.target){
            writeFactionWorkIdleStatus(ns,resetInfo,"world-daemon-ready","World Daemon hacking requirement met.");
            await ns.sleep(loopSleepInterval);return;
        }
        if(fresh&&plan.mode==="finish-xp"){
            const work=await getCurrentWorkInfo(ns);
            if(!(work.type==="CLASS"&&work.classType==="Algorithms"))
                await study(ns,shouldFocus,"Algorithms",null,"Hack ≥ "+plan.target);
            writeFactionWorkIdleStatus(ns,resetInfo,"world-daemon-xp","Final hacking XP rush.");
            await ns.sleep(loopSleepInterval);return;
        }
        if(fresh&&plan.resetApproved){
            writeFactionWorkIdleStatus(ns,resetInfo,"world-daemon-reset","Hacking multiplier batch approved.");
            await ns.sleep(loopSleepInterval);return;
        }
        // Limit this stage to reachable, affordable hacking upgrades. Do not
        // fall through to the generic all-faction / combat-invite grind.
        const wealth=player.money+await getStocksValue(ns);
        const budget=Math.max(0,wealth-(Number(ns.read("reserve.txt"))||0));
        const candidates=Object.keys(factionRepGoals).filter(f=>!skipFactions.includes(f)&&
            (factionRepGoals[f]||[]).some(g=>g.cost<=budget)&&canPursueFaction(player,f)&&
            (player.factions.includes(f)||(!options['no-company-work']||!isCompanyInviteFaction(f)))&&
            (f!=="Daedalus"||player.factions.includes(f)||wealth>=100e9));
        candidates.sort((a,b)=>Number(player.factions.includes(b))-Number(player.factions.includes(a))||
            Math.min(...(factionRepGoals[a]??[]).filter(g=>g.cost<=budget).map(g=>g.requiredRep))-
            Math.min(...(factionRepGoals[b]??[]).filter(g=>g.cost<=budget).map(g=>g.requiredRep)));
        for(const faction of candidates){
            if(breakToMainLoop())return;
            if(await workForSingleFaction(ns,faction))return;
        }
        if((bitNodeMults.InfiltrationMoney||0)>0){
            await workForInfiltrationMoney(ns,player.money+1e9);return;
        }
        writeFactionWorkIdleStatus(ns,resetInfo,"world-daemon-funding","Waiting for affordable hacking multiplier upgrades.");
        await ns.sleep(loopSleepInterval);return;
    }

    // Once Daedalus is joined, the ordinary hacking victory path takes precedence.
    if (shouldPrioritizeDaedalus(currentBitnode, (await getPlayerInfo(ns)).factions, hasRedPillPurchased)) {
        await workForSingleFaction(ns, "Daedalus", true);
        await ns.sleep(loopSleepInterval);
        return;
    }

    // Remove Fulcrum from our "EarlyFactionOrder" if hack level is insufficient to backdoor their server
    let priorityFactions = bn3FirstInstallPending || !options['crime-focus'] ? preferredEarlyFactionOrder.slice() : preferredCrimeFactionOrder.slice();
    if (bn3FirstInstallPending)
        ns.print(`BN3 first-install mode: prioritizing Sector-12 for the fastest first augmentation before crime/gang faction setup.`);
    if (player.skills.hacking < fulcrumHackReq - 10) { // Assume that if we're within 10, we'll get there by the time we've earned the invite
        const fulcrumIdx = priorityFactions.findIndex(c => c == "Fulcrum Secret Technologies")
        if (fulcrumIdx !== -1) {
            priorityFactions.splice(fulcrumIdx, 1);
            ns.print(`Fulcrum faction server requires ${fulcrumHackReq} hack, so removing from our initial priority list for now.`);
        }
    } // TODO: Otherwise, if we get Fulcrum, we have no need for a couple other company factions
    // If we're in BN 10, we can purchase special Sleeve-related things from the Covenant, so we should always try join it
    if (currentBitnode == 10 && !priorityFactions.includes("The Covenant") &&
        !completedFactions.includes("The Covenant") && !softCompletedFactions.includes("The Covenant")) {
        priorityFactions.push("The Covenant");
        ns.print(`We're in BN10, which means we should add The Covenant to our priority faction list, so you can purchase sleeves and sleeve memory.`);
    }
    if (shouldDeferSilhouette(player))
        priorityFactions = priorityFactions.filter(f => f != "Silhouette");

    // Strategy 1: Tackle a consolidated list of desired faction order, interleaving simple factions and megacorporations
    const shouldPinSector12 = currentBitnode == 3 && !skipFactions.includes("Sector-12") &&
        (mostExpensiveAugByFaction["Sector-12"] || -1) > 0;
    const pinnedFirstFactions = bn3FirstInstallPending || shouldPinSector12 || (!options['crime-focus'] && !skipFactions.includes("Sector-12")) ?
        ["Sector-12"].concat(firstFactions.filter(f => f != "Sector-12")) : firstFactions;
    let factionWorkOrder = pinnedFirstFactions.concat(priorityFactions.filter(f => // Remove factions from our initial "work order" if we've bought all desired augmentations.
        !pinnedFirstFactions.includes(f) && !skipFactions.includes(f) && !softCompletedFactions.includes(f) && canPursueFaction(player, f)));
    // BN3 after establishing a gang: work joined hacking factions before
    // long company unlocks, rather than ordering by cheap combat augmentations.
    if(currentBitnode===3&&playerGang&&!hasRedPillPurchased){
        const fast=["Daedalus","BitRunners","The Black Hand","NiteSec"].filter(f=>!skipFactions.includes(f)&&!softCompletedFactions.includes(f)&&canPursueFaction(player,f)&&
            (player.factions.includes(f)||(f!=="Daedalus"&&player.skills.hacking>=(requiredHackByFaction[f]||0))));
        factionWorkOrder=[...new Set([...fast,...factionWorkOrder])];
    }
    // Work already accessible factions before expensive new employment unlocks.
    // Explicit user priorities and specialist node policies are unchanged.
    if (useCompanyUnlockRanking()) {
        const isLockedCompany = (f: string) => preferredCompanyFactionOrder.includes(f) &&
            !player.factions.includes(f) && !pinnedFirstFactions.includes(f);
        const locked = factionWorkOrder.filter(isLockedCompany);
        // Ranking is deferred until company work is actually reached below.
        factionWorkOrder = factionWorkOrder.filter(f=>!isLockedCompany(f)).concat(locked);
    }
    for (let index=0; index<factionWorkOrder.length; index++) {
        if (breakToMainLoop()) break;
        let faction = factionWorkOrder[index];
        if (faction === undefined) continue;
        if (useCompanyUnlockRanking() && preferredCompanyFactionOrder.includes(faction) &&
            !player.factions.includes(faction) && !pinnedFirstFactions.includes(faction)) {
            const rest = factionWorkOrder.slice(index);
            const ranked = await orderCompanyUnlocks(ns, player, rest);
            factionWorkOrder.splice(index,rest.length,...ranked);
            faction = factionWorkOrder[index];
            if (faction === undefined) continue;
        }
        if (breakToMainLoop()) break; // Only continue on to the next faction if it isn't time for a high-level update.
        let earnedNewFactionInvite = false;
        if (!options['no-company-work'] && preferredCompanyFactionOrder.includes(faction)) // If this is a company faction, we need to work for the company first
            earnedNewFactionInvite = !!(await workForMegacorpFactionInvite(ns, faction, true));
        // If new work was done for a company or their faction, restart the main work loop to see if we've since unlocked a higher-priority faction in the list
        if (earnedNewFactionInvite || await workForSingleFaction(ns, faction)) {
            scope--; // De-increment scope so that effecitve scope doesn't increase on the next loop (i.e. it will be incremented back to what it is now)
            return;
        }
    }
    if (exitAfterDeferredInviteOnlyPass(ns)) return "deferred-idle";
    if (scope <= 1 || breakToMainLoop()) return;

    // Strategy 2: Grind XP with all priority factions that are joined or can be joined, until every single one has desired REP
    if (await workForFirstActionableFaction(ns, factionWorkOrder, faction => workForSingleFaction(ns, faction)))
        return;
    if (exitAfterDeferredInviteOnlyPass(ns)) return "deferred-idle";
    if (scope <= 2 || breakToMainLoop()) return;

    // Strategy 3: Work for any megacorporations not yet completed to earn their faction invites. Once joined, we don't lose these factions on reset.
    let megacorpFactions = preferredCompanyFactionOrder.filter(f => !skipFactions.includes(f) && canPursueFaction(player, f));
    if (useCompanyUnlockRanking()) megacorpFactions = await orderCompanyUnlocks(ns, await getPlayerInfo(ns), megacorpFactions);
    if (!options['no-company-work'])
        await workForAllMegacorps(ns, megacorpFactions, false);
    if (exitAfterDeferredInviteOnlyPass(ns)) return "deferred-idle";
    if (scope <= 3 || breakToMainLoop()) return;

    // Strategy 4: Work for megacorps again, but this time also work for the company factions once the invite is earned
    if (!options['no-company-work'])
        await workForAllMegacorps(ns, megacorpFactions, true);
    if (exitAfterDeferredInviteOnlyPass(ns)) return "deferred-idle";
    if (scope <= 4 || breakToMainLoop()) return;

    // Strategies 5+ now work towards getting an invite to *all factions in the game*
    let joinedFactions = player.factions; // In case our hard-coded list of factions is missing anything, merge it with the list of all factions
    let knownFactions = factions.concat(joinedFactions.filter(f => !factions.includes(f)));
    let allIncompleteFactions = knownFactions.filter(f => !skipFactions.includes(f) && !completedFactions.includes(f) && canPursueFaction(player, f))
        .sort((a, b) => (mostExpensiveAugByFaction[a] ?? Number.POSITIVE_INFINITY) - (mostExpensiveAugByFaction[b] ?? Number.POSITIVE_INFINITY)); // sort by least-expensive final aug (correlated to easiest faction-invite requirement)
    // Preserve the faction work order we've decided on previously, and only use the above sort order for every other faction added on to the end
    let allFactionsWorkOrder = factionWorkOrder.filter(f => allIncompleteFactions.includes(f))
        .concat(allIncompleteFactions.filter(f => !factionWorkOrder.includes(f)));
    // Strategy 5: For *all factions in the game*, try to earn an invite and work for rep until we can afford the most-expensive *desired* aug.
    if (await workForFirstActionableFaction(ns, allFactionsWorkOrder.filter(f => !softCompletedFactions.includes(f)), faction => workForSingleFaction(ns, faction)))
        return;
    if (exitAfterDeferredInviteOnlyPass(ns)) return "deferred-idle";
    if (scope <= 5 || breakToMainLoop()) return;

    // Strategy 6: Revisit factions whose active policy still calls for a full buyout.
    // For this, we reverse the order of non-priority factions (ones with augs costing the most-rep to least) since these take the most time to grind.
    const allowsFullBuyout = (faction: string) => !usesIncrementalFactionRepTargets(currentBitnode, options, faction);
    const fullBuyoutOrder = allFactionsWorkOrder.filter(allowsFullBuyout);
    let allFactionsWorkOrderReversed = factionWorkOrder.filter(f => allIncompleteFactions.includes(f))
        .concat(allIncompleteFactions.reverse().filter(f => !factionWorkOrder.includes(f))).filter(allowsFullBuyout);
    if (await workForFirstActionableFaction(ns, allFactionsWorkOrderReversed, faction => workForSingleFaction(ns, faction, false, true))) // ForceBestAug = true
        return;
    if (exitAfterDeferredInviteOnlyPass(ns)) return "deferred-idle";
    if (scope <= 6 || breakToMainLoop()) return;

    // Strategy 7: Next, revisit all factions and grind XP until we can afford the most expensive aug on this install.
    if (await workForFirstActionableFaction(ns, fullBuyoutOrder, faction => workForSingleFaction(ns, faction, true, true))) // ForceBestAug = true
        return;
    if (exitAfterDeferredInviteOnlyPass(ns)) return "deferred-idle";
    if (scope <= 7 || breakToMainLoop()) return;

    // Strategy 8: Final rep pass with forceRep enabled so already-joined factions are not skipped by any earlier heuristic.
    if (await workForFirstActionableFaction(ns, fullBuyoutOrder, faction => workForSingleFaction(ns, faction, false, true, true))) // ForceRep = true
        return;
    if (exitAfterDeferredInviteOnlyPass(ns)) return "deferred-idle";
    if (scope <= 8 || breakToMainLoop()) return;

    // Strategy 9: Busy ourselves for a while longer, then loop to see if there anything more we can do for the above factions
    let factionsWeCanWorkFor = joinedFactions.filter(f => !options.skip.includes(f) && !cannotWorkForFactions.includes(f) &&
        !passiveInfiltrationFactions.includes(f) && f != playerGang);
    let foundWork = false;
    const factionsNeedingMoreRep = factionsWeCanWorkFor
        .filter(f => allowsFullBuyout(f) && (mostExpensiveAugByFaction[f] || -1) > 0)
        .sort((a, b) => (dictFactionFavors[b] || 0) - (dictFactionFavors[a] || 0));
    // If there is still a relevant non-NeuroFlux aug to unlock somewhere, do a little extra work there.
    if (factionsNeedingMoreRep.length > 0 && !options['crime-focus']) { // Unless we've been asked to prioritize crime (e.g. for Karma)
        const mostFavorFaction = factionsNeedingMoreRep[0];
        if (mostFavorFaction) {
            let currentRep = await getFactionReputation(ns, mostFavorFaction);
        let targetRep = Math.min(mostExpensiveAugByFaction[mostFavorFaction] ?? Number.POSITIVE_INFINITY, 1000 + currentRep * 1.05); // Grow rep by ~5%, but never past the last relevant aug.
            if (targetRep > currentRep) {
                ns.print(`INFO: All useful work nearly complete. Grinding up to ${formatNumberShort(targetRep)} rep ` +
                    `with highest-favor useful faction: ${mostFavorFaction} (${(dictFactionFavors[mostFavorFaction] || 0).toFixed(2)} favor)`);
                foundWork = (await workForSingleFaction(ns, mostFavorFaction, false, false, targetRep)) === true;
            }
        }
    }
    if (!foundWork) {
        const nfTopUp = await getFinalNeuroFluxRepTopUp(ns, factionsWeCanWorkFor);
        if (nfTopUp) {
            ns.print(`INFO: No concrete faction work remains. Doing short final ${strNF} rep top-up with ` +
                `${nfTopUp.faction}: ${formatNumberShort(nfTopUp.currentRep)} -> ${formatNumberShort(nfTopUp.targetRep)} ` +
                `(missing ${formatNumberShort(nfTopUp.repGap)}, cap ${formatNumberShort(maxFinalNeuroFluxRepTopUp)}).`);
            foundWork = (await workForSingleFaction(ns, nfTopUp.faction, true, false, nfTopUp.targetRep)) === true;
        }
    }
    if (!foundWork) { // If our hands are tied, wait and re-check later rather than farming money with no explicit target.
        if (allIncompleteFactions.length == 0 && factionsNeedingMoreRep.length == 0)
            ns.print(`INFO: Nothing to do. All relevant factions are already complete or intentionally skipped. Sleeping for 30 seconds.`);
        else if (moneyGateStatus)
            printMoneyGateStatus(ns);
        else
            printNothingToDoStatus(ns, `INFO: Nothing actionable for faction work right now. Waiting 30 seconds for ` +
                `background hacking/money/invite progress before daemon retries.`);
        writeFactionWorkIdleStatus(ns, resetInfo, "nothing-actionable", "No actionable faction work remains right now.");
        return "nothing-actionable-idle";
    }
    if (scope <= 9) scope--; // Cap the 'scope' value from increasing perpetually when we're on our last strategy
}

async function getFinalNeuroFluxRepTopUp(ns: NS, candidateFactions: string[]) {
    if (isNeuroFluxLeftoverPolicy(currentBitnode) || currentBitnode == 8 || options['crime-focus'] || options['invites-only']) return null;
    const nfRepReq = neuroFluxRepReq;
    if (!Number.isFinite(nfRepReq) || nfRepReq <= 0) return null;
    const candidates = [];
    for (const faction of candidateFactions) {
        if (!dictFactionAugs[faction]?.includes(strNF)) continue;
        const currentRep = await getFactionReputation(ns, faction);
        const repGap = nfRepReq - currentRep;
        if (repGap <= 0 || repGap > maxFinalNeuroFluxRepTopUp) continue;
        candidates.push({ faction, currentRep, targetRep: nfRepReq, repGap, favor: dictFactionFavors[faction] || 0 });
    }
    return candidates.sort((a, b) => a.repGap - b.repGap || b.favor - a.favor || a.faction.localeCompare(b.faction))[0] || null;
}

async function workForFirstActionableFaction(ns: NS, factionOrder: string[], workFn: (faction: string) => Promise<unknown>): Promise<boolean> {
    for (const faction of factionOrder) {
        if (breakToMainLoop()) return false;
        if (await workFn(faction)) {
            scope--; // Keep the next loop at the same strategy level and restart from the top of the ordered list.
            return true;
        }
    }
    return false;
}

// Ram-dodging helper, runs a command for all items in a list and returns a dictionary.
const dictCommand = (command: string) => `Object.fromEntries(ns.args.map(o => [o, ${command}]))`;

function isBn8(): boolean {
    return currentBitnode == 8;
}

function hasBn8CashBuffer(player: Pick<PlayerSnapshot, 'money'>, additionalSpend = 0): boolean {
    return !isBn8() || player.money - additionalSpend >= bn8CashReserve;
}

/** @param {NS} ns */
async function stopBn8PaidWorkIfCashIsLow(ns: NS, player: PlayerSnapshot | null = null): Promise<boolean> {
    if (!isBn8()) return false;
    player = player || await getPlayerInfo(ns);
    if (player.money >= bn8CashReserve) return false;
    const currentWork = await getCurrentWorkInfo(ns);
    if (currentWork?.type != "CLASS") return false;
    await stop(ns);
    log(ns, `WARNING: Stopped paid training/studying in BN8 because cash fell below ${formatMoney(bn8CashReserve)} ` +
        `(current ${formatMoney(player.money)}).`, false, 'warning');
    return true;
}

const requiredMoneyByFaction: Record<string, number> = {
    "Tian Di Hui": 1E6, "Sector-12": 15E6, "Chongqing": 20E6, "New Tokyo": 20E6, "Ishima": 30E6, "Aevum": 40E6, "Volhaven": 50E6,
    "Slum Snakes": 1E6, "Silhouette": 15E6, "The Syndicate": 10E6, "The Covenant": 75E9, "Daedalus": 100E9, "Illuminati": 150E9
};
const requiredBackdoorByFaction: Record<string, string> = { "CyberSec": "CSEC", "NiteSec": "avmnite-02h", "The Black Hand": "I.I.I.I", "BitRunners": "run4theh111z", "Fulcrum Secret Technologies": "fulcrumassets" };
const requiredHackByFaction: Record<string, number> = { "Tian Di Hui": 50, "Netburners": 80, "Speakers for the Dead": 100, "The Syndicate": 200, "The Dark Army": 300, "The Covenant": 850, "Daedalus": 2500, "Illuminati": 1500 };
const requiredCombatByFaction: Record<string, number> = { "Slum Snakes": 30, "Tetrads": 75, "Speakers for the Dead": 300, "The Syndicate": 200, "The Dark Army": 300, "The Covenant": 850, "Daedalus": 1500, "Illuminati": 1200 };
const requiredKarmaByFaction: Record<string, number> = { "Slum Snakes": 9, "Tetrads": 18, "Silhouette": 22, "Speakers for the Dead": 45, "The Dark Army": 45, "The Syndicate": 90 };
const requiredKillsByFaction: Record<string, number> = { "Speakers for the Dead": 30, "The Dark Army": 5 };
const reqHackingOrCombat = ["Daedalus"]; // Special case factions that require only hacking or combat stats, not both
const levelMultiplierKeyByStat: Record<string, keyof BitNodeMultiplierSnapshot> = {
    hacking: 'HackingLevelMultiplier', strength: 'StrengthLevelMultiplier', defense: 'DefenseLevelMultiplier',
    dexterity: 'DexterityLevelMultiplier', agility: 'AgilityLevelMultiplier', charisma: 'CharismaLevelMultiplier',
};

// Establish some helper functions used to determine how fast we can train a stat
const title = (s: string) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s; // Annoyingly bitnode multis capitalize the first letter physical stat name
/** Return the product of all multipliers affecting training the specified stat.
 * @param {Player} player @param {string} stat @param {number} trainingBitnodeMult */
function heuristic(player: PlayerSnapshot, stat: string, trainingBitnodeMult: number): number {
    const levelMultiplierKey = levelMultiplierKeyByStat[stat];
    const levelMultiplier = levelMultiplierKey === undefined ? Number.NaN : bitNodeMults[levelMultiplierKey] ?? Number.NaN;
    const statMultiplier = player.mults[stat];
    const expMultiplier = player.mults[`${stat}_exp`];
    return Math.sqrt((statMultiplier ?? Number.NaN) * levelMultiplier * (expMultiplier ?? Number.NaN) * trainingBitnodeMult);
}
/** A heuristic for how long it'll take to train the specified stat via Crime. @param {Player} player @param {string} stat @param */
const crimeHeuristic = (player: PlayerSnapshot, stat: string) => heuristic(player, stat, bitNodeMults.CrimeExpGain); // When training with crime
/** A heuristic for how long it'll take to train the specified stat via Class or Gym. @param {Player} player @param {string} stat @param */
const classHeuristic = (player: PlayerSnapshot, stat: string) => heuristic(player, stat, bitNodeMults.ClassGymExpGain); // When training in university

/** @param {NS} ns */
async function refreshNetburnersEligibility(ns: NS) {
    const [nodeCount, totalLevels, totalRam, totalCores] = await getNsDataValidated(ns,
        '(() => {' +
        'const nodes = [...Array(ns.hacknet.numNodes()).keys()].map(i => ns.hacknet.getNodeStats(i));' +
        'return [nodes.length, ...nodes.reduce(([l, r, c], s) => [l + s.level, r + s.ram, c + s.cores], [0, 0, 0])];' +
        '})()',
        '/Temp/hacknet-Netburners-stats.txt', null, value => parseNumberTuple4(value, 'Hacknet eligibility'));
    netburnersEligibility = {
        nodes: nodeCount,
        levels: totalLevels,
        ram: totalRam,
        cores: totalCores,
        ready: nodeCount > 0 && totalLevels >= 100 && totalRam >= 8 && totalCores >= 4,
    };
}

/** @param {NS} ns */
async function earnFactionInvite(ns: NS, factionName: string) {
    let player = await getPlayerInfo(ns);
    const joinedFactions = player.factions;
    if (joinedFactions.includes(factionName)) return true;
    if (!canPursueFaction(player, factionName)) {
        if (factionName == "Silhouette" && options['no-company-work'])
            return ns.print(`Deferring faction "Silhouette" because --no-company-work prevents earning its invite.`);
        if (isCompanyInviteFaction(factionName) && factionName !== "Silhouette") {
            const requiredHack = getCompanyInviteHackRequirement(factionName);
            if (options['no-company-work'])
                return ns.print(`Deferring faction "${factionName}" because --no-company-work prevents earning its invite.`);
            return ns.print(`Deferring faction "${factionName}" until hack level is at least ${requiredHack} ` +
                `so company work can start immediately (current Hack ${player.skills.hacking}).`);
        }
        if (factionName == "Silhouette") {
            const maxCompanyStatModifier = Math.max(...companySpecificConfigs.map(c => c.statModifier || 0));
            const requiredHack = Math.max(...jobs.flatMap(job => job.reqHck).filter(req => req > 0)) + maxCompanyStatModifier;
            const requiredCha = Math.max(...jobs.flatMap(job => job.reqCha).filter(req => req > 0)) + maxCompanyStatModifier;
            return ns.print(`Deferring faction "Silhouette" until we're closer to executive company requirements. ` +
                `Need roughly Hack ${requiredHack - silhouetteStatDeferralMargin}+ and Cha ${requiredCha - silhouetteStatDeferralMargin}+ ` +
                `(current Hack ${player.skills.hacking}, Cha ${player.skills.charisma}).`);
        }
        if (factionName == "Netburners") {
            const requiredHack = requiredHackByFaction["Netburners"] || 0;
            if (player.skills.hacking < requiredHack)
                return deferFactionInvite(ns, factionName, `Deferring faction "Netburners" until hack level is at least ${requiredHack} ` +
                    `(current Hack ${player.skills.hacking}).`);
        }
    }
    var invitations = await checkFactionInvites(ns);
    if (invitations.includes(factionName))
        return await tryJoinFaction(ns, factionName);

    // Avoid spending focus on impossible Daedalus invitations while useful augs remain uninstalled.
    if (factionName === "Daedalus" && usesRedPillPriority(currentBitnode) && !hasRedPillPurchased) {
        let installed: number | null = null;
        try {
            installed = await getNsDataValidated(ns,
                '(() => { const m=ns.getResetInfo().ownedAugs; return m instanceof Map ? m.size : new Set(ns.singularity.getOwnedAugmentations()).size; })()',
                '/Temp/work-for-factions-daedalus-count-v2.txt', null, value => parseNumber(value, 'installed augmentation count'));
        } catch {}
        const plan = evaluateDaedalusEligibility({ installed, required: bitNodeMults.DaedalusAugsRequirement,
            skills: player.skills, cash: player.money });
        if (plan.action === "augmentations")
            return deferFactionInvite(ns, factionName, "Daedalus: " + plan.missing +
                " more installed augmentations needed; continuing other faction work.");
        if (plan.action === "join")
            return await waitForFactionInvite(ns, factionName);
        // The normal money gate below records the cash shortfall for existing money-infiltration fallback.
    }

    // Can't join certain factions for various reasons
    let reasonPrefix = `Cannot join faction "${factionName}" because`;
    let precludingFaction;
    if (precludingFaction = getPrecludingJoinedFaction(joinedFactions, factionName))
        return ns.print(`${reasonPrefix} precluding faction "${precludingFaction}"" has been joined.`);
    let requirement: number | undefined;
    // See if we can take action to earn an invite for the next faction under consideration
    let workedForInvite = false;
    // If committing crimes can help us join a faction - we know how to do that
    let doCrime = false;
    let currentNegativeKarma = -ns.heart.break();
    // Check the entire mandatory combat route before spending focus on even one crime.
    // Existing invites are already accepted above. Daedalus has an alternative hacking route.
    const mandatoryCombat = reqHackingOrCombat.includes(factionName) ? 0 : (requiredCombatByFaction[factionName] || 0);
    const killGap = Math.max(0, (requiredKillsByFaction[factionName] || 0) - player.numPeopleKilled);
    const karmaGap = Math.max(0, (requiredKarmaByFaction[factionName] || 0) - currentNegativeKarma);
    const explicitlyPrioritized = firstFactions.includes(factionName) || options['invites-only'] || options['get-invited-to-every-faction'];
    const syndicatePriority = factionName === "The Syndicate" && syndicatePriorityEnabled();
    // Keep BN10's ordinary one-hour default unless the operator configured a different budget.
    const inviteBudgetMs = getFactionInviteBudgetMs(currentBitnode, options['max-faction-invite-minutes'],
        explicitlyPrioritized && !syndicatePriority);
    if (syndicatePriority) {
        if (player.jobs?.['CIA'] || player.jobs?.['NSA'])
            return deferFactionInvite(ns, factionName, "The Syndicate: CIA/NSA employment blocks the invitation; not quitting automatically.");
        if (await activeCompanyResetHold(ns, await getCurrentWorkInfo(ns)))
            return deferFactionInvite(ns, factionName, "The Syndicate: honoring an active company reset hold.");
    }
    if (mandatoryCombat > 0) {
        const combatMs = getCombatTrainingAssessment(player, mandatoryCombat).plan.sequentialEtaMs;
        const hackRequired = requiredHackByFaction[factionName] || 0;
        const hackBlocked = hackRequired > player.skills.hacking &&
            (options['no-studying'] || classHeuristic(player, 'hacking') < hackRequired / options['training-stat-per-multi-threshold']);
        const crimeBlocked = (killGap > 0 || karmaGap > 0) && options['no-crime'];
        let crimeMs: number | null = 0;
        // When combat is already ready, estimate expected crime time at current success rate.
        // Otherwise future crime chance and overlap with combat XP are unknown: do not invent them.
        if (combatMs === 0 && (killGap > 0 || karmaGap > 0) && !crimeBlocked) {
            try {
                const crime = await getNsDataValidated(ns,
                    '({ stats: ns.singularity.getCrimeStats("Homicide"), chance: ns.singularity.getCrimeChance("Homicide") })',
                    '/Temp/faction-invite-crime-eta.txt', null, value => {
                        if (!isRecord(value) || typeof value['chance'] !== 'number') throw new Error('The dynamic crime estimate has an invalid shape.');
                        return { stats: parseInviteCrimeStats(value['stats']), chance: value['chance'] };
                    });
                crimeMs = estimateInviteCrimeMs(killGap, karmaGap, crime.stats, crime.chance);
            } catch { crimeMs = null; }
        }
        const assessment = assessMandatoryInvite({combatMs, crimeMs, hackBlocked, crimeBlocked, budgetMs: inviteBudgetMs});
        if (assessment.defer) {
            const fmt = (ms: number | null) => ms == null ? "unknown" : Number.isFinite(ms) ? formatDuration(ms) : "unreachable at current rates";
            return deferFactionInvite(ns, factionName,
                `Deferring faction "${factionName}" before training/crime: ${assessment.reason}; gym ETA ${fmt(combatMs)}, ` +
                `crime ETA ${combatMs > 0 && (killGap > 0 || karmaGap > 0) ? "unknown until combat improves" : fmt(crimeMs)}, ` +
                `kills remaining ${killGap}, karma remaining ${karmaGap}, hack ${player.skills.hacking}/${hackRequired}, ` +
                `focus budget ${formatDuration(inviteBudgetMs)}. Will reconsider as skills/multipliers improve.`);
        }
    }
    if ((requirement = requiredKarmaByFaction[factionName]) && currentNegativeKarma < requirement) {
        ns.print(`${reasonPrefix} you have insufficient Karma. Need: -${requirement}, Have: -${currentNegativeKarma}`);
        doCrime = true;
    }
    if ((requirement = requiredKillsByFaction[factionName]) && player.numPeopleKilled < requirement) {
        ns.print(`${reasonPrefix} you have insufficient kills. Need: ${requirement}, Have: ${player.numPeopleKilled}`);
        doCrime = true;
    }
    // Check on physical stat requirements
    const physicalStats: CombatStat[] = ["strength", "defense", "dexterity", "agility"];
    // Check which stats need to be trained up
    requirement = requiredCombatByFaction[factionName] ?? 0;
    let deficientStats = !requirement || (factionName === "Daedalus" && player.skills.hacking >= 2500) ? [] : physicalStats.map(stat => ({ stat, value: player.skills[stat] })).filter(stat => stat.value < (requirement ?? 0));
    const hackHeuristic = classHeuristic(player, 'hacking');
    const crimeHeuristics: Record<CombatStat, number> = {
        strength: crimeHeuristic(player, 'strength'), defense: crimeHeuristic(player, 'defense'),
        dexterity: crimeHeuristic(player, 'dexterity'), agility: crimeHeuristic(player, 'agility'),
    };
    // Hash for special-case factions (just 'Daedalus' for now) requiring *either* hacking *or* combat
    const isHackingOrCombatFaction = reqHackingOrCombat.includes(factionName);
    let optionalCombatTraining: ReturnType<typeof getCombatTrainingAssessment> | null = null;
    if (isHackingOrCombatFaction && deficientStats.length > 0)
        optionalCombatTraining = getCombatTrainingAssessment(player, requirement);
    const optionalCombatTrainingTooLong = optionalCombatTraining &&
        shouldDeferOptionalCombatTraining(factionName, optionalCombatTraining.plan);
    if (isHackingOrCombatFaction && deficientStats.length > 0 && (
        optionalCombatTrainingTooLong ||
        // Compare roughly how long it will take to train up our hacking stat
        ((requiredHackByFaction[factionName] ?? 0) - player.skills.hacking) / hackHeuristic <
        // To the slowest time it will take to train up our deficient physical stats
        Math.min(...deficientStats.map(s => ((requiredCombatByFaction[factionName] ?? 0) - s.value) / crimeHeuristics[s.stat])))) {
        if (optionalCombatTrainingTooLong && optionalCombatTraining)
            deferFactionInvite(ns, factionName, `Deferring optional combat route for "${factionName}": gym training ETA ` +
                `${formatDuration(optionalCombatTraining.plan.sequentialEtaMs)} exceeds practical threshold ` +
                `${formatDuration(maxOptionalCombatTrainingEtaMs)}. Continuing toward hacking invite path instead.`);
        else
            ns.print(`Ignoring combat requirement for ${factionName} as we are more likely to unlock them via hacking stats.`);
    }
    else if (deficientStats.length > 0) {
        const needsKills = (requiredKillsByFaction[factionName] || 0) > player.numPeopleKilled;
        const needsKarma = (requiredKarmaByFaction[factionName] || 0) > currentNegativeKarma;
        const combatRequirement = requirement ?? 0;
        const maxCombatGap = Math.max(...deficientStats.map(s => combatRequirement - s.value));
        const deferCombatGap = Math.max(25, Math.floor(combatRequirement * 0.15));
        const combatTraining = getCombatTrainingAssessment(player, combatRequirement);
        const combatStatsSummary = physicalStats.map(s => `${s.slice(0, 3)}: ${player.skills[s]}`).join(", ");
        if (!Number.isFinite(combatTraining.plan.sequentialEtaMs) ||
            combatTraining.plan.sequentialEtaMs > inviteBudgetMs)
            return deferFactionInvite(ns, factionName, `Deferring faction "${factionName}" invite because combat gym training is too early. ` +
            `Need ${combatRequirement} of each; have ${combatStatsSummary}; largest gap ${maxCombatGap}; ETA ` +
                `${formatDuration(combatTraining.plan.sequentialEtaMs)} exceeds practical threshold ` +
                `${formatDuration(inviteBudgetMs)}. Background hacking/augmentations should improve this.`);
        ns.print(`${reasonPrefix} you have insufficient combat stats. Need: ${combatRequirement} of each, Have ${combatStatsSummary}. ` +
            `Gym ETA ${formatDuration(combatTraining.plan.sequentialEtaMs)}.`);
        if (options['prioritize-invites'] && !needsKills && !needsKarma && maxCombatGap > deferCombatGap)
            { ns.print(`Deferring faction "${factionName}" invite because only combat training remains and the gap is still large ` +
                `(${maxCombatGap} levels, threshold ${deferCombatGap}, gym ETA ${formatDuration(combatTraining.plan.sequentialEtaMs)}) ` +
                `while --prioritize-invites is enabled.`); return false; }
        if (syndicatePriority && !needsKills) {
            // Combat first: sleeves can earn karma concurrently and infiltration can preserve gym work.
            workedForInvite = await trainCombatStatsUpTo(ns, combatRequirement, factionName);
            if (breakToMainLoop()) return false;
            player = await getPlayerInfo(ns);
            if (physicalStats.some(stat => player.skills[stat] < combatRequirement))
                return deferFactionInvite(ns, factionName, "The Syndicate: combat training interrupted; will reassess.");
            currentNegativeKarma = -ns.heart.break();
            doCrime = currentNegativeKarma < (requiredKarmaByFaction[factionName] || 0);
        } else if (!needsKills && !needsKarma) {
            workedForInvite = await trainCombatStatsUpTo(ns, combatRequirement, factionName);
        } else {
            ns.print(`Using crimes only for kills/karma for "${factionName}"; combat stat gaps will be trained at the gym.`);
            doCrime = true;
        }
    }
    if (doCrime && options['no-crime'])
        return ns.print(`${reasonPrefix} Doing crime to meet faction requirements is disabled. (--no-crime or --no-focus)`);
    if (doCrime) {
        const combatRequirement = requiredCombatByFaction[factionName] || 0;
        const currentCombatGap = combatRequirement ? Math.max(...combatStatOrder
            .map(stat => combatRequirement - player.skills[stat])) : 0;
        const deferCombatGap = Math.max(25, Math.floor(combatRequirement * 0.15));
        const crimeCombatTarget = 0;
        if (combatRequirement && currentCombatGap > 0 && options['prioritize-invites'] && currentCombatGap > deferCombatGap)
            ns.print(`Using crimes only for kills/karma for "${factionName}" and deferring long combat gym training ` +
                `(${currentCombatGap} levels, threshold ${deferCombatGap}) while --prioritize-invites is enabled.`);
        workedForInvite = await crimeForKillsKarmaStats(ns, requiredKillsByFaction[factionName] || 0, requiredKarmaByFaction[factionName] || 0, crimeCombatTarget);
        if (workedForInvite && combatRequirement > 0) {
            const updatedPlayer = await getPlayerInfo(ns);
            const stillNeedsCombat = combatStatOrder.some(stat => updatedPlayer.skills[stat] < combatRequirement);
            if (stillNeedsCombat && !(options['prioritize-invites'] && currentCombatGap > deferCombatGap))
                workedForInvite = await trainCombatStatsUpTo(ns, combatRequirement, factionName);
        }
    }

    // Study for hack levels if that's what's keeping us
    // Note: Check if we have insuffient hack to backdoor this faction server. If we have sufficient hack, we will "waitForInvite" below assuming an external script is backdooring ASAP
    let serverReqHackingLevel = 0;
    const backdoorServer = requiredBackdoorByFaction[factionName];
    if (backdoorServer) {
        serverReqHackingLevel = await getServerRequiredHackLevel(ns, backdoorServer);
        if (player.skills.hacking < serverReqHackingLevel) {
            ns.print(`${reasonPrefix} you must first backdoor ${backdoorServer}, which needs hack: ${serverReqHackingLevel}, Have: ${player.skills.hacking}`);
        }
    }
    const hackingRequirement = Math.max(serverReqHackingLevel, requiredHackByFaction[factionName] ?? 0);
    if (hackingRequirement && player.skills.hacking < hackingRequirement &&
        // Special case (Daedalus): Don't grind for hack requirement if we previously did a grind for the physical requirements
        !(reqHackingOrCombat.includes(factionName) && (workedForInvite ||
            (factionName === "Daedalus" && physicalStats.every(stat => player.skills[stat] >= 1500))))) {
        const em = hackingRequirement / options['training-stat-per-multi-threshold'];
        if (options['no-studying'])
            return deferFactionInvite(ns, factionName, `${reasonPrefix} you have insufficient hack level. Need: ${requirement}, ` +
                `Have: ${player.skills.hacking}. --no-studying is set, nothing we can do to improve hack level.`);
        if (hackHeuristic < em)
            return deferFactionInvite(ns, factionName, `Deferring faction "${factionName}" invite because hacking training is currently impractical. ` +
                `Need hack ${hackingRequirement}, have ${player.skills.hacking}. Hacking mult ${formatNumberShort(player.mults.hacking)}, exp_mult ` +
                `(${formatNumberShort(player.mults.hacking_exp)}), and bitnode hacking / study exp mults ` +
                `(${formatNumberShort(bitNodeMults.HackingLevelMultiplier)}) / (${formatNumberShort(bitNodeMults.ClassGymExpGain)}) ` +
                `give heuristic ${hackHeuristic}, below threshold ${formatNumberShort(em, 2)}. ` +
                `Background hacking/augmentations should improve this; configure with --training-stat-per-multi-threshold if desired.`);
        ns.print(`${reasonPrefix} you have insufficient hack level. Need: ${hackingRequirement}, Have: ${player.skills.hacking}`);
        let studying = false;
        const focusStudy = shouldFocus === undefined ? true : shouldFocus;
        if (player.money > options['pay-for-studies-threshold']) { // If we have sufficient money, pay for the best studies
            if (player.city != "Volhaven") await goToCity(ns, "Volhaven");
            studying = await study(ns, focusStudy, "Algorithms", null, "Hack ≥ " + hackingRequirement);
        } else if (uniByCity[player.city]) // Otherwise only go to free university if our city has a university
            studying = await study(ns, focusStudy, "Computer Science", null, "Hack ≥ " + hackingRequirement);
        else
            return ns.print(`You have insufficient money (${formatMoney(player.money)} < --pay-for-studies-threshold ` +
                `${formatMoney(options['pay-for-studies-threshold'])}) to travel or pay for studies, and your current ` +
                `city ${player.city} does not have a university from which to take free computer science.`);
        if (studying && focusStudy && !options['no-tail-windows'])
            tail(ns);
        if (studying)
            workedForInvite = await monitorStudies(ns, 'hacking', hackingRequirement);
        // If we studied for hacking, and were awaiting a backdoor, spawn the backdoor script now
        if (workedForInvite && serverReqHackingLevel) {
            player = await getPlayerInfo(ns);
            if (player.skills.hacking > hackingRequirement) {
                ns.print(`Current hacking level ${player.skills.hacking} seems to now meet the backdoor requirement ${hackingRequirement}. Spawning backdoor-all-servers.js...`);
                ns.run(getFilePath("/Tasks/backdoor-all-servers.js"));
            }
        }
    }
    if (breakToMainLoop()) return false;

    player = await getPlayerInfo(ns); // Training, crimes and infiltration may have changed cash.
    const syndicateCashTarget = (requiredMoneyByFaction["The Syndicate"] ?? Number.NaN) +
        (["Aevum", "Sector-12"].includes(player.city) ? 0 : cityTravelCost);
    if (syndicatePriority && player.money < syndicateCashTarget && (bitNodeMults?.InfiltrationMoney || 0) > 0) {
        const target = syndicateCashTarget + cityTravelCost;
        const location = await pickBestMoneyInfiltrationLocation(ns, player.money, { fundingGap: target - player.money });
        if (location && (location.reward?.sellCash ?? 0) > 0 && !isLocationCoolingDown(location.location.name)) {
            benchmarkWork(ns, "syndicate_progression", { phase: "cash-gate-infiltration", cash: player.money, target, company: location.location.name });
            await runMoneyInfiltration(ns, location, player.money, target);
            player = await getPlayerInfo(ns);
        }
        if (breakToMainLoop()) return false;
    }
    if ((requirement = requiredMoneyByFaction[factionName]) && player.money < requirement) {
        const stockValue = await getStocksValue(ns);
        const netWorth = player.money + stockValue;
        if (isBn8() && netWorth >= requirement * 1.001) {
            const pid = ns.run(getFilePath('stockmaster.js'), 1, '--liquidate');
            if (!pid)
                return ns.print(`${reasonPrefix} you have insufficient cash and failed to launch stock liquidation. ` +
                    `Need: ${formatMoney(requirement)}, Cash: ${formatMoney(player.money)}, Stock: ${formatMoney(stockValue)}.`);
            ns.print(`Liquidating ${formatMoney(stockValue)} in stocks to meet "${factionName}" money requirement. ` +
                `Need: ${formatMoney(requirement)}, Cash: ${formatMoney(player.money)}, Net worth: ${formatMoney(netWorth)}.`);
            await waitForProcessToComplete(ns, pid);
            player = await getPlayerInfo(ns);
        }
        if (player.money < requirement)
            recordMoneyGateStatus(factionName, requirement, player.money, stockValue);
        if (player.money < requirement && isBn8())
            return "deferred";
        if (player.money < requirement)
            return deferFactionInvite(ns, factionName, `${reasonPrefix} you have insufficient money. Need: ${formatMoney(requirement)}, ` +
                `Cash: ${formatMoney(player.money)}, Stock: ${formatMoney(stockValue)}, Missing net worth: ${formatMoney(Math.max(0, requirement - netWorth))}.`, 60 * 1000);
    }

    // If travelling can help us join a faction - we can do that too
    player = await getPlayerInfo(ns);
    let travelledForInvite = false;
    let travelToCityOrDidRecently = async (city: string): Promise<boolean> => // Helper to consider us as having travelled for an invite if we did just now, or recently
        player.city != city && await goToCity(ns, city) || player.city == city && (Date.now() - lastTravel < 60000)
    if (['Tian Di Hui', 'Tetrads', 'The Dark Army'].includes(factionName))
        travelledForInvite = await travelToCityOrDidRecently('Chongqing');
    else if (factionName === "The Syndicate" && !["Aevum", "Sector-12"].includes(player.city)) {
        if (player.money < (requiredMoneyByFaction[factionName] ?? Number.NaN) + cityTravelCost)
            return deferFactionInvite(ns, factionName, "The Syndicate: cash must cover membership and travel.");
        travelledForInvite = await travelToCityOrDidRecently('Sector-12');
    }
    else if (["Aevum", "Chongqing", "Sector-12", "New Tokyo", "Ishima", "Volhaven"].includes(factionName))
        travelledForInvite = await travelToCityOrDidRecently(factionName);
    if (travelledForInvite) {
        workedForInvite = true;
        player = await getPlayerInfo(ns); // Update player.city
    }

    // Special case: earn a CEO position to gain an invite to Silhouette
    if ("Silhouette" == factionName) {
        ns.print(`You must be a CO (e.g. CEO/CTO) of a company to earn an invite to "Silhouette". This may take a while!`);
        const factionConfig = companySpecificConfigs.find(f => f.name == "Silhouette"); // We set up a company-specific config so Silhouette can use the megacorp invitation path.
        if (!factionConfig) throw new Error('Missing company configuration for Silhouette.');
        let companyNames = preferredCompanyFactionOrder.map(f => companySpecificConfigs.find(cf => cf.name == f)?.companyName || f);
        const favorByCompany = await getNsDataValidated(ns, dictCommand('ns.singularity.getCompanyFavor(o)'), '/Temp/getCompanyFavors.txt', companyNames, value => parseNumberRecord(value, 'company favor'));
        const repByCompany = await getNsDataValidated(ns, dictCommand('ns.singularity.getCompanyRep(o)'), '/Temp/getCompanyReps.txt', companyNames, value => parseNumberRecord(value, 'company reputation'));
        // Change the company to work for into whichever company we can get to CEO fastest with.
        // Minimize needed_rep/rep_gain_rate. CEO job is at 3.2e6 rep, so (3.2e6-current_rep)/(100+favor).
        // Also take into account that some companies will have lowered rep requirement if they are backdoored
        const backdoorByServer = await backdoorStatusByServer(ns);
        const companyFavor = (name: string) => requireRecordNumber(favorByCompany, name, 'company favor');
        const companyRep = (name: string) => requireRecordNumber(repByCompany, name, 'company reputation');
        const companyServer = (name: string) => {
            const server = serverByCompany[name];
            if (!server) throw new Error(`Missing server mapping for ${name}.`);
            return server;
        };
        const selectedCompany = companyNames.sort((a, b) =>
            ((backdoorByServer[companyServer(a)] ? 0.75 : 1.0) * 3.2e6 - companyRep(a)) / (100 + companyFavor(a)) -
            ((backdoorByServer[companyServer(b)] ? 0.75 : 1.0) * 3.2e6 - companyRep(b)) / (100 + companyFavor(b)))[0];
        if (!selectedCompany) throw new Error('No company is available for the Silhouette invitation path.');
        factionConfig.companyName = selectedCompany;
        // If the company we chose has a required stat modifier, we need to add it to the one for Silhouette
        factionConfig.statModifier = companySpecificConfigs.find(c => (c.companyName ?? c.name) == factionConfig.companyName)?.statModifier || 0;
        // If the company we chose gets backdoored, this should appear to affect Silhouette too. A hack is to add a new "serverByCompany" dict entry
        const selectedServer = serverByCompany[factionConfig.companyName];
        if (!selectedServer) throw new Error(`Missing server mapping for ${factionConfig.companyName}.`);
        serverByCompany["Silhouette"] = selectedServer;

        // Hack: We will be working indefinitely, so we rely on an external script (daemon + faction-manager) to join this faction for us, or for checkForNewPrioritiesInterval to elapse.
        workedForInvite = (await workForMegacorpFactionInvite(ns, factionName, false)) === true; // Work until CTO and the external script joins this faction, triggering an exit condition.
    }

    // Special case: check hacknet stats before we try to join Netburners
    if ("Netburners" == factionName) {
        if (!netburnersEligibility.ready)
            return deferFactionInvite(ns, factionName, `Deferring faction "Netburners" until hacknet totals meet requirements: ` +
                `${netburnersEligibility.levels}/100 levels, ${netburnersEligibility.ram}/8 ram, ${netburnersEligibility.cores}/4 cores.`);
    }

    if (breakToMainLoop()) return false;
    if (syndicatePriority && ["Aevum", "Sector-12"].includes(player.city) &&
        player.money >= (requiredMoneyByFaction[factionName] ?? Number.NaN) &&
        player.skills.hacking >= (requiredHackByFaction[factionName] ?? Number.NaN) &&
        physicalStats.every(stat => player.skills[stat] >= (requiredCombatByFaction[factionName] ?? Number.NaN)) &&
        ns.heart.break() <= -(requiredKarmaByFaction[factionName] ?? Number.NaN))
        return await waitForFactionInvite(ns, factionName);
    if (workedForInvite === true) // If we took some action to earn the faction invite, wait for it to come in
        return await waitForFactionInvite(ns, factionName);
    else
        return ns.print(`Nothing we can do at this time to earn an invitation to faction "${factionName}"...`);
}

/** @param {NS} ns */
async function goToCity(ns: NS, cityName: string): Promise<boolean> {
    const player = await getPlayerInfo(ns);
    if (player.city == cityName) {
        ns.print(`Already in city ${cityName}`);
        return true;
    }
    const requiredMoney = isBn8() ? bn8CashReserve + cityTravelCost : cityTravelCost;
    if (!await ensureCashForAction(ns, player, requiredMoney, `travel from ${player.city} to ${cityName}`)) {
        log(ns, `WARNING: Skipping travel from ${player.city} to ${cityName} in BN8 to preserve ${formatMoney(bn8CashReserve)} cash buffer. ` +
            `Need ${formatMoney(requiredMoney)}, have ${formatMoney(player.money)} cash.`, false, 'warning');
        return false;
    }
    if (await getNsDataThroughFile(ns, `ns.singularity.travelToCity(ns.args[0])`, null, [cityName])) {
        const updatedPlayer = await getPlayerInfo(ns);
        if (updatedPlayer.city == cityName) {
            lastTravel = Date.now()
            log(ns, `Travelled from ${player.city} to ${cityName}`, false, 'info');
            return true;
        }
        log(ns, `ERROR: Travel to ${cityName} reported success, but player is still in ${updatedPlayer.city}.`, false, 'error');
        return false;
    }
    if (player.money < 200000)
        log(ns, `WARN: Insufficient funds to travel from ${player.city} to ${cityName}`, false, 'warning');
    else
        log(ns, `ERROR: Failed to travel from ${player.city} to ${cityName} for some reason...`, false, 'error');
    return false;
}

/** @param {NS} ns */
export async function crimeForKillsKarmaStats(ns: NS, reqKills: number, reqKarma: number, reqStats: number, doFastCrimesOnly = false): Promise<boolean> {
    const bestCrimesByDifficulty = ["Heist", "Assassination", "Homicide", "Mug"]; // Will change crimes as our success rate improves
    const chanceThresholds = [0.75, 0.9, 0.5, 0]; // Will change crimes once we reach this probability of success for better all-round gains
    doFastCrimesOnly = doFastCrimesOnly || (options ? options['fast-crimes-only'] : false);
    let player = await getPlayerInfo(ns);
    let forever = reqKills >= Number.MAX_SAFE_INTEGER || reqKarma >= Number.MAX_SAFE_INTEGER || reqStats >= Number.MAX_SAFE_INTEGER;
    const anyStatsDeficient = (p: PlayerSnapshot) => p.skills.strength < reqStats || p.skills.defense < reqStats ||
        /*                      */ p.skills.dexterity < reqStats || p.skills.agility < reqStats;
    const getRemainingRequirements = (p: PlayerSnapshot): string[] => {
        const requirements: string[] = [];
        const currentNegativeKarma = -ns.heart.break();
        if (reqKills && p.numPeopleKilled < reqKills) requirements.push(`${reqKills} kills (Have ${p.numPeopleKilled})`);
        if (reqKarma && currentNegativeKarma < reqKarma)
            requirements.push(`-${reqKarma} Karma (Have ${Math.round(ns.heart.break()).toLocaleString('en')})`);
        if (reqStats && anyStatsDeficient(p)) requirements.push(`${reqStats} of each combat stat (Have ` +
            `Str: ${p.skills.strength}, Def: ${p.skills.defense}, Dex: ${p.skills.dexterity}, Agi: ${p.skills.agility})`);
        return requirements;
    };
    const getCompletedRequirements = (p: PlayerSnapshot): string[] => {
        const requirements: string[] = [];
        const currentNegativeKarma = -ns.heart.break();
        if (reqKills && p.numPeopleKilled >= reqKills) requirements.push(`${reqKills} kills (Have ${p.numPeopleKilled})`);
        if (reqKarma && currentNegativeKarma >= reqKarma)
            requirements.push(`-${reqKarma} Karma (Have ${Math.round(ns.heart.break()).toLocaleString('en')})`);
        if (reqStats && !anyStatsDeficient(p)) requirements.push(`${reqStats} of each combat stat (Have ` +
            `Str: ${p.skills.strength}, Def: ${p.skills.defense}, Dex: ${p.skills.dexterity}, Agi: ${p.skills.agility})`);
        return requirements;
    };
    let crime = "", lastCrime: string | undefined, crimeTime = 0, lastStatusUpdateTime = 0, needStats = false, ownedCrime: string | null = null;
    while (forever || (needStats = anyStatsDeficient(player)) || player.numPeopleKilled < reqKills || -ns.heart.break() < reqKarma) {
        if (!forever && breakToMainLoop()) { ns.print('INFO: Interrupting crime to check on high-level priorities.'); return false; }
        const crimeChances = await getNsDataValidated(ns, `Object.fromEntries(ns.args.map(c => [c, ns.singularity.getCrimeChance(c)]))`, '/Temp/crime-chances.txt', bestCrimesByDifficulty, value => parseNumberRecord(value, 'crime chance'));
        const crimeChance = (name: string) => requireRecordNumber(crimeChances, name, 'crime chance');
        let karma = -ns.heart.break();
        const homicideChance = crimeChance("Homicide");
        const homicideReady = homicideChance >= (options?.['min-homicide-chance-for-kills'] ?? 0.25);
        crime = crimeCount < 2 ? (homicideChance > 0.75 ? "Homicide" : "Mug") : // Start with a few fast & easy crimes to boost stats if we're just starting
            (!needStats && (player.numPeopleKilled < reqKills || karma < reqKarma)) ? (homicideReady ? "Homicide" : "Mug") : // If all we need now is kills or Karma, wait for a practical homicide chance before farming kills.
                bestCrimesByDifficulty.find((c, index) => {
                    if (doFastCrimesOnly && index <= 1) return false;
                    const threshold = chanceThresholds[index];
                    return threshold !== undefined && crimeChance(c) >= threshold;
                }) ?? "Mug"; // Otherwise, crime based on success chance vs relative reward (precomputed)
        // Warn if current crime is disrupted
        let currentWork = await getCurrentWorkInfo(ns);
        let crimeType = currentWork.crimeType;
        if (!lastCrime || !(crimeType && crimeType.includes(lastCrime))) {
            if (await isValidInterruption(ns, currentWork)) return false;
            if (lastCrime) {
                log(ns, `Committing Crime "${lastCrime}" Interrupted. (Now: ${crimeType ?? currentWork.type}) Restarting...`, false, 'warning');
                if (!options['no-tail-windows']) tail(ns); // Force a tail window open to help the user kill this script if they accidentally closed the tail window and don't want to keep doing crime
            }
            let focusArg = shouldFocus === undefined ? true : shouldFocus; // Only undefined if running as imported function
            crimeTime = await getNsDataValidated(ns, 'ns.singularity.commitCrime(ns.args[0], ns.args[1])', null, [crime, focusArg], value => parseNumber(value, 'crime duration'));
            ownedCrime = crimeTime > 0 ? crime : null;
            if (shouldFocus && !options['no-tail-windows']) tail(ns); // Force a tail window open when auto-criming with focus so that the user can more easily kill this script
        }
        if (crimeTime > 0 && crime)
            recordFocusStop(ns, "CRIME", crime,
                forever ? "No fixed target" :
                getRemainingRequirements(player)
                    .map(x => x.split(" (Have")[0])
                    .join(", ") || "Goals met");

        // Periodic status update with progress
        if (lastCrime != crime || (Date.now() - lastStatusUpdateTime) > statusUpdateInterval) {
            lastCrime = crime;
            lastStatusUpdateTime = Date.now();
            const remainingRequirements = getRemainingRequirements(player);
            ns.print(`Committing "${crime}" (${(100 * crimeChance(crime)).toPrecision(3)}% success) ` +
                (forever ? 'forever...' : `until we reach ${remainingRequirements.join(', ')}`));
        }
        // Sleep for some multiple of the crime time to avoid interrupting a crime in progress on the next status update
        let sleepTime = crimeTime > 0 ? 1 + Math.ceil(loopSleepInterval / crimeTime) * crimeTime : loopSleepInterval;
        await ns.sleep(sleepTime);

        crimeCount++;
        player = await getPlayerInfo(ns);
    }
    // Crime work repeats indefinitely in v3.0.1, even after the target is met.
    // Stop only the matching crime started by this bounded invocation.
    if(ownedCrime)await getNsDataThroughFile(ns,`(()=>{const w=ns.singularity.getCurrentWork();return w?.type==="CRIME"&&w.crimeType===ns.args[0]&&ns.singularity.stopAction();})()`, "/Temp/completed-crime-stop.txt",[ownedCrime]);
    ns.print(`Done committing crimes. Reached ${getCompletedRequirements(player).join(', ')}`);
    return true;
}

/** @param {NS} ns */
async function studyForCharisma(ns: NS, focus: boolean, until: string): Promise<boolean> {
    if (!await goToCity(ns, 'Volhaven')) return false;
    return await study(ns, focus, 'Leadership', 'ZB Institute of Technology', until);
}

const uniByCity: Record<string, string> = Object.fromEntries([["Aevum", "Summit University"], ["Sector-12", "Rothman University"], ["Volhaven", "ZB Institute of Technology"]]);
const bestGymByCity: Record<string, string> = Object.fromEntries([["Sector-12", "Powerhouse Gym"], ["Aevum", "Snap Fitness Gym"], ["Volhaven", "Millenium Fitness Gym"]]);
const gymExpMultByGym: Record<string, number> = Object.fromEntries([["Powerhouse Gym", 10], ["Snap Fitness Gym", 5], ["Millenium Fitness Gym", 4]]);
const combatStatOrder: CombatStat[] = ["strength", "defense", "dexterity", "agility"];
const gymStatBySkill: Record<CombatStat, GymStat> = { strength: "str", defense: "def", dexterity: "dex", agility: "agi" };
const combatStatLabel: Record<CombatStat, string> = { strength: "Str", defense: "Def", dexterity: "Dex", agility: "Agi" };
const combatLevelMultBySkill: Record<CombatStat, keyof BitNodeMultiplierSnapshot> = {
    strength: "StrengthLevelMultiplier",
    defense: "DefenseLevelMultiplier",
    dexterity: "DexterityLevelMultiplier",
    agility: "AgilityLevelMultiplier",
};

/** @param {NS} ns */
async function study(ns: NS, focus: boolean, course: string, university: string | null = null, until = "Not recorded"): Promise<boolean> {
    if (options['no-studying']) {
        log(ns, `WARNING: Could not study '${course}' because --no-studying is set.`, false, 'warning');
        return false;
    }
    const player = await getPlayerInfo(ns);
    if (!hasBn8CashBuffer(player)) {
        log(ns, `WARNING: Skipping paid study '${course}' in BN8 to preserve ${formatMoney(bn8CashReserve)} cash buffer. ` +
            `Have ${formatMoney(player.money)}.`, false, 'warning');
        return false;
    }
    const playerCity = player.city;
    if (!university) { // Auto-detect the university in our city
        university = uniByCity[playerCity] ?? null;
        if (!university) {
            log(ns, `WARNING: Could not study '${course}' because we are in city '${playerCity}' without a university.`, false, 'warning');
            return false;
        }
    }
    if (await getNsDataValidated(ns, `ns.singularity.universityCourse(ns.args[0], ns.args[1], ns.args[2])`, null, [university, course, focus], value => parseBoolean(value, 'university course result'))) {
        recordFocusStop(ns, 'CLASS', course, until);
        log(ns, `Started studying '${course}' at '${university}'`, false, 'success');
        return true;
    }
    log(ns, `ERROR: For some reason, failed to study '${course}' at university '${university}' (Not in correct city? Player is in '${playerCity}')`, false, 'error');
    return false;
}

/** @param {NS} ns */
async function workOutAtGym(ns: NS, focus: boolean, stat: GymStat, gymName = "Powerhouse Gym", until = "Not recorded"): Promise<boolean> {
    const gymCity = Object.entries(bestGymByCity).find(([, gym]) => gym == gymName)?.[0];
    if (!gymCity) {
        log(ns, `ERROR: No city mapping found for gym "${gymName}"`, false, 'error');
        return false;
    }
    const player = await getPlayerInfo(ns);
    const travelSpend = player.city == gymCity ? 0 : cityTravelCost;
    const requiredMoney = isBn8() ?
        Math.max(options['pay-for-studies-threshold'] + travelSpend, bn8CashReserve + travelSpend) :
        options['pay-for-studies-threshold'] + travelSpend;
    if (!await ensurePaidTrainingFunds(ns, player, requiredMoney, `train "${stat}" at "${gymName}"`)) {
        log(ns, `WARNING: Insufficient funds to train "${stat}" at "${gymName}". ` +
            `Need ${formatMoney(requiredMoney)}, have ${formatMoney(player.money)} cash.`, false, 'warning');
        return false;
    }
    if (!await goToCity(ns, gymCity)) return false;
    if (await getNsDataValidated(ns, `ns.singularity.gymWorkout(ns.args[0], ns.args[1], ns.args[2])`, null, [gymName, stat, focus], value => parseBoolean(value, 'gym workout result'))) {
        recordFocusStop(ns, "CLASS", stat, until);
        log(ns, `Started training "${stat}" at "${gymName}"`, false, 'success');
        return true;
    }
    log(ns, `ERROR: Failed to train "${stat}" at gym "${gymName}"`, false, 'error');
    return false;
}

/** @param {NS} ns */
async function ensurePaidTrainingFunds(ns: NS, player: PlayerSnapshot, requiredMoney: number, reason: string): Promise<boolean> {
    return await ensureCashForAction(ns, player, requiredMoney, reason);
}

/** @param {NS} ns */
async function ensureCashForAction(ns: NS, player: PlayerSnapshot, requiredMoney: number, reason: string): Promise<boolean> {
    if (player.money >= requiredMoney) return true;
    const stockValue = await getStocksValue(ns);
    const stockReserve = isBn8() ? bn8StockBackedTrainingReserve : stockBackedTrainingReserve;
    const netWorthRequired = requiredMoney + stockReserve;
    const netWorth = player.money + stockValue;
    if (stockValue <= 0 || netWorth < netWorthRequired) {
        log(ns, `WARNING: Insufficient net worth to ${reason}. Need ${formatMoney(requiredMoney)} cash, ` +
            `or ${formatMoney(netWorthRequired)} cash+stocks with stock-backed reserve. ` +
            `Have ${formatMoney(player.money)} cash + ${formatMoney(stockValue)} stocks.`, false, 'warning');
        return false;
    }
    const pid = ns.run(getFilePath('stockmaster.js'), 1, '--liquidate');
    if (!pid) {
        log(ns, `WARNING: Insufficient cash to ${reason}, and failed to launch stock liquidation. ` +
            `Need ${formatMoney(requiredMoney)}, cash ${formatMoney(player.money)}, stocks ${formatMoney(stockValue)}.`, false, 'warning');
        return false;
    }
    log(ns, `INFO: Liquidating stocks worth ${formatMoney(stockValue)} to ${reason}. ` +
        `Need ${formatMoney(requiredMoney)} cash; preserving stock-backed net-worth reserve ${formatMoney(stockReserve)}.`, false, 'info');
    await waitForProcessToComplete(ns, pid);
    const updatedPlayer = await getPlayerInfo(ns);
    return updatedPlayer.money >= requiredMoney;
}

function calculateExpForSkill(skill: number, mult = 1): number {
    return calculateExpForSkillPolicy(skill, mult);
}

function estimateGymStatTrainingMs(player: PlayerSnapshot, stat: CombatStat, requirement: number, gymName: string): number {
    if ((player.skills[stat] || 0) >= requirement) return 0;
    const skillMult = (player.mults[stat] || 1) * (bitNodeMults[combatLevelMultBySkill[stat]] || 1);
    const expRatePerSecond = (gymExpMultByGym[gymName] || 1) * (player.mults[`${stat}_exp`] || 1) * (bitNodeMults.ClassGymExpGain || 1);
    return estimateGymTrainingMs({
        currentSkill: player.skills[stat] || 0,
        requirement,
        skillMultiplier: skillMult,
        currentExp: player.exp?.[stat],
        expRatePerSecond,
    });
}

function getCombatTrainingPlan(player: PlayerSnapshot, requirement: number, gymName: string): GymTrainingPlan {
    const stats = combatStatOrder
        .filter(stat => (player.skills[stat] || 0) < requirement)
        .map(stat => ({
            stat,
            gymStat: gymStatBySkill[stat],
            current: player.skills[stat] || 0,
            etaMs: estimateGymStatTrainingMs(player, stat, requirement, gymName),
        }));
    return buildGymTrainingPlan(stats);
}

function chooseCombatTrainingGym(player: PlayerSnapshot, requirement: number, preferredCity: string | null = null): string {
    const preferredGym = preferredCity ? bestGymByCity[preferredCity] : null;
    const candidateGyms = [...new Set([bestGymByCity[player.city], preferredGym, ...Object.values(bestGymByCity)].filter((gym): gym is string => typeof gym === 'string'))];
    const affordableCandidates = candidateGyms.filter(gymName => {
        const gymCity = Object.entries(bestGymByCity).find(([, gym]) => gym == gymName)?.[0];
        const travelSpend = player.city == gymCity ? 0 : cityTravelCost;
        const requiredMoney = isBn8() ?
            Math.max(options['pay-for-studies-threshold'] + travelSpend, bn8CashReserve + travelSpend) :
            options['pay-for-studies-threshold'] + travelSpend;
        return player.money >= requiredMoney;
    });
    return chooseTrainingGym({
        candidateGyms,
        affordableGyms: affordableCandidates,
        currentCityGym: bestGymByCity[player.city],
        defaultGym: "Powerhouse Gym",
        estimateEta: gymName => getCombatTrainingPlan(player, requirement, gymName).sequentialEtaMs,
    });
}

function getGymCity(gymName: string): string | undefined {
    return Object.entries(bestGymByCity).find(([, gym]) => gym == gymName)?.[0];
}

function isCrossCityBackgroundTrainingEnabled(): boolean {
    return !!options?.['cross-city-background-training'] && !options?.['disable-cross-city-background-training'];
}

function getPaidTrainingRequiredMoney(player: PlayerSnapshot, gymName: string, finalCity: string | null = null): number {
    const gymCity = getGymCity(gymName);
    if (!gymCity) return Number.POSITIVE_INFINITY;
    return requiredTrainingFunds({
        playerCity: player.city,
        gymCity,
        finalCity,
        cityTravelCost,
        trainingThreshold: options['pay-for-studies-threshold'],
        bn8CashReserve,
        isBn8: isBn8(),
    });
}

function canAffordBackgroundTrainingRoute(player: PlayerSnapshot, gymName: string, finalCity: string | null = null): boolean {
    return player.money >= getPaidTrainingRequiredMoney(player, gymName, finalCity);
}

function chooseBackgroundTrainingGym(player: PlayerSnapshot, requirement: number, preferredCity: string | null = null, finalCity: string | null = null): string | null {
    const preferredGym = preferredCity ? bestGymByCity[preferredCity] : null;
    const candidateGyms = [...new Set([bestGymByCity[player.city], preferredGym, ...Object.values(bestGymByCity)].filter((gym): gym is string => typeof gym === 'string'))];
    const affordableCandidates = candidateGyms.filter(gymName => canAffordBackgroundTrainingRoute(player, gymName, finalCity));
    const candidates = affordableCandidates.length > 0 ? affordableCandidates : candidateGyms;
    return candidates
        .map(gymName => ({ gymName, etaMs: getCombatTrainingPlan(player, requirement, gymName).sequentialEtaMs }))
        .sort((a, b) => a.etaMs - b.etaMs)[0]?.gymName || null;
}

function getCombatTrainingAssessment(player: PlayerSnapshot, requirement: number, preferredCity: string | null = null) {
    const gymName = chooseCombatTrainingGym(player, requirement, preferredCity);
    return { gymName, plan: getCombatTrainingPlan(player, requirement, gymName) };
}

// Pure helpers kept beside the existing combat ETA model for regression testing.
function getFactionInviteBudgetMs(node: number, configuredMinutes: number, explicitlyPrioritized: boolean): number {
    return getFactionInviteBudgetMsPolicy(node, configuredMinutes, explicitlyPrioritized, maxCombatInviteTrainingEtaMs);
}

function estimateInviteCrimeMs(kills: number, karma: number, stats: { time: number; kills: number; karma: number } | null, chance: number): number | null {
    return estimateInviteCrimeMsPolicy(kills, karma, stats, chance);
}

function assessMandatoryInvite({combatMs, crimeMs, hackBlocked, crimeBlocked, budgetMs}: { combatMs: number; crimeMs: number | null; hackBlocked: boolean; crimeBlocked: boolean; budgetMs: number }): { defer: boolean; reason: string } {
    return assessMandatoryInvitePolicy({combatMs, crimeMs, hackBlocked, crimeBlocked, budgetMs});
}

function shouldDeferOptionalCombatTraining(factionName: string, trainingPlan: GymTrainingPlan): boolean {
    return shouldDeferOptionalCombatTrainingPolicy(factionName, reqHackingOrCombat,
        trainingPlan.sequentialEtaMs, maxOptionalCombatTrainingEtaMs);
}

function formatCombatTrainingPlan(plan: GymTrainingPlan): string {
    return plan.stats.map(s => `${combatStatLabel[s.stat]} ${s.current}->${formatDuration(s.etaMs)}`).join(", ");
}

/** @param {NS} ns */
async function trainCombatStatsUpTo(ns: NS, requirement: number, factionName = "unknown faction", preferredCity: string | null = null): Promise<boolean> {
    // Explicit faction requirements own their own training, not the optional block.
    ns.rm(backgroundCombatPlanFile);
    const initialPlayer = await getPlayerInfo(ns);
    const gymName = chooseCombatTrainingGym(initialPlayer, requirement, preferredCity);
    const gymCity = Object.entries(bestGymByCity).find(([, gym]) => gym == gymName)?.[0] || "Sector-12";
    let lastStatusUpdateTime = 0;
    let statToTrain: CombatStat | null = null;
    const parallel = parallelProgressionEnabled();
    while (!breakToMainLoop()) {
        let player = await getPlayerInfo(ns);
        const trainingPlan = getCombatTrainingPlan(player, requirement, gymName);
        if (trainingPlan.stats.length == 0) {
            log(ns, `SUCCESS: Achieved ${requirement} in all combat stats for "${factionName}" while training at the gym.`, false, 'info');
            if(statToTrain){
                const work=await getCurrentWorkInfo(ns);
                if(work.type==="CLASS"&&work.classType===gymStatBySkill[statToTrain]&&work.location===gymName)await stop(ns);
            }
            return true;
        }
        if (!statToTrain || player.skills[statToTrain] >= requirement) {
            const nextStat = trainingPlan.stats[0]?.stat;
            if (!nextStat || !isCombatStat(nextStat)) return false;
            statToTrain = nextStat;
        }
        const currentWork = await getCurrentWorkInfo(ns);
        const expectedGymStat = gymStatBySkill[statToTrain];
        const currentClassType = String(currentWork.classType || "").toLowerCase();
        if (currentClassType !== expectedGymStat || currentWork.location !== gymName) {
            if (await isValidInterruption(ns, currentWork)) return false;
            if (player.city != gymCity)
                devConsoleLog(`Departure from "${player.city}" to "${gymCity}" for combat training at "${gymName}" before "${factionName}".`);
            if (!await workOutAtGym(ns, parallel ? false : shouldFocus, expectedGymStat, gymName, "Combat ≥ " + requirement)) return false;
            const playerAfterGymTravel = await getPlayerInfo(ns);
            if (player.city != playerAfterGymTravel.city)
                devConsoleLog(`Arrived from "${player.city}" to "${playerAfterGymTravel.city}" for combat training at "${gymName}" before "${factionName}".`);
        }
        if ((Date.now() - lastStatusUpdateTime) > statusUpdateInterval) {
            lastStatusUpdateTime = Date.now();
            const statPlan = trainingPlan.stats.find(plan => plan.stat == statToTrain);
            log(ns, `Training ${combatStatLabel[statToTrain]} at ${gymName} in ${gymCity} for "${factionName}" until all combat stats reach ${requirement}. ` +
                `Currently Str: ${player.skills.strength}, Def: ${player.skills.defense}, Dex: ${player.skills.dexterity}, Agi: ${player.skills.agility}. ` +
                `Gym can train only one combat stat at a time. Sequential ETA ${formatDuration(trainingPlan.sequentialEtaMs)}; ` +
                `hypothetical all-at-once ETA ${formatDuration(trainingPlan.hypotheticalParallelEtaMs)} is not available via gymWorkout. ` +
                `Current stat ETA ${formatDuration(statPlan?.etaMs || 0)}. By stat: ${formatCombatTrainingPlan(trainingPlan)}.`, false);
        }
        if (parallel && !breakToMainLoop() && Date.now() >= nextParallelTrainingAttempt) {
            // No recursive faction worker or money helper: either could replace the gym job.
            await tryParallelTrainingInfiltration(ns, factionName, requirement);
        }
        await ns.sleep(loopSleepInterval);
    }
    // A priority refresh ends this explicit training segment. Don't leave the
    // last stat training indefinitely if the next strategy doesn't need it.
    if(statToTrain)await stopMatchingBackgroundGym(ns,gymStatBySkill[statToTrain],gymName);
    return false;
}

/** @param {NS} ns */

function syndicatePriorityEnabled() {
    return currentBitnode === 10 && firstFactions?.includes("The Syndicate") &&
        !options.skip.includes("The Syndicate") && !options['crime-focus'] &&
        !options['invites-only'] && !options['get-invited-to-every-faction'];
}

function parallelProgressionNode() {
    return currentBitnode === 10 || usesDaedalusVictoryPriority(currentBitnode);
}

function adaptiveBackgroundCombatEnabled(){
    return boundedBackgroundCombatEnabled(options,parallelProgressionNode());
}

function parallelProgressionEnabled() {
    return !!options?.['parallel-progression'] && parallelProgressionNode() &&
        !options['crime-focus'] && !options['invites-only'] && !options['prioritize-invites'] &&
        !options['get-invited-to-every-faction'];
}

// One infiltration at a time while a paid graft continues. No focus probes,
 // gym, company work, crime, or stopAction calls in this path.
async function tryGraftBackgroundInfiltration(ns: NS, graftWork: GraftWorkSnapshot | null): Promise<boolean> {
    if(!graftWork?.augmentation)return false;
    const p=await getPlayerInfo(ns);
    const state=await getNsDataThroughFile(ns,`({
        owned:ns.singularity.getOwnedAugmentations(true),
        rep:Object.fromEntries(ns.getPlayer().factions.map(f=>[f,ns.singularity.getFactionRep(f)])),
        pillPrice:ns.singularity.getAugmentationPrice("The Red Pill")
    })`,"/Temp/graft-parallel-input.txt");
    if(!isRecord(state)||!Array.isArray(state['owned']))return false;
    const owned=new Set<string>(state['owned'].filter((a: unknown): a is string=>typeof a==="string"));
    const repByFaction: Partial<Record<string, number>>={};
    const rawRep=state['rep'];
    if(isRecord(rawRep))for(const [f,r] of Object.entries(rawRep))if(typeof r==="number")repByFaction[f]=r;
    const pillPrice=typeof state['pillPrice']==="number"?state['pillPrice']:Number.NaN;
    if(owned.has("The Red Pill"))return false;
    const victory=shouldPrioritizeDaedalus(currentBitnode,p.factions,owned.has("The Red Pill"));
    const threshold=Math.floor(150*(bitNodeMults?.FavorToDonateToFaction??1));
    const wealth=p.money+await getStocksValue(ns);
    const reserve=Math.max(0,Number(ns.read("reserve.txt"))||0);
    type GraftRepTarget = { faction: string; currentRep: number; targetRep: number; victory?: boolean; order?: number };
    let target: GraftRepTarget | null=null,location: LocatedInfiltrationSnapshot | null=null,takeCash=false,fundingGap=0;
    if(victory){
        const rep=repByFaction['Daedalus']??Number.NaN,targetRep=redPillRepRequirement;
        if(!(Number.isFinite(rep)&&targetRep!==null&&targetRep>0))return false;
        const donation=(dictFactionFavors['Daedalus']||0)>=threshold?
            1e6*Math.max(0,targetRep-rep)/Math.max(.000001,p.mults.faction_rep*(bitNodeMults?.FactionWorkRepGain??1)):Infinity;
        if(rep<targetRep&&wealth-reserve<pillPrice+donation)
            target={faction:"Daedalus",currentRep:rep,targetRep,victory:true};
        else {
            // Once the Pill is fundable, don't consume rep elsewhere or spend its
            // reserved money. Let the existing graft finish and the manager install.
            fundingGap=Math.max(0,pillPrice+(rep>=targetRep?0:donation)+reserve-wealth);
            if(!(fundingGap>0&&Number.isFinite(fundingGap)))return false;
        }
    }else{
        const rows=p.factions.filter(f=>!skipFactions.includes(f)&&!passiveInfiltrationFactions.includes(f)&&
            !cannotWorkForFactions.includes(f)&&f!==playerGang&&shouldTreatGraftingAsBackground(f))
            .flatMap((f,order)=>{
                const rep=repByFaction[f]??Number.NaN,goal=chooseFactionRepMilestone(factionRepGoals[f]??[],rep,owned);
                if(!goal)return [];
                const favor=dictFactionFavors[f]||0;
                const donation=1e6*Math.max(0,goal.requiredRep-rep)/
                    Math.max(.000001,p.mults.faction_rep*(bitNodeMults?.FactionWorkRepGain??1));
                if(currentBitnode!==8&&favor>=threshold&&wealth-reserve>=donation+goal.cost)return [];
                return [{faction:f,currentRep:rep,targetRep:goal.requiredRep,order}];
            });
        target=chooseParallelRepTarget(rows);
    }
    if(target)location=await pickBestInfiltrationLocation(ns,target.targetRep-target.currentRep,p.money);
    if(!location&&(!victory||fundingGap>0)&&(bitNodeMults?.InfiltrationMoney||0)>0){
        location=await pickBestMoneyInfiltrationLocation(ns,p.money,fundingGap>0?{fundingGap}:null);
        takeCash=!!location;
    }
    if(!location||isLocationCoolingDown(location.location.name))return false;
    // Without cash mode a target always exists (the money fallback is the only takeCash path).
    const repTarget=takeCash?null:target;
    if(!takeCash){
        if(!target||!((location.reward?.tradeRep??0)>0))return false;
        writeFactionRepTargetStatus(ns,{status:"active",method:"infiltration",factionName:target.faction,
            currentRep:target.currentRep,targetRep:target.targetRep,remainingRep:target.targetRep-target.currentRep,
            infiltrationLocation:location.location.name,infiltrationCity:location.location.city,
            etaMs:estimateRepInfiltrationEtaMs(location,target.targetRep-target.currentRep,p.city!==location.location.city)});
    }else if(!((location.reward?.sellCash??0)>0))return false;
    const result=await runInfiltrationRunner(ns,location.location.city,location.location.name,
        repTarget?repTarget.faction:null,takeCash,true,location,null,graftWork.augmentation);
    recordObservedInfiltrationRunTime(location,result);
    if(result.launched)await healAfterInfiltrationIfNeeded(ns,"graft-background infiltration");
    const after=await getCurrentWorkInfo(ns);
    if(repTarget){
        const rep=await getFactionReputation(ns,repTarget.faction);
        writeFactionRepTargetStatus(ns,{status:rep>=repTarget.targetRep?"complete":result.launched?"active":"deferred",
            method:"infiltration",factionName:repTarget.faction,currentRep:rep,targetRep:repTarget.targetRep,
            remainingRep:Math.max(0,repTarget.targetRep-rep),...(result.reason!==undefined?{reason:result.reason}:{})});
    }
    benchmarkWork(ns,"parallel_progression",{phase:"graft-infiltration",augmentation:graftWork.augmentation,
        faction:repTarget?repTarget.faction:null,takeCash,company:location.location.name,success:result.success,
        reason:result.reason,stillGrafting:after.type==="GRAFTING"&&after.augmentation===graftWork.augmentation});
    if(!result.success&&result.launched)noteFailedInfiltration(location,result.reason);
    return result.success;
}
async function tryParallelTrainingInfiltration(ns: NS, trainingFaction: string | null, requirement: number, companyName: string | null = null): Promise<boolean> {
    let pendingRepTarget: FactionRepTargetStatus | null = null;
    try {
        const player = await getPlayerInfo(ns);
        const work = await getCurrentWorkInfo(ns);
        if (companyName ? work.type !== "COMPANY" || work.companyName !== companyName :
            work.type !== "CLASS" || !["str","def","dex","agi"].includes(String(work.classType||"").toLowerCase()))
            return false;
        if (await isValidInterruption(ns,work) || (companyName && await activeCompanyResetHold(ns, work))) return false;
        if (!companyName && getMinCombatStat(player) >= requirement) return false;
        await closeTransientGameWindows(ns);
        const invites = await checkFactionInvites(ns);
        // Join only the specifically targeted training faction, then re-evaluate priorities.
        if (trainingFaction && invites.includes(trainingFaction) && await tryJoinFaction(ns,trainingFaction)) {
            mainLoopStart = 0;
            return false;
        }
        const candidates = player.factions.filter(f=>!skipFactions.includes(f)&&!passiveInfiltrationFactions.includes(f)&&
            !cannotWorkForFactions.includes(f)&&f!==playerGang&&(companyDesiredAugs[f]||[]).length>0);
        const state = candidates.length ? await getNsDataValidated(ns,
            '({owned:ns.singularity.getOwnedAugmentations(true),rep:Object.fromEntries(ns.args.map(f=>[f,ns.singularity.getFactionRep(f)]))})',
            '/Temp/parallel-rep-inputs.txt',candidates,parseParallelRepInputs) : {owned:[],rep:{}};
        const owned = new Set(state.owned);
        const rows = candidates.flatMap((f,order): FactionParallelRepTarget[] => {
            const currentRep = requireRecordNumber(state.rep, f, 'faction reputation');
            const favor = dictFactionFavors[f]||0;
            const favorThreshold = Math.floor(150*(bitNodeMults?.FavorToDonateToFaction??1));
            const victory = f==="Daedalus"&&!hasRedPillPurchased;
            const goal = chooseFactionRepMilestone(factionRepGoals[f] ?? [], currentRep, owned);
            if (!goal) return [];
            const donationEligible = currentBitnode!==8;
            // A donation is not guaranteed affordable. Keep a grind option available.
            const next = goal.requiredRep;
            const milestone = donationEligible ? reputationForFavor(favor,favorThreshold) : next;
            if (victory && redPillRepRequirement === null) return [];
            const targetRep = victory && redPillRepRequirement !== null ? redPillRepRequirement : Math.min(next,milestone>currentRep?milestone:next);
            return [{faction:f,currentRep,targetRep,victory,order}];
        });
        const target = chooseParallelRepTarget(rows);
        let location: LocatedInfiltrationSnapshot | null = null, takeCash = false;
        const fundingTarget = (requiredMoneyByFaction["The Syndicate"] ?? Number.NaN) + 2 * cityTravelCost;
        if (trainingFaction === "The Syndicate" && syndicatePriorityEnabled() &&
            player.money < fundingTarget && (bitNodeMults?.InfiltrationMoney || 0) > 0) {
            location = await pickBestMoneyInfiltrationLocation(ns, player.money, {fundingGap: fundingTarget-player.money});
            if (location && typeof location.reward?.['sellCash'] === 'number' && location.reward['sellCash'] > 0 && !isLocationCoolingDown(location.location?.name)) takeCash = true;
            else location = null;
        }
        if (!location && target) {
            location = await pickBestInfiltrationLocation(ns,target.targetRep-target.currentRep,player.money);
            if (location && (!(typeof location.reward?.['tradeRep'] === 'number' && location.reward['tradeRep'] > 0) || isLocationCoolingDown(location.location?.name))) location=null;
        }
        if (!location && (bitNodeMults?.InfiltrationMoney||0)>0) {
            location = await pickBestMoneyInfiltrationLocation(ns,player.money);
            if (location && typeof location.reward?.['sellCash'] === 'number' && location.reward['sellCash'] > 0 && !isLocationCoolingDown(location.location?.name)) takeCash=true;
            else location=null;
        }
        const locationCity = location?.location?.city;
        const locationName = location?.location?.name;
        if (!location || !locationCity || !locationName || (!takeCash && !target)) {
            nextParallelTrainingAttempt=Date.now()+30000;
            benchmarkWork(ns,"parallel_progression",{phase:"no-infiltration",reason:"no-safe-reward-target",trainingFaction,requirement});
            return false;
        }
        if (breakToMainLoop()) return false;
        if (!takeCash && target) {
            pendingRepTarget = { status: "active", method: "infiltration", factionName: target.faction,
                currentRep: target.currentRep, targetRep: target.targetRep, remainingRep: target.targetRep - target.currentRep,
                infiltrationCity: locationCity, infiltrationLocation: locationName,
                etaMs: estimateRepInfiltrationEtaMs(location, target.targetRep - target.currentRep, player.city !== locationCity) };
            writeFactionRepTargetStatus(ns, pendingRepTarget);
        } else ns.rm(factionRepHashTargetFile);
        const start=Date.now(),before=player.skills,karmaBefore=ns.heart.break();
        const companyWork: CompanyWorkSnapshot | null = companyName ? { companyName, job: player.jobs[companyName] } : null;
        const result=await runInfiltrationRunner(ns,locationCity,locationName,
            takeCash?null:(target?.faction ?? null),takeCash,true,location,companyWork);
        recordObservedInfiltrationRunTime(location,result);
        if (result.launched) await healAfterInfiltrationIfNeeded(ns,"parallel infiltration");
        const after=await getPlayerInfo(ns),afterWork=await getCurrentWorkInfo(ns);
        const afterRep=takeCash||!target?null:await getFactionReputation(ns,target.faction);
        if (!takeCash && target && afterRep !== null) writeFactionRepTargetStatus(ns,{status:afterRep>=target.targetRep?"complete":result.launched?"active":"deferred",
            method:"infiltration",...(result.launched || result.reason === undefined ? {} : {reason:result.reason}),
            factionName:target.faction,currentRep:afterRep,targetRep:target.targetRep,
            remainingRep:Math.max(0,target.targetRep-afterRep)});
        pendingRepTarget = null;
        benchmarkWork(ns,"parallel_progression",{phase:companyName?"company-infiltration-scheduled":"gym-infiltration",trainingFaction,requirement,backgroundCompany:companyName,
            netCashDelta:after.money-player.money,karmaBefore,karmaAfter:ns.heart.break(),
            combatExpBefore:player.exp??null,combatExpAfter:after.exp??null,
            faction:takeCash?null:(target?.faction ?? null),takeCash,company:locationName,
            durationMs:Date.now()-start,success:result.success,reason:result.reason,
            workBefore:work.classType,workAfter:afterWork.classType??null,
            combatBefore:Object.fromEntries(["strength","defense","dexterity","agility"].map(k=>[k,before[k]])),
            combatAfter:Object.fromEntries(["strength","defense","dexterity","agility"].map(k=>[k,after.skills[k]])),
            factionRepGain:takeCash||!target||afterRep===null?null:afterRep-target.currentRep});
        if (!result.success) {
            if (!["market-recovery", "grafting-active", "background-company-changed"].includes(result.reason ?? ""))
                noteFailedInfiltration(location,result.reason);
            nextParallelTrainingAttempt=Date.now()+30000;
        }
        return result.success;
    } catch(err) {
        if (pendingRepTarget) {
            try { writeFactionRepTargetStatus(ns, { ...pendingRepTarget, status: "deferred", reason: "parallel-error", etaMs: null }); }
            catch { /* The attempt already failed. Keep the faction worker available. */ }
        }
        nextParallelTrainingAttempt=Date.now()+30000;
        benchmarkWork(ns,"parallel_progression",{phase:"no-infiltration",trainingFaction,reason:"parallel-error",detail:String(err)});
        return false; // Gym progression continues if infiltration cannot be scheduled.
    }
}

// INFILTRATION-CHARISMA-V1
async function trainInfiltrationCharisma(ns: NS, preferredCity: string | null): Promise<boolean> {
    if (options['no-studying']) return false;

    const player = await getPlayerInfo(ns);

    if (player.skills.charisma >= getMinCombatStat(player))
        return false;

    const work = await getCurrentWorkInfo(ns);

    if (work.type === "GRAFTING") return false;

    if (String(work.classType || "").toLowerCase() === "leadership") {
        recordFocusStop(ns, "CLASS", "Leadership",
            "Cha ≥ " + getMinCombatStat(player));
        return true;
    }

    const city = uniByCity[player.city] ? player.city :
        (preferredCity !== null && uniByCity[preferredCity] ? preferredCity : "Volhaven");

    if (city !== player.city &&
        !isCrossCityBackgroundTrainingEnabled())
        return false;

    const travel =
        (city !== player.city ? cityTravelCost : 0) +
        (preferredCity && preferredCity !== city ? cityTravelCost : 0);

    if (player.money < options['pay-for-studies-threshold'] + travel ||
        (isBn8() && player.money < bn8CashReserve + travel))
        return false;

    if (city !== player.city && !await goToCity(ns, city))
        return false;

    return await study(ns, false, "Leadership", uniByCity[city] ?? null, "Cha ≥ " + getMinCombatStat(player));
}

async function startBackgroundCombatTraining(ns: NS, requirement: number, factionName = "unknown faction", preferredCity: string | null = null): Promise<boolean> {
    if (adaptiveBackgroundCombatEnabled()) {
        if(await tryAdaptiveCombatInvestment(ns,factionName,preferredCity,requirement))return true;
        return await ensureBackgroundWeakestCombatTraining(ns,factionName,preferredCity);
    }
    if (await trainInfiltrationCharisma(ns, preferredCity)) return true;
    const statOrder: CombatStat[] = ["strength", "defense", "dexterity", "agility"];
    const gymStatBySkill: Record<CombatStat, GymStat> = { strength: "str", defense: "def", dexterity: "dex", agility: "agi" };
    const player = await getPlayerInfo(ns);
    const deficientStats = statOrder.filter(stat => player.skills[stat] < requirement);
    if (deficientStats.length == 0) return true;
    const gymName = isCrossCityBackgroundTrainingEnabled() ?
        chooseBackgroundTrainingGym(player, requirement, preferredCity, preferredCity) :
        bestGymByCity[player.city];
    if (!gymName) return false;
    const gymCity = getGymCity(gymName);
    const currentWork = await getCurrentWorkInfo(ns);
    if (await activeCompanyResetHold(ns, currentWork)) return true;
    const investment = chooseCombatInvestment({ skills: player.skills, maxMs: Infinity,
        candidates: deficientStats.map(stat => {
            const target = Math.min(requirement, player.skills[stat] + 25);
            return { stat, target, etaMs: 1.25 * estimateGymStatTrainingMs(player, stat, target, gymName) };
        }) });
    const statToTrain = investment?.stat ?? deficientStats.sort((a, b) => player.skills[a] - player.skills[b])[0];
    if (!statToTrain) return false;
    const expectedGymStat = gymStatBySkill[statToTrain];
    const currentClassType = String(currentWork.classType || "").toLowerCase();
    if (!gymName) {
        if (["str", "def", "dex", "agi"].includes(currentClassType) && currentClassType !== expectedGymStat) {
            await stop(ns);
            log(ns, `Stopped unrelated background ${currentClassType} training because "${factionName}" needs ${statToTrain}, ` +
                `but city ${player.city} has no gym. Infiltration will continue.`, false, 'info');
        } else {
            log(ns, `Cannot prepare background ${statToTrain} training for "${factionName}" because city ${player.city} has no gym. ` +
                `Infiltration will continue.`, false, 'info');
        }
        return false;
    }
    const routeRequiredMoney = getPaidTrainingRequiredMoney(player, gymName, preferredCity);
    if (isCrossCityBackgroundTrainingEnabled() &&
        !await ensureCashForAction(ns, player, routeRequiredMoney, `prepare background ${statToTrain} training at ${gymName} before "${factionName}"`)) {
        log(ns, `Cannot prepare background ${statToTrain} training at ${gymName} before "${factionName}" because cash is insufficient ` +
            `for gym + infiltration travel. Need ${formatMoney(routeRequiredMoney)}, ` +
            `have ${formatMoney(player.money)}. Infiltration will continue.`, false, 'info');
        return false;
    }
    if (currentClassType === expectedGymStat && currentWork.location === gymName) {
        recordFocusStop(ns, "CLASS", expectedGymStat, "Combat ≥ " + requirement);
        return true;
    }
    if (currentWork.type == "GRAFTING") {
        log(ns, `Cannot prepare background ${statToTrain} training at ${gymName} before "${factionName}" because grafting is active. ` +
            `Infiltration will continue without background training.`, false, 'info');
        return false;
    }
    if (currentWork.type && !["CLASS", ""].includes(currentWork.type)) {
        await stop(ns);
        log(ns, `Stopped current ${currentWork.type} work to prepare background ${statToTrain} training at ${gymName} ` +
            `before "${factionName}". Infiltration still has priority.`, false, 'info');
    }
    const started = await workOutAtGym(ns, false, expectedGymStat, gymName, "Combat ≥ " + requirement);
    if (started)
        log(ns, `Prepared background ${statToTrain} training at ${gymName}${gymCity ? ` in ${gymCity}` : ""} for "${factionName}" before starting infiltration. ` +
            `Current combat min ${getMinCombatStat(player)}, target ${requirement}.`, false, 'info');
    else
        log(ns, `Failed to prepare background ${statToTrain} training at ${gymName} for "${factionName}". ` +
            `Infiltration will continue.`, false, 'warning');
    return started;
}

/** @param {NS} ns */
async function stopBackgroundCombatTraining(ns: NS, reason = "infiltration"): Promise<boolean> {
    const currentWork = await getCurrentWorkInfo(ns);
    const currentClassType = String(currentWork.classType || "").toLowerCase();
    if (!["str", "def", "dex", "agi"].includes(currentClassType)) return false;
    await stop(ns);
    log(ns, `Stopped background ${currentClassType} training before ${reason}. Infiltration has priority.`, false, 'info');
    return true;
}

async function activeCompanyResetHold(ns: NS, work: CurrentWorkSnapshot | Record<string, never>): Promise<boolean> {
    if (work?.type !== "COMPANY") return false;
    try {
        const state = JSON.parse(ns.read("/Temp/faction-manager-install-state.txt") || "{}");
        const hold = state.companyResetHold;
        if (!hold || hold.closed || Date.now() >= hold.deadline || hold.company !== work.companyName) return false;
        return state.lastAugReset === (await getResetInfoRd(ns)).lastAugReset;
    } catch { return false; }
}

const backgroundCombatPlanFile="/Temp/background-combat-plan.txt";
function readBackgroundCombatPlan(ns: NS): WorkBackgroundCombatPlan | null {
    try {
        const value: unknown = JSON.parse(ns.read(backgroundCombatPlanFile) || "null");
        if (!isRecord(value) || typeof value['augStart'] !== 'number' || typeof value['gymStat'] !== 'string' || !isGymStat(value['gymStat']) ||
            typeof value['gym'] !== 'string' || typeof value['deadline'] !== 'number' || typeof value['target'] !== 'number' ||
            typeof value['stat'] !== 'string' || !isCombatStat(value['stat']) ||
            typeof value['startSkill'] !== 'number' || typeof value['started'] !== 'number') return null;
        return {
            augStart: value['augStart'], gymStat: value['gymStat'], gym: value['gym'], deadline: value['deadline'],
            target: value['target'], stat: value['stat'], startSkill: value['startSkill'], started: value['started'],
        };
    } catch { return null; }
}
async function stopMatchingBackgroundGym(ns: NS, stat: GymStat, gym: string): Promise<boolean>{
    return await getNsDataValidated(ns,`(() => {
        const w=ns.singularity.getCurrentWork();
        return w?.type==="CLASS"&&w.classType===ns.args[0]&&w.location===ns.args[1]&&ns.singularity.stopAction();
    })()`,"/Temp/background-combat-stop-v1.txt",[stat,gym],value=>parseBoolean(value,'background gym stop'));
}
async function enforceBackgroundCombatPlan(ns: NS, player: PlayerSnapshot | null = null, force = false, duringInfiltration = false): Promise<boolean> {
    const plan=readBackgroundCombatPlan(ns);
    if(!plan)return false;
    if(plan.augStart!==currentLastAugReset){ns.rm(backgroundCombatPlanFile);return false;}
    player=player||await getPlayerInfo(ns);
    const work=await getCurrentWorkInfo(ns);
    const reason=backgroundCombatStopReason(plan,{skills:player.skills,work,now:Date.now(),augStart:currentLastAugReset});
    if(reason==="work-changed"){ns.rm(backgroundCombatPlanFile);return false;}
    if(!reason&&!force)return false;
    // BN3: optional gym work overlaps infiltration at no extra focus cost.
    // Finish the current run before rotating an achieved/expired block, provided
    // cash is safe. The runner's watchdog bounds the extension.
    if(!force&&duringInfiltration&&currentBitnode===3&&
        (reason==="target-reached"||reason==="block-expired")&&
        player.money>Math.max(10e6,Number(ns.read("reserve.txt"))||0)+1e6)return false;
    // Recheck the exact gym job inside the stop command. Never stop company, grafting or other work.
    const stopped=await stopMatchingBackgroundGym(ns,plan.gymStat,plan.gym);
    ns.rm(backgroundCombatPlanFile);
    if(stopped){
        ns.rm("/Temp/focus-stop.txt");
        benchmarkWork(ns,"adaptive_combat_end",{stat:plan.stat,target:plan.target,startSkill:plan.startSkill,
            endSkill:player.skills[plan.stat],durationMs:Date.now()-plan.started,reason:reason??"released"});
    }
    return !!stopped;
}
async function tryAdaptiveCombatInvestment(ns: NS, reason: string, preferredCity: string | null, requirement: number | null = null): Promise<boolean> {
    await enforceBackgroundCombatPlan(ns);
    const player = await getPlayerInfo(ns);
    const work = await getCurrentWorkInfo(ns);
    if (await activeCompanyResetHold(ns, work)) return true;
    if (work.type === "GRAFTING" || await isValidInterruption(ns, work)) return false;
    const prior=readBackgroundCombatPlan(ns);
    // Keep an unfinished live training block instead of restarting it every run.
    if(prior&&work.type==="CLASS"&&work.classType===prior.gymStat&&work.location===prior.gym&&
        !backgroundCombatStopReason(prior,{skills:player.skills,work,now:Date.now(),augStart:currentLastAugReset})){
        recordFocusStop(ns,"CLASS",prior.gymStat,"Adaptive combat "+prior.stat+" ≥ "+prior.target);
        return true;
    }
    const targets=balancedCombatTargets(player.skills,requirement);
    const trainingGoal=Math.max(requirement??0,...targets.map(c=>c.target),100);
    const gym = isCrossCityBackgroundTrainingEnabled() ?
        chooseBackgroundTrainingGym(player, trainingGoal, preferredCity, preferredCity) : bestGymByCity[player.city];
    if (!gym) {
        await enforceBackgroundCombatPlan(ns,player,true);
        const classType = work.classType;
        if(work.type==="CLASS"&&typeof work.location === 'string'&&typeof classType === 'string'&&isGymStat(classType))
            await stopMatchingBackgroundGym(ns,classType,work.location);
        return false;
    }
    const candidates = targets.flatMap(c=>[...new Set([c.target,Math.min(c.target,player.skills[c.stat]+5),Math.min(c.target,player.skills[c.stat]+1)])]
        .map(target=>({stat:c.stat,target,etaMs:Math.max(1000,1.25*estimateGymStatTrainingMs(player,c.stat,target,gym))})));
    // If even one level is slow, a bounded 60s block still earns XP in parallel.
    const investment = chooseCombatInvestment({ skills: player.skills, candidates }) ??
        (requirement===null?candidates.filter(c=>Number.isFinite(c.etaMs)&&c.target===player.skills[c.stat]+1)
            .sort((a,b)=>player.skills[a.stat]-player.skills[b.stat]||a.etaMs-b.etaMs)[0]:null);
    if (!investment) {
        await enforceBackgroundCombatPlan(ns,player,true);
        // Recover an unbounded legacy gym job only in this optional training context.
        const classType = work.classType;
        if(work.type==="CLASS"&&typeof work.location === 'string'&&typeof classType === 'string'&&isGymStat(classType)&&!readBackgroundCombatPlan(ns))
            await stopMatchingBackgroundGym(ns,classType,work.location);
        return false;
    }
    const stat = gymStatBySkill[investment.stat];
    const goal = "Adaptive combat " + investment.stat + " ≥ " + investment.target;
    if(prior&&prior.stat===investment.stat&&prior.gym===gym&&work.type==="CLASS"&&work.classType===stat&&work.location===gym){
        recordFocusStop(ns,"CLASS",stat,"Adaptive combat "+prior.stat+" ≥ "+prior.target);
        return true; // Do not roll the deadline forward on every infiltration.
    }
    if(prior)await enforceBackgroundCombatPlan(ns,player,true);
    if (!await ensureCashForAction(ns, player, getPaidTrainingRequiredMoney(player, gym, preferredCity), goal)){
        const classType = work.classType;
        if(work.type==="CLASS"&&typeof work.location === 'string'&&typeof classType === 'string'&&isGymStat(classType))
            await stopMatchingBackgroundGym(ns,classType,work.location);
        return false;
    }
    const current=await getCurrentWorkInfo(ns);
    if(current.type==="GRAFTING"||await activeCompanyResetHold(ns,current))return false;
    const started=current.type==="CLASS"&&current.classType===stat&&current.location===gym ||
        await workOutAtGym(ns,false,stat,gym,goal);
    if (started) {
        const now=Date.now();
        await ns.write(backgroundCombatPlanFile,JSON.stringify({stat:investment.stat,gymStat:stat,gym,target:investment.target,
            startSkill:player.skills[investment.stat],started:now,deadline:now+60000,augStart:currentLastAugReset}),"w");
        recordFocusStop(ns,"CLASS",stat,goal);
        benchmarkWork(ns,"adaptive_combat_training",{stat:investment.stat,target:investment.target,
            etaMs:investment.etaMs,skills:player.skills,hp:player.hp,gym,reason,blockMs:60000,
            previousWork:work.type,previousCompany:work.companyName??null});
    }
    return started;
}

/** @param {NS} ns */
async function ensureBackgroundWeakestCombatTraining(ns: NS, reason: string = "infiltration", preferredCity: string | null = null): Promise<boolean> {
    if (adaptiveBackgroundCombatEnabled()) {
        if (syndicatePriorityEnabled()) {
            const player = await getPlayerInfo(ns);
            const requirement = requiredCombatByFaction["The Syndicate"] ?? Number.NaN;
            if (!player.factions.includes("The Syndicate") && getMinCombatStat(player) < requirement &&
                getCombatTrainingAssessment(player, requirement, preferredCity).plan.sequentialEtaMs <=
                    getFactionInviteBudgetMs(currentBitnode, options['max-faction-invite-minutes'], false) &&
                await tryAdaptiveCombatInvestment(ns, reason, preferredCity, requirement)) return true;
        }
        if (await tryAdaptiveCombatInvestment(ns, reason, preferredCity)) return true;
        if (parallelProgressionEnabled() && await ensureParallelCompanyWork(ns)) return true;
        // No eligible bounded combat investment: do not fall through to unlimited weakest-stat work.
        await enforceBackgroundCombatPlan(ns,null,true);
        return false;
    }
    if (await trainInfiltrationCharisma(ns, preferredCity)) return true;
    const statOrder: CombatStat[] = ["strength", "defense", "dexterity", "agility"];
    const gymStatBySkill: Record<CombatStat, GymStat> = { strength: "str", defense: "def", dexterity: "dex", agility: "agi" };
    const player = await getPlayerInfo(ns);
    const gymName = isCrossCityBackgroundTrainingEnabled() ?
        chooseBackgroundTrainingGym(player, 0, preferredCity, preferredCity) :
        bestGymByCity[player.city];
    if (!gymName) return false;
    const gymCity = getGymCity(gymName);
    const statToTrain = statOrder.sort((a, b) => (player.skills[a] || 0) - (player.skills[b] || 0))[0];
    if (!statToTrain) return false;
    const expectedGymStat = gymStatBySkill[statToTrain];
    const currentWork = await getCurrentWorkInfo(ns);
    const currentClassType = String(currentWork.classType || "").toLowerCase();
    const routeRequiredMoney = getPaidTrainingRequiredMoney(player, gymName, preferredCity);
    if (isCrossCityBackgroundTrainingEnabled() &&
        !await ensureCashForAction(ns, player, routeRequiredMoney, `prepare background ${statToTrain} training at ${gymName} before ${reason}`)) {
        log(ns, `Cannot prepare background ${statToTrain} training at ${gymName} before ${reason} because cash is insufficient ` +
            `for gym + infiltration travel. Need ${formatMoney(routeRequiredMoney)}, ` +
            `have ${formatMoney(player.money)}. Infiltration will continue.`, false, 'info');
        return false;
    }
    if (currentClassType === expectedGymStat && currentWork.location === gymName) {
        recordFocusStop(ns, "CLASS", expectedGymStat, "No fixed target");
        return true;
    }
    if (currentWork.type == "GRAFTING") {
        log(ns, `Cannot prepare background ${statToTrain} training before ${reason} because grafting is active. ` +
            `Infiltration will continue without background training.`, false, 'info');
        return false;
    }
    if (currentWork.type && !["CLASS", ""].includes(currentWork.type)) {
        await stop(ns);
        log(ns, `Stopped current ${currentWork.type} work to prepare background ${statToTrain} training before ${reason}.`, false, 'info');
    }
    const started = await workOutAtGym(ns, false, expectedGymStat, gymName, "No fixed target");
    if (started)
        log(ns, `Prepared background ${statToTrain} training at ${gymName}${gymCity ? ` in ${gymCity}` : ""} before ${reason}. ` +
            `Combat min ${getMinCombatStat(player)}.`, false, 'info');
    return started;
}

/** @param {NS} ns
 * Helper to wait for studies to be complete */
async function monitorStudies(ns: NS, stat: string, requirement: number): Promise<boolean> {
    let lastStatusUpdateTime = 0;
    const initialWork = await getCurrentWorkInfo(ns);
    while (!breakToMainLoop()) {
        const currentWork = await getCurrentWorkInfo(ns);
        if (!(currentWork.classType) || currentWork.classType != initialWork.classType) {
            log(ns, `WARNING: Something interrupted our studies.` +
                `\nWAS: ${JSON.stringify(initialWork)}\nNOW: ${JSON.stringify(currentWork)}`, false, 'warning');
            return false;
        }
        const player = await getPlayerInfo(ns);
        const currentSkill = requireRecordNumber(player.skills, stat, 'player skill');
        if (currentSkill >= requirement) {
            log(ns, `SUCCESS: Achieved ${stat} level ${currentSkill} >= ${requirement} while studying`, false, 'info');
            return true;
        }
        if ((Date.now() - lastStatusUpdateTime) > statusUpdateInterval) {
            lastStatusUpdateTime = Date.now();
            log(ns, `Studying "${currentWork.classType}" at ${currentWork.location} until ${stat} reaches ${requirement}. ` +
                `Currently at ${currentSkill}...`, false, 'info'); // TODO: Compute an ETA, and configure training threshold based on ETA
        }
        await ns.sleep(loopSleepInterval);
    }
    return false;
}

/** @param {NS} ns */
export async function waitForFactionInvite(ns: NS, factionName: string, maxWaitTime = waitForFactionInviteTime): Promise<boolean> {
    ns.print(`Waiting for invite from faction "${factionName}" (game may delay this up to ${formatDuration(maxWaitTime)})...`);
    let waitTime = maxWaitTime;
    let lastFactionCount = null;
    do {
        var invitations = await checkFactionInvites(ns);
        var joinedFactions = (await getPlayerInfo(ns)).factions;
        const factionCount = invitations.length + joinedFactions.length;
        if (invitations.includes(factionName) || joinedFactions.includes(factionName))
            break;
        // If we recieved an invite, just not for the faction we wanted, reset the timer
        if (lastFactionCount === null) lastFactionCount = factionCount;
        if (factionCount > lastFactionCount) {
            ns.print(`INFO: Recieved a new invite, but not from "${factionName}". ` +
                `Invites are sent on a delay, so resetting the ${formatDuration(maxWaitTime)} timer...`);
            waitTime = maxWaitTime;
            lastFactionCount = factionCount;
        }
        await ns.sleep(loopSleepInterval);
    } while (!invitations.includes(factionName) && !joinedFactions.includes(factionName) && (waitTime -= loopSleepInterval) > 0);
    if (joinedFactions.includes(factionName)) // Another script may have auto-joined this faction before we could
        ns.print(`An external script has joined faction "${factionName}" for us.`);
    else if (!invitations.includes(factionName)) {
        log(ns, `ERROR: Waited ${formatDuration(maxWaitTime)}, but still have not recieved an invite for faction: "${factionName}" (Requirements not met?)`, false, 'error');
        return false;
    } else if (!(await tryJoinFaction(ns, factionName))) {
        log(ns, `ERROR: Something went wrong. Earned "${factionName}" faction invite, but failed to join it.`, false, 'error');
        return false;
    }
    return true;
}

/** @param {NS} ns */
export async function tryJoinFaction(ns: NS, factionName: string): Promise<boolean> {
    var joinedFactions = (await getPlayerInfo(ns)).factions;
    if (joinedFactions.includes(factionName))
        return true;
    if (!(await getNsDataThroughFile(ns, `ns.singularity.joinFaction(ns.args[0])`, null, [factionName])))
        return false;
    log(ns, `Joined faction "${factionName}"`, false, 'success');
    if (factionName === "The Syndicate")
        benchmarkWork(ns, "syndicate_progression", {phase:"joined",unlockMs:Date.now()-currentLastAugReset});
    return true;
}

/** @param {NS} ns
 * @returns {Promise<Player>} the result of ns.getPlayer() */
async function getPlayerInfo(ns: NS): Promise<PlayerSnapshot> {
    //return ns.getPlayer(); // Note: We may decide that we call this frequently enough it is not worth ram-dodging
    return await getNsDataValidated(ns, `ns.getPlayer()`, null, null, parsePlayerSnapshot);
}

/** @param {NS} ns
 * @returns {Promise<ResetInfo>} the result of ns.getResetInfo() */
async function getResetInfoRd(ns: NS): Promise<ResetSnapshot> {
    return await getNsDataValidated(ns, `ns.getResetInfo()`, null, null, parseResetSnapshot);
}

/** @param {NS} ns
 * @returns {Promise<Task>} The result of ns.singularity.getCurrentWork() */
async function getCurrentWorkInfo(ns: NS): Promise<CurrentWorkSnapshot> {
    return await getNsDataValidated(ns, 'ns.singularity.getCurrentWork()', null, null, parseCurrentWorkSnapshot); // Easier than null-coalescing everywhere
}

/** @param {NS} ns
 *  @returns {Promise<string[]>} List of new faction invites */
async function checkFactionInvites(ns: NS): Promise<string[]> {
    return await getNsDataValidated(ns, 'ns.singularity.checkFactionInvitations()', null, null,
        value => parseStringArray(value, 'faction invitations'));
}

/** @param {NS} ns */
async function closeTransientGameWindows(ns: NS) {
    // The game keeps invitations in its faction list when "Decide later" is clicked.
    // No generic close-button or Escape fallback.
    try {
        if (!eval("window").tmrAutoInf && dismissIdleNotification())
            devConsoleLog("Dismissed a known faction notification.");
    } catch {}
}

/** @param {NS} ns
 *  @returns {Promise<GangGenInfo|boolean>} Gang information, if we're in a gang, or False */
async function getGangInfo(ns: NS): Promise<{ faction: string } | false> {
    return await getNsDataValidated(ns, 'ns.gang.inGang() ? ns.gang.getGangInformation() : false', '/Temp/gang-stats.txt', null, value => {
        if (value === false) return false;
        if (!isRecord(value) || typeof value['faction'] !== 'string') throw new Error('The dynamic gang snapshot has an invalid shape.');
        return { faction: value['faction'] };
    });
}

/** @param {NS} ns
 *  @returns {Promise<Number>} Current reputation with the specified faction */
async function getFactionReputation(ns: NS, factionName: string): Promise<number> {
    return await getNsDataValidated(ns, `ns.singularity.getFactionRep(ns.args[0])`, null, [factionName], value => parseNumber(value, 'faction reputation'));
}

/** @param {NS} ns
 *  @returns {Promise<Number>} Current reputation with the specified company */
async function getCompanyReputation(ns: NS, companyName: string): Promise<number> {
    return await getNsDataValidated(ns, `ns.singularity.getCompanyRep(ns.args[0])`, null, [companyName], value => parseNumber(value, 'company reputation'));
}

/** @param {NS} ns
 *  @returns {Promise<Number>} Current favour with the specified faction */
async function getCurrentFactionFavour(ns: NS, factionName: string): Promise<number> {
    return await getNsDataValidated(ns, `ns.singularity.getFactionFavor(ns.args[0])`, null, [factionName], value => parseNumber(value, 'faction favor'));
}

/** @param {NS} ns
 *  @returns {Promise<Number>} The hacking level required for the specified server */
async function getServerRequiredHackLevel(ns: NS, serverName: string): Promise<number> {
    return await getNsDataValidated(ns, `ns.getServerRequiredHackingLevel(ns.args[0])`, null, [serverName], value => parseNumber(value, 'server hacking requirement'));
}

let lastInterruptionNotice = "";
/** Checks whether the current work being perform qualifies as a valid interruption (true),
 *  or whether we should go back to what we were doing before we were interrupted (false).
 * @param {NS} ns
 * @param {Task?} currentWork (optional) The work the player is currently doing, if already retrieved.
 * @return {bool} true if we should stop what we're doing and let the interruption continue.
 */
async function isValidInterruption(ns: NS, currentWork: CurrentWorkSnapshot = {}): Promise<boolean> {
    let interruptionNotice = "";
    currentWork ??= await getCurrentWorkInfo(ns); // Retrieve current work (unless it was passed in)
    // Focus-changing work must always yield to a graft. Infiltration uses the
    // dedicated path in the main loop, which never enters focus-changing code.
    if (currentWork.type == "GRAFTING") {
        interruptionNotice = "Grafting in progress. Pausing all activity to avoid interrupting...";
        wasGrafting = true;
    }
    // If bladeburner is currently active, but we do not yet have The Blade's Simulacrum, we may choose to we pause working.
    else if (7 in dictSourceFiles && !hasSimulacrum && !options['no-bladeburner-check']) {
        // Heuristic: If we're in a gang, its rep will give us access to most augs, we can take a break from working in favour of bladeburner progress.
        // Otherwise only yield to active BlackOps. Long Bladeburner rank grinds should not keep faction work from running.
        // TODO: Are there other situations we want to prioritize bladeburner over normal work? Perhaps if we're in a Bladeburner BN? (6 or 7)
        // Check if the player has joined bladeburner (can stop checking once we see they are)
        playerInBladeburner = playerInBladeburner || await getNsDataValidated(ns, 'ns.bladeburner.inBladeburner()', null, null,
            value => parseBoolean(value, 'Bladeburner membership'));
        if (playerInBladeburner && (playerGang || await shouldYieldToBladeburner(ns))) {
            if (playerGang)
                interruptionNotice = `Gang will give us most augs, so pausing work to allow Bladeburner to operate.`;
            else
                interruptionNotice = `Active BlackOp is more important than faction work right now.`;
            shouldExitForBladeburner = true;
            if (currentWork.type)
                await stop(ns); // Stop working so bladeburner can run (bladeburner won't interrupt work for us)
        }
    }

    // If we decided to pause focus-work, display a message and return true
    if (interruptionNotice != "") {
        if (lastInterruptionNotice != interruptionNotice) { // If we haven't already notified that we're pausing activity, do this now
            log(ns, `INFO: ${interruptionNotice}`, false, 'info');
            lastInterruptionNotice = interruptionNotice;
        }
        mainLoopStart = 0; // Ensure that any check for "break to main loop"
        return true;
    }
    return false;
}

async function shouldYieldToBladeburner(ns: NS) {
    if (scope < 2) return false;
    const currentAction = await getNsDataValidated(ns, 'ns.bladeburner.getCurrentAction()', '/Temp/bladeburner-current-action.txt', null, value => {
        if (value === null) return null;
        if (!isRecord(value) || (value['type'] !== undefined && typeof value['type'] !== 'string'))
            throw new Error('The Bladeburner current-action snapshot has an invalid shape.');
        return typeof value['type'] === 'string' ? { type: value['type'] } : {};
    });
    return currentAction?.type == "Black Operations";
}

let lastFactionWorkStatus = "";
let lastAdaptiveCashAttempt = 0;
let lastPassiveFactionStatus = "";
let lastPassiveFactionStatusUpdate = 0;
/** * Checks how much reputation we need with this faction to buy useful augmentations, then works to that amount.
 * @param {NS} ns
 * @param {string} factionName The faction to work for
 * @param {boolean} forceThroughInvitePriority Continue even when --prioritize-invites would normally defer faction work.
 * @param {boolean} forceBestAug Set to true to a) ignore "desired" stats and just work towards the most expensive (rep) agumentation,
 *                                          and b) keep going until we can buy all augmentations.
 * @param {boolean|number} forceRep Set to true to force working for reputation despite earlier completion heuristics.
 *                               Hack: If set to a number, we will work until that reputation amount regardless of augmentation reputation requirements.
 * */
export async function workForSingleFaction(ns: NS, factionName: string, forceThroughInvitePriority = false, forceBestAug = false, forceRep: boolean | number = false) {
    if (playerGang === factionName && !options['allow-active-gang-reputation']) return false;
    if (passiveInfiltrationFactions.includes(factionName))
        return await handlePassiveInfiltrationFaction(ns, factionName);
    const highestRepAug = (forceBestAug ? mostExpensiveAugByFaction[factionName] : mostExpensiveDesiredAugByFaction[factionName]) ?? -1;
    let startingFavor = dictFactionFavors[factionName] || 0; // How much favour do we already have with this faction?
    let factionRepRequired = highestRepAug;
    let targetAugCost = Math.max(0, mostExpensiveDesiredAugCostByFaction[factionName] || 0);
    let targetAugmentation = null;
    const incremental = !forceBestAug && forceRep !== true && (usesIncrementalFactionRepTargets(currentBitnode, options, factionName)||
        (hasRedPillPurchased&&usesDaedalusVictoryPriority(currentBitnode)&&!options['crime-focus']&&!options['invites-only']));
    const donationEligible = currentBitnode!==8 &&
        factionName !== playerGang && !cannotWorkForFactions.includes(factionName) &&
        !passiveInfiltrationFactions.includes(factionName);
    const favorThreshold = Math.floor(150 * (bitNodeMults?.FavorToDonateToFaction ?? 1));
    const favorRepRequired = reputationForFavor(startingFavor, favorThreshold);
    const daedalusPriority = usesRedPillPriority(currentBitnode) && factionName === "Daedalus" && !hasRedPillPurchased;
    if (daedalusPriority && redPillRepRequirement !== null && redPillRepRequirement > 0)
        factionRepRequired = redPillRepRequirement;
    if (forceBestAug)// If forced, ensure we earn enough rep to buy the highest rep augmentation
        factionRepRequired = Math.max(factionRepRequired, highestRepAug);
    if (typeof forceRep === 'number' && forceRep > 0) // If forceRep is a number (not just a flag 'true'), ensure we earn the specified rep amount
        factionRepRequired = Math.max(factionRepRequired, forceRep)
    // Check for any reasons to skip working for this faction
    if (!daedalusPriority && !forceRep && highestRepAug == -1 && !firstFactions.includes(factionName) && !options['get-invited-to-every-faction'])
        return ns.print(`All "${factionName}" augmentations are owned. Skipping unlocking faction...`);
    // Ensure we get an invite to location-based factions we might want / need
    const inviteStatus = await earnFactionInvite(ns, factionName);
    if (inviteStatus === "deferred")
        return false;
    if (!inviteStatus)
        return ns.print(`We are not yet part of faction "${factionName}". Skipping working for faction...`);
    let currentReputation = await getFactionReputation(ns, factionName);
    if (incremental) {
        if (typeof forceRep === 'number' && forceRep > 0) {
            factionRepRequired = forceRep;
            targetAugCost = 0;
        } else {
            const goals = factionRepGoals[factionName] ?? [];
            if (!goals.length) return false;
            const ownedRaw: unknown = await getNsDataThroughFile(ns, 'ns.singularity.getOwnedAugmentations(true)', '/Temp/faction-rep-milestone-owned.txt');
            const owned = Array.isArray(ownedRaw) ? ownedRaw.filter((a: unknown): a is string => typeof a === 'string') : [];
            let candidates=goals;
            if(currentBitnode===3||(hasRedPillPurchased&&usesDaedalusVictoryPriority(currentBitnode))){
                const p=await getPlayerInfo(ns),wealth=p.money+await getStocksValue(ns);
                const budget=Math.max(0,wealth-(Number(ns.read("reserve.txt"))||0));
                candidates=goals.filter(g=>g.cost<=budget);
            }
            const goal = chooseFactionRepMilestone(candidates, currentReputation, new Set(owned));
            if (!goal) return false;
            targetAugmentation = goal.name;
            factionRepRequired = goal.requiredRep;
            targetAugCost = Math.max(0, goal.cost || 0);
        }
    }
    // If the best faction aug is within 10% of our current rep, grind all the way to it so we can get it immediately, regardless of our current rep target
    if (!incremental && !daedalusPriority && (forceBestAug || highestRepAug <= 1.1 * Math.max(currentReputation, factionRepRequired)))
        factionRepRequired = Math.max(highestRepAug, factionRepRequired);
    // Daedalus keeps grinding until the manager actually decides to reset; never idle at the favour milestone.
    // Other factions retain the existing milestone policy for now.
    if (!daedalusPriority && donationEligible && !forceBestAug && !forceRep && startingFavor < favorThreshold &&
        favorRepRequired > 0 && favorRepRequired < 0.9 * factionRepRequired)
        factionRepRequired = favorRepRequired;
    if (donationEligible && !forceBestAug && !forceRep && startingFavor >= favorThreshold &&
        currentReputation < factionRepRequired) {
        const p = await getPlayerInfo(ns);
        const wealth = p.money + await getStocksValue(ns);
        const cost = daedalusPriority ? 0 : targetAugCost;
        const donation = 1e6 * (factionRepRequired - currentReputation) /
            Math.max(0.000001, p.mults.faction_rep * (bitNodeMults?.FactionWorkRepGain ?? 1));
        benchmarkWork(ns, "donation_evaluation", {
            faction: factionName, rep: currentReputation, target: factionRepRequired,
            favor: startingFavor, donationCost: donation, augCostEstimate: cost,
            cash: p.money, wealth, reserve: Number(ns.read("reserve.txt") || 0)
        });
        // Do not skip work simply because donations are unlocked: cash must cover it.
        if (wealth - Math.max(0, Number(ns.read("reserve.txt") || 0)) >= cost + donation) {
            writeFactionRepTargetStatus(ns, {
                status: "complete", factionName, currentRep: currentReputation,
                targetRep: factionRepRequired, remainingRep: factionRepRequired - currentReputation,
                method: "donation-affordable", highestRepAug, forceBestAug, forceRep
            });
            return false;
        }
    }
    if (currentReputation >= factionRepRequired)
        return ns.print(`Faction "${factionName}" required rep of ${Math.round(factionRepRequired).toLocaleString('en')} has already been attained ` +
            `(Current rep: ${Math.round(currentReputation).toLocaleString('en')}). Skipping working for faction...`)

    ns.print(`Faction "${factionName}" Highest Aug Req: ${highestRepAug?.toLocaleString('en')}, Current Favor ` +
        `${startingFavor?.toFixed(2)}, Target Rep: ${Math.round(factionRepRequired).toLocaleString('en')}`);
    if (options['invites-only'])
        return ns.print(`--invites-only Skipping working for faction...`);
    if (options['prioritize-invites'] && !shouldBypassPrioritizeInvitesForFaction(factionName) &&
        !forceThroughInvitePriority && !forceBestAug && !forceRep) {
        loopHadPrioritizeInviteSkippedRep = true;
        return ns.print(`--prioritize-invites Skipping working for faction for now...`);
    }
    // Compare existing empirical direct-work rates with infiltration throughput.
    // Never probe work types during grafting, since the probe changes player focus.
    if ((await getCurrentWorkInfo(ns))?.type !== "GRAFTING") {
        const priorLoopStart = mainLoopStart;
        let probing = false;
        try {
            const p = await getPlayerInfo(ns);
            const candidate = await pickBestInfiltrationLocation(ns,
                Math.max(0, factionRepRequired - currentReputation), p.money, "");
            const infilRate = candidate ? (candidate.reward?.tradeRep || 0) /
                Math.max(0.001, estimateInfiltrationRunTimeMs(candidate) / 1000) : 0;
            probing = true;
            const direct = await detectBestFactionWork(ns, factionName, true);
            benchmarkWork(ns, "faction_method_comparison", {
                faction: factionName, rep: currentReputation, target: factionRepRequired, targetAugmentation,
                favor: startingFavor, favorThreshold, favorRepRequired, highestRepAug,
                directRate: direct?.bestRepRate, directWork: direct?.bestWork,
                directRateSource: direct?.rateSource,
                infiltrationRate: infilRate, infiltrationLocation: candidate?.location?.name,
                expectedRep: candidate?.reward?.tradeRep,
                estimatedRunMs: candidate ? estimateInfiltrationRunTimeMs(candidate) : null,
                focused: shouldFocus
            });
            if (direct.bestRepRate > 1.1 * infilRate &&
                await startWorkForFaction(ns, factionName, direct.bestWork, shouldFocus)) {
                ns.print(`INFO: Direct faction work selected for "${factionName}": ${formatNumberShort(direct.bestRepRate)} rep/s vs infiltration ${formatNumberShort(infilRate)} rep/s.`);
                let rate=direct.bestRepRate,anchorRep=await getFactionReputation(ns,factionName),anchorAt=Date.now();
                while (!breakToMainLoop()) {
                    currentReputation = await getFactionReputation(ns, factionName);
                    const remaining = Math.max(0, factionRepRequired - currentReputation);
                    const now=Date.now();
                    if(now-anchorAt>=60000){
                        rate=Math.max(0,1000*(currentReputation-anchorRep)/(now-anchorAt));
                        anchorRep=currentReputation;anchorAt=now;
                        // Reconsider the route if the sustained direct rate is
                        // clearly worse than the estimated infiltration rate.
                        if(remaining>0&&infilRate>0&&rate<.8*infilRate){
                            benchmarkWork(ns,"faction_method_comparison",{faction:factionName,directRate:rate,infiltrationRate:infilRate,decision:"switch-to-infiltration",rateSource:"sustained"});
                            break;
                        }
                    }
                    writeFactionRepTargetStatus(ns, {
                        status: remaining > 0 ? "active" : "complete",
                        factionName, currentRep: currentReputation, targetRep: factionRepRequired,
                        remainingRep: remaining, highestRepAug, forceBestAug, forceRep,
                        method: "direct-work", etaMs: rate>0?1000 * remaining / rate:null,
                        alternativeInfiltrationRate:infilRate>0?infilRate:null
                    });
                    if (remaining === 0) {
                        await stop(ns);
                        return true;
                    }
                    await ns.sleep(5000);
                    const work = await getCurrentWorkInfo(ns);
                    if (work?.type !== "FACTION" || work.factionName !== factionName)
                        return false;
                }
                const work = await getCurrentWorkInfo(ns);
                if (work?.type === "FACTION" && work.factionName === factionName)
                    await stop(ns);
                if(breakToMainLoop())return false;
                // Sustained-rate check chose infiltration: fall through to it.
            }
            await stop(ns);
        } catch (err) {
            mainLoopStart = priorLoopStart;
            if (probing) {
                try {
                    const work = await getCurrentWorkInfo(ns);
                    if (work?.type === "FACTION" && work.factionName === factionName)
                        await stop(ns);
                } catch {}
            }
            ns.print("INFO: Direct-work comparison unavailable; using infiltration.");
        }
    }
    let lastStatusUpdateTime = 0;
    let lastSelectedInfiltrationTarget = "";
    let stickyInfiltrationTarget = "";
    while ((currentReputation = (await getFactionReputation(ns, factionName))) < factionRepRequired) {
        writeFactionRepTargetStatus(ns, {
            status: "active",
            factionName,
            currentRep: currentReputation,
            targetRep: factionRepRequired,
            remainingRep: Math.max(0, factionRepRequired - currentReputation),
            highestRepAug,
            forceBestAug,
            forceRep,
        });
        await tryBuyReputation(ns, true);
        const shouldRefreshPriorities = breakToMainLoop();
        const remainingRep = Math.max(0, factionRepRequired - currentReputation);
        const currentPlayer = await getPlayerInfo(ns);
        if (factionName !== "Daedalus" && shouldPrioritizeDaedalus(currentBitnode, currentPlayer.factions, hasRedPillPurchased)) {
            mainLoopStart = 0;
            return false; // Safe boundary between infiltration attempts.
        }
        const currentMoney = currentPlayer.money;
        const stockValue = await getStocksValue(ns);
        const currentWealth = currentMoney + stockValue;
        const desiredAugCost = daedalusPriority ? 0 : targetAugCost;
        const moneyShortfall = Math.max(0, desiredAugCost - currentWealth);
        const bestLocation = await pickBestInfiltrationLocation(ns, remainingRep, currentMoney, stickyInfiltrationTarget);
        // ECONOMY-SAFE-V1: bounded cash opportunities while grinding reputation.
        // At most one attempt every three minutes, only for a real funding shortfall.
        if (currentBitnode!==8 && !forceRep &&
            (bitNodeMults.InfiltrationMoney || 0) > 0 &&
            Date.now() - lastAdaptiveCashAttempt >= 180000 &&
            (await getCurrentWorkInfo(ns))?.type !== "GRAFTING") {
            const reserve = Math.max(0, Number(ns.read("reserve.txt") || 0));
            const cashFloor = Math.min(1e9, Math.max(200e6, desiredAugCost * 0.1));
            const fundingGap = Math.max(0, desiredAugCost + reserve - currentWealth,
                cashFloor - currentMoney);
            if (fundingGap > 0) {
                lastAdaptiveCashAttempt = Date.now();
                const cashLocation = await pickBestMoneyInfiltrationLocation(ns, currentMoney, {fundingGap});
                const payout = cashLocation?.marketPlan?.nextReward ?? cashLocation?.reward?.sellCash ?? 0;
                if (cashLocation && payout > 0 && (payout >= Math.min(fundingGap, currentBitnode===10?10e6:100e6) || currentMoney < 200e6)) {
                    ns.print(`INFO: Adaptive infiltration: funding gap ${formatMoney(fundingGap)}, expected cash payout ${formatMoney(payout)}.`);
                    await runMoneyInfiltration(ns, cashLocation, currentMoney, currentMoney + fundingGap);
                    await ns.sleep(loopSleepInterval);
                    continue;
                }
            }
        }
        if (!bestLocation) {
            if (shouldRefreshPriorities)
                return ns.print('INFO: Interrupting infiltration to check on high-level priorities.');
            // A blocked optional rep route must not consume the entire cycle.
            // Give other factions and the idle cash fallback a chance to act.
            if(currentBitnode===10&&!daedalusPriority){
                printNoFactionInfiltrationTargetStatus(ns,factionName);
                benchmarkWork(ns,"faction_rep_deferred",{faction:factionName,reason:"no-feasible-infiltration"});
                return false;
            }
            printNoFactionInfiltrationTargetStatus(ns, factionName);
            await ns.sleep(loopSleepInterval);
            continue;
        }
        const currentWorkBeforeInfiltration = await getCurrentWorkInfo(ns);
        if (currentWorkBeforeInfiltration?.type == "GRAFTING" && !shouldTreatGraftingAsBackground(factionName)) {
            stickyInfiltrationTarget = getInfiltrationLocationKey(bestLocation);
            const pauseStatus = `Grafting active; pausing infiltration for "${factionName}" at "${bestLocation.location.name}" ` +
                `until grafting completes.`;
            if (lastFactionWorkStatus != pauseStatus) {
                lastFactionWorkStatus = pauseStatus;
                ns.print(pauseStatus);
            }
            infiltrationConsoleStatus(`paused ${bestLocation.location.name}@${bestLocation.location.city} -> ${factionName}: grafting-active v=${workForFactionsVersion}`);
            if (shouldRefreshPriorities)
                return ns.print('INFO: Interrupting infiltration to check on high-level priorities.');
            await ns.sleep(loopSleepInterval);
            continue;
        }
        const trainingTarget = await pickInfiltrationTrainingTarget(ns, currentMoney, remainingRep, bestLocation);
        if (trainingTarget) {
            log(ns, `INFO: Will train combat stats for "${factionName}" in the background while infiltrating. ` +
                `Current best target "${bestLocation.location.name}" has ETA ${formatDuration(trainingTarget.currentBestEtaMs)}, ` +
                `and "${trainingTarget.location.location.name}" is estimated at ${formatDuration(trainingTarget.totalEtaMs)} ` +
                `once all combat stats reach ${trainingTarget.requiredCombatStat}.`, false, 'info');
        }
        if (isCrossCityBackgroundTrainingEnabled()) {
            if (trainingTarget)
                await startBackgroundCombatTraining(ns, trainingTarget.requiredCombatStat, `${factionName} infiltration`, bestLocation.location.city);
            else
                await ensureBackgroundWeakestCombatTraining(ns, `${factionName} infiltration`, bestLocation.location.city);
        }
        const playerBeforeTravel = await getPlayerInfo(ns);
        const travelNeeded = playerBeforeTravel.city != bestLocation.location.city;
        const repPerRun=Math.max(1,bestLocation.marketPlan?.nextReward??bestLocation.reward.tradeRep);
        const remainingRuns=bestLocation.marketPlan?.runs??Math.max(1,Math.ceil(remainingRep/repPerRun));
        const etaMs = estimateRepInfiltrationEtaMs(bestLocation, remainingRep, travelNeeded);
        writeFactionRepTargetStatus(ns, {
            status: "active",
            factionName,
            currentRep: currentReputation,
            targetRep: factionRepRequired,
            remainingRep,
            highestRepAug,
            forceBestAug,
            forceRep,
            etaMs,
            remainingRuns,
            repPerRun,
            infiltrationCity: bestLocation.location.city,
            infiltrationLocation: bestLocation.location.name,
            travelNeeded,
        });
        if (shouldRefreshPriorities && !shouldFinishFactionRepTargetBeforePriorityRefresh(etaMs, remainingRuns)) {
            return ns.print('INFO: Interrupting infiltration to check on high-level priorities.');
        }
        const targetSummary = `${factionName}|${bestLocation.location.city}|${bestLocation.location.name}|${playerBeforeTravel.city}|${travelNeeded}|${remainingRuns}`;
        if (targetSummary != lastSelectedInfiltrationTarget) {
            lastSelectedInfiltrationTarget = targetSummary;
            infiltrationConsoleStatus(formatFactionInfiltrationSelection(bestLocation, factionName, remainingRep,
                travelNeeded ? `${playerBeforeTravel.city}->${bestLocation.location.city}` : ""));
        }
        if (travelNeeded) {
            const travelWorked = await goToCity(ns, bestLocation.location.city);
            if (!travelWorked) {
                devConsoleLog(`Travel failed from "${playerBeforeTravel.city}" to "${bestLocation.location.city}" for infiltration at "${bestLocation.location.name}".`);
                noteTravelFailedInfiltration(bestLocation);
                stickyInfiltrationTarget = getInfiltrationLocationKey(bestLocation);
                await ns.sleep(loopSleepInterval);
                continue;
            }
        }
        if (!isCrossCityBackgroundTrainingEnabled()) {
            if (trainingTarget)
                await startBackgroundCombatTraining(ns, trainingTarget.requiredCombatStat, `${factionName} infiltration`, bestLocation.location.city);
            else
                await ensureBackgroundWeakestCombatTraining(ns, `${factionName} infiltration`);
        }
        const infiltrationResult = await runInfiltrationRunner(ns, bestLocation.location.city, bestLocation.location.name, factionName, false, false, bestLocation);
        if(infiltrationResult.reason==='manual-inspection-pause')return false;
        recordObservedInfiltrationRunTime(bestLocation, infiltrationResult);
        await healAfterInfiltrationIfNeeded(ns, `${bestLocation.location.name} -> ${factionName}`);
        if (infiltrationResult.reason==="market-recovery"){stickyInfiltrationTarget="";continue;}
        if (!infiltrationResult.success) {
            if (infiltrationResult.reason == 'hospitalized')
                noteHospitalizedInfiltration(bestLocation);
            if (['travel-failed', 'direct-travel-failed'].includes(infiltrationResult.reason ?? ''))
                noteTravelFailedInfiltration(bestLocation);
            if (['timeout', 'previous-infiltration-active', 'reward-click-failed', 'button-not-found'].includes(infiltrationResult.reason ?? ''))
                noteFailedInfiltration(bestLocation, infiltrationResult.reason);
            if (shouldRetrySameInfiltrationTarget(infiltrationResult.reason))
                stickyInfiltrationTarget = getInfiltrationLocationKey(bestLocation);
            else
                stickyInfiltrationTarget = "";
            devConsoleLog(`Infiltration runner failed for "${factionName}" at "${bestLocation.location.name}" with reason "${infiltrationResult.reason}".`);
            const retryAction = shouldRetrySameInfiltrationTarget(infiltrationResult.reason) ?
                `Retrying the same target.` :
                `Retrying...`;
            log(ns, `WARN: Infiltration runner failed for "${factionName}" at "${bestLocation.location.name}" (${infiltrationResult.reason}). ${retryAction}`, false, 'warning');
            await ns.sleep(loopSleepInterval);
            continue;
        }
        stickyInfiltrationTarget = "";

        const estimatedRep = formatInfiltrationRepEstimate(bestLocation);
        const status = `Using infiltration at "${bestLocation.location.name}" for "${factionName}" until ${Math.round(factionRepRequired).toLocaleString('en')} rep ` +
            `(need ${Math.round(remainingRep).toLocaleString('en')} more, target pays ${estimatedRep}, ` +
            `${moneyShortfall > 0 ? `still short ${formatMoney(moneyShortfall)} for desired aug cost` : `money target covered`}).`;
        if (lastFactionWorkStatus != status || (Date.now() - lastStatusUpdateTime) > statusUpdateInterval) {
            lastFactionWorkStatus = status;
            lastStatusUpdateTime = Date.now();
            ns.print(`${status} Currently at ${Math.round(currentReputation).toLocaleString('en')}, ` +
                `estimated ${estimatedRep} rep per run.`);
        }
        await tryBuyReputation(ns, true);
        await ns.sleep(loopSleepInterval);
        if (!forceBestAug && !forceRep) {
            let currentFavor = await getCurrentFactionFavour(ns, factionName);
            if (currentFavor === undefined)
                log(ns, `ERROR: WTF... getCurrentFactionFavour returned 'undefined' for factionName: ${factionName}`, true, 'error');
            else if (currentFavor > startingFavor)
                startingFavor = dictFactionFavors[factionName] = currentFavor;
        }
    }
    if (currentReputation >= factionRepRequired) {
        writeFactionRepTargetStatus(ns, {
            status: "complete",
            factionName,
            currentRep: currentReputation,
            targetRep: factionRepRequired,
            remainingRep: 0,
            highestRepAug,
            forceBestAug,
            forceRep,
        });
        ns.print(`Attained ${Math.round(currentReputation).toLocaleString('en')} rep with "${factionName}" ` +
            `(needed ${factionRepRequired.toLocaleString('en')}).`);
    }
    return currentReputation >= factionRepRequired;
}

function formatInfiltrationRepEstimate(infiltration: InfiltrationSnapshot | null | undefined): string {
    const rep = infiltration?.reward?.tradeRep;
    return typeof rep === 'number' && Number.isFinite(rep) && rep > 0 ? `~${Math.round(rep).toLocaleString('en')}` : 'unknown';
}

/** Special-case factions whose reputation cannot be targeted directly.
 * Shadows of Anarchy gains reputation from successful infiltration itself, regardless of the selected reward target. */
async function handlePassiveInfiltrationFaction(ns: NS, factionName: string): Promise<boolean> {
    const player = await getPlayerInfo(ns);
    const printPassiveStatus = (status: string): void => {
        if (lastPassiveFactionStatus != status || (Date.now() - lastPassiveFactionStatusUpdate) > statusUpdateInterval) {
            lastPassiveFactionStatus = status;
            lastPassiveFactionStatusUpdate = Date.now();
            ns.print(status);
        }
    };
    if (player.factions.includes(factionName)) {
        const currentReputation = await getFactionReputation(ns, factionName);
        const highestRepAug = mostExpensiveAugByFaction[factionName] ?? -1;
        if (highestRepAug > 0 && currentReputation < highestRepAug)
            printPassiveStatus(`Faction "${factionName}" is passive. It gains reputation from any successful infiltration; continuing with the normal queue ` +
                `instead of targeting it directly (${Math.round(currentReputation).toLocaleString('en')}/${Math.round(highestRepAug).toLocaleString('en')} rep).`);
        return false;
    }
    const invitations = await checkFactionInvites(ns);
    if (invitations.includes(factionName))
        return await tryJoinFaction(ns, factionName);
    printPassiveStatus(`Faction "${factionName}" is second in priority, but it cannot be worked directly. Waiting for its invitation while normal infiltration progresses.`);
    return false;
}

/** Pick the best currently-feasible infiltration target by trade rep. */
async function pickBestInfiltrationLocation(ns: NS, remainingRep = Number.POSITIVE_INFINITY, currentMoney = Number.POSITIVE_INFINITY, preferredLocationKey = ""): Promise<RepRewardInfiltrationSnapshot | null> {
    const locations = await getNsDataValidated(ns, `ns.infiltration.getPossibleLocations()`, '/Temp/infiltration-locations.txt', null, parsePossibleInfiltrationLocations);
    if (!locations?.length) return null;
    const player = await getPlayerInfo(ns);
    const infiltrationByLocation = await getInfiltrationDataByLocation(ns, locations.map(location => location.name));
    const allLocations = Object.values(infiltrationByLocation).filter(hasInfiltrationLocation).filter(hasTradeRepReward);
    const reachableLocations = allLocations
        .filter(infiltration => canReachInfiltrationLocation(infiltration, player.city, currentMoney) &&
            canHandleRepInfiltrationDifficulty(infiltration, player, getCurrentRepInfiltrationDifficultyCap(infiltration, player.city, currentMoney)));
    const floors = typeof currentLastNodeReset === 'number' ? readDemand(ns,currentLastNodeReset) : null;
    const eligibleLocations = selectRepInfiltrationLocations(reachableLocations, preferredLocationKey, isLocationCoolingDown);
    return chooseRewardLocation(eligibleLocations,{
        mode:"tradeRep",remaining:remainingRep,currentCity:player.city,floors,
        runtime:i=>estimateInfiltrationRunTimeMs(i)+loopSleepInterval,
        successRate:i=>observedInfiltrationReliability[getInfiltrationLocationKey(i)]??1});
}

export function selectRepInfiltrationLocations<T extends InfiltrationSnapshot>(reachableLocations: T[], preferredLocationKey: string | null | undefined,
    isCoolingDown: (name: string | undefined) => boolean): T[] {
    const preferred = preferredLocationKey &&
        reachableLocations.find(location => getInfiltrationLocationKey(location) === preferredLocationKey);
    return preferred ? [preferred] : reachableLocations.filter(location => !isCoolingDown(location.location?.name ?? undefined));
}

function getInfiltrationLocationKey(infiltration: InfiltrationSnapshot | null | undefined): string {
    const location = infiltration?.location || {};
    return `${location.city || ""}|${location.name || ""}`;
}

function recordObservedInfiltrationRunTime(infiltration: InfiltrationSnapshot | null | undefined, result: { success: boolean; reason?: string | undefined; durationMs?: number | undefined } | null | undefined): void {
    if (!result || typeof result.durationMs !== 'number') return;
    const key=getInfiltrationLocationKey(infiltration);
    const update = observeInfiltrationRun({
        reliability: observedInfiltrationReliability[key] ?? 1,
        runtimeMs: observedInfiltrationRunTimeByLocation[key],
    }, { success: result.success, ...(result.reason === undefined ? {} : { reason: result.reason }), durationMs: result.durationMs });
    if (!update) return;
    if (update.updateReliability) observedInfiltrationReliability[key] = update.reliability;
    if (update.updateRuntime && update.runtimeMs !== undefined) observedInfiltrationRunTimeByLocation[key] = update.runtimeMs;
}

function shouldRetrySameInfiltrationTarget(reason: string | undefined): boolean {
    if (reason === undefined) return false;
    return [
        'hospitalized',
        'hospitalized-retrying',
        'start-failed',
        'infiltrate.js-start-failed',
        'go-to-location-failed',
        'direct-go-to-location-failed',
        'grafting-active',
        'missing-result',
        'launch-failed',
    ].includes(reason);
}

function getCurrentRepInfiltrationDifficultyCap(infiltration: InfiltrationSnapshot, currentCity: string, currentMoney = Number.POSITIVE_INFINITY): number {
    return Math.max(getCurrentInfiltrationDifficultyCap(infiltration, currentCity, currentMoney), repInfiltrationDifficultyCap);
}

function getRequiredCombatStatForInfiltration(infiltration: InfiltrationSnapshot, player: PlayerSnapshot, targetDifficultyCap = repInfiltrationDifficultyCap): number {
    const startingSecurityLevel = infiltration?.startingSecurityLevel;
    if (typeof startingSecurityLevel !== 'number' || !Number.isFinite(startingSecurityLevel)) return 0;
    return infiltrationCombatFloor(player.skills, startingSecurityLevel, targetDifficultyCap) ?? 0;
}

function canHandleRepInfiltrationDifficulty(infiltration: InfiltrationSnapshot, player: PlayerSnapshot, targetDifficultyCap = repInfiltrationDifficultyCap): boolean {
    return canHandleRepInfiltrationDifficultyPolicy(infiltration?.difficulty, infiltration?.startingSecurityLevel,
        () => getRequiredCombatStatForInfiltration(infiltration, player, targetDifficultyCap), targetDifficultyCap);
}

function getMinCombatStat(player: PlayerSnapshot): number {
    return Math.min(player.skills.strength || 0, player.skills.defense || 0, player.skills.dexterity || 0, player.skills.agility || 0);
}

function estimateInfiltrationRunTimeMs(infiltration: InfiltrationSnapshot | null | undefined): number {
    const observedMs = observedInfiltrationRunTimeByLocation[getInfiltrationLocationKey(infiltration)];
    return estimateInfiltrationRunTimePolicy(infiltration?.maxClearanceLevel, infiltration?.difficulty, observedMs);
}

function estimateCombatTrainingTimeMs(player: PlayerSnapshot, requiredCombatStat: number): number {
    const gym = chooseBackgroundTrainingGym(player, requiredCombatStat);
    if (!gym) return Number.POSITIVE_INFINITY;
    return 1.25 * getCombatTrainingPlan(player, requiredCombatStat, gym).sequentialEtaMs;
}

function estimateRepInfiltrationEtaMs(infiltration: InfiltrationSnapshot | null | undefined, remainingRep: number, travelNeeded: boolean, trainingTimeMs = 0): number {
    return estimateRepInfiltrationEtaPolicy(infiltration, remainingRep, travelNeeded,
        estimateInfiltrationRunTimeMs, trainingTimeMs);
}

function estimateBlendedTrainingInfiltrationEtaMs(currentBestLocation: InfiltrationSnapshot, trainingCandidate: { location: InfiltrationSnapshot; trainingTimeMs: number }, remainingRep: number, playerCity: string): number {
    return estimateBlendedTrainingInfiltrationEtaPolicy(currentBestLocation, trainingCandidate, remainingRep,
        playerCity, estimateInfiltrationRunTimeMs);
}

async function pickInfiltrationTrainingTarget(ns: NS, currentMoney: number, remainingRep: number, currentBestLocation: InfiltrationSnapshot | null): Promise<InfiltrationTrainingTarget | null> {
    if (!currentBestLocation?.reward?.tradeRep) return null;
    const locations = await getNsDataValidated(ns, `ns.infiltration.getPossibleLocations()`, '/Temp/infiltration-locations.txt', null, parsePossibleInfiltrationLocations);
    if (!locations?.length) return null;
    const infiltrationByLocation = await getInfiltrationDataByLocation(ns, locations.map(location => location.name));
    const player = await getPlayerInfo(ns);
    const currentCap = repInfiltrationDifficultyCap;
    const currentBestEtaMs = estimateRepInfiltrationEtaMs(currentBestLocation, remainingRep, currentBestLocation.location?.city != player.city);
    const allTrainingCandidates: InfiltrationTrainingTarget[] = Object.values(infiltrationByLocation).filter(hasInfiltrationLocation).filter(hasTradeRepReward)
        .filter(infiltration =>
            canReachInfiltrationLocation(infiltration, player.city, currentMoney) &&
            infiltration.reward.tradeRep > (currentBestLocation?.reward?.tradeRep || 0) &&
            typeof infiltration.difficulty === 'number' && infiltration.difficulty > currentCap)
        .map(infiltration => ({
            location: infiltration,
            requiredCombatStat: getRequiredCombatStatForInfiltration(infiltration, player, currentCap)
        }))
        .filter(candidate => candidate.requiredCombatStat > 0 &&
            (['strength', 'defense', 'dexterity', 'agility'] as const).some(stat => player.skills[stat] < candidate.requiredCombatStat))
        .map(candidate => {
            const trainingTimeMs = estimateCombatTrainingTimeMs(player, candidate.requiredCombatStat);
            const totalEtaMs = estimateRepInfiltrationEtaMs(candidate.location, remainingRep, candidate.location.location?.city != player.city, trainingTimeMs);
            const blendedEtaMs = estimateBlendedTrainingInfiltrationEtaMs(currentBestLocation, { ...candidate, trainingTimeMs }, remainingRep, player.city);
            return { ...candidate, trainingTimeMs, totalEtaMs, blendedEtaMs, currentBestEtaMs };
        });
    const trainingCandidates = rankInfiltrationTrainingCandidates<InfiltrationTrainingTarget>(allTrainingCandidates, currentBestEtaMs);
    const selectedTrainingTarget = trainingCandidates[0] ?? null;
    if (selectedTrainingTarget)
        devConsoleLog(`Selected infiltration training target "${selectedTrainingTarget.location.location.name}" ` +
            `requiring combat stats ${selectedTrainingTarget.requiredCombatStat}. ETA current="${formatDuration(selectedTrainingTarget.currentBestEtaMs)}", ` +
            `training="${formatDuration(selectedTrainingTarget.trainingTimeMs)}", blended="${formatDuration(selectedTrainingTarget.blendedEtaMs)}", ` +
            `target="${formatDuration(selectedTrainingTarget.totalEtaMs)}", rep/run ~${Math.round(selectedTrainingTarget.location.reward.tradeRep).toLocaleString('en')}.`);
    return selectedTrainingTarget;
}

async function getInfiltrationDataByLocation(ns: NS, locationNames: string[], batchSize = 5): Promise<Record<string, InfiltrationSnapshot>> {
    const infiltrationByLocation: Record<string, InfiltrationSnapshot> = {};
    for (let i = 0; i < locationNames.length; i += batchSize) {
        const batch = locationNames.slice(i, i + batchSize);
        const batchResults = await getNsDataValidated(ns,
            dictCommand('ns.infiltration.getInfiltration(o)'), '/Temp/infiltration-info.txt', batch, value => {
                if (!isRecord(value)) throw new Error('The infiltration detail result is not a record.');
                return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, parseInfiltrationSnapshot(entry)]));
            });
        Object.assign(infiltrationByLocation, batchResults);
    }
    return infiltrationByLocation;
}

function printNoFactionInfiltrationTargetStatus(ns: NS, factionName: string): void {
    const status = `No feasible infiltration target right now. Waiting instead of starting faction work for "${factionName}".`;
    if (status == lastNoFactionInfiltrationTargetStatus &&
        Date.now() - lastNoFactionInfiltrationTargetStatusUpdate < 5 * statusUpdateInterval)
        return;
    lastNoFactionInfiltrationTargetStatus = status;
    lastNoFactionInfiltrationTargetStatusUpdate = Date.now();
    ns.print(status);
}

function compareRepInfiltrationTargets(a: InfiltrationSnapshot, b: InfiltrationSnapshot, remainingRep: number, currentCity: string): number {
    return compareRepInfiltrationTargetsPolicy(a, b, remainingRep, currentCity, estimateInfiltrationRunTimeMs);
}

function getRepInfiltrationTargetStats(infiltration: InfiltrationSnapshot, remainingRep: number, currentCity: string) {
    return getRepInfiltrationTargetStatsPolicy(infiltration, remainingRep, currentCity, estimateInfiltrationRunTimeMs);
}

async function pickBestMoneyInfiltrationLocation(ns: NS, currentMoney = Number.POSITIVE_INFINITY, scanResult: MoneyInfiltrationScanResult | null = null): Promise<LocatedInfiltrationSnapshot | null> {
    const locations = await getNsDataValidated(ns, `ns.infiltration.getPossibleLocations()`, '/Temp/infiltration-locations.txt', null, parsePossibleInfiltrationLocations);
    if (!locations?.length) return null;
    const player = await getPlayerInfo(ns);
    const localPossibleLocations = locations
        .filter(location => location?.city == player.city)
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    if (scanResult) {
        scanResult.hasLocalMoneyTarget = localPossibleLocations.length > 0;
        scanResult.bestLocalMoneyTarget = localPossibleLocations[0] ?
            { location: localPossibleLocations[0], reward: { sellCash: 0 }, difficulty: Number.POSITIVE_INFINITY, maxClearanceLevel: 0, startingSecurityLevel: Number.POSITIVE_INFINITY } :
            null;
    }
    const infiltrationByLocation = await getInfiltrationDataByLocation(ns, locations.map(location => location.name));
    if (!infiltrationByLocation || typeof infiltrationByLocation != 'object' || Array.isArray(infiltrationByLocation)) {
        devConsoleLog(`Money infiltration scan could not read infiltration details: ${String(infiltrationByLocation).slice(0, 500)}`);
        return scanResult?.bestLocalMoneyTarget ?? null;
    }
    const allLocations = Object.values(infiltrationByLocation).filter(hasInfiltrationLocation);
    const reachableLocations = allLocations.filter(hasCashReward)
        .filter(infiltration => infiltration.reward.sellCash > 0 &&
            canReachInfiltrationLocation(infiltration, player.city, currentMoney) &&
            canHandleRepInfiltrationDifficulty(infiltration, player, getCurrentInfiltrationDifficultyCap(infiltration, player.city, currentMoney)) &&
            !isLocationCoolingDown(infiltration.location?.name));
    const localMoneyLocations = allLocations.filter(hasCashReward)
        .filter(infiltration => infiltration.reward.sellCash > 0 &&
            infiltration.location?.city == player.city)
        .sort((a, b) => b.reward.sellCash - a.reward.sellCash || (a.difficulty ?? Number.POSITIVE_INFINITY) - (b.difficulty ?? Number.POSITIVE_INFINITY));
    if (scanResult) {
        scanResult.hasLocalMoneyTarget = scanResult.hasLocalMoneyTarget || localMoneyLocations.length > 0;
        scanResult.bestLocalMoneyTarget = localMoneyLocations[0] ?? scanResult.bestLocalMoneyTarget ?? null;
    }
    if (reachableLocations.length == 0) {
        devConsoleLog(`Money infiltration scan found no feasible targets for currentCity="${player.city}", currentMoney=${Math.round(currentMoney).toLocaleString('en')}. ` +
            `locations=${locations.length}, detailedLocations=${allLocations.length}, localPossible=${localPossibleLocations.map(location => `"${location.name}"`).join(', ') || 'none'}.`);
        if (scanResult?.bestLocalMoneyTarget && !Number.isFinite(scanResult.bestLocalMoneyTarget.difficulty))
            return scanResult.bestLocalMoneyTarget;
        return null;
    }
    const floors = typeof currentLastNodeReset === 'number' ? readDemand(ns,currentLastNodeReset) : null;
    const selectedLocation=chooseRewardLocation(reachableLocations,{mode:"sellCash",remaining:scanResult?.fundingGap??Infinity,
        currentCity:player.city,floors,runtime:i=>estimateInfiltrationRunTimeMs(i)+loopSleepInterval,
        successRate:i=>observedInfiltrationReliability[getInfiltrationLocationKey(i)]??1});
    if (selectedLocation)
        devConsoleLog(`Money infiltration target "${selectedLocation.location?.name}"@${selectedLocation.location?.city} ` +
            `(payout ~${formatMoney(selectedLocation.reward?.['sellCash'] || 0)}).`);
    return selectedLocation;
}

function canReachInfiltrationLocation(infiltration: InfiltrationSnapshot, currentCity: string, currentMoney: number): boolean {
    const targetCity = infiltration?.location?.city;
    if (!targetCity || targetCity == currentCity) return true;
    return currentMoney >= cityTravelCost;
}

function getCurrentInfiltrationDifficultyCap(infiltration: InfiltrationSnapshot, currentCity: string, currentMoney = Number.POSITIVE_INFINITY): number {
    const targetCity = infiltration?.location?.city;
    if (!targetCity || targetCity == currentCity)
        return options['max-infiltration-difficulty'];
    return currentMoney < cityTravelCost ?
        Math.min(options['max-infiltration-difficulty'], lowMoneyInfiltrationDifficulty) :
        options['max-infiltration-difficulty'];
}

function isLocationCoolingDown(locationName: string | null | undefined): boolean {
    if (!locationName) return false;
    const until = recentHospitalizedLocations[locationName] || 0;
    if (until <= Date.now()) {
        delete recentHospitalizedLocations[locationName];
        return false;
    }
    return true;
}

function noteHospitalizedInfiltration(location: InfiltrationSnapshot): void {
    const locationName = location?.location?.name;
    if(locationName&&(observedInfiltrationReliability[getInfiltrationLocationKey(location)]??1)<.65)noteFailedInfiltration(location,"repeated-hospitalization");
    else devConsoleLog(`Infiltration location "${locationName}" hospitalized us. Allowing a retry.`);
}

function noteTravelFailedInfiltration(location: InfiltrationSnapshot): void {
    const locationName = location?.location?.name;
    if (locationName)
        recentHospitalizedLocations[locationName] = Date.now() + infiltrationTravelFailedLocationCooldown;
    devConsoleLog(`Infiltration location "${locationName}" put on cooldown after travel failure.`);
}

function noteFailedInfiltration(location: InfiltrationSnapshot, reason: string | undefined = "failure"): void {
    const locationName = location?.location?.name;
    if (locationName)
        recentHospitalizedLocations[locationName] = Date.now() + infiltrationTravelFailedLocationCooldown;
    devConsoleLog(`Infiltration location "${locationName}" put on cooldown after ${reason}.`);
}

/** @param {NS} ns */
async function healAfterInfiltrationIfNeeded(ns: NS, reason = "infiltration"): Promise<boolean> {
    const result = await getNsDataValidated(ns, `(() => {
        const player = ns.getPlayer();
        const currentHp = Number(player.hp?.current || 0);
        const maxHp = Number(player.hp?.max || 0);
        const missingHp = Math.max(0, maxHp - currentHp);
        const money = Number(player.money || 0);
        const cost = money < 0 ? 0 : Math.min(money * 0.1, missingHp * 100000);
        if (missingHp <= 0)
            return { healed: false, reason: "full-hp", currentHp, maxHp, money, cost };
        if (money < 0 || cost > money)
            return { healed: false, reason: "insufficient-money", currentHp, maxHp, money, cost };
        ns.singularity.hospitalize();
        const after = ns.getPlayer();
        return {
            healed: true,
            reason: "hospitalized",
            currentHp,
            maxHp,
            afterHp: after.hp,
            moneyBefore: money,
            moneyAfter: after.money,
            cost,
        };
    })()`, `/Temp/post-infiltration-heal-${ns.pid}.txt`, null, (value): HealResult => {
        if (!isRecord(value) || typeof value['healed'] !== 'boolean' || typeof value['reason'] !== 'string' ||
            typeof value['currentHp'] !== 'number' || typeof value['maxHp'] !== 'number' || typeof value['cost'] !== 'number')
            throw new Error('The dynamic post-infiltration heal result has an invalid shape.');
        if (value['healed'] === true) {
            const afterHp = value['afterHp'];
            if (typeof value['moneyBefore'] !== 'number' || typeof value['moneyAfter'] !== 'number' || !isRecord(afterHp) ||
                typeof afterHp['current'] !== 'number' || typeof afterHp['max'] !== 'number')
                throw new Error('The healed-player result has an invalid shape.');
            return { healed: true, reason: value['reason'], currentHp: value['currentHp'], maxHp: value['maxHp'],
                moneyBefore: value['moneyBefore'], moneyAfter: value['moneyAfter'], cost: value['cost'],
                afterHp: { current: afterHp['current'], max: afterHp['max'] } };
        }
        if (typeof value['money'] !== 'number') throw new Error('The unhealed-player result has an invalid shape.');
        return { healed: false, reason: value['reason'], currentHp: value['currentHp'], maxHp: value['maxHp'], money: value['money'], cost: value['cost'] };
    });
    if (!result || result.reason == "full-hp") return false;
    if (result.healed) {
        const afterHp = result.afterHp || {};
        const cost = Math.max(0, (result.moneyBefore || 0) - (result.moneyAfter || 0), result.cost || 0);
        log(ns, `INFO: Healed after ${reason}: HP ${formatHp(result.currentHp)} / ${formatHp(result.maxHp)} -> ` +
            `${formatHp(afterHp.current || result.maxHp)} / ${formatHp(afterHp.max || result.maxHp)}, cost ${formatMoney(cost)}.`, false, 'info');
        return true;
    }
    log(ns, `WARNING: Wanted to heal after ${reason}, but skipped hospitalize because ${result.reason}. ` +
        `HP ${formatHp(result.currentHp)} / ${formatHp(result.maxHp)}, ` +
        `cash ${formatMoney(result.money)}, estimated cost ${formatMoney(result.cost)}.`, false, 'warning');
    return false;
}

function formatHp(value: number | null | undefined): string {
    return Number(value || 0).toFixed(1);
}

async function workForInfiltrationMoney(ns: NS, moneyTarget: number): Promise<boolean> {
    const currentMoney = (await getPlayerInfo(ns)).money;
    if ((bitNodeMults.InfiltrationMoney || 0) <= 0) {
        const status = `Infiltration currently pays $0 in this BitNode. Waiting instead of farming money via infiltration or crime.`;
        if (status != lastMoneyFallbackStatus) {
            lastMoneyFallbackStatus = status;
            ns.print(status);
        }
        await ns.sleep(loopSleepInterval);
        return false;
    }
    const moneyInfiltrationScan: MoneyInfiltrationScanResult = {fundingGap:Math.max(0,moneyTarget-currentMoney)};
    const bestLocation = await pickBestMoneyInfiltrationLocation(ns, currentMoney, moneyInfiltrationScan);
    if (!bestLocation) {
        if (moneyInfiltrationScan.hasLocalMoneyTarget && moneyInfiltrationScan.bestLocalMoneyTarget)
            return await waitForLocalMoneyInfiltration(ns, moneyInfiltrationScan.bestLocalMoneyTarget);
        return await workForFallbackCrimeMoney(ns, moneyTarget);
    }
    return await runMoneyInfiltration(ns, bestLocation, currentMoney, moneyTarget);
}

/** @param {NS} ns */
async function runMoneyInfiltration(ns: NS, bestLocation: LocatedInfiltrationSnapshot, currentMoney: number, moneyTarget: number): Promise<boolean> {
    const expectedCash = bestLocation.reward?.sellCash ?? 0;
    await ensureBackgroundWeakestCombatTraining(ns, "money infiltration", bestLocation.location.city);
    const targetSummary = moneyTarget > currentMoney ?
        `target ${formatMoney(moneyTarget)}, ` :
        '';
    const status = `Using infiltration at "${bestLocation.location.name}" for money ` +
        `(current ${formatMoney(currentMoney)}, ${targetSummary}payout ${expectedCash > 0 ? `~${formatMoney(expectedCash)}` : 'unknown'}).`;
    if (lastFactionWorkStatus != status) {
        lastFactionWorkStatus = status;
        ns.print(status);
    }
    const playerBeforeTravel = await getPlayerInfo(ns);
    const travelNeeded = playerBeforeTravel.city != bestLocation.location.city;
    moneyInfiltrationConsoleStatus(`target ${bestLocation.location.name}@${bestLocation.location.city} ${formatMoney(expectedCash)}`);
    if (travelNeeded) {
        const travelWorked = await goToCity(ns, bestLocation.location.city);
        if (!travelWorked) {
            moneyInfiltrationConsoleStatus(`travel-failed ${bestLocation.location.name}@${bestLocation.location.city}`, 'error');
            devConsoleLog(`Travel failed from "${playerBeforeTravel.city}" to "${bestLocation.location.city}" for money infiltration at "${bestLocation.location.name}".`);
            noteTravelFailedInfiltration(bestLocation);
            return false;
        }
    }
    const infiltrationResult = await runInfiltrationRunner(ns, bestLocation.location.city, bestLocation.location.name, null, true, false, bestLocation);
    recordObservedInfiltrationRunTime(bestLocation, infiltrationResult);
    await healAfterInfiltrationIfNeeded(ns, `${bestLocation.location.name} -> cash`);
    if(infiltrationResult.reason==="market-recovery")return false;
    if (!infiltrationResult.success) {
        if (infiltrationResult.reason == 'hospitalized')
            noteHospitalizedInfiltration(bestLocation);
        if (infiltrationResult.reason == 'travel-failed')
            noteTravelFailedInfiltration(bestLocation);
        moneyInfiltrationConsoleStatus(`failed ${bestLocation.location.name}@${bestLocation.location.city}: ${infiltrationResult.reason}`, 'error');
        log(ns, `WARN: Money infiltration runner failed at "${bestLocation.location.name}" (${infiltrationResult.reason}).`, false, 'warning');
    } else
        moneyInfiltrationConsoleStatus(`done ${bestLocation.location.name}@${bestLocation.location.city}`);
    return infiltrationResult.success;
}

/** @param {NS} ns */
async function waitForLocalMoneyInfiltration(ns: NS, localLocation: LocatedInfiltrationSnapshot): Promise<boolean> {
    const player = await getPlayerInfo(ns);
    const cap = getCurrentInfiltrationDifficultyCap(localLocation, player.city, player.money);
    const requiredCombatStat = getRequiredCombatStatForInfiltration(localLocation, player, cap);
    const status = `Local money infiltration target "${localLocation.location.name}" exists, but no currently feasible infiltration target was selected. ` +
        `Waiting instead of falling back to crime. Combat min ${getMinCombatStat(player)}, target ${requiredCombatStat}, ` +
        `difficulty ${typeof localLocation.difficulty === 'number' && Number.isFinite(localLocation.difficulty) ? localLocation.difficulty.toFixed(3) : 'unknown'}, ` +
        `cap ${Number.isFinite(cap) ? cap.toFixed(3) : 'unknown'}.`;
    if (status != lastMoneyFallbackStatus) {
        lastMoneyFallbackStatus = status;
        ns.print(status);
    }
    if (requiredCombatStat > 0)
        await startBackgroundCombatTraining(ns, requiredCombatStat, "money infiltration", localLocation.location.city);
    else
        await ensureBackgroundWeakestCombatTraining(ns, "money infiltration", localLocation.location.city);
    await ns.sleep(loopSleepInterval);
    return false;
}

/** @param {NS} ns */
async function workForFallbackCrimeMoney(ns: NS, moneyTarget: number): Promise<boolean> {
    const player = await getPlayerInfo(ns);
    if (options['no-crime'] || options['no-focus']) {
        ns.print(`No feasible infiltration target right now, and crime fallback is disabled. Waiting instead of farming cash.`);
        await ns.sleep(loopSleepInterval);
        return false;
    }
    if ((bitNodeMults.CrimeMoney || 0) <= 0) {
        const currentWork = await getCurrentWorkInfo(ns);
        if (currentWork?.type == "CRIME")
            await stop(ns);
        const status = `No feasible infiltration target right now, and crimes currently pay $0 in this BitNode. Waiting instead of farming zero-cash crime.`;
        if (status != lastMoneyFallbackStatus) {
            lastMoneyFallbackStatus = status;
            ns.print(status);
        }
        await ns.sleep(loopSleepInterval);
        return false;
    }
    const mugStats = await getNsDataValidated(ns, 'ns.singularity.getCrimeStats(ns.args[0])', '/Temp/crime-money-fallback.txt', ["Mug"], parseCrimeStats);
    if ((mugStats?.money || 0) <= 0) {
        const currentWork = await getCurrentWorkInfo(ns);
        if (currentWork?.type == "CRIME" && String(currentWork?.crimeType || "").includes("Mug"))
            await stop(ns);
        const status = `No feasible infiltration target right now, and "Mug" currently pays ${formatMoney(mugStats?.money || 0)}. ` +
            `Waiting instead of farming zero-cash crime.`;
        if (status != lastMoneyFallbackStatus) {
            lastMoneyFallbackStatus = status;
            ns.print(status);
        }
        await ns.sleep(loopSleepInterval);
        return false;
    }
    const fallbackTarget = Math.max(0, Math.min(moneyTarget, cityTravelCost));
    const status = `No feasible infiltration target right now. Falling back to "Mug" until cash reaches ${formatMoney(fallbackTarget)} ` +
        `(current ${formatMoney(player.money)}, payout ${formatMoney(mugStats.money)}).`;
    if (status != lastMoneyFallbackStatus) {
        lastMoneyFallbackStatus = status;
        ns.print(status);
    }
    const currentWork = await getCurrentWorkInfo(ns);
    const crimeType = currentWork?.crimeType || "";
    if (!(currentWork?.type == "CRIME" && crimeType.includes("Mug"))) {
        if (await isValidInterruption(ns, currentWork)) return false;
        const focusArg = shouldFocus === undefined ? true : shouldFocus;
        await getNsDataThroughFile(ns, 'ns.singularity.commitCrime(ns.args[0], ns.args[1])', null, ["Mug", focusArg]);
        if (shouldFocus && !options['no-tail-windows']) tail(ns);
    }
    recordFocusStop(ns, "CRIME", "Mug",
        "Cash ≥ " + formatMoney(fallbackTarget));

    await ns.sleep(Math.max(loopSleepInterval, mugStats.time || 0));
    return true;
}

function devConsoleLog(message: string): void {
    if (!options?.['infiltration-debug']) return;
    devConsole('log', `[work-for-factions pid=${scriptPid}] ${message}`);
}

function applyTailLayout(ns: NS) {
    const width = Number(options['tail-width']);
    const height = Number(options['tail-height']);
    const x = Number(options['tail-x']);
    const y = Number(options['tail-y']);
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0)
        ns.ui.resizeTail(width, height, ns.pid);
    if (Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0)
        ns.ui.moveTail(x, y, ns.pid);
}

function infiltrationConsoleStatus(message: string, method: string = 'log'): void {
    if (message == lastInfiltrationConsoleStatus) return;
    lastInfiltrationConsoleStatus = message;
    devConsole(method, `[infiltration] ${message}`);
}

function moneyInfiltrationConsoleStatus(message: string, method: string = 'log'): void {
    if (message == lastMoneyInfiltrationConsoleStatus) return;
    lastMoneyInfiltrationConsoleStatus = message;
    devConsole(method, `[money-infiltration] ${message}`);
}

function formatFactionInfiltrationSelection(bestLocation: InfiltrationSnapshot, factionName: string, remainingRep: number, travelRoute = ""): string {
    const repPerRun = Math.max(0, bestLocation?.marketPlan?.nextReward ?? bestLocation?.reward?.tradeRep ?? 0);
    const runsNeeded = bestLocation?.marketPlan?.runs ?? (repPerRun > 0 ? Math.max(1, Math.ceil(remainingRep / repPerRun)) : "?");
    const etaMs = estimateRepInfiltrationEtaMs(bestLocation, remainingRep, !!travelRoute);
    return `target ${bestLocation.location?.name ?? 'unknown'}@${bestLocation.location?.city ?? 'unknown'} -> ${factionName} ` +
        `(need ${Math.round(remainingRep).toLocaleString('en')} rep, ` +
        `${repPerRun > 0 ? `~${Math.round(repPerRun).toLocaleString('en')}/run` : "rep/run unknown"}, ` +
        `${runsNeeded} run${runsNeeded === 1 ? "" : "s"}, ETA ${formatDuration(etaMs)}` +
        `${travelRoute ? `, travel ${travelRoute}` : ""})`;
}

/** @param {NS} ns */
async function runInfiltrationRunner(ns: NS, city: string, company: string, factionName: string | null = null, takeCash = false, allowTravel = true, expected: InfiltrationSnapshot | null = null,
    companyWork: CompanyWorkSnapshot | null = null, graftAugmentation: string | null = null): Promise<InfiltrationRunnerResult> {
    // BENCHMARK-V1: record attempts without adding a monitor or API calls.
    const marketPlan=expected?.marketPlan;
    if(marketPlan && typeof marketPlan.waitMs === 'number' && marketPlan.waitMs > 0){
        benchmarkWork(ns,"infiltration_reward_wait",{company,faction:factionName,takeCash,waitMs:marketPlan.waitMs,plan:marketPlan});
        const waitUntil=Date.now()+marketPlan.waitMs;
        while(Date.now()<waitUntil){
            await ns.sleep(Math.min(5000,Math.max(1,waitUntil-Date.now())));
            if(graftAugmentation){
                const work=await getCurrentWorkInfo(ns);
                if(work.type!=="GRAFTING"||work.augmentation!==graftAugmentation)
                    return {success:false,reason:"background-graft-changed",launched:false};
            }else await enforceBackgroundCombatPlan(ns);
        }
        if(typeof marketPlan.nextReward === 'number' && marketPlan.nextReward <= 0)return {success:false,reason:"market-recovery",launched:false};
    }
    if(!takeCash&&factionName&&factionName===playerGang&&!options['allow-active-gang-reputation'])return {success:false,reason:'passive-gang-reputation',launched:false};
    if(inspectionPauseRemaining()>0){await ns.sleep(Math.min(5000,inspectionPauseRemaining()));return {success:false,reason:'manual-inspection-pause',launched:false};}
    const attemptStarted = Date.now();
    const recordAttempt = (result: InfiltrationRunnerResult, launched = false): InfiltrationRunnerResult => {
        try {
            writeBenchmark(ns, {
                schema: 1, event: "infiltration_attempt", ts: Date.now(),
                node: currentBitnode, nodeStart: currentLastNodeReset, augStart: currentLastAugReset,
                pid: ns.pid,
                city, company, faction: factionName, takeCash,
                launched, success: result.success === true,
                reason: result.reason || null,
                durationMs: Date.now() - attemptStarted,
                runnerDurationMs: result.durationMs ?? null,
                watchdog: result.watchdog ?? null,
                solverPerformance: result.solverPerformance ?? null,
                expectedCash: expected?.reward?.sellCash ?? null,
                expectedRep: expected?.reward?.tradeRep ?? null,
                quotedRep:result.quotedRep??null,quotedCash:result.quotedCash??null,marketPlan:expected?.marketPlan??null,marketObservation:result.marketObservation??null,
                difficulty: expected?.difficulty ?? null,
                clearance: expected?.maxClearanceLevel ?? null,
                security: expected?.startingSecurityLevel ?? null
            }, "work-for-factions");
        } catch { /* Telemetry must never block infiltration. */ }
        return { ...result, launched };
    };
    const resultFile = `/Temp/infiltration-runner-${ns.pid}.txt`;
    ns.rm(resultFile);
    const args = ['--city', city, '--company', company, '--result-file', resultFile];
    if (takeCash) args.push('--cash');
    else if (factionName) args.push('--faction', factionName);
    else return recordAttempt({ success: false, reason: 'missing-faction' });
    if (options['infiltration-debug']) args.push('--debug');
    // Market recovery can expire a gym block before the actual solver starts.
    // Restore training only while idle, never replace an existing company/graft.
    if(currentBitnode===3&&adaptiveBackgroundCombatEnabled()&&!companyWork&&!graftAugmentation&&
        isCrossCityBackgroundTrainingEnabled()){
        const work=await getCurrentWorkInfo(ns);
        if (!work.type)await ensureBackgroundWeakestCombatTraining(ns,factionName??"money infiltration",city);
    }
    const locationPrep = await prepareInfiltrationLocation(ns, city, company, shouldTreatGraftingAsBackground(factionName ?? ''), companyWork, graftAugmentation);
    if (!locationPrep.opened) {
        if (["background-company-changed","background-graft-changed"].includes(locationPrep.blocked ?? ""))
            return recordAttempt({ success: false, reason: locationPrep.blocked });
        if (locationPrep.blocked == "grafting") {
            const result = { success: false, reason: 'grafting-active' };
            const detail = formatLocationPrepFailure(locationPrep);
            infiltrationConsoleStatus(`paused ${company}@${city}: ${result.reason}${detail} v=${workForFactionsVersion}`, 'log');
            return recordAttempt(result);
        }
        const result = { success: false, reason: 'direct-go-to-location-failed' };
        const detail = formatLocationPrepFailure(locationPrep);
        infiltrationConsoleStatus(`failed ${company}@${city}: ${result.reason}${detail} v=${workForFactionsVersion}`, 'error');
        return recordAttempt(result);
    }
    args.push('--location-ready');
    const startedAt = Date.now();
    const backgroundCompany = companyWork?.companyName ?? (parallelProgressionEnabled() && locationPrep.afterWork?.type === 'COMPANY' ?
        locationPrep.afterWork.companyName : null);
    const launchArgs = [getFilePath('infiltration-runner.js'), JSON.stringify(args)];
    let backgroundRepBefore: number | null | undefined, pid: unknown;
    if (companyWork) {
        const launch = await getNsDataThroughFile(ns, `(() => {
            const companyName = ns.args[2];
            const work = ns.singularity.getCurrentWork();
            if (work?.type === 'GRAFTING') return { reason: 'grafting-active' };
            if (work?.type !== 'COMPANY' || work.companyName !== companyName || ns.getPlayer().jobs[companyName] !== ns.args[3])
                return { reason: 'background-company-changed' };
            const rep = ns.singularity.getCompanyRep(companyName);
            return { rep, pid: ns.run(ns.args[0], 1, ...JSON.parse(ns.args[1])) };
        })()`, `/Temp/company-infiltration-launch-${ns.pid}.txt`, [...launchArgs, companyWork.companyName, companyWork.job ?? ""]);
        const launchInfo = isRecord(launch) ? launch : null;
        if (launchInfo?.['reason']) return recordAttempt({ success: false, reason: String(launchInfo['reason']) });
        const launchRep = launchInfo?.['rep'];
        backgroundRepBefore = typeof launchRep === 'number' ? launchRep : undefined;
        pid = launchInfo?.['pid'];
    } else if(graftAugmentation){
        const launch=await getNsDataThroughFile(ns,`(() => {
            const w=ns.singularity.getCurrentWork();
            if(w?.type!=="GRAFTING"||w.augmentation!==ns.args[2])return {reason:"background-graft-changed"};
            return {pid:ns.run(ns.args[0],1,...JSON.parse(ns.args[1]))};
        })()`,"/Temp/graft-infiltration-launch.txt",[...launchArgs,graftAugmentation]);
        const launchInfo=isRecord(launch)?launch:null;
        if(launchInfo?.['reason'])return recordAttempt({success:false,reason:String(launchInfo['reason'])});
        pid=launchInfo?.['pid'];
    } else {
        backgroundRepBefore = backgroundCompany ? await getCompanyReputation(ns, backgroundCompany) : null;
        pid = await getNsDataThroughFile(ns, 'ns.run(ns.args[0], 1, ...JSON.parse(ns.args[1]))', null, launchArgs);
    }
    if (!pid) {
        infiltrationConsoleStatus(`launch-failed ${company}@${city}`, 'error');
        return recordAttempt({ success: false, reason: 'launch-failed' });
    }
    let nextCombatCheck=Date.now()+5000;
    while (await getNsDataThroughFile(ns, 'ns.isRunning(ns.args[0])', null, [pid])) {
        if(Date.now()>=nextCombatCheck){
            nextCombatCheck=Date.now()+5000;
            // Do not navigate or start a different job inside a solver run.
            if(!graftAugmentation)try{await enforceBackgroundCombatPlan(ns,null,false,true);}catch{}
        }
        await ns.sleep(100);
    }
    if(!graftAugmentation)try{await enforceBackgroundCombatPlan(ns);}catch{}
    const result = ns.read(resultFile);
    let parsedResult: InfiltrationRunnerResult;
    try {
        const parsed: unknown = result ? JSON.parse(result) : { success: false, reason: 'missing-result' };
        if (!isRecord(parsed) || typeof parsed['success'] !== 'boolean' || (parsed['reason'] !== undefined && typeof parsed['reason'] !== 'string'))
            throw new Error('Invalid infiltration runner result.');
        parsedResult = { success: parsed['success'], ...(typeof parsed['reason'] === 'string' ? { reason: parsed['reason'] } : {}) };
    } catch { parsedResult = { success: false, reason: 'invalid-result' }; }
    parsedResult.durationMs = Date.now() - startedAt;
    parsedResult.marketObservation=typeof currentLastNodeReset === 'number' ? await recordDemand(ns,currentLastNodeReset,expected,parsedResult) : null;
    if (backgroundCompany && backgroundRepBefore !== null) {
        try {
            const after = await getCurrentWorkInfo(ns);
            const afterJob = companyWork ? (await getPlayerInfo(ns)).jobs[backgroundCompany] : null;
            const rep = await getCompanyReputation(ns,backgroundCompany);
            benchmarkWork(ns,"parallel_progression",{phase:"company-infiltration",company:backgroundCompany,faction:factionName,takeCash,
                durationMs:parsedResult.durationMs,repBefore:backgroundRepBefore,repAfter:rep,
                repGain:rep-(backgroundRepBefore??Number.NaN),stillWorking:after.type==="COMPANY"&&after.companyName===backgroundCompany&&
                    (!companyWork||afterJob===companyWork.job),jobBefore:companyWork?.job??null,jobAfter:afterJob,
                success:parsedResult.success});
        } catch {}
    }
    infiltrationConsoleStatus(`${parsedResult.success ? 'done' : 'failed'} ${company}@${city}: ${parsedResult.reason}`,
        parsedResult.success ? 'log' : 'error');
    return recordAttempt(parsedResult, true);
}

/** @param {NS} ns */
async function prepareInfiltrationLocation(ns: NS, city: string, company: string, allowGraftingBackground = false,
    companyWork: CompanyWorkSnapshot | null = null, graftAugmentation: string | null = null): Promise<LocationPrepResult> {
    const result = await getNsDataValidated(ns, `(() => {
        const city = ns.args[0];
        const company = ns.args[1];
        const allowGraftingBackground = ns.args[2];
        const backgroundCompany = ns.args[4];
        const beforePlayer = ns.getPlayer();
        const beforeWork = ns.singularity.getCurrentWork();
        const result = {
            requestedCity: city,
            company,
            beforeCity: beforePlayer.city,
            beforeWork,
            stopped: false,
            travelAttempted: false,
            travelResult: null,
            cityAfterTravel: beforePlayer.city,
            opened: false,
            afterCity: beforePlayer.city,
            afterWork: beforeWork,
        };
        if(ns.args[6]&&(beforeWork?.type!=="GRAFTING"||beforeWork.augmentation!==ns.args[6]))
            return {...result,blocked:"background-graft-changed"};
        if (beforeWork?.type == "GRAFTING" && (backgroundCompany || !allowGraftingBackground))
            return { ...result, blocked: "grafting" };
        if (backgroundCompany && (beforeWork?.type !== "COMPANY" || beforeWork.companyName !== backgroundCompany ||
            beforePlayer.jobs[backgroundCompany] !== ns.args[5]))
            return { ...result, blocked: "background-company-changed" };
        if (beforeWork?.type && beforeWork.type != "CLASS" && beforeWork.type != "GRAFTING" &&
            !(beforeWork.type === "COMPANY" && (backgroundCompany || ns.args[3]))) {
            result.stopped = ns.singularity.stopAction();
        }
        if (ns.getPlayer().city != city) {
            result.travelAttempted = true;
            result.travelResult = ns.singularity.travelToCity(city);
            result.cityAfterTravel = ns.getPlayer().city;
        }
        if (ns.getPlayer().city == city)
            result.opened = ns.singularity.goToLocation(company);
        result.afterCity = ns.getPlayer().city;
        result.afterWork = ns.singularity.getCurrentWork();
        return result;
    })()`, `/Temp/infiltration-location-prep-v2-${ns.pid}.txt`,
        [city, company, allowGraftingBackground, parallelProgressionEnabled(), companyWork?.companyName ?? "", companyWork?.job ?? "", graftAugmentation ?? ""], parseLocationPrepResult);
    if (!result?.opened)
        devConsoleLog(`Direct infiltration location prep failed: ${JSON.stringify(result || {})}.`);
    return result || { opened: false, error: "missing-result" };
}

function formatLocationPrepFailure(result: LocationPrepResult | null | undefined): string {
    if (!result) return " (error=no-result)";
    const parts: string[] = [];
    if (result.error) parts.push(`error=${result.error}`);
    if (result.blocked) parts.push(`blocked=${result.blocked}`);
    if (result.beforeCity) parts.push(`beforeCity=${result.beforeCity}`);
    if (result.beforeCity && result.requestedCity && result.beforeCity != result.requestedCity)
        parts.push(`city ${result.beforeCity}->${result.cityAfterTravel || result.afterCity || "?"}`);
    if (result.travelAttempted)
        parts.push(`travel=${result.travelResult}`);
    if (result.beforeWork?.type)
        parts.push(`work=${result.beforeWork.type}${result.stopped ? "/stopped" : ""}`);
    if (result.afterWork?.type)
        parts.push(`afterWork=${result.afterWork.type}`);
    if (result.afterCity && result.requestedCity && result.afterCity != result.requestedCity)
        parts.push(`afterCity=${result.afterCity}`);
    if (result.opened !== undefined) parts.push(`opened=${result.opened}`);
    return parts.length ? ` (${parts.join(", ")})` : " (error=no-detail)";
}

/** Stop whatever focus work we're currently doing
 * @param {NS} ns */
async function stop(ns: NS) { return await getNsDataThroughFile(ns, `ns.singularity.stopAction()`); }

/** Start the specified faction work
 * @param {NS} ns */
async function startWorkForFaction(ns: NS, factionName: string, work: FactionWorkType, focus: boolean): Promise<boolean> {
    //log(ns, `INFO: startWorkForFaction(${factionName}, ${work}, ${focus})`);
    return await getNsDataValidated(ns, `ns.singularity.workForFaction(ns.args[0], ns.args[1], ns.args[2])`, null, [factionName, work, focus], value => parseBoolean(value, 'faction work start'))
}

/** Measure our rep gain rate (per second)
 * TODO: Move this to helpers.js, measure all rep gain rates over a parameterizable number of game ticks (default 1) and return them all.
 * @param {NS} ns
 * @param {() => Promise<number>} fnSampleReputation - An async function that samples the reputation at a current point in time */
async function measureRepGainRate(ns: NS, fnSampleReputation: () => Promise<number>): Promise<number> {
    //return (await getPlayerInfo(ns)).workRepGainRate;
    // The game no longer provides the rep gain rate for a given work type, so we must measure it
    const initialReputation = await fnSampleReputation();
    let nextTickReputation;
    let start = Date.now();
    while (initialReputation == (nextTickReputation = await fnSampleReputation()) && Date.now() - start < 450)
        await ns.sleep(50);
    return (nextTickReputation - initialReputation) * 5; // Assume this rep gain was for a 200 tick
}
/** Measure our faction rep gain rate (per second)
 * @param {NS} ns */
async function measureFactionRepGainRate(ns: NS, factionName: string): Promise<number> {
    // Sample a multi-tick wall-clock interval, rather than assuming the first
    // observed delta is a single 200ms simulation tick.
    const startRep=await getFactionReputation(ns,factionName),start=Date.now();
    await ns.sleep(3000);
    const endRep=await getFactionReputation(ns,factionName),elapsed=Date.now()-start;
    return elapsed>0?Math.max(0,1000*(endRep-startRep)/elapsed):0;
}
/** Measure our company rep gain rate (per second)
 * @param {NS} ns */
async function measureCompanyRepGainRate(ns: NS, companyName: string): Promise<number> {
    return await measureRepGainRate(ns, async () => await getCompanyReputation(ns, companyName));
}

/** Try all work types and see what gives the best rep gain with this faction!
 * @param {NS} ns
 * @param {string} factionName The name of the faction to work for
 * @returns {Promise<FactionWorkType>} The faction work type measured to give the best reputation gain rate */
type DetectedFactionWork = { bestWork: FactionWorkType; bestRepRate: number; rateSource: "formula" | "probe" };
/** factionGains(...).reputation per cycle for each work type the faction offers, or null without Formulas.exe. */
async function formulaFactionWorkRep(ns: NS, factionName: string): Promise<Record<string, unknown> | null> {
    try {
        const result = await getNsDataThroughFile(ns,
            `(()=>{if(!ns.fileExists("Formulas.exe","home"))return null;const p=ns.getPlayer(),f=ns.singularity.getFactionFavor(ns.args[0]);` +
            `return Object.fromEntries(ns.singularity.getFactionWorkTypes(ns.args[0]).map(t=>[t,ns.formulas.work.factionGains(p,t,f).reputation]));})()`,
            "/Temp/faction-work-formula.txt", [factionName]);
        return result && typeof result === "object" ? result as Record<string, unknown> : null;
    } catch { return null; }
}
async function detectBestFactionWork(ns: NS, factionName: string, includeRate: true): Promise<DetectedFactionWork>;
async function detectBestFactionWork(ns: NS, factionName: string, includeRate?: false): Promise<FactionWorkType>;
async function detectBestFactionWork(ns: NS, factionName: string, includeRate = false): Promise<FactionWorkType | DetectedFactionWork> {
    // Exact rate from the game's formula: no switching between work types, no 3 s samples skewed by lag bursts.
    const formula = bestFactionWorkRate(await formulaFactionWorkRep(ns, factionName), focusPenaltyFor(hasFocusPenalty, shouldFocus));
    if (formula) {
        const bestWork = formula.bestWork as FactionWorkType;
        return includeRate ? { bestWork, bestRepRate: formula.bestRepRate, rateSource: "formula" } : bestWork;
    }
    let bestWork: FactionWorkType | undefined, bestRepRate = 0;
    for (const work of Object.values(ns.enums.FactionWorkType)) {
        if (!(await startWorkForFaction(ns, factionName, work, shouldFocus))) {
            //ns.print(`"${factionName}": "${work}"" work not supported.`);
            continue; // This type of faction work must not be supported
        }
        const currentRepGainRate = await measureFactionRepGainRate(ns, factionName);

        //ns.print(`"${factionName}" work ${work} provides ${formatNumberShort(currentRepGainRate)} rep rate`);
        if (currentRepGainRate > bestRepRate) {
            bestRepRate = currentRepGainRate;
            bestWork = work;
        }
    }
    if (bestWork === undefined) {
        mainLoopStart = 0; // Force break out of whatever work loop we're in to update info (maybe we formed a gang with the faction we were working for?)
        throw Error(`The faction "${factionName}" does not support any of the known work types. Cannot work for this faction!`);
    }
    return includeRate ? { bestWork, bestRepRate, rateSource: "probe" } : bestWork;
}

/** @param {NS} ns
 *  @param {Array<string>} megacorpFactionsInPreferredOrder - The list of all corporate factions to work for, sorted in the order they should be worked for
 *  @param {Array<string>} megacorpFactionsInPreferredOrder - The list of all corporate factions, sorted in the order they should be worked for
 * */
function useCompanyUnlockRanking() {
    return usesDaedalusVictoryPriority(currentBitnode) && !options['no-company-work'] &&
        !options['get-invited-to-every-faction'] && !options['prioritize-invites'] && !options['crime-focus'];
}

async function orderCompanyUnlocks(ns: NS, player: PlayerSnapshot, order: string[], background = false): Promise<string[]> {
    const candidates = order.filter(f=>preferredCompanyFactionOrder.includes(f)&&!player.factions.includes(f));
    if(!candidates.length)return order;
    const now=Date.now();
    const key=order.join("|")+"|"+player.factions.join("|")+"|"+background;
    if(companyRankingCache?.key===key && now-companyRankingCache.ts<60000)return companyRankingCache.order;
    try {
        const names=candidates.map(f=>companySpecificConfigs.find(c=>c.name===f)?.companyName||f);
        const data=await getNsDataValidated(ns,
            'Object.fromEntries(ns.args.map(c=>[c,{rep:ns.singularity.getCompanyRep(c),favor:ns.singularity.getCompanyFavor(c)}]))',
            '/Temp/company-unlock-inputs.txt',names, parseCompanyUnlockInputs);
        const backdoors=await backdoorStatusByServer(ns);
        const accessible=new Set(player.factions.flatMap(f=>dictFactionAugs[f]||[]));
        const rows=candidates.map((f,orderIndex)=>{
            const config=companySpecificConfigs.find(c=>c.name===f);
            const name=config?.companyName||f, state=data[name];
            if(!state)return null;
            const serverName = serverByCompany[name];
            const backdoored=!!(serverName && backdoors[serverName]);
            const useful=companyDesiredAugs[f]||[];
            const exclusive=useful.filter(a=>!accessible.has(a)).length;
            const estimate=estimateCompanyUnlock({jobs,skills:player.skills,rep:state.rep,favor:state.favor,
                offset:config?.statModifier||0,backdoored,companyRepMult:player.mults.company_rep,
                nodeRepMult:bitNodeMults?.CompanyWorkRepGain??1,focusMult:hasFocusPenalty&&(background||!shouldFocus)?0.8:1});
            return {faction:f,company:name,rep:state.rep,favor:state.favor,backdoored,exclusive,
                shared:useful.length-exclusive,order:orderIndex,etaMs:estimate?.etaMs??null,
                initialRate:estimate?.initialRate??null,target:estimate?.target??null,
                favorAfterReset:companyFavorAfterReset(state.favor,state.rep)};
        }).filter((row): row is CompanyUnlockRow => row !== null);
        const ranked=rankCompanyUnlocks(rows.filter(r=>r.etaMs!==null));
        const rankedNames=ranked.map(r=>r.faction);
        const sorted=rankedNames.concat(candidates.filter(f=>!rankedNames.includes(f)));
        // Replace only locked-company slots; joined factions and explicitly ordered other work stay intact.
        const result=order.map(f=>candidates.includes(f)?(sorted.shift() ?? f):f);
        companyRankingCache={key,ts:now,order:result};
        benchmarkWork(ns,"company_unlock_evaluation",{selected:rankedNames[0]??null,candidates:ranked,
            unavailable:rows.filter(r=>r.etaMs===null),reason:"useful-access-per-estimated-unlock-time"});
        return result;
    } catch(err) {
        ns.print("Company ranking unavailable; retaining existing order: "+String(err));
        return order;
    }
}

// Do not start company work inside the solver. One bounded scheduling decision between runs.
async function ensureParallelCompanyWork(ns: NS) {
    try {
        let player=await getPlayerInfo(ns),work=await getCurrentWorkInfo(ns);
        if (!parallelWorkCompatible(work.type) || await isValidInterruption(ns,work)) return false;
        if (shouldPrioritizeDaedalus(currentBitnode,player.factions,hasRedPillPurchased)) return false;
        const now=Date.now();
        const activeConfig=companySpecificConfigs.find(c=>c.name===parallelCompanyFaction);
        const activeCompany=activeConfig?.companyName||parallelCompanyFaction;
        if (parallelCompanyFaction && !player.factions.includes(parallelCompanyFaction) &&
            work.type==="COMPANY" && work.companyName===activeCompany && now-lastParallelCompanyCheck<30000) return true;
        if (now-lastParallelCompanyCheck<30000 && !parallelCompanyFaction) return false;
        lastParallelCompanyCheck=now;
        const invites=await checkFactionInvites(ns);
        for (const f of preferredCompanyFactionOrder.filter(f=>invites.includes(f)&&!skipFactions.includes(f)&&
            (companyDesiredAugs[f]||[]).length>0)) {
            if (await tryJoinFaction(ns,f)) benchmarkWork(ns,"parallel_progression",{phase:"company-unlocked",faction:f});
        }
        player=await getPlayerInfo(ns);
        const candidates=preferredCompanyFactionOrder.filter(f=>!player.factions.includes(f)&&!skipFactions.includes(f)&&
            (companyDesiredAugs[f]||[]).length>0&&player.skills.hacking>=getCompanyInviteHackRequirement(f)&&
            (f!=="Fulcrum Secret Technologies"||player.skills.hacking>=fulcrumHackReq));
        const ranked=prioritizeCompanyContinuity(await orderCompanyUnlocks(ns,player,candidates,true),parallelCompanyFaction);
        for (const f of ranked) {
            const config=companySpecificConfigs.find(c=>c.name===f),company=config?.companyName||f;
            const rep=await getCompanyReputation(ns,company),backdoored=await checkForBackdoor(ns,company);
            const threshold=backdoored?300000:400000;
            const { job } = await ensureBestCompanyJob(ns, company, player, rep, config?.statModifier || 0, backdoored);
            if (!job) continue;
            if (work.type!=="COMPANY"||work.companyName!==company) {
                if (!await getNsDataThroughFile(ns,'ns.singularity.workForCompany(ns.args[0],false)',null,[company])) continue;
            }
            if (parallelCompanyFaction!==f) benchmarkWork(ns,"parallel_progression",
                {phase:"company-selected",faction:f,company,rep,targetRep:threshold,job});
            parallelCompanyFaction=f;
            recordFocusStop(ns,"COMPANY",company,"Rep ≥ "+formatNumberShort(threshold));
            return true;
        }
        parallelCompanyFaction=null;
        return false;
    } catch(err) {
        ns.print("INFO: Background company work unavailable: "+String(err));
        return false;
    }
}

export async function workForAllMegacorps(ns: NS, megacorpFactionsInPreferredOrder: string[], alsoWorkForCompanyFactions: boolean, oneCompanyFactionAtATime?: boolean): Promise<void> {
    let player = await getPlayerInfo(ns);
    if (player.skills.hacking < 225)
        return ns.print(`Hacking Skill ${player.skills.hacking} is to low to work for any megacorps (min req. 225).`);
    let joinedCompanyFactions = player.factions.filter(f => megacorpFactionsInPreferredOrder.includes(f)); // Company factions we've already joined
    if (joinedCompanyFactions.length > 0)
        ns.print(`${joinedCompanyFactions.length} companies' factions have already been joined: ${joinedCompanyFactions.join(", ")}`)
    let doFactionWork = alsoWorkForCompanyFactions && oneCompanyFactionAtATime === true;
    // Earn each obtainabl megacorp faction invite, and optionally also grind faction rep
    let earnedAnyInvite = false;
    for (const factionName of megacorpFactionsInPreferredOrder) {
        const earnedInvite = (await workForMegacorpFactionInvite(ns, factionName, doFactionWork)) === true;
        earnedAnyInvite = earnedAnyInvite || earnedInvite;
        if (earnedInvite && doFactionWork && !breakToMainLoop())
            await workForSingleFaction(ns, factionName);
        if (breakToMainLoop()) return;
    }
    if (alsoWorkForCompanyFactions && !oneCompanyFactionAtATime) { // If configured, start grinding rep with company factions we've joined
        if (earnedAnyInvite) // Avoid log noise by only logging this when a new invite was earned
            ns.print(`Done working for companies, now working for all incomplete company factions...`);
        for (const factionName of megacorpFactionsInPreferredOrder)
            if (!breakToMainLoop()) await workForSingleFaction(ns, factionName);
    }
}

/** Helper to spend hashes on something and return the amount of hashes spent (if any)
 * @param {NS} ns */
async function trySpendHashes(ns: NS, spendOn: string): Promise<number> {
    return await getNsDataValidated(ns,
        'ns.hacknet.numHashes() + ns.hacknet.spendHashes(ns.args[0]) - ns.hacknet.numHashes()',
        '/Temp/hacknet-spendHashes-returnSpent.txt', [spendOn], value => parseNumber(value, 'hash spending'));
}

/** If we're actively grinding faction rep, or we're wealthy enough that hashes have relatively little monetary value,
 * spend hacknet-node hashes on contracts to gain rep faster.
 * @param {NS} ns */
export async function tryBuyReputation(ns: NS, force = false) {
    if (options['no-coding-contracts']) return;
    if (force || (await getPlayerInfo(ns)).money > 100E9) {
        let spentHashes = await trySpendHashes(ns, "Generate Coding Contract");
        if (spentHashes > 0) {
            log(ns, `Generated a new coding contract for ${formatNumberShort(Math.round(spentHashes / 100) * 100)} hashes`, false, 'success');
        }
    }
}

// Used when working for a company to see if their server has been backdoored. If so, we can expect an increase in rep-gain (used for predicting an ETA)
const serverByCompany: Record<string, string> = { "Bachman & Associates": "b-and-a", "ECorp": "ecorp", "Clarke Incorporated": "clarkinc", "OmniTek Incorporated": "omnitek", "NWO": "nwo", "Blade Industries": "blade", "MegaCorp": "megacorp", "KuaiGong International": "kuai-gong", "Fulcrum Technologies": "fulcrumtech", "Four Sigma": "4sigma" };

/** Apply to the specified role at the specified company
 * @param {NS} ns */
async function tryApplyToCompany(ns: NS, company: string, role: string): Promise<string | null> {
    return await getNsDataValidated(ns, `ns.singularity.applyToCompany(ns.args[0], ns.args[1])`, null, [company, role], parseStringOrNull)
}

const companyPositionCache = new Map<string, CompanyPositionsSnapshot>();

export async function ensureBestCompanyJob(ns: NS, company: string, player: PlayerSnapshot, rep: number, statModifier: number, backdoored: boolean): Promise<{ job: string | null | undefined; next?: CompanyPositionSnapshot | null }> {
    const currentName = player.jobs[company];
    const key = `${company}:${backdoored}`;
    let positions = companyPositionCache.get(key);
    if (!positions) {
        try {
            positions = await getNsDataValidated(ns,
                'ns.singularity.getCompanyPositions(ns.args[0]).map(name => ns.singularity.getCompanyPositionInfo(ns.args[0], name))',
                '/Temp/company-position-info-v1.txt', [company], parseCompanyPositions);
            if (Array.isArray(positions)) companyPositionCache.set(key, positions);
        } catch (error) {
            ns.print(`Could not read ${company} positions: ${String(error)}`);
        }
    }
    if (!Array.isArray(positions)) {
        const field = !currentName && companyPromotionCandidates(jobs, player.skills, rep, statModifier, backdoored)[0]?.role;
        return { job: field ? await tryApplyToCompany(ns, company, field) : currentName };
    }
    const { applyField } = selectCompanyJob({ positions, skills: player.skills, rep, currentName: currentName ?? null });
    const offered = applyField ? await tryApplyToCompany(ns, company, applyField) : null;
    const job = offered ?? currentName;
    const position = positions.find(candidate => candidate.name === job);
    const next = positions.find(candidate => candidate.name === position?.nextPosition);
    if (offered) log(ns, `Accepted ${offered} at ${company} for faster company progression.`, false, 'success');
    return { job, ...(next !== undefined ? { next } : {}) };
}

/** Check if the server associated with the specified company has been backdoored. TODO: We could be caching this result once true.
 * @param {NS} ns
 * @returns {Promise<boolean>} True if the company is backdoored */
async function checkForBackdoor(ns: NS, companyName: string): Promise<boolean> {
    const serverName = serverByCompany[companyName];
    if (!serverName) throw new Error(`No server mapping exists for company ${companyName}.`);
    return await getNsDataValidated(ns, `ns.getServer(ns.args[0]).backdoorInstalled`, null, [serverName], value => parseBoolean(value, 'backdoor status'));
}

/** Check the backdoor status of every server.
 * @param {NS} ns
 * @returns {Promise<{[serverName:string]: boolean}>} An entry per server, and whether they're backdoored. */
async function backdoorStatusByServer(ns: NS): Promise<Record<string, boolean>> {
    return await getNsDataValidated(ns, `Object.fromEntries(ns.args.map(s => [s, ns.getServer(s).backdoorInstalled]))`,
        '/Temp/getServer-backdoorInstalled-all.txt', Object.values(serverByCompany), value => parseBooleanRecord(value, 'backdoor status'));
}

/** @param {NS} ns */
export async function workForMegacorpFactionInvite(ns: NS, factionName: string, waitForInvite: boolean): Promise<boolean> {
    if (options['no-company-work']) {
        ns.print(`Skipping company work for "${factionName}" because --no-company-work is set.`);
        return false;
    }
    const companyConfig = companySpecificConfigs.find(c => c.name == factionName); // For anything company-specific
    const companyName = companyConfig?.companyName || factionName; // Name of the company that gives the faction (same for all but Fulcrum)
    const statModifier = companyConfig?.statModifier || 0; // How much e.g. Hack / Cha is needed for a promotion above the base requirement for the job

    let player = await getPlayerInfo(ns);
    if (player.factions.includes(factionName)) return false; // Only return true if we did work to earn a new faction invite
    if ((await checkFactionInvites(ns)).includes(factionName))
        return waitForInvite ? await waitForFactionInvite(ns, factionName) : false;
    ns.print(`Going to work for Company "${companyName}" next...`)
    let currentReputation;
    let lastStatus = "", lastStatusUpdateTime = 0;
    let isStudying = false, isWorking = false, decidedNotToStudy = false;
    let backdoored = await checkForBackdoor(ns, companyName);
    let repRequiredForFaction = (companyConfig?.repRequiredForFaction || 400_000) - (backdoored ? 100_000 : 0);
    // Passive contract/sleeve reputation can meet the threshold without us holding a job.
    // Membership still requires employment; apply rather than waiting indefinitely for an invite.
    if (factionName !== "Silhouette" && !player.jobs[companyName] &&
        await getCompanyReputation(ns, companyName) >= repRequiredForFaction) {
        const { job } = await ensureBestCompanyJob(ns, companyName, player, repRequiredForFaction, statModifier, backdoored);
        if (!job) return false;
        player = await getPlayerInfo(ns);
    }
    while (((currentReputation = (await getCompanyReputation(ns, companyName))) < repRequiredForFaction) && !player.factions.includes(factionName)) {
        if (breakToMainLoop() || shouldPrioritizeDaedalus(currentBitnode, player.factions, hasRedPillPurchased)) {
            mainLoopStart = 0;
            ns.print('INFO: Interrupting corporation work to check on high-level priorities.');
            return false;
        }
        const { job, next } = await ensureBestCompanyJob(ns, companyName, player, currentReputation, statModifier, backdoored);
        if (!job) return false;
        if (job !== player.jobs[companyName]) player = await getPlayerInfo(ns);
        const requiredRep = next?.requiredReputation ?? repRequiredForFaction;
            const requiredHack = next?.requiredSkills['hacking'] ?? 0;
            const requiredCha = next?.requiredSkills['charisma'] ?? 0;
        let status = next && requiredRep < repRequiredForFaction
            ? `Next promotion to ${next.name} at Hack ${requiredHack}, Cha ${requiredCha}, Rep ${requiredRep.toLocaleString('en')}.`
            : `Working toward ${repRequiredForFaction.toLocaleString('en')} reputation to unlock ${factionName}.`;
        // Monitor that we are still performing the expected work
        let currentWork = await getCurrentWorkInfo(ns);
        // We should only study at university if every other requirement is met but Charisma
        // (assume daemon is grinding hack XP as fast as it can, so no point in studying for that)
        if (next && requiredRep < repRequiredForFaction && currentReputation >= requiredRep &&
            Object.entries(next.requiredSkills).every(([skill, value]) => skill === 'charisma' || (typeof value === 'number' && (player.skills[skill] ?? 0) >= value)) &&
            player.skills.charisma < requiredCha && !options['no-studying']) {
            // Check whether we can train stats in a "reasonable amount of time"
            const em = requiredCha / options['training-stat-per-multi-threshold'];
            const chaHeuristic = classHeuristic(player, 'charisma');
            if (chaHeuristic < em) {
                if (!decidedNotToStudy) // Only generate the log below once
                    log(ns, `INFO: You are only lacking in Charisma to get our next promotion. Need: ${requiredCha}, Have: ${player.skills.charisma}` +
                        `\nUnfortunately, your combination of Charisma mult (${formatNumberShort(player.mults.charisma)}), ` +
                        `exp_mult (${formatNumberShort(player.mults.charisma_exp)}), and bitnode charisma / study exp mults ` +
                        `(${formatNumberShort(bitNodeMults.CharismaLevelMultiplier)}) / (${formatNumberShort(bitNodeMults.ClassGymExpGain)}) ` +
                        `are probably too low to increase charisma from ${player.skills.charisma} to ${requiredCha} in a reasonable amount of time ` +
                        `(${formatNumberShort(chaHeuristic)} < ${formatNumberShort(em, 2)} - configure with --training-stat-per-multi-threshold)`);
                decidedNotToStudy = true;
            } else // On any loop, we can change our mind and decide studying is worthwhile
                decidedNotToStudy = false;
            if (!decidedNotToStudy) {
                status = `Studying at ZB university until Cha reaches ${requiredCha}...\n` + status;
                // TODO: See if we can re-use the function "monitorStudies" here instead of duplicating a lot of the same code.
                let classType = currentWork.classType;
                if (isStudying && !(classType && classType.toLowerCase().includes('leadership'))) {
                    if (await isValidInterruption(ns, currentWork)) return false;
                    log(ns, `Leadership studies were interrupted. classType="${classType}" Restarting...`, false, 'warning');
                    isStudying = false; // If something external has interrupted our studies, take note
                    if (!options['no-tail-windows']) tail(ns); // Force a tail window open to help the user kill this script if they accidentally closed the tail window and don't want to keep studying
                }
                if (!isStudying) { // Study at ZB university if CHA is the limiter.
                    if (await studyForCharisma(ns, shouldFocus, "Cha ≥ " + requiredCha))
                        [isWorking, isStudying] = [false, true];
                }
                if (requiredCha - player.skills.charisma > 10) { // Try to spend hacknet-node hashes on university upgrades while we've got a ways to study to make it go faster
                    let spentHashes = await trySpendHashes(ns, "Improve Studying");
                    if (spentHashes > 0) {
                        log(ns, 'Bought a "Improve Studying" upgrade.', false, 'success');
                        await studyForCharisma(ns, shouldFocus, "Cha ≥ " + requiredCha); // We must restart studying for the upgrade to take effect.
                    }
                }
            }
        } else if (isStudying) { // If we no longer need to study and we currently are, turn off study mode and get back to work!
            isStudying = false;
            continue; // Restart the loop so we refresh our promotion index and apply for a promotion before working more
        }
        await tryBuyReputation(ns);

        // Check if an external script has backdoored this company's server yet. If so, it affects our ETA.
        if (!backdoored) { // Don't need to check again once we've confirmed a backdoor.
            backdoored = await checkForBackdoor(ns, companyName);
            if (backdoored) {
                repRequiredForFaction -= 100_000; // Adjust total required faction reputation (since this was initialized outside of the loop)
                continue; // Restat the loop so we recompute promotion requirements
            }
        }

        // If not studying, ensure we are working for this company
        if (!isStudying && (!isWorking || currentWork.companyName != companyName)) {
            if (isWorking) { // Log a warning if we discovered that work we previously began was disrupted
                if (await isValidInterruption(ns, currentWork)) return false;
                log(ns, `Work for company ${companyName} was interrupted (Now: ${JSON.stringify(currentWork)}). Restarting...`, false, 'warning');
                isWorking = false;
                if (!options['no-tail-windows']) tail(ns); // Force a tail window open to help the user kill this script if they accidentally closed the tail window and don't want to keep working
            }
            if (await getNsDataThroughFile(ns, `ns.singularity.workForCompany(ns.args[0], ns.args[1])`, null, [companyName, shouldFocus])) {
                isWorking = true;
                if (shouldFocus && !options['no-tail-windows']) tail(ns); // Keep a tail window open if we're stealing focus
            } else {
                log(ns, `Something went wrong, failed to start working for company "${companyName}".`, false, 'error');
                break;
            }
        }
        if (isWorking && !isStudying)
            recordFocusStop(ns, "COMPANY", companyName,
                "Rep ≥ " + formatNumberShort(repRequiredForFaction));

        if (lastStatus != status || (Date.now() - lastStatusUpdateTime) > statusUpdateInterval) {
            lastStatus = status;
            lastStatusUpdateTime = Date.now();
            // Measure rep gain rate to give an ETA
            const repGainRate = !isWorking ? 0 : await measureCompanyRepGainRate(ns, companyName);
            benchmarkWork(ns, "company_work", {
                company: companyName, faction: factionName, job: player.jobs[companyName],
                rep: currentReputation, target: repRequiredForFaction,
                repPerSec: repGainRate, backdoored, focused: shouldFocus,
                studying: isStudying, working: isWorking,
                promotion: { role: next?.field ?? null, position: next?.name ?? null,
                    rep: requiredRep, hack: requiredHack, cha: requiredCha }
            });
            const eta = !isWorking || !(repGainRate > 0) ? "?" : formatDuration(1000 * Math.max(0, Math.min(requiredRep || repRequiredForFaction,repRequiredForFaction) - currentReputation) / repGainRate);
            player = await getPlayerInfo(ns);
            ns.print(`Currently a "${player.jobs[companyName]}" for "${companyName}" earning ${formatNumberShort(repGainRate)} rep/sec. ` +
                (hasFocusPenalty && !shouldFocus ? `(after 20% non-focus Penalty)` : '') + `\n` +
                `${status}\nCurrent player stats are Hack:${player.skills.hacking} ${player.skills.hacking >= (requiredHack || 0) ? '✓' : '✗'} ` +
                `Cha:${player.skills.charisma} ${player.skills.charisma >= (requiredCha || 0) ? '✓' : '✗'} ` +
                `Rep:${Math.round(currentReputation).toLocaleString('en')} ${currentReputation >= (requiredRep || repRequiredForFaction) ? '✓' : `✗ (ETA: ${eta})`}`);
        }
        if (currentBitnode === 10 && !options['no-company-work'] && parallelProgressionEnabled() &&
            isWorking && !isStudying && !breakToMainLoop() && Date.now() >= nextParallelTrainingAttempt)
            await tryParallelTrainingInfiltration(ns, null, 0, companyName);
        await ns.sleep(loopSleepInterval); // Sleep now and wake up periodically to check our stats / reputation progress
        player = await getPlayerInfo(ns); // Update player after sleeping, before our next loop
    }
    // Return true if we succeeded, false otherwise.
    if (currentReputation >= repRequiredForFaction) {
        ns.print(`Attained ${repRequiredForFaction.toLocaleString('en')} rep with "${companyName}".`);
        if (!player.factions.includes(factionName) && waitForInvite)
            return await waitForFactionInvite(ns, factionName);
        return true;
    }
    ns.print(`Stopped working for "${companyName}" repRequiredForFaction: ${repRequiredForFaction.toLocaleString('en')} ` +
        `currentReputation: ${Math.round(currentReputation).toLocaleString('en')} inFaction: ${player.factions.includes(factionName)}`);
    return false;
}

// Only release the idle karma crime we actually started. A matching manual
// crime that was already running is never claimed by this fallback.
const idleGangCrimeFile="/Temp/idle-gang-crime.txt";
type IdleGangCrimeMarker = { nodeStart?: unknown; augStart?: unknown; crime?: unknown; cyclesWorked?: unknown };
function shouldReleaseIdleGangCrime(marker: IdleGangCrimeMarker | null | undefined,work: CurrentWorkSnapshot | null | undefined,
    reset: Pick<ResetSnapshot, 'lastNodeReset' | 'lastAugReset'>,karma: number,inGang: boolean): boolean {
    if(!marker||marker.nodeStart!==reset.lastNodeReset||marker.augStart!==reset.lastAugReset||
        work?.type!=="CRIME"||work.crimeType!==marker.crime||!(karma<=-54000||inGang))return false;
    const markerCycles=marker.cyclesWorked,workCycles=work.cyclesWorked;
    return typeof markerCycles!=="number"||!Number.isFinite(markerCycles)||workCycles===undefined||!Number.isFinite(workCycles)||workCycles>=markerCycles;
}
async function releaseCompletedGangCrime(ns: NS,reset: ResetSnapshot): Promise<boolean>{
    if(!ns.read(idleGangCrimeFile))return false;
    let marker;try{marker=JSON.parse(ns.read(idleGangCrimeFile));}catch{ns.rm(idleGangCrimeFile);return false;}
    if(marker?.nodeStart!==reset.lastNodeReset||marker?.augStart!==reset.lastAugReset){ns.rm(idleGangCrimeFile);return false;}
    if(ns.heart.break()>-54000&&!playerGang)return false;
    const work=await getCurrentWorkInfo(ns);
    if(!shouldReleaseIdleGangCrime(marker,work,reset,ns.heart.break(),!!playerGang)){ns.rm(idleGangCrimeFile);return false;}
    const stopped=await getNsDataThroughFile(ns,`(()=>{const w=ns.singularity.getCurrentWork();
        return w?.type==="CRIME"&&w.crimeType===ns.args[0]&&
            (typeof w.cyclesWorked!=="number"||w.cyclesWorked>=ns.args[1])&&ns.singularity.stopAction();})()`,
        "/Temp/idle-gang-crime-stop.txt",[marker.crime,work.cyclesWorked??0]);
    if(stopped){
        ns.rm(idleGangCrimeFile);
        let focus;try{focus=JSON.parse(ns.read("/Temp/focus-stop.txt"));}catch{}
        if(focus?.type==="CRIME"&&focus.key===marker.crime&&focus.until==="Gang karma ≥ 54000")ns.rm("/Temp/focus-stop.txt");
        benchmarkWork(ns,"idle_progression",{action:"gang-karma-complete",crime:marker.crime,karma:ns.heart.break()});
    }
    return !!stopped;
}

// One bounded idle pass, then rescan invitations and reputation. Never farm cash
// instead of an active graft or Bladeburner action; never deliberately reset for NFG.
async function tryIdleProgression(ns: NS): Promise<boolean>{
    // BN6/BN7: bladeburner.js waits for 100 in every combat stat before joining,
    // and nothing else trains them. Use idle time for short gym blocks until then.
    if((currentBitnode===6||currentBitnode===7)&&!options['invites-only']&&!hasRedPillPurchased&&
        await tryBladeburnerJoinTraining(ns))return true;
    if(![1,2,3,4,5,9,10,11,12].includes(currentBitnode)||options['invites-only']||
        options['get-invited-to-every-faction']||hasRedPillPurchased)return false;
    const player=await getPlayerInfo(ns),work=await getCurrentWorkInfo(ns);
    if(await isValidInterruption(ns,work)||work.type==="GRAFTING")return false;
    const active=await getNsDataThroughFile(ns,'ns.ps("home").some(p=>["ascend.js","infiltration-runner.js"].includes(p.filename.split("/").pop()))','/Temp/idle-progression-active.txt');
    if(active!==false)return false;
    // An idle BN10 worker may earn cash even without a recognised invitation
    // gate or low wallet balance. Reputation scans still precede this fallback.
    const stocks=await getStocksValue(ns);
    const idleOwnedAugs: unknown=currentBitnode===3?await getNsDataThroughFile(ns,'ns.singularity.getOwnedAugmentations()','/Temp/idle-bn3-augs.txt'):[];
    const bn3CountReady=currentBitnode===3&&new Set(Array.isArray(idleOwnedAugs)?idleOwnedAugs:[]).size>=bitNodeMults.DaedalusAugsRequirement;
    const gap=Math.max(0,bn3CountReady&&!player.factions.includes('Daedalus')?100e9-player.money-stocks:0,Number(moneyGateStatus?.requirement||0)-player.money-stocks,
        Math.min(1e9,Math.max(200e6,Number(ns.read("reserve.txt"))||0))-player.money);
    const cashPolicy=bn3CountReady&&gap>0&&bitNodeMults.InfiltrationMoney>0?{allow:true,fundingGap:gap,reason:'BN3 Daedalus cash preparation'}:idleCashPolicy(currentBitnode,gap,bitNodeMults.InfiltrationMoney);
    if(cashPolicy.allow){
        const location=await pickBestMoneyInfiltrationLocation(ns,player.money,cashPolicy.fundingGap === undefined ? {} : {fundingGap:cashPolicy.fundingGap});
        const payout=location?.marketPlan?.nextReward??location?.reward?.sellCash??0;
        if(location && payout>0 && Number.isFinite(location.difficulty)){
            benchmarkWork(ns,"idle_progression",{action:"cash-infiltration",gap,payout,reason:cashPolicy.reason});
            printNothingToDoStatus(ns,"INFO: Idle cash infiltration: "+cashPolicy.reason);
            if(await runMoneyInfiltration(ns,location,player.money,player.money+Math.max(gap,payout)))return true;
        } else {
            printNothingToDoStatus(ns,"INFO: Idle cash infiltration: no currently feasible positive-payout location; checking other progression.");
            benchmarkWork(ns,"idle_progression",{action:"cash-infiltration-deferred",reason:"no-feasible-positive-payout-target",gap});
        }
    }
    // Only use otherwise idle focus or our own previously selected fallback.
    if(work.type && !(work.type==="CLASS"&&work.classType==="Algorithms") &&
        !(work.type==="CRIME"&&["Mug","Homicide"].includes(work.crimeType ?? "")))return false;
    if(2 in dictSourceFiles&&!playerGang&&ns.heart.break()>-54000&&
        !options['no-crime']&&!options['no-focus']&&player.factions.some(f=>desiredGangFactions.includes(f))){
        const choices=await getNsDataValidated(ns,'["Mug","Homicide"].map(c=>({crime:c,stats:ns.singularity.getCrimeStats(c),chance:ns.singularity.getCrimeChance(c)}))','/Temp/idle-karma-options.txt',null,parseIdleCrimeChoices);
        const best=(choices||[]).filter(c=>c.stats?.time>0&&c.chance>0).map(c=>({...c,rate:Math.abs(c.stats.karma)*c.chance/c.stats.time})).sort((a,b)=>b.rate-a.rate)[0];
        if(best && best.rate>0){
            if(!(work.type==="CRIME"&&work.crimeType===best.crime)){
                const duration=await getNsDataValidated(ns,'ns.singularity.commitCrime(ns.args[0],ns.args[1])',null,[best.crime,shouldFocus],value=>parseNumber(value,'crime duration'));
                if(!(duration>0))return false;
                const reset=await getResetInfoRd(ns),started=await getCurrentWorkInfo(ns);
                if(started.type==="CRIME"&&started.crimeType===best.crime)
                    ns.write(idleGangCrimeFile,JSON.stringify({crime:best.crime,nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,cyclesWorked:started.cyclesWorked??0}),"w");
            }
            recordFocusStop(ns,"CRIME",best.crime,"Gang karma ≥ 54000");
            benchmarkWork(ns,"idle_progression",{action:"gang-karma",crime:best.crime,expectedKarmaPerSecond:best.rate*1000});
            return true;
        }
    }
    if(!options['no-studying']&&uniByCity[player.city]&&player.money>Math.max(1e6,Number(ns.read("reserve.txt"))||0)){
        if(!(work.type==="CLASS"&&work.classType==="Algorithms")&&!(await study(ns,shouldFocus,"Algorithms",null,"Until actionable progression")))return false;
        benchmarkWork(ns,"idle_progression",{action:"hacking-study"});
        return true;
    }
    return false;
}

async function tryBladeburnerJoinTraining(ns: NS): Promise<boolean>{
    const player=await getPlayerInfo(ns);
    if(getMinCombatStat(player)>=100)return false;
    playerInBladeburner=playerInBladeburner||await getNsDataValidated(ns,'ns.bladeburner.inBladeburner()',null,null,
        value=>parseBoolean(value,'Bladeburner membership'));
    if(playerInBladeburner)return false;
    const started=await tryAdaptiveCombatInvestment(ns,"Bladeburner join",null,100);
    if(started)benchmarkWork(ns,"idle_progression",{action:"bladeburner-join-training",
        strength:player.skills.strength,defense:player.skills.defense,dexterity:player.skills.dexterity,agility:player.skills.agility});
    return started;
}

function idleCashPolicy(node: number,gap: number,moneyMultiplier: number): {allow: boolean; fundingGap?: number; reason: string}{
    if(!(moneyMultiplier>0))return {allow:false,reason:"zero-infiltration-payout"};
    if(gap>0)return {allow:true,fundingGap:gap,reason:"funding shortfall"};
    if(node===10)return {allow:true,fundingGap:Infinity,reason:"BN10 idle progression; no actionable reputation target"};
    return {allow:false,reason:"no-identified-funding-shortfall"};
}

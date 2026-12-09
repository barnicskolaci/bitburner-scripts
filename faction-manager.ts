import type { NS } from '@ns';
import { writeBenchmark } from './benchmark-policy.js';
import { inspectionPauseRemaining } from './infiltration-reward-policy.js';
import { readPolicyOverrides } from './policy-overrides.js';
import { runHarvestPass } from './harvest-launch.js';
import { soaNames, surplusSoaBudget } from './soa-policy.js';
import { evaluateEarlyCycle, favorAfterInstall, observeEconomicCycle, estimateMarginalAug, evaluateEconomicReset, grossIncomeRate } from './early-cycle-policy.js';
import type { MarginalAug } from './early-cycle-policy.js';
import { evaluateDaedalusEligibility, daedalusCountCrossing, evaluateDaedalusXpHold } from './daedalus-eligibility-policy.js';
import { corporateFactions, evaluateCompanyReset } from './company-reset-policy.js';
// 66TON99-PROGRESSION-V2
import {
    log, getConfiguration, instanceCount, formatNumberShort, formatMoney,
    getNsDataThroughFile, getActiveSourceFiles, tryGetBitNodeMultipliers, getStocksValue, getFilePath,
    formatDuration, getErrorInfo, devConsole
} from './helpers.js'
import { labyrinthRelicAwaitingInstall, usesDaedalusVictoryPriority, usesRedPillPriority, shouldPrioritizeDaedalus, bn3VictoryPreparation, bn3ProgressionGain, bn3ResetValue, bn3AugmentationBudget, worldDaemonResetValue } from './victory-policy.js';
import { evaluateFavorReset, observeFavorCycle } from './favor-policy.js';
import { infrastructureSnapshotFile, infrastructureGoalFile, checkResetHomeRam, markInfrastructurePurchase, claimInfrastructurePurchase, releaseInfrastructurePurchase, tryUpgradeHomeCore } from './infrastructure-policy.js';
import { liquidateAugmentationStocks } from './helpers.js';
import { evaluateNeuroFluxReset, quoteNeuroFluxLevels, inferNeuroFluxLevels, meetsInstallCount, queuedAugmentationPriceMultiplier } from './neuroflux-policy.js';
import { adaptiveResetDecision as adaptiveResetDecisionPolicy } from './reset-install-policy.js';
import { parseResetIntent } from './reset-intent-policy.js';
import { getAffordablePrefixByPurchaseOrder as getAffordablePrefixByPurchaseOrderPolicy, getAugmentationPurchaseTotalCost, refillDroppedWithinBudget } from './augmentation-budget-policy.js';
import { findPurchaseOrderPrereqIssues, formatPurchaseOrderPrereqIssues } from './augmentation-prereq-policy.js';
import { getAugmentationBudgetDropCandidate, shouldDemoteRedPillBudgetPriority } from './augmentation-drop-policy.js';
import { sortAugmentationsInPurchaseOrder } from './augmentation-order-policy.js';
import {
    getFactionDonationFavorThreshold, canDonateToFaction as canDonateToFactionPolicy,
    getReputationDonationCost, getRequiredReputationDonation, shouldAllowAugmentationDonation,
    aggregateMaxFactionDonationCosts,
} from './donation-policy.js';

type PlayerSnapshot = {
    money: number;
    factions: string[];
    skills: { hacking: number; intelligence: number };
    exp: { hacking: number };
    mults: { faction_rep: number; hacking: number };
};
type ResetSnapshot = {
    currentNode: number;
    lastAugReset: number;
    lastNodeReset: number;
    ownedAugs: Map<string, number>;
    ownedSF: Map<number, number>;
    installedNeuroFlux?: number | null;
};
type CompanyResetHold = { company: string; faction: string; startedAt: number; deadline: number; closed: boolean };
type InstallState = {
    lastAugReset: number; installCountdown: number; installCountdownResets: number; reservedPurchase: number;
    lastBn8TrpPurchaseAttempt: number; daedalusXpHoldDeadline: number; prePillHarvestAttempted: boolean;
    companyResetHold: CompanyResetHold | null;
};
type FactionIdleStatus = { reason: string; lastAugReset: number; updated: number };
type FactionRepTarget = {
    status: 'active' | 'complete' | 'deferred'; factionName: string; targetRep: number; updated: number; lastAugReset: number;
    currentRep?: number; remainingRep?: number; etaMs?: number | null; remainingRuns?: number; infiltrationLocation?: string | null;
    method?: unknown; alternativeInfiltrationRate?: unknown;
};
type ConcreteRepBlocker = FactionRepTarget & {
    missingTargets: AugmentationData[]; budget: number; currentBatchCost: number; missingBudget: number;
};
type InstallStatus = { status: string; installing?: boolean; install_countdown?: number };
type CompanyResetObservation = {
    company?: string; faction?: string; joined?: boolean; eligible?: boolean;
    rep?: number; favor?: number; target?: number | null; repPerSec?: number | null;
};
type AugmentationPurchaseObservation = {
    index: number; faction: string; augmentation: string; ok: boolean; beforeMoney: number; afterMoney: number;
    price: number | null; rep: number | null; requiredRep: number | null; offers: boolean | null; missingPrereqs: string[];
};
type FactionRepCosts = Record<string, number> | number[];
type AugmentationStatus = ReturnType<typeof buildAugmentationStatus>;
type PendingAugmentationSummary = ReturnType<typeof getPendingAugmentationSummary>;
type NodeMultipliers = ReturnType<NS['getBitNodeMultipliers']>;
type PlayerMultipliers = PlayerSnapshot['mults'];
type AutocompleteData = { flags(schema: readonly unknown[]): void };

const factionManagerVersion = "2026-12-02-graft-victory.1";

// PLAYER CONFIGURATION CONSTANTS
// This acts as a list of default "easy" factions to always show even if the user has --hide-locked-factions
const easyAccessFactions = [
    "Tian Di Hui", "Sector-12", "Chongqing", "New Tokyo", "Ishima", "Aevum", "Volhaven", // Location-Based
    "BitRunners", "CyberSec", "NiteSec", /* Hack Based */ "Netburners", /* Hacknet-based */ "Slum Snakes", "Tetrads", /* Early Crime */
];
const default_priority_augs = ["The Red Pill", "The Blade's Simulacrum", "Neuroreceptor Management Implant"]; // By default, take these augs when they are accessible
const augCashRoot = "CashRoot Starter Kit";
const default_desired_augs = [augCashRoot] // By default, mark these augs as "desired" regardless of their stats
// If not in a gang, and we are nearing unlocking gangs (54K Karma) we will attempt to join any/all of these factions
const potentialGangFactions = ["Slum Snakes", "Tetrads", "The Black Hand", "The Syndicate", "The Dark Army", "Speakers for the Dead"];
const default_hidden_stats = ['bladeburner', 'hacknet']; // Hide from the summary table by default because they clearly all come from one faction.
const output_file = "/Temp/affordable-augs.txt"; // Temp file produced for autopilot.js to relay information about current owned & affordable augs.
const installStateFile = "/Temp/faction-manager-install-state.txt";
const factionWorkIdleStatusFile = "/Temp/work-for-factions-idle-status.txt";
const factionRepTargetFile = "/Temp/work-for-factions-rep-target.txt";
const factionRepTargetHistoryFile = "/Temp/work-for-factions-rep-target-history.txt";
const stockmasterLiquidationPauseFile = "/Temp/stockmaster-liquidation-pause.txt";
const staneksGift = "Stanek's Gift - Genesis";
const shadowsOfAnarchy = "Shadows of Anarchy";
const soaWksHarmonizer = "SoA - phyzical WKS harmonizer";
const augTRP = "The Red Pill";
const augBlade51bTeslaArmor = "BLADE-51b Tesla Armor";
const augEmbeddedNetburnerModuleCoreImplant = "Embedded Netburner Module Core Implant";
const augEmbeddedNetburnerModuleCoreV2Upgrade = "Embedded Netburner Module Core V2 Upgrade";
const cranialSignalProcessorPrefix = "Cranial Signal Processors - Gen ";
const hiddenAugmentationPrereqs: Record<string, string[]> = {
    [`${cranialSignalProcessorPrefix}II`]: [`${cranialSignalProcessorPrefix}I`],
    [`${cranialSignalProcessorPrefix}III`]: [`${cranialSignalProcessorPrefix}II`],
    [`${cranialSignalProcessorPrefix}IV`]: [`${cranialSignalProcessorPrefix}III`],
    [`${cranialSignalProcessorPrefix}V`]: [`${cranialSignalProcessorPrefix}IV`],
    [augEmbeddedNetburnerModuleCoreV2Upgrade]: [augEmbeddedNetburnerModuleCoreImplant],
    "Embedded Netburner Module Core V3 Upgrade": [augEmbeddedNetburnerModuleCoreImplant, augEmbeddedNetburnerModuleCoreV2Upgrade],
    "BLADE-51b Tesla Armor: Energy Shielding Upgrade": [augBlade51bTeslaArmor],
    "BLADE-51b Tesla Armor: IPU Upgrade": [augBlade51bTeslaArmor],
    "BLADE-51b Tesla Armor: Omnibeam Upgrade": [augBlade51bTeslaArmor],
    "BLADE-51b Tesla Armor: Power Cells Upgrade": [augBlade51bTeslaArmor],
    "BLADE-51b Tesla Armor: Unibeam Upgrade": [augBlade51bTeslaArmor],
};
const factionsWithoutDonation = ["Bladeburners", "Church of the Machine God", "Shadows of Anarchy"];
// Factors used in calculations
const nfCountMult = 1.14; // Factors that control how NeuroFlux prices scale
let augCountMult: number | null = 1.9; // The multiplier for the cost increase of augmentations (changes based on SF11 level)
const maxInstallBatchNeuroFluxRepTopUp = 25000;
const activeFactionRepTargetMaxAge = 10 * 60 * 1000;
// A completed rep target only holds installs long enough for one work-for-factions scan to pick a
// higher-rep target; after that, gym/crime work in between must not stall the install for the full 10 min.
const completedFactionRepTargetGraceMs = 3 * 60 * 1000;
const longFactionRepGrindEarlyInstallEtaMs = 45 * 60 * 1000;
const longFactionRepGrindEarlyInstallMinAugs = 4;
const shortFactionRepTargetNearBudgetGap = 1_000_000_000;
const shortFactionRepTargetNearBudgetGapFrac = 0.5;
const impracticalRepBlockedEarlyInstallResetAgeMs = 2 * 60 * 60 * 1000;
const impracticalRepBlockedEarlyInstallMinAugs = 3;
const impracticalRepBlockedEarlyInstallMinRepGap = 10_000_000;
const stockLiquidationPauseMs = 60 * 1000;
// These module-scoped values are reset at startup and then populated from validated game snapshots.
let playerData: PlayerSnapshot | null = null;
let bitNode = 0;
let gangFaction: string | null = "";
let bladeburnerRank: number | null = null;
let nfInstalledLevel: number | null = null;
let numAugsAwaitingInstall = 0;
let nfLevelPurchased: number | null = 0;
let startingPlayerMoney = 0;
let stockValue = 0;
let factionNames: string[] = [""];
let joinedFactions: string[] = [""];
let desiredAugs: string[] = [""];
let desiredStatsFilters: string[] = [""];
let purchaseFactionRepCosts: FactionRepCosts = [];
let ownedAugmentations: string[] = [""];
let installedAugmentations: string[] = [""];
let simulatedOwnedAugmentations: string[] = [""];
let allAugStats: string[] = [""];
let priorityAugs: string[] = [""];
let effectiveSourceFiles: Record<number, number> = {};
let factionData: Record<string, FactionData> = {};
let augmentationData: Record<string, AugmentationData> = {};
let purchaseableAugs: AugmentationData[] = [];
let bitNodeMults: NodeMultipliers | null = null;
let printToTerminal = false;
let ignorePlayerData = false;
let _ns: NS | undefined; // Used to avoid passing ns to functions that don't need it except for some logs.
let currentResetInfo: ResetSnapshot | null = null;
let installBatchTopUpStatus: string[] = [];
let explicitNoNeuroFlux = false;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFactionIdleStatus(value: unknown): value is FactionIdleStatus {
    return isRecord(value) && typeof value['reason'] === 'string' && typeof value['lastAugReset'] === 'number' && typeof value['updated'] === 'number';
}

function isFactionRepTargetShape(value: unknown): value is FactionRepTarget {
    // work-for-factions also publishes 'deferred' targets with a null ETA; accept them as upstream does.
    return isRecord(value) && (value['status'] === 'active' || value['status'] === 'complete' || value['status'] === 'deferred') &&
        typeof value['factionName'] === 'string' && typeof value['targetRep'] === 'number' &&
        typeof value['updated'] === 'number' && typeof value['lastAugReset'] === 'number' &&
        (value['currentRep'] === undefined || typeof value['currentRep'] === 'number') &&
        (value['remainingRep'] === undefined || typeof value['remainingRep'] === 'number') &&
        (value['etaMs'] === undefined || value['etaMs'] === null || typeof value['etaMs'] === 'number') &&
        (value['remainingRuns'] === undefined || typeof value['remainingRuns'] === 'number') &&
        (value['infiltrationLocation'] === undefined || value['infiltrationLocation'] === null || typeof value['infiltrationLocation'] === 'string');
}

function readJsonRecord(text: string, fallback: Record<string, unknown> = {}): Record<string, unknown> {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : fallback;
}

function isPlayerSnapshot(value: unknown): value is PlayerSnapshot {
    return isRecord(value) && typeof value['money'] === 'number' && Array.isArray(value['factions']) &&
        value['factions'].every((faction: unknown) => typeof faction === 'string') &&
        isRecord(value['skills']) && typeof value['skills']['hacking'] === 'number' && typeof value['skills']['intelligence'] === 'number' &&
        isRecord(value['mults']) && typeof value['mults']['faction_rep'] === 'number' && typeof value['mults']['hacking'] === 'number' &&
        isRecord(value['exp']) && typeof value['exp']['hacking'] === 'number';
}

function parsePlayerSnapshot(value: unknown): PlayerSnapshot {
    if (!isPlayerSnapshot(value)) throw new Error('The dynamic player snapshot has an invalid shape.');
    return value;
}

function isStringNumberMap(value: unknown): value is Map<string, number> {
    return value instanceof Map && [...value].every(([key, entry]) => typeof key === 'string' && typeof entry === 'number');
}

function isNumberNumberMap(value: unknown): value is Map<number, number> {
    return value instanceof Map && [...value].every(([key, entry]) => typeof key === 'number' && typeof entry === 'number');
}

function parseResetSnapshot(value: unknown): ResetSnapshot {
    if (!isRecord(value) || typeof value['currentNode'] !== 'number' || typeof value['lastAugReset'] !== 'number' ||
        typeof value['lastNodeReset'] !== 'number' || !isStringNumberMap(value['ownedAugs']) || !isNumberNumberMap(value['ownedSF']))
        throw new Error('The dynamic reset snapshot has an invalid shape.');
    return {
        currentNode: value['currentNode'], lastAugReset: value['lastAugReset'], lastNodeReset: value['lastNodeReset'],
        ownedAugs: value['ownedAugs'], ownedSF: value['ownedSF'],
    };
}

function parseStringArray(value: unknown): string[] {
    if (!Array.isArray(value) || !value.every((entry: unknown) => typeof entry === 'string'))
        throw new Error('The dynamic string-list result has an invalid shape.');
    return value;
}

function parseFiniteNumber(value: unknown): number {
    if (typeof value !== 'number' || !Number.isFinite(value))
        throw new Error('The dynamic numeric result has an invalid shape.');
    return value;
}

function parseBoolean(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new Error('The dynamic boolean result has an invalid shape.');
    return value;
}

async function getNsDataValidated<T>(ns: NS, command: string, file: string | null, parser: (value: unknown) => T, args: unknown[] | null = null): Promise<T> {
    return await getNsDataThroughFile(ns, command, file, args, null, null, null, null, parser);
}

function parseNumberRecord(value: unknown): Record<string, number> {
    if (!isRecord(value) || !Object.values(value).every((entry: unknown) => typeof entry === 'number'))
        throw new Error('The dynamic numeric record has an invalid shape.');
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, parseFiniteNumber(entry)]));
}

function parseAugmentationPurchaseObservations(value: unknown): AugmentationPurchaseObservation[] {
    if (!Array.isArray(value)) throw new Error('The dynamic purchase result has an invalid shape.');
    return value.map((item: unknown) => {
        if (!isRecord(item) || typeof item['index'] !== 'number' || typeof item['faction'] !== 'string' ||
            typeof item['augmentation'] !== 'string' || typeof item['ok'] !== 'boolean' ||
            typeof item['beforeMoney'] !== 'number' || typeof item['afterMoney'] !== 'number' ||
            (item['price'] !== null && typeof item['price'] !== 'number') ||
            (item['rep'] !== null && typeof item['rep'] !== 'number') ||
            (item['requiredRep'] !== null && typeof item['requiredRep'] !== 'number') ||
            (item['offers'] !== null && typeof item['offers'] !== 'boolean') ||
            !Array.isArray(item['missingPrereqs']) || !item['missingPrereqs'].every((p: unknown) => typeof p === 'string'))
            throw new Error('A dynamic purchase result row has an invalid shape.');
        return {
            index: item['index'], faction: item['faction'], augmentation: item['augmentation'], ok: item['ok'],
            beforeMoney: item['beforeMoney'], afterMoney: item['afterMoney'], price: item['price'], rep: item['rep'],
            requiredRep: item['requiredRep'], offers: item['offers'], missingPrereqs: item['missingPrereqs'],
        };
    });
}

function parseNumberOrNull(value: unknown): number | null {
    if (value === null) return null;
    return parseFiniteNumber(value);
}

function parseCompanyResetObservation(value: unknown): CompanyResetObservation | null {
    if (value === null) return null;
    if (!isRecord(value) || (value['company'] !== undefined && typeof value['company'] !== 'string') ||
        (value['faction'] !== undefined && typeof value['faction'] !== 'string') ||
        (value['joined'] !== undefined && typeof value['joined'] !== 'boolean') ||
        (value['eligible'] !== undefined && typeof value['eligible'] !== 'boolean') ||
        (value['rep'] !== undefined && typeof value['rep'] !== 'number') ||
        (value['favor'] !== undefined && typeof value['favor'] !== 'number') ||
        (value['target'] !== undefined && value['target'] !== null && typeof value['target'] !== 'number') ||
        (value['repPerSec'] !== undefined && value['repPerSec'] !== null && typeof value['repPerSec'] !== 'number'))
        throw new Error('The dynamic company reset snapshot has an invalid shape.');
    return {
        ...(typeof value['company'] === 'string' ? { company: value['company'] } : {}),
        ...(typeof value['faction'] === 'string' ? { faction: value['faction'] } : {}),
        ...(typeof value['joined'] === 'boolean' ? { joined: value['joined'] } : {}),
        ...(typeof value['eligible'] === 'boolean' ? { eligible: value['eligible'] } : {}),
        ...(typeof value['rep'] === 'number' ? { rep: value['rep'] } : {}),
        ...(typeof value['favor'] === 'number' ? { favor: value['favor'] } : {}),
        ...(value['target'] === null || typeof value['target'] === 'number' ? { target: value['target'] } : {}),
        ...(value['repPerSec'] === null || typeof value['repPerSec'] === 'number' ? { repPerSec: value['repPerSec'] } : {}),
    };
}

function parseCurrentWorkSnapshot(value: unknown): { type?: string } | null {
    if (value === null) return null;
    if (!isRecord(value) || (value['type'] !== undefined && typeof value['type'] !== 'string'))
        throw new Error('The dynamic current-work snapshot has an invalid shape.');
    return typeof value['type'] === 'string' ? { type: value['type'] } : {};
}

function getPlayerData(): PlayerSnapshot {
    if (playerData === null) throw new Error('Player data is not initialized.');
    return playerData;
}

function getCurrentResetInfo(): ResetSnapshot {
    if (currentResetInfo === null) throw new Error('Reset data is not initialized.');
    return currentResetInfo;
}

function getCurrentBitNodeMultipliers(): NodeMultipliers {
    if (bitNodeMults === null) throw new Error('BitNode multipliers are not initialized.');
    return bitNodeMults;
}

function getOptions(): FactionOptions {
    if (options === null) throw new Error('Faction manager options are not initialized.');
    return options;
}

function getAugCountMultiplier(): number {
    if (augCountMult === null) throw new Error('Augmentation price scaling is not initialized.');
    return augCountMult;
}

function getPurchasedNeuroFluxLevel(): number {
    if (nfLevelPurchased === null) throw new Error('NeuroFlux purchase level is not initialized.');
    return nfLevelPurchased;
}

// Record only already-observed purchase outcomes; never affect spending policy.
function benchmarkPurchase(ns: NS, event: string, fields: Record<string, unknown>): void {
    try {
        writeBenchmark(ns, {
            schema: 1, event, ts: Date.now(),
            node: currentResetInfo?.currentNode ?? bitNode,
            nodeStart: currentResetInfo?.lastNodeReset ?? null,
            augStart: currentResetInfo?.lastAugReset ?? null,
            pid: ns.pid, ...fields
        }, "faction-manager");
    } catch {}
}

function getReservedCash() {
    return bitNode == 8 ? 0 : Number(_ns?.read("reserve.txt") || 0);
}

function getFavorToDonate() {
    return getFactionDonationFavorThreshold(bitNodeMults?.FavorToDonateToFaction ?? 1);
}

function addInstallBatchTopUpStatus(status: string | null | undefined): void {
    if (status) installBatchTopUpStatus.push(status);
}

function canDonateToFaction(faction: FactionData | undefined): boolean {
    return faction !== undefined && Boolean(canDonateToFactionPolicy(faction, getFavorToDonate(), [gangFaction ?? "", ...factionsWithoutDonation]));
}

function getCostOfReputation(rep: number): number {
    return getReputationDonationCost(rep, getPlayerData().mults.faction_rep, getCurrentBitNodeMultipliers().FactionWorkRepGain);
}

function getReqDonationForRep(repNeeded: number, factionOrFactionName: FactionData | string | undefined): number {
    const faction = typeof factionOrFactionName === 'string' ? factionData[factionOrFactionName] : factionOrFactionName;
    return getRequiredReputationDonation(repNeeded, faction?.reputation || 0,
        getPlayerData().mults.faction_rep, getCurrentBitNodeMultipliers().FactionWorkRepGain);
}

function shouldAllowDonationForAug(aug: AugmentationData): boolean {
    return shouldAllowAugmentationDonation({
        bitNode,
        augmentation: aug,
        neuroFluxName: strNF,
        redPillName: augTRP,
        ownedAugmentations,
    });
}

function getAugName(augOrName: string | AugmentationData): string | undefined {
    return typeof augOrName == "string" ? augOrName : augOrName?.name;
}

function formatAugList(augs: Array<string | AugmentationData>, limit = 4): string {
    const names = augs.map(getAugName).filter((name): name is string => typeof name === 'string');
    return names.slice(0, limit).map(name => `"${name}"`).join(", ") +
        (names.length > limit ? `, ...` : "");
}

function getBn3DaedalusBatchBlockers(plannedAugs: AugmentationData[] = []): AugmentationData[] {
    if (usesRedPillPriority(bitNode) || bitNode != 3 || options?.['purchase-mode'] == "soa-only" || installedAugmentations.includes(augTRP)) return [];
    const daedalus = factionData["Daedalus"];
    const trp = augmentationData[augTRP];
    if (!daedalus?.joined || !trp) return [];
    const plannedNames = new Set(plannedAugs.map(getAugName).filter(Boolean));
    return daedalus.augmentations.map(name => augmentationData[name]).filter((aug): aug is AugmentationData => aug !== undefined)
        .filter(aug => isBn3DaedalusBatchTarget(aug) && aug.name != augTRP)
        .filter(aug => aug.reputation > trp.reputation || aug.price > trp.price)
        .filter(aug => !plannedNames.has(aug.name))
        .sort((a, b) => (b.reputation - a.reputation) || (b.price - a.price) || a.name.localeCompare(b.name));
}

function hasUnclaimedDaedalusAugs(pending: ReadonlySet<string>): boolean {
    const daedalus = factionData["Daedalus"];
    if (!daedalus?.joined) return false;
    return daedalus.augmentations.some(name => name !== strNF && !pending.has(name) &&
        augmentationData[name] !== undefined && !augmentationData[name].owned);
}

function shouldDeferBn3TrpForDaedalusBatch(plannedAugs: AugmentationData[] = []): boolean {
    return getBn3DaedalusBatchBlockers(plannedAugs).length > 0;
}

function isBn3DaedalusBatchTarget(aug: AugmentationData): boolean {
    if (!aug || usesRedPillPriority(bitNode) || bitNode != 3 || options?.['purchase-mode'] == "soa-only" || installedAugmentations.includes(augTRP))
        return false;
    const daedalus = factionData["Daedalus"];
    return Boolean(daedalus?.joined && aug.name != strNF && !aug.owned && daedalus.augmentations.includes(aug.name));
}

function isPurchaseTargetAug(aug: AugmentationData): boolean {
    if(options?.['manage-installs']&&usesDaedalusVictoryPriority(bitNode)&&installedAugmentations.includes(augTRP)&&
        !['cashroot-only','soa-only','any'].includes(getOptions()['purchase-mode'] ?? ''))
        return !!aug&&(aug.name===strNF||Number(aug.stats?.['hacking']??1)>1||Number(aug.stats?.['hacking_exp']??1)>1);
    return aug.desired || isBn3DaedalusBatchTarget(aug);
}

function getReqDonationForAug(aug: AugmentationData, factionOrFactionName: FactionData | string | null = null): number {
    if (!shouldAllowDonationForAug(aug)) return 0;
    // Resolve the supplier lazily, as the original JS did: getFromJoined() sorts donation candidates by calling this
    // function with an explicit faction, so an eager call recursed until "Maximum call stack size exceeded" once a
    // joined faction allowed donations (faction-manager crash loop from 2026-12-05 15:32Z).
    const faction = typeof factionOrFactionName === 'string' ? factionData[factionOrFactionName] :
        factionOrFactionName ?? factionData[aug.getFromJoined() ?? ""];
    if (!canDonateToFaction(faction)) return 0;
    return getReqDonationForRep(aug.reputation, faction);
}

function shouldOnlyBuyTrpInBn8() {
    if (bitNode != 8 || ownedAugmentations.includes(augTRP)) return false;
    return getPlayerData().factions.includes("Daedalus") ||
        (installedAugmentations.filter(aug => aug != strNF).length >= getCurrentBitNodeMultipliers().DaedalusAugsRequirement &&
            getPlayerData().skills.hacking >= (2500 * 0.9));
}

const argsSchema = [ // The set of all command line arguments
    ['all', false], // Display all factions (spoilers), not just accessible factions
    ['hide-locked-factions', false], // Don't show factions that we don't currently have access to
    ['verbose', null], // Print the terminal as well as the script logs. If left null, this defaults to true in code now, but can be disabled with an explicit `--verbose false`
    ['ignore-player-data', false], // Display stats for all factions and augs, despite what we already have (kind of a "mock" mode)
    ['ignore-faction', []], // Factions to omit from all data, stats, and calcs, (e.g.) if you do not want to purchase augs from them, or do not want to see them because they are impractical to join at this time
    ['after-faction', []], // Pretend we were to buy all augs offered by these factions. Show us only what remains.
    ['force-join', null], // Always join these factions if we have an invite (useful to force join a gang faction)
    // Augmentation purchasing-related options control what augmentations are included in cost calculations and optionally purchased.
    ['priority-aug', []], // If accessible, every effort is made not to drop these from the sort purchase order.
    ['omit-aug', []], // Augmentations to exclude from the augmentation list (e.g. because we do not wish to purchase it yet)
    ['aug-desired', []], // These augs will be marked as "desired" whether or not they match desired-stats
    ['stat-desired', []], // Augs that give these will be starred (marked as desired and staged for purchase). If empty, defaults are picked based on your situation.
    ['neuroflux-disabled', false], // Set to true to skip including as many neuroflux upgrades as we can afford
    ['reset-batch', false], // Ascend has independently chosen to reset; buy unique augs before leftover NF.
    ['defer-reset-topups', false], // Managed ascend will perform its own live-price sweep.
    ['purchase-mode', null], // Centralized purchase profile: cashroot-only, soa-only, no-neuroflux, any.
    ['purchase', false], // Set to true to pull the trigger on purchasing all desired augs in the order specified
    ['manage-installs', false], // Centralized autopilot purchase/install policy owner.
    ['disable-early-cycle-policy', false],
    ['disable-intelligence-harvest', false],
    ['disable-opportunistic-soa', false],
    ['install-at-aug-count', 6],
    ['install-at-aug-plus-nf-count', 10],
    ['install-for-augs', ["The Red Pill"]],
    ['install-countdown', 5 * 60 * 1000],
    ['reduced-aug-requirement-per-hour', 0.5],
    ['wait-for-4s-threshold', 0.9],
    ['disable-wait-for-4s', false],
    ['money-focus-active', false],
    ['bn10-sleeves-incomplete', false],
    ['bn10-sleeve-reserve', 0],
    ['reserving-money-for-daedalus', false],
    ['player-in-gang', false],
    ['on-reset-script', "autopilot.js"],
    ['ignore-stocks', false], // Set to true to ignore the liquidation value of stocks currently held when running
    ['ignore-stanek', false], // Set to true to ignore the fact that stanek is not yet taken before purchasing your first augs
    ['show-unavailable-aug-purchase-order', false], // Set to true to print the list of unavailable augmentations in optimal purchase order. (Note: Always displayed when no augs are available)
    ['show-all-purchase-lists', false], // Set to true to re-print the list of augmentations each time it changes
    // Display-related options - controls what information is displayed in the final "cumulative stats by faction" table
    ['sort', null], // What stat is the table of total faction stats sorted by. Defaults to your first --stat-desired
    ['hide-stat', []], // Stats to exclude from the final table (partial matching works)
    ['unique', false], // When displaying cumulative stats by faction, only include augs not given by a faction further up the list
] as const;
function getFactionOptions(ns: NS) {
    return normalizeFactionOptions(getConfiguration(ns, argsSchema));
}
/** ns.flags returns a string for null-default options, so autopilot/daemon's `--verbose false` arrives as "false".
 * Coerce it to a boolean; otherwise isFactionOptions rejects the options and main() exits without doing anything. */
export function normalizeFactionOptions(value: unknown): unknown {
    if (!isRecord(value)) return value;
    const record: Record<string, unknown> = value;
    const verbose = record['verbose'];
    if (typeof verbose === 'string') {
        const text = verbose.trim().toLowerCase();
        record['verbose'] = text === '' ? null : !(text === 'false' || text === '0' || text === 'no');
    }
    return record;
}
type FactionOptions = {
    'all': boolean; 'hide-locked-factions': boolean; 'verbose': boolean | null; 'ignore-player-data': boolean;
    'ignore-faction': string[]; 'after-faction': string[]; 'force-join': string[] | string | null;
    'priority-aug': string[]; 'omit-aug': string[]; 'aug-desired': string[]; 'stat-desired': string[];
    'neuroflux-disabled': boolean; 'reset-batch': boolean; 'defer-reset-topups': boolean; 'purchase-mode': string | null;
    'purchase': boolean; 'manage-installs': boolean; 'disable-early-cycle-policy': boolean; 'disable-intelligence-harvest': boolean;
    'disable-opportunistic-soa': boolean; 'install-at-aug-count': number; 'install-at-aug-plus-nf-count': number;
    'install-for-augs': string[]; 'install-countdown': number; 'reduced-aug-requirement-per-hour': number;
    'wait-for-4s-threshold': number; 'disable-wait-for-4s': boolean; 'money-focus-active': boolean;
    'bn10-sleeves-incomplete': boolean; 'bn10-sleeve-reserve': number; 'reserving-money-for-daedalus': boolean;
    'player-in-gang': boolean; 'on-reset-script': string; 'ignore-stocks': boolean; 'ignore-stanek': boolean;
    'show-unavailable-aug-purchase-order': boolean; 'show-all-purchase-lists': boolean; 'sort': string | null;
    'hide-stat': string[]; 'unique': boolean; 'join-only'?: boolean;
};

function isFactionOptions(value: unknown): value is FactionOptions {
    if (!isRecord(value)) return false;
    const booleanKeys = ['all', 'hide-locked-factions', 'ignore-player-data', 'neuroflux-disabled', 'reset-batch',
        'defer-reset-topups', 'purchase', 'manage-installs', 'disable-early-cycle-policy', 'disable-intelligence-harvest',
        'disable-opportunistic-soa', 'disable-wait-for-4s', 'money-focus-active', 'bn10-sleeves-incomplete',
        'reserving-money-for-daedalus', 'player-in-gang', 'ignore-stocks', 'ignore-stanek',
        'show-unavailable-aug-purchase-order', 'show-all-purchase-lists', 'unique'];
    const arrayKeys = ['ignore-faction', 'after-faction', 'priority-aug', 'omit-aug', 'aug-desired', 'stat-desired', 'install-for-augs', 'hide-stat'];
    const numberKeys = ['install-at-aug-count', 'install-at-aug-plus-nf-count', 'install-countdown',
        'reduced-aug-requirement-per-hour', 'wait-for-4s-threshold', 'bn10-sleeve-reserve'];
    return booleanKeys.every(key => typeof value[key] === 'boolean') &&
        arrayKeys.every(key => Array.isArray(value[key]) && value[key].every((entry: unknown) => typeof entry === 'string')) &&
        numberKeys.every(key => typeof value[key] === 'number') &&
        (value['verbose'] === null || typeof value['verbose'] === 'boolean') &&
        (value['force-join'] === null || typeof value['force-join'] === 'string' ||
            (Array.isArray(value['force-join']) && value['force-join'].every((entry: unknown) => typeof entry === 'string'))) &&
        (value['purchase-mode'] === null || typeof value['purchase-mode'] === 'string') &&
        (value['sort'] === null || typeof value['sort'] === 'string') && typeof value['on-reset-script'] === 'string' &&
        (value['join-only'] === undefined || typeof value['join-only'] === 'boolean');
}
let options: FactionOptions | null = null; // A copy of the options used at construction time

// For convenience, these lists provide command-line <tab> auto-complete values
const stat_multis = ["agility_exp", "agility", "charisma_exp", "charisma", "company_rep", "crime_money", "crime_success", "defense_exp", "defense", "dexterity_exp", "dexterity",
    "faction_rep", "hacking_chance", "hacking_exp", "hacking_grow", "hacking_money", "hacking", "hacking_speed", "strength_exp", "strength", "work_money",
    "bladeburner_analysis", "bladeburner_max_stamina", "bladeburner_stamina_gain", "bladeburner_success_chance",
    "hacknet_node_core_cost", "hacknet_node_level_cost", "hacknet_node_money", "hacknet_node_purchase_cost", "hacknet_node_ram_cost"];
const statShortcuts = ["agi_exp", "agi", "cha_exp", "cha", "cmp_rep", "crm_$", "crm_prob", "def_exp", "def", "dex_exp", "dex", "fac_rep", "hack_prob", "hack_exp", "hack_grow", "hack_$", "hack", "hack_speed", "str_exp", "str", "work_$", 'bladeburner', 'hacknet'];
const statPlayer = ["hacking", "strength", "defense", "dexterity", "agility", "charisma"]; // Since these are substrings of other stats, we can specifically request this stat with e.g. "hacking_level"
const allFactions = ["Illuminati", "Daedalus", "The Covenant", "ECorp", "MegaCorp", "Bachman & Associates", "Blade Industries", "NWO", "Clarke Incorporated", "OmniTek Incorporated",
    "Four Sigma", "KuaiGong International", "Fulcrum Secret Technologies", "BitRunners", "The Black Hand", "NiteSec", "Aevum", "Chongqing", "Ishima", "New Tokyo", "Sector-12",
    "Volhaven", "Speakers for the Dead", "The Dark Army", "The Syndicate", "Silhouette", "Tetrads", "Slum Snakes", "Netburners", "Tian Di Hui", "CyberSec", "Bladeburners", "Church of the Machine God", "Shadows of Anarchy"];
// TODO: This list is missing augmentations. Regenerate.
const augmentations = ["ADR-V1 Pheromone Gene", "ADR-V2 Pheromone Gene", "Artificial Bio-neural Network Implant", "Artificial Synaptic Potentiation", "Augmented Targeting I", "Augmented Targeting II", "Augmented Targeting III", "BLADE-51b Tesla Armor", "BLADE-51b Tesla Armor: Energy Shielding Upgrade", "BLADE-51b Tesla Armor: IPU Upgrade", "BLADE-51b Tesla Armor: Omnibeam Upgrade", "BLADE-51b Tesla Armor: Power Cells Upgrade", "BLADE-51b Tesla Armor: Unibeam Upgrade", "Bionic Arms", "Bionic Legs", "Bionic Spine", "BitRunners Neurolink", "BitWire", "Blade's Runners", "BrachiBlades", "CRTX42-AA Gene Modification", "CashRoot Starter Kit", "Combat Rib I", "Combat Rib II", "Combat Rib III", "CordiARC Fusion Reactor", "Cranial Signal Processors - Gen I", "Cranial Signal Processors - Gen II", "Cranial Signal Processors - Gen III", "Cranial Signal Processors - Gen IV", "Cranial Signal Processors - Gen V", "DataJack", "DermaForce Particle Barrier", "ECorp HVMind Implant", "EMS-4 Recombination", "Embedded Netburner Module", "Embedded Netburner Module Analyze Engine", "Embedded Netburner Module Core Implant", "Embedded Netburner Module Core V2 Upgrade", "Embedded Netburner Module Core V3 Upgrade", "Embedded Netburner Module Direct Memory Access Upgrade", "Enhanced Myelin Sheathing", "Enhanced Social Interaction Implant", "EsperTech Bladeburner Eyewear", "FocusWire", "GOLEM Serum", "Graphene Bionic Arms Upgrade", "Graphene Bionic Legs Upgrade", "Graphene Bionic Spine Upgrade", "Graphene Bone Lacings", "Graphene BrachiBlades Upgrade", "Hacknet Node CPU Architecture Neural-Upload", "Hacknet Node Cache Architecture Neural-Upload", "Hacknet Node Core Direct-Neural Interface", "Hacknet Node Kernel Direct-Neural Interface", "Hacknet Node NIC Architecture Neural-Upload", "HemoRecirculator", "Hydroflame Left Arm", "HyperSight Corneal Implant", "Hyperion Plasma Cannon V1", "Hyperion Plasma Cannon V2", "I.N.T.E.R.L.I.N.K.E.D", "INFRARET Enhancement", "LuminCloaking-V1 Skin Implant", "LuminCloaking-V2 Skin Implant", "NEMEAN Subdermal Weave", "Nanofiber Weave", "Neotra", "Neural Accelerator", "Neural-Retention Enhancement", "Neuralstimulator", "Neuregen Gene Modification", "NeuroFlux Governor", "Neuronal Densification", "Neuroreceptor Management Implant", "Neurotrainer I", "Neurotrainer II", "Neurotrainer III", "Nuoptimal Nootropic Injector Implant", "NutriGen Implant", "ORION-MKIV Shoulder", "OmniTek InfoLoad", "PC Direct-Neural Interface", "PC Direct-Neural Interface NeuroNet Injector", "PC Direct-Neural Interface Optimization Submodule", "PCMatrix", "Photosynthetic Cells", "Power Recirculation Core", "SPTN-97 Gene Modification", "SmartJaw", "SmartSonar Implant", "Social Negotiation Assistant (S.N.A)", "Speech Enhancement", "Speech Processor Implant", "Synaptic Enhancement Implant", "Synfibril Muscle", "Synthetic Heart", "TITN-41 Gene-Modification Injection", "The Black Hand", "The Blade's Simulacrum", "The Red Pill", "The Shadow's Simulacrum", "Unstable Circadian Modulator", "Vangelis Virus", "Vangelis Virus 3.0", "Wired Reflexes", "Xanipher", "nextSENS Gene Modification"]
const strNF = "NeuroFlux Governor"

export function autocomplete(data: AutocompleteData, args: string[]): string[] {
    data.flags(argsSchema);
    const lastFlag = args.length > 1 ? args[args.length - 2] : null;
    if (lastFlag == "--sort" || lastFlag == "--stat-desired" || lastFlag == "--hide-stat")
        return statShortcuts.concat(stat_multis).concat(statPlayer.map(s => `${s}_level`));
    if (lastFlag == "--purchase-mode")
        return ["cashroot-only", "soa-only", "no-neuroflux", "any"];
    if (lastFlag == "--ignore-faction" || lastFlag == "--after-faction")
        return allFactions.map(f => f.replaceAll(" ", "_")).sort(); // Command line doesn't like spaces
    if (lastFlag == "--omit-aug" || lastFlag == "--aug-desired" || lastFlag == "--priority-aug")
        return augmentations.map(f => f.replaceAll(" ", "_"));
    return [];
}

function pushUnique(array: string[], value: string): void {
    if (!array.includes(value)) array.push(value);
}

function applyPurchaseMode(ns: NS, runOptions: FactionOptions) {
    const mode = runOptions['purchase-mode'];
    if (!mode) return true;
    if (mode == "cashroot-only") {
        pushUnique(runOptions['priority-aug'], augCashRoot);
        pushUnique(runOptions['aug-desired'], augCashRoot);
        runOptions['neuroflux-disabled'] = true;
        return true;
    }
    if (mode == "soa-only") {
        pushUnique(runOptions['priority-aug'], soaWksHarmonizer);
        pushUnique(runOptions['aug-desired'], soaWksHarmonizer);
        runOptions['neuroflux-disabled'] = true;
        return true;
    }
    if (mode == "no-neuroflux") {
        runOptions['neuroflux-disabled'] = true;
        return true;
    }
    if (mode == "any") {
        pushUnique(runOptions['stat-desired'], "*");
        return true;
    }
    log(ns, `ERROR: Unknown --purchase-mode "${mode}". Valid values: cashroot-only, soa-only, no-neuroflux, any.`, true, 'error');
    return false;
}

// Use --all to include all factions and --verbose false to suppress terminal output.
/** @param {NS} ns **/
export async function main(ns: NS): Promise<void | string> {
    ns.disableLog('disableLog');
    const configuredOptions = getFactionOptions(ns);
    if (!isFactionOptions(configuredOptions)) {
        log(ns, `ERROR: faction-manager.js received invalid options: ${JSON.stringify(configuredOptions)}`, true, 'error');
        return;
    }
    if (await instanceCount(ns) > 1) return; // Prevent multiple instances of this script from being started, even with different args.
    const runOptions = configuredOptions;
    explicitNoNeuroFlux=runOptions['neuroflux-disabled']||runOptions['purchase-mode']==="no-neuroflux";
    if (!applyPurchaseMode(ns, runOptions)) return;
    options = runOptions; // We don't set the global "options" until we're sure this is the only running instance
    _ns = ns;

    // Ensure all globals are reset before we proceed with the script, in case we've done things out of order
    augCountMult = null;
    playerData = null;
    gangFaction = null;
    nfLevelPurchased = null;
    startingPlayerMoney = 0;
    stockValue = 0;
    bladeburnerRank = null;
    factionNames = [], joinedFactions = [], desiredAugs = [], desiredStatsFilters = [], purchaseFactionRepCosts = [];
    ownedAugmentations = [], installedAugmentations = [], simulatedOwnedAugmentations = [], effectiveSourceFiles = {}, allAugStats = [], priorityAugs = [], purchaseableAugs = [];
    factionData = {}, augmentationData = {}, bitNodeMults = null, currentResetInfo = null, installBatchTopUpStatus = [];

    printToTerminal = (getOptions().verbose === true || getOptions().verbose === null) && !getOptions()['join-only'];
    ignorePlayerData = getOptions()['ignore-player-data'];
    const afterFactions = getOptions()['after-faction'].map(f => f.replaceAll("_", " "));
    const omitAugs = getOptions()['omit-aug'].map(f => f.replaceAll("_", " "));
    // Set up augs which should take priority (in our purchase budget) over all others
    priorityAugs = getOptions()['priority-aug']?.map(f => f.replaceAll("_", " "));
    if (priorityAugs.length == 0) priorityAugs = default_priority_augs;
    // Set up "desired augs" to always include in our purhase order (but with standard priority). Should include priority-augs as well
    desiredAugs = getOptions()['aug-desired'].map(f => f.replaceAll("_", " "));
    if (desiredAugs.length == 0) desiredAugs = default_desired_augs;
    desiredAugs = priorityAugs.concat(desiredAugs);

    // Determine which source files are active, which, for one, lets us determine how the cost of augmentations will scale
    playerData = await getPlayerInfo(ns);
    // Keep a dedicated result path; helpers.js already preserves Maps across JSON serialization.
    const resetInfo: ResetSnapshot = await getNsDataValidated(ns, `ns.getResetInfo()`, "/Temp/faction-manager-reset-info.txt", parseResetSnapshot);
    resetInfo.installedNeuroFlux = resetInfo.ownedAugs.get("NeuroFlux Governor") ?? 0;
    currentResetInfo = resetInfo;
    bitNode = resetInfo.currentNode;
    const ownedSourceFiles = await getActiveSourceFiles(ns, false);
    effectiveSourceFiles = await getActiveSourceFiles(ns, true);
    const sf4Level = bitNode == 4 ? 3 : ownedSourceFiles[4] || 0; // If in BN4, singularity costs are as though you had SF4.3
    if (!(bitNode == 4 || 4 in ownedSourceFiles))
        return log(ns, `ERROR: This script requires Singularity functions to work.`, true, 'error');
    else if (sf4Level < 3)
        log(ns, `WARNING: This script makes heavy use of singularity functions, which are quite expensive before you have SF4.3. ` +
            `Unless you have a lot of free RAM for temporary scripts, you may get runtime errors.`);
    const sf11Level = ownedSourceFiles[11] || 0;
    augCountMult = queuedAugmentationPriceMultiplier(sf11Level);

    log(ns, `Player has sf11Level ${sf11Level}, so the multiplier after each aug purchased is ${augCountMult}.`);

    // Collect information about the player
    const gangInfo = await getGangInfo(ns);
    gangFaction = gangInfo ? gangInfo.faction : null;
    startingPlayerMoney = getPlayerData().money;
    stockValue = getOptions()['ignore-stocks'] ? 0 : await getStocksValue(ns);
    joinedFactions = ignorePlayerData ? [] : getPlayerData().factions;
    log(ns, 'In factions: ' + joinedFactions);
    // Get owned augmentations (whether they've been installed or not). Ignore strNF because you can always buy more.
    ownedAugmentations = await getNsDataValidated(ns, 'ns.singularity.getOwnedAugmentations(true)', '/Temp/player-augs-purchased.txt', parseStringArray);
    installedAugmentations = await getNsDataValidated(ns, 'ns.singularity.getOwnedAugmentations()', '/Temp/player-augs-installed.txt', parseStringArray);
    numAugsAwaitingInstall = ownedAugmentations.length - installedAugmentations.length;
    if (bitNode == 8) {
        getOptions()['neuroflux-disabled'] = true;
        if (!omitAugs.includes(strNF)) omitAugs.push(strNF);
        log(ns, `INFO: Disabling ${strNF} purchases in BN8.`, printToTerminal);
    } else if (getOptions()['neuroflux-disabled']) {
        if (!omitAugs.includes(strNF)) omitAugs.push(strNF);
    } else if (bitNode == 10 && getOptions()['bn10-sleeves-incomplete']) {
        getOptions()['neuroflux-disabled'] = true;
        if (!omitAugs.includes(strNF)) omitAugs.push(strNF);
        log(ns, `INFO: Disabling ${strNF} purchases because BN10 victory is complete and Covenant sleeves/memory are not complete yet.`, printToTerminal);
    }
    simulatedOwnedAugmentations = ignorePlayerData ? [] : ownedAugmentations.filter(a => a != strNF);
    // Clear "priority" / "desired" lists of any augs we already own
    priorityAugs = priorityAugs.filter(name => !simulatedOwnedAugmentations.includes(name));
    desiredAugs = desiredAugs.filter(name => !simulatedOwnedAugmentations.includes(name));
    bitNodeMults = await tryGetBitNodeMultipliers(ns);
    // Determine the set of desired augmentation stats. If not specified by the user, it's based on our situation
    desiredStatsFilters = getOptions()['stat-desired'];
    if ((desiredStatsFilters?.length ?? 0) == 0) { // If the user does has not specified stats or augmentations to prioritize, use sane defaults
        // There are some situations where we will accept any augmentation whatsoever...
        const cashRootOwned = ownedAugmentations.includes(augCashRoot);
        const cashRootPriorityEligible = bitNode == 3 && installedAugmentations.filter(a => a != strNF).length > 0;
        const cashRootOnlyMode = getOptions()['purchase-mode'] == "cashroot-only";
        const forceOnlyCashRoot = cashRootOnlyMode;
        const lateBn3=bn3VictoryPreparation(bitNode,new Set(installedAugmentations).size,bitNodeMults.DaedalusAugsRequirement);
        const willTakeAnyAug = !forceOnlyCashRoot && !lateBn3 && (
            (cashRootOwned && ownedAugmentations.length > 40) || // Once we have more than N augs, switch to buying up anything and everything
            (bitNode == 6 || bitNode == 7 || getPlayerData().factions.includes("Bladeburners")) || // If doing bladeburners, combat augs matter too, so just get everything
            (cashRootOwned && (Date.now() - resetInfo.lastAugReset) < 20 * 60 * 1000)); // Early quick-install mode is only for the post-CashRoot path
        desiredStatsFilters = forceOnlyCashRoot ? [] :
            lateBn3 ? ['hacking','faction_rep'] :
            willTakeAnyAug ? ['*'] : // Take any aug if one of the above criteria is met
            bitNode == 8 ? ['hacking_level', 'hacking_speed', 'hacking_grow', 'hacking_chance'] : // In BN8, money comes from stocks, so favor stats that improve stock manipulation throughput and target access.
                ['hacking', 'faction_rep', 'company_rep', 'charisma', 'hacknet', 'crime_money']; // Otherwise get hacking + rep boosting, etc. for unlocking augs more quickly
    }
    log(ns, 'Desired stats filter: ' + JSON.stringify(desiredStatsFilters));

    // Prepare global data sets of faction and augmentation information
    log(ns, 'Getting all faction data...');
    await updateFactionData(ns, getOptions()['ignore-faction'].map(f => f.replaceAll("_", " ")));
    log(ns, 'Getting all augmentation data...');
    await updateAugmentationData(ns);

    // Join available factions that would give access to additional desired augmentations
    if (ignorePlayerData)
        log(ns, 'INFO: Skipping joining available factions due to the --ignore-player-data flag set.');
    else {
        log(ns, 'Joining available factions...');
        const forceJoinOption = getOptions()['force-join'];
        let forceJoinFactions = forceJoinOption ? [...forceJoinOption] : [];
        // If the user didn't set the 'force-join' option, there are some defaults we should apply
        if (getOptions()['force-join'] == null) {
            forceJoinFactions.push("Shadows of Anarchy");
            // If we're in BN 10, we can purchase special Sleeve-related things from the Covenant, so we should always join it
            if (bitNode == 10)
                forceJoinFactions.push("The Covenant");
            // If gangs are an available feature, we should by default want to join any available gang factions
            if (!gangFaction && 2 in ownedSourceFiles && ns.heart.break() <= -53000) {
                forceJoinFactions.push(...potentialGangFactions); // Try to join all gang factions as we near unlocking gangs, regardless of their augmentations
                log(ns, `INFO: Will join any gang faction because Karma is at ${formatNumberShort(ns.heart.break())}`, printToTerminal, printToTerminal ? 'info' : undefined);
            }
        }
        let joined = await joinFactions(ns, forceJoinFactions);
        if (joined) log(ns, `SUCCESS: Joined ${joined} factions.`);
        displayJoinedFactionSummary(ns);
    }

    // Display the summary of all factions and total aug stats available from each
    let hideSummaryStats = getOptions()['hide-stat'];
    if (hideSummaryStats.length == 0) hideSummaryStats = default_hidden_stats;
    const sort = unshorten(getOptions().sort || desiredStatsFilters[0] || '');
    displayFactionSummary(ns, sort, getOptions().unique, afterFactions, hideSummaryStats);

    // Current BitNode multipliers were collected before selecting desired stats.
    const nfLevels = inferNeuroFluxLevels(augmentationData[strNF]?.reputation ?? Number.NaN,
        bitNodeMults?.AugmentationRepCost ?? Number.NaN, installedAugmentations, ownedAugmentations);
    nfInstalledLevel = Number.isInteger(resetInfo.installedNeuroFlux) && resetInfo.installedNeuroFlux >= 0 ? resetInfo.installedNeuroFlux : nfLevels.installed;
    nfLevelPurchased = nfInstalledLevel === null ? null : nfInstalledLevel + nfLevels.queued;

    // Create the table of all augmentations, and the breakdown of what we can afford
    await manageUnownedAugmentations(ns, omitAugs);

    if (getOptions().purchase && ownedAugmentations.length <= 1 && 13 in ownedSourceFiles && !ownedAugmentations.includes(staneksGift) && !getOptions()['ignore-stanek'])
        log(ns, `WARNING: You have not yet accepted Stanek's Gift from the church in Chongqing. Purchasing augs will ` +
            `prevent you from doing so for the rest of this BN. (Run with '--ignore-stanek' to bypass this warning.)`, true);
    else if (getOptions().purchase && purchaseableAugs) {
        await purchaseDesiredAugs(ns);
        // Refresh owned/pending state after purchases so the output file reflects the actual post-purchase situation.
        ownedAugmentations = await getNsDataValidated(ns, 'ns.singularity.getOwnedAugmentations(true)', '/Temp/player-augs-purchased.txt', parseStringArray);
        numAugsAwaitingInstall = ownedAugmentations.length - installedAugmentations.length;
        purchaseableAugs = [];
        purchaseFactionRepCosts = [];
    }
    let installStatus = null;
    // BENCHMARK-V2: capture the same inputs the manager already queried; no extra game API calls.
    // The manager is relaunched periodically, so throttle through a temporary timestamp.
    if (getOptions()['manage-installs'] && !ignorePlayerData) {
        try {
            const now = Date.now();
            const file = "/Temp/benchmark-faction-snapshot.txt";
            let prior: Record<string, unknown> = {};
            try { prior = readJsonRecord(ns.read(file) || "{}"); } catch {}
            const first = prior['augStart'] !== resetInfo.lastAugReset;
            if (first || now - Number(prior['ts'] || 0) >= 600000) {
                const all = Object.values(augmentationData);
                const status = buildAugmentationStatus();
                const header = { schema: 1, ts: now, node: resetInfo.currentNode,
                    nodeStart: resetInfo.lastNodeReset, augStart: resetInfo.lastAugReset };
                if (first) {
                    writeBenchmark(ns, { ...header, event: "augmentation_catalog",
                        bitNodeMults, favorToDonate: getFavorToDonate(),
                        augmentations: all.map(a => ({ name: a.name, stats: a.stats, prereqs: a.prereqs,
                            desired: a.desired })),
                        providers: Object.values(factionData).map(f => ({ name: f.name, augmentations: f.augmentations }))
                    }, "faction-manager");
                }
                writeBenchmark(ns, { ...header, event: "faction_snapshot",
                    cash: getPlayerData().money, stocks: stockValue, reserve: getReservedCash(),
                    installed: installedAugmentations, owned: ownedAugmentations,
                    factions: Object.values(factionData).map(f => ({
                        name: f.name, joined: f.joined, invited: f.invited, rep: f.reputation, favor: f.favor,
                        canDonate: !!canDonateToFaction(f)
                    })),
                    candidates: all.filter(a => !a.owned && (a.desired || a.name === strNF))
                        .map(a => ({ name: a.name, price: a.price, rep: a.reputation,
                            donationAllowed: !!shouldAllowDonationForAug(a) })),
                    affordable: status.affordable_augs, augCost: status.total_aug_cost,
                    donationCost: status.total_rep_cost, plannedDonations: purchaseFactionRepCosts
                }, "faction-manager");
                ns.write(file, JSON.stringify({ ts: now, augStart: resetInfo.lastAugReset }), "w");
            }
        } catch { /* Do not interfere with purchases. */ }
    }
    if (getOptions()['manage-installs'] && !ignorePlayerData)
        installStatus = await manageAutomatedAugmentations(ns, resetInfo, ownedSourceFiles, sf11Level);
    if (!ignorePlayerData) { // Don't do this next part if we were "mocking" the player for this run
        // Write a file that summarizes what augs we could afford if we could ascend right now. (used by autopilot.js)
        const output = buildAugmentationStatus();
        if (installStatus) output.install_status = installStatus;
        ns.write(output_file, JSON.stringify(output, undefined, 2), "w");
        if(getOptions()['manage-installs']){
            try {
                const status = String(installStatus?.status || "");
                const blocker = status.split("\n").map(line=>line.trim()).find(line=>/^(?:Next concrete desired aug|Bladeburner augmentation blocker|No remaining concrete desired augmentation)/i.test(line));
                const install = readInstallState(ns, resetInfo);
                ns.write("/Temp/faction-task-plan.txt", JSON.stringify({
                    nodeStart: resetInfo.lastNodeReset, augStart: resetInfo.lastAugReset, updated: Date.now(),
                    status, blocker: blocker || null, installing: !!installStatus?.installing,
                    countdown: install.installCountdown || 0,
                    affordable: output.affordable_augs, awaiting: output.awaiting_install_augs,
                    cost: output.total_aug_cost + output.total_rep_cost
                }), "w");
            } catch { /* Optional UI telemetry. */ }
        }
        if(getOptions()['manage-installs']){
            try{
                const planned=new Set(purchaseableAugs.map(a=>a.name));
                const available=new Set([...ownedAugmentations,...planned]);
                const candidates=Object.values(augmentationData).filter(a=>a.name!==strNF&&!a.owned&&
                    !planned.has(a.name)&&isPurchaseTargetAug(a)&&a.prereqs.every(p=>available.has(p))&&
                    a.joinedFactionsWithAug().length>0);
                const ready=candidates.filter(a=>a.canAfford()||a.canAffordWithDonation());
                const next=(ready.length?ready:candidates).map(a=>a.price+(a.canAffordWithDonation()&&!a.canAfford()?getReqDonationForAug(a):0))
                    .filter(c=>Number.isFinite(c)&&c>0).sort((a,b)=>a-b)[0]??0;
                const batch=output.total_aug_cost+output.total_rep_cost;
                ns.write("/Temp/hybrid-cash-goal.txt",JSON.stringify({ts:Date.now(),nodeStart:resetInfo.lastNodeReset,
                    augStart:resetInfo.lastAugReset,stocks:Math.max(0,stockValue),cashRequired:Math.max(0,batch+next+getReservedCash()),
                    batch,next,reason:ready.length?"cash-ready-augmentation":candidates.length?"upcoming-augmentation":"current-batch"}),"w");
            }catch{}
        }
        if (getOptions()['manage-installs']) {
            try {
                const now = Date.now();
                const file = "/Temp/benchmark-company-snapshot.txt";
                let prior: Record<string, unknown> = {};
                try { prior = readJsonRecord(ns.read(file) || "{}"); } catch {}
                const decision = String(installStatus?.status || "").slice(0, 2000);
                // Log the manager's actual decision after the normal purchase policy has run.
                writeBenchmark(ns, {
                    schema: 1, event: "reset_evaluation", ts: now, node: resetInfo.currentNode,
                    nodeStart: resetInfo.lastNodeReset, augStart: resetInfo.lastAugReset,
                    decision, installCountdown: installStatus?.install_countdown ?? null,
                    affordableUnique: output.affordable_count_ex_nf, affordableNf: output.affordable_count_nf,
                    awaiting: output.awaiting_install_augs, cost: output.total_aug_cost,
                    installedUnique: output.installed_count_ex_nf, installedNeuroFlux: output.installed_count_nf,
                    awaitingUnique: output.awaiting_install_count_ex_nf, awaitingNeuroFlux: output.awaiting_install_count_nf,
                    installed: output.installed_augs, affordable: output.affordable_augs,
                    donationCost: output.total_rep_cost
                }, "faction-manager");
                if (prior['augStart'] !== resetInfo.lastAugReset || now - Number(prior['ts'] || 0) >= 600000) {
                    // Optional single batched RAM-dodged query, after all normal manager work.
                    ns.write(file, JSON.stringify({ ts: now, augStart: resetInfo.lastAugReset }), "w");
                    const companies = ["ECorp", "MegaCorp", "Bachman & Associates", "Blade Industries",
                        "NWO", "Clarke Incorporated", "OmniTek Incorporated", "Four Sigma",
                        "KuaiGong International", "Fulcrum Technologies"];
                    const data = await getNsDataThroughFile(ns, `({
                        companies: Object.fromEntries(ns.args.map(c => [c, {
                            rep: ns.singularity.getCompanyRep(c), favor: ns.singularity.getCompanyFavor(c)
                        }])),
                        currentWork: ns.singularity.getCurrentWork(),
                        homeCores: ns.getServer("home").cpuCores
                    })`, "/Temp/benchmark-company-data.txt", companies, false, 1, 50, true);
                    if (data) writeBenchmark(ns, {
                        schema: 1, event: "company_snapshot", ts: Date.now(),
                        node: resetInfo.currentNode, nodeStart: resetInfo.lastNodeReset,
                        augStart: resetInfo.lastAugReset, ...data
                    }, "faction-manager");
                }
            } catch { /* Optional measurements may be unavailable in low RAM. */ }
        }
    }
}

function buildAugmentationStatus(): {
    installed_augs: string[]; installed_count: number; installed_count_nf: number | null; installed_count_ex_nf: number;
    purchased_augs: string[]; purchased_count: number; purchased_count_nf: number | null; purchased_count_ex_nf: number;
    awaiting_install_augs: string[]; awaiting_install_count: number; awaiting_install_count_nf: number; awaiting_install_count_ex_nf: number;
    affordable_augs: string[]; affordable_count: number; affordable_count_nf: number; affordable_count_ex_nf: number;
    total_rep_cost: number; total_aug_cost: number; unpurchased_count: number; install_status?: InstallStatus;
} {
    const augsAwaitingInstall = ownedAugmentations.slice(installedAugmentations.length); // Assumes augs are returned in purchased order
    const queuedNf = augsAwaitingInstall.filter(a => a == strNF).length;
    const nfInstalled = nfInstalledLevel;
    return {
        installed_augs: installedAugmentations,
        installed_count: installedAugmentations.length,
        installed_count_nf: nfInstalled,
        installed_count_ex_nf: installedAugmentations.filter(a => a != strNF).length,
        purchased_augs: ownedAugmentations,
        purchased_count: ownedAugmentations.length,
        purchased_count_nf: nfInstalled === null ? null : nfInstalled + queuedNf,
        purchased_count_ex_nf: ownedAugmentations.filter(a => a != strNF).length,
        awaiting_install_augs: augsAwaitingInstall,
        awaiting_install_count: numAugsAwaitingInstall,
        awaiting_install_count_nf: augsAwaitingInstall.filter(a => a == strNF).length,
        awaiting_install_count_ex_nf: augsAwaitingInstall.filter(a => a != strNF).length,
        affordable_augs: purchaseableAugs.map(a => a.name),
        affordable_count: purchaseableAugs.length,
        affordable_count_nf: purchaseableAugs.filter(a => a.name == strNF).length,
        affordable_count_ex_nf: purchaseableAugs.filter(a => a.name != strNF).length,
        total_rep_cost: Object.values(purchaseFactionRepCosts).reduce((t, r) => t + r, 0),
        total_aug_cost: getTotalCost(purchaseableAugs),
        unpurchased_count: Object.values(augmentationData).filter(a => !a.owned).length,
    };
}

function readInstallState(ns: NS, resetInfo: ResetSnapshot): InstallState {
    let state: Record<string, unknown> = {};
    try { state = readJsonRecord(ns.read(installStateFile) || "{}"); }
    catch { state = {}; }
    if (state['lastAugReset'] != resetInfo.lastAugReset)
        state = {};
    const hold = state['companyResetHold'];
    const companyResetHold: CompanyResetHold | null = isRecord(hold) && typeof hold['company'] === 'string' &&
        typeof hold['faction'] === 'string' && Number.isFinite(hold['deadline']) && Number.isFinite(hold['startedAt']) &&
        typeof hold['closed'] === 'boolean'
        ? { company: hold['company'], faction: hold['faction'], deadline: Number(hold['deadline']),
            startedAt: Number(hold['startedAt']), closed: hold['closed'] }
        : null;
    return {
        lastAugReset: resetInfo.lastAugReset,
        installCountdown: Number(state['installCountdown']) || 0,
        installCountdownResets: Number(state['installCountdownResets']) || 0,
        reservedPurchase: Number(state['reservedPurchase']) || 0,
        lastBn8TrpPurchaseAttempt: Number(state['lastBn8TrpPurchaseAttempt']) || 0,
        daedalusXpHoldDeadline: Number(state['daedalusXpHoldDeadline']) || 0,
        prePillHarvestAttempted: state['prePillHarvestAttempted'] === true,
        companyResetHold,
    };
}

function writeInstallState(ns: NS, state: InstallState): void {
    ns.write(installStateFile, JSON.stringify(state), "w");
}

function hasRecentFactionWorkTimestamp(status: { updated?: unknown }, maxAgeMs: number): boolean {
    const ageMs = Date.now() - Number(status.updated);
    return ageMs >= 0 && ageMs <= maxAgeMs;
}

function getRecentFactionWorkIdleStatus(ns: NS, resetInfo: ResetSnapshot | null, maxAgeMs = 10 * 60 * 1000): FactionIdleStatus | null {
    if (!resetInfo) return null;
    let status: unknown = null;
    try { status = JSON.parse(ns.read(factionWorkIdleStatusFile) || "null"); }
    catch { return null; }
    if (inspectionPauseRemaining() > 0) return null;
    const noProgressReasons = new Set(["nothing-actionable"]);
    if (!isFactionIdleStatus(status) || !noProgressReasons.has(status.reason)) return null;
    if (status.lastAugReset != resetInfo.lastAugReset) return null;
    if (!hasRecentFactionWorkTimestamp(status, maxAgeMs)) return null;
    return status;
}

function getRecentFactionRepTarget(ns: NS, resetInfo: ResetSnapshot | null = currentResetInfo, maxAgeMs = activeFactionRepTargetMaxAge): FactionRepTarget | null {
    let target: unknown = null;
    try { target = JSON.parse(ns.read(factionRepTargetFile) || "null"); }
    catch { return null; }
    return isRecentFactionRepTarget(target, resetInfo, maxAgeMs) ? target : null;
}

function isRecentFactionRepTarget(target: unknown, resetInfo: ResetSnapshot | null = currentResetInfo, maxAgeMs = activeFactionRepTargetMaxAge): target is FactionRepTarget {
    if (!isFactionRepTargetShape(target)) return false;
    if (target.lastAugReset != resetInfo?.lastAugReset) return false;
    if (!Number.isFinite(Number(target.targetRep)) || Number(target.targetRep) <= 0) return false;
    if (!hasRecentFactionWorkTimestamp(target, maxAgeMs)) return false;
    return true;
}

function getRecentFactionRepTargets(ns: NS, resetInfo: ResetSnapshot | null = currentResetInfo, maxAgeMs = activeFactionRepTargetMaxAge): FactionRepTarget[] {
    const targets: FactionRepTarget[] = [];
    const latestTarget = getRecentFactionRepTarget(ns, resetInfo, maxAgeMs);
    if (latestTarget) targets.push(latestTarget);
    try {
        const history: unknown = JSON.parse(ns.read(factionRepTargetHistoryFile) || "[]");
        if (Array.isArray(history))
            targets.push(...history.filter((target: unknown): target is FactionRepTarget => isRecentFactionRepTarget(target, resetInfo, maxAgeMs)));
    } catch { /* Ignore malformed transient status. */ }

    const byKey = new Map<string, FactionRepTarget>();
    for (const target of targets) {
        const key = `${target.factionName}:${Number(target.targetRep)}`;
        const existing = byKey.get(key);
        if (!existing || Number(target.updated || 0) > Number(existing.updated || 0))
            byKey.set(key, target);
    }
    return [...byKey.values()].sort((a, b) => Number(b.updated || 0) - Number(a.updated || 0));
}

function getRecentActiveFactionRepTarget(ns: NS, resetInfo: ResetSnapshot | null = currentResetInfo, maxAgeMs = activeFactionRepTargetMaxAge): FactionRepTarget | null {
    const target = getRecentFactionRepTarget(ns, resetInfo, maxAgeMs);
    const idleStatus = getRecentFactionWorkIdleStatus(ns, resetInfo, maxAgeMs);
    return target?.status == "active" && !isFactionRepTargetSuperseded(target, idleStatus) ? target : null;
}

/** Company rep/favor sample written by a temporary script; drop malformed entries. */
function parseCompanyStandings(value: unknown): Record<string, { rep: number; favor: number }> {
    const result: Record<string, { rep: number; favor: number }> = {};
    if (!isRecord(value)) return result;
    for (const [company, entry] of Object.entries(value))
        if (isRecord(entry) && typeof entry['rep'] === 'number' && typeof entry['favor'] === 'number')
            result[company] = { rep: entry['rep'], favor: entry['favor'] };
    return result;
}

function isFactionRepTargetSuperseded(target: { updated?: unknown }, idleStatus: FactionIdleStatus | null): boolean {
    return !!idleStatus && Number(target.updated) < Number(idleStatus.updated);
}

function getCashStocksAugBudget() {
    return Math.max(0, getPlayerData().money + stockValue - getReservedCash());
}

function getInstallBatchPlanningStatus(totalCost: number, summary: { augSummary: string }): string {
    const reservedCash = getReservedCash();
    const budget = getCashStocksAugBudget();
    const cashNeededAfterStocks = Math.max(0, totalCost - Math.max(0, stockValue));
    return `Planning ${formatMoney(totalCost)} cash+stocks augmentation batch to install ${summary.augSummary}. ` +
        `Cash ${formatMoney(getPlayerData().money)}, stocks ${formatMoney(stockValue)}, ` +
        `existing reserve ${formatMoney(reservedCash)}, cash+stocks budget ${formatMoney(budget)}, ` +
        `cash needed after stocks ${formatMoney(cashNeededAfterStocks)}.`;
}

function getCashStocksBudgetStatus() {
    return `Cash ${formatMoney(getPlayerData().money)}, stocks ${formatMoney(stockValue)}, ` +
        `existing reserve ${formatMoney(getReservedCash())}, cash+stocks budget ${formatMoney(getCashStocksAugBudget())}.`;
}

function getBladeburnerRepBlockerStatus() {
    const faction = factionData["Bladeburners"];
    if (!faction?.joined) return null;
    const blockedAugs = faction.unownedAugmentations()
        .map(name => augmentationData[name])
        .filter((aug): aug is AugmentationData => aug !== undefined)
        .filter(aug => aug.name != strNF && isPurchaseTargetAug(aug) && !aug.canAfford())
        .sort((a, b) => (a.reputation - b.reputation) || (a.price - b.price) || a.name.localeCompare(b.name));
    const nextAug = blockedAugs[0];
    if (!nextAug) return null;
    return `Bladeburner augmentation blocker: "${nextAug.name}" needs ${formatNumberShort(nextAug.reputation)} ` +
        `Bladeburners faction rep, have ${formatNumberShort(faction.reputation)}` +
        (bladeburnerRank == null ? '' : ` (current Bladeburner rank ${formatNumberShort(bladeburnerRank)})`) +
        `. Bladeburners faction rep is earned from Bladeburner rank gains after joining the faction; keep bladeburner.js running.`;
}

function getNextConcreteAugBlockerStatus(ns: NS) {
    const plannedNames = new Set(purchaseableAugs.filter(aug => aug.name != strNF).map(aug => aug.name));
    const ownedOrPlanned = new Set([...simulatedOwnedAugmentations, ...plannedNames]);
    const [, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
    const budget = getCashStocksAugBudget();
    const remainingDesired = Object.values(augmentationData)
        .filter(aug => aug.name != strNF && !aug.owned && !plannedNames.has(aug.name) && isPurchaseTargetAug(aug))
        .sort((a, b) => (b.reputation - a.reputation) || (b.price - a.price) || a.name.localeCompare(b.name));
    if (remainingDesired.length == 0)
        return `No remaining concrete desired augmentation is outside the current ready batch.`;

    const bladeburnerBlocker = getBladeburnerRepBlockerStatus();
    const candidates = remainingDesired.map(aug => {
        const joinedFactions = aug.joinedFactionsWithAug();
        const missingPrereqs = aug.prereqs.filter(prereq => !ownedOrPlanned.has(prereq));
        const hasRep = aug.canAfford() || aug.canAffordWithDonation();
        const bestFaction = joinedFactions.slice().sort((a, b) => b.reputation - a.reputation)[0];
        const repGap = bestFaction ? Math.max(0, aug.reputation - bestFaction.reputation) : Infinity;
        let finalCost = Infinity;
        if (joinedFactions.length > 0 && hasRep && missingPrereqs.length == 0) {
            const sortedWithCandidate = normalizePurchaseOrderPrereqs(ns, [...purchaseableAugs, aug], 'install-wait blocker candidate');
            const [, candidateRepCost, candidateAugCost] = computeCosts(sortedWithCandidate);
            finalCost = candidateRepCost + candidateAugCost;
        }
        return { aug, joinedFactions, missingPrereqs, hasRep, bestFaction, repGap, finalCost, addedCost: finalCost - totalRepCost - totalAugCost };
    });
    const budgetBlocked = candidates
        .filter(candidate => candidate.joinedFactions.length > 0 && candidate.hasRep && candidate.missingPrereqs.length == 0)
        .sort((a, b) => a.finalCost - b.finalCost)[0];
    if (budgetBlocked && budgetBlocked.finalCost <= budget)
        return `Next concrete desired aug for install-time top-up: "${budgetBlocked.aug.name}" from "${budgetBlocked.aug.getFromJoined()}" ` +
            `fits the current cash+stocks batch (${formatMoney(budgetBlocked.finalCost)} final cost, current batch ` +
            `${formatMoney(totalAugCost + totalRepCost)}, budget ${formatMoney(budget)}). It will be added immediately before install, ` +
            `not bought while waiting for the install threshold.`;
    if (budgetBlocked)
        return `Next concrete desired aug by budget: "${budgetBlocked.aug.name}" from "${budgetBlocked.aug.getFromJoined()}" ` +
            `would take final batch to ${formatMoney(budgetBlocked.finalCost)} ` +
            `(need +${formatMoney(Math.max(0, budgetBlocked.finalCost - budget))}, current batch ${formatMoney(totalAugCost + totalRepCost)}, ` +
            `budget ${formatMoney(budget)}).`;

    const repBlocked = candidates
        .filter(candidate => candidate.joinedFactions.length > 0 && candidate.bestFaction !== undefined && candidate.missingPrereqs.length == 0 && !candidate.hasRep)
        .sort((a, b) => (a.repGap - b.repGap) || (a.aug.reputation - b.aug.reputation) || (a.aug.price - b.aug.price))[0];
    if (repBlocked) {
        if (!repBlocked.bestFaction) return null;
        return `Next concrete desired aug by rep: "${repBlocked.aug.name}" from "${repBlocked.bestFaction.name}" ` +
            `needs ${formatNumberShort(repBlocked.aug.reputation)} rep, have ${formatNumberShort(repBlocked.bestFaction.reputation)}.` +
            (bladeburnerBlocker && repBlocked.aug.getFromJoined() != "Bladeburners" ? ` ${bladeburnerBlocker}` : '');
    }

    if (bladeburnerBlocker) {
        return bladeburnerBlocker;
    }

    const prereqBlocked = candidates
        .filter(candidate => candidate.missingPrereqs.length > 0)
        .sort((a, b) => (b.aug.reputation - a.aug.reputation) || (b.aug.price - a.aug.price))[0];
    if (prereqBlocked)
        return `Next concrete desired aug by prereq: "${prereqBlocked.aug.name}" waits for ` +
            `${prereqBlocked.missingPrereqs.map(prereq => `"${prereq}"`).join(", ")}.`;

    const inviteBlocked = candidates
        .filter(candidate => candidate.joinedFactions.length == 0)[0];
    if (inviteBlocked)
        return `Next concrete desired aug by invite: "${inviteBlocked.aug.name}" is not offered by any joined faction yet.`;

    return `No actionable concrete desired augmentation blocker found.`;
}

function getLongFactionRepGrindEarlyInstallReason(ns: NS, status: AugmentationStatus, summary: PendingAugmentationSummary): string | null {
    const target = getRecentActiveFactionRepTarget(ns);
    if (!target) return null;
    const etaMs = Number(target?.etaMs) || 0;
    if (etaMs < longFactionRepGrindEarlyInstallEtaMs) return null;
    if (summary.pendingAugCount < longFactionRepGrindEarlyInstallMinAugs) return null;
    if ((status.affordable_count_ex_nf || 0) + Math.max(status.awaiting_install_count_ex_nf || 0,
        (status.purchased_count_ex_nf || 0) - (status.installed_count_ex_nf || 0)) <= 0)
        return null;
    const shortRecentBlocker = getShortRecentFactionRepTargetBlocker(ns);
    if (shortRecentBlocker && shortRecentBlocker.factionName != target.factionName)
        return null;
    return `Active faction reputation grind for ${target.factionName} is long ` +
        `(${formatDuration(etaMs)}, ${target.remainingRuns || "?"} infiltration run${target.remainingRuns == 1 ? "" : "s"} ` +
        `at ${target.infiltrationLocation || "unknown target"}). ` +
        `Installing the current ${summary.pendingAugCount}-augmentation batch now is likely better than waiting for the normal ` +
        `install threshold to be reached through that grind first.`;
}

function getImpracticalRepBlockedEarlyInstallReason(ns: NS, resetInfo: ResetSnapshot, summary: PendingAugmentationSummary): string | null {
    if ((Date.now() - resetInfo.lastAugReset) < impracticalRepBlockedEarlyInstallResetAgeMs) return null;
    if (summary.pendingAugCount < impracticalRepBlockedEarlyInstallMinAugs) return null;

    const plannedNames = new Set(purchaseableAugs.filter(aug => aug.name != strNF).map(aug => aug.name));
    const ownedOrPlanned = new Set([...simulatedOwnedAugmentations, ...plannedNames]);
    const [, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
    const budget = getCashStocksAugBudget();
    const remainingDesired = Object.values(augmentationData)
        .filter(aug => aug.name != strNF && !aug.owned && !plannedNames.has(aug.name) && isPurchaseTargetAug(aug));

    const budgetReachable = remainingDesired.some(aug => {
        if (aug.joinedFactionsWithAug().length == 0) return false;
        if (!(aug.canAfford() || aug.canAffordWithDonation())) return false;
        if (aug.prereqs.some(prereq => !ownedOrPlanned.has(prereq))) return false;
        const sortedWithCandidate = normalizePurchaseOrderPrereqs(ns, [...purchaseableAugs, aug], 'impractical-rep early-install budget candidate');
        const [, candidateRepCost, candidateAugCost] = computeCosts(sortedWithCandidate);
        return candidateRepCost + candidateAugCost <= budget;
    });
    if (budgetReachable) return null;

    const repBlocked = remainingDesired
        .map(aug => {
            const joinedFactions = aug.joinedFactionsWithAug();
            if (joinedFactions.length == 0) return null;
            if (aug.prereqs.some(prereq => !ownedOrPlanned.has(prereq))) return null;
            if (aug.canAfford() || aug.canAffordWithDonation()) return null;
            const bestFaction = joinedFactions.slice().sort((a, b) => b.reputation - a.reputation)[0];
            if (!bestFaction) return null;
            return { aug, bestFaction, repGap: Math.max(0, aug.reputation - bestFaction.reputation) };
        })
        .filter((candidate): candidate is { aug: AugmentationData; bestFaction: FactionData; repGap: number } => candidate !== null)
        .sort((a, b) => b.repGap - a.repGap || b.aug.reputation - a.aug.reputation)[0];
    if (!repBlocked || repBlocked.repGap < impracticalRepBlockedEarlyInstallMinRepGap) return null;

    return `Next concrete desired augmentation "${repBlocked.aug.name}" is blocked by an impractical reputation gap ` +
        `(${formatNumberShort(repBlocked.bestFaction.reputation)}/${formatNumberShort(repBlocked.aug.reputation)} rep with ` +
        `${repBlocked.bestFaction.name}, missing ${formatNumberShort(repBlocked.repGap)}). ` +
        `After ${formatDuration(Date.now() - resetInfo.lastAugReset)} in this reset, installing the current ` +
        `${summary.pendingAugCount}-augmentation batch is better than waiting for that rep wall.`;
}

function isShortFactionRepTarget(target: FactionRepTarget | null): boolean {
    if (!target) return false;
    return target.status == "complete" ||
        (Number(target.etaMs) > 0 && Number(target.etaMs) < longFactionRepGrindEarlyInstallEtaMs) ||
        (Number(target.remainingRuns) > 0 && Number(target.remainingRuns) <= 12);
}

function getConcreteFactionRepTargetBlockerForTarget(ns: NS, target: FactionRepTarget): ConcreteRepBlocker | null {
    if (!target?.factionName) return null;
    const faction = factionData[target.factionName];
    if (!faction?.joined || !Array.isArray(faction.augmentations)) return null;
    const targetRep = Number(target.targetRep);
    const plannedNonNf = new Set(purchaseableAugs.filter(aug => aug.name != strNF).map(aug => aug.name));
    const ownedOrPlanned = new Set([...simulatedOwnedAugmentations, ...plannedNonNf]);
    const [, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
    const budget = getCashStocksAugBudget();
    const nearBudgetGap = Math.max(shortFactionRepTargetNearBudgetGap, budget * shortFactionRepTargetNearBudgetGapFrac);
    const allowNearBudget = isShortFactionRepTarget(target);
    const missingCandidates = faction.augmentations
        .map(name => augmentationData[name])
        .filter((aug): aug is AugmentationData => aug !== undefined)
        .filter(aug => aug.name != strNF && !aug.owned && isPurchaseTargetAug(aug))
        .filter(aug => aug.prereqs.every(prereq => ownedOrPlanned.has(prereq)))
        .filter(aug => aug.reputation <= targetRep && !plannedNonNf.has(aug.name))
        // Nearest rep first. Each accepted aug raises the stacked price of the rest (1.9x per queued aug), so
        // only wait for the set that fits the budget *together*; the rest belongs to the next short cycle.
        // (Checking each aug alone kept BN8 grinding BitRunners to 1m rep for a ~$62b batch against a $9.5b budget.)
        .sort((a, b) => (a.reputation - b.reputation) || (b.price - a.price) || a.name.localeCompare(b.name))
        .reduce((chosen: { aug: AugmentationData; budgetGap: number }[], aug) => {
            const sortedWithCandidate = normalizePurchaseOrderPrereqs(ns, [...purchaseableAugs, ...chosen.map(c => c.aug), aug],
                'faction-progress blocker candidate');
            const [, candidateRepCost, candidateAugCost] = computeCosts(sortedWithCandidate);
            const budgetGap = Math.max(0, candidateRepCost + candidateAugCost - budget);
            if (budgetGap == 0 || (allowNearBudget && chosen.length == 0 && budgetGap <= nearBudgetGap)) chosen.push({ aug, budgetGap });
            return chosen;
        }, [])
        .sort((a, b) => (b.aug.reputation - a.aug.reputation) || (b.aug.price - a.aug.price) || a.aug.name.localeCompare(b.aug.name));
    const missingTargets = missingCandidates.map(candidate => candidate.aug);
    if (missingTargets.length == 0) return null;
    const missingBudget = Math.max(0, Math.min(...missingCandidates.map(candidate => candidate.budgetGap)));
    return { ...target, targetRep, missingTargets, budget, currentBatchCost: totalAugCost + totalRepCost, missingBudget };
}

function getRecentConcreteFactionRepTargetBlockers(ns: NS, resetInfo: ResetSnapshot | null = currentResetInfo,
    idleStatus: FactionIdleStatus | null = getRecentFactionWorkIdleStatus(ns, resetInfo)): ConcreteRepBlocker[] {
    return getRecentFactionRepTargets(ns, resetInfo)
        .filter(target => !isFactionRepTargetSuperseded(target, idleStatus))
        .filter(target => target.status != "complete" || hasRecentFactionWorkTimestamp(target, completedFactionRepTargetGraceMs))
        .map(target => getConcreteFactionRepTargetBlockerForTarget(ns, target))
        .filter((blocker): blocker is ConcreteRepBlocker => blocker !== null)
        .sort((a, b) => {
            if (a.status != b.status) return a.status == "active" ? -1 : 1;
            const aEta = Number(a.etaMs) || Number.POSITIVE_INFINITY;
            const bEta = Number(b.etaMs) || Number.POSITIVE_INFINITY;
            return aEta - bEta ||
                Number(a.remainingRep || 0) - Number(b.remainingRep || 0) ||
                Number(b.updated || 0) - Number(a.updated || 0);
        });
}

function getShortRecentFactionRepTargetBlocker(ns: NS, resetInfo: ResetSnapshot | null = currentResetInfo): ConcreteRepBlocker | undefined {
    return getRecentConcreteFactionRepTargetBlockers(ns, resetInfo)
        .find(blocker => isShortFactionRepTarget(blocker));
}

function formatActiveFactionRepTargetBlocker(blocker: ConcreteRepBlocker): string {
    const currentRep = Number(blocker.currentRep || 0);
    const targetRep = Number(blocker.targetRep || 0);
    return `Faction work is actively grinding ${blocker.factionName} rep for concrete target augmentation(s) ` +
        `${formatAugList(blocker.missingTargets, 6)} ` +
        `(${formatNumberShort(currentRep)}/${formatNumberShort(targetRep)} rep). ` +
        `Delaying augmentation purchase/install because the short target fits or is near the current cash+stocks budget ` +
        `(${formatMoney(blocker.currentBatchCost)}/${formatMoney(blocker.budget)} already planned` +
        (blocker.missingBudget > 0 ? `, ${formatMoney(blocker.missingBudget)} short` : "") + `).`;
}

function getRecentFactionProgressBlocker(ns: NS, resetInfo: ResetSnapshot | null = currentResetInfo): string | null {
    const blockers = getRecentConcreteFactionRepTargetBlockers(ns, resetInfo);
    const activeConcreteBlocker = blockers
        .find(blocker => blocker.status == "active");
    if (activeConcreteBlocker)
        return formatActiveFactionRepTargetBlocker(activeConcreteBlocker);
    const recentConcreteBlocker = blockers[0];
    if (!recentConcreteBlocker) return null;
    const status = recentConcreteBlocker.status == "complete" ? "recently completed" : "recently updated";
    return `Faction work ${status} a rep target for ${recentConcreteBlocker.factionName} ` +
        `(${formatNumberShort(Number(recentConcreteBlocker.currentRep || 0))}/${formatNumberShort(Number(recentConcreteBlocker.targetRep || 0))} rep), ` +
        `but work-for-factions has not reported an idle/no-action pass yet. ` +
        `Delaying augmentation purchase/install until the next faction-work scan confirms no higher-rep concrete target remains. ` +
        `Budget-plausible target(s): ${formatAugList(recentConcreteBlocker.missingTargets, 6)}.`;
}

function isBn3FirstAugReset(resetInfo: ResetSnapshot | null = currentResetInfo): boolean {
    return Boolean(bitNode == 3 && resetInfo && Math.abs(resetInfo.lastAugReset - resetInfo.lastNodeReset) < 1000);
}

function getPendingAugmentationSummary(status: AugmentationStatus) {
    const awaitingInstallNonNfCount = Math.max(status.awaiting_install_count_ex_nf || 0,
        (status.purchased_count_ex_nf || 0) - (status.installed_count_ex_nf || 0));
    const pendingAugCount = status.affordable_count_ex_nf + awaitingInstallNonNfCount;
    const pendingNfCount = status.affordable_count_nf + status.awaiting_install_count_nf;
    const pendingAugInclNfCount = pendingAugCount + pendingNfCount;
    let awaitingAugs = status.awaiting_install_augs.filter(aug => aug != strNF);
    if (awaitingAugs.length == 0 && awaitingInstallNonNfCount > 0)
        awaitingAugs.push(`${awaitingInstallNonNfCount} non-NeuroFlux augmentations`);
    let affordableAugs = status.affordable_augs.filter(aug => aug != strNF);
    if (status.awaiting_install_count_nf > 0)
        awaitingAugs.push(`${strNF} (x${status.awaiting_install_count_nf})`);
    if (status.affordable_count_nf > 0)
        affordableAugs.push(`${strNF} (x${status.affordable_count_nf})`);
    const augSummary = `${pendingAugCount} of ${status.unpurchased_count - 1} remaining augmentations` +
        (pendingNfCount > 0 ? ` + ${pendingNfCount} levels of NeuroFlux.` : '.');
    const detailLines = [];
    if (awaitingAugs.length > 0)
        detailLines.push(`\n  Awaiting install: [\"${awaitingAugs.join("\", \"")}\"]`);
    if (affordableAugs.length > 0)
        detailLines.push(`\n  Affordable now: [\"${affordableAugs.join("\", \"")}\"]`);
    return { awaitingInstallNonNfCount, pendingAugCount, pendingNfCount, pendingAugInclNfCount, augSummary, detailLines };
}

async function checkIfGrafting(ns: NS) {
    const currentWork = await getNsDataValidated(ns, 'ns.singularity.getCurrentWork()', '/Temp/facman-current-work.txt', parseCurrentWorkSnapshot);
    if (currentWork?.type != "GRAFTING") return false;
    log(ns, "Grafting in progress. faction-manager.js will not install augmentations or otherwise interrupt it.", printToTerminal);
    return true;
}

// Consult only when the ordinary policy is otherwise ready to actually install.
async function getCompanyResetHoldReason(ns: NS, state: InstallState, resetInfo: ResetSnapshot, status: AugmentationStatus,
    summary: PendingAugmentationSummary, priorityReset: boolean): Promise<string | null> {
    if ((!usesDaedalusVictoryPriority(bitNode) && bitNode!==10) || installedAugmentations.includes(augTRP)) return null;
    const prior = state.companyResetHold;
    if (prior?.closed) return null;
    const now = Date.now();
    const ownedCount = resetInfo.ownedAugs instanceof Map ? resetInfo.ownedAugs.size : status.installed_count;
    const required = bitNodeMults?.DaedalusAugsRequirement ?? Number.POSITIVE_INFINITY;
    const opensDaedalus = Number.isFinite(required) && ownedCount < required &&
        ownedCount + summary.pendingAugCount + (summary.pendingNfCount>0 && !installedAugmentations.includes(strNF)?1:0) >= required;
    const critical = Boolean(priorityReset || opensDaedalus || getPlayerData().factions.includes("Daedalus") ||
        ownedAugmentations.includes(augTRP));
    let data: CompanyResetObservation | null = null;
    let exclusive: string[] = [];
    const accessible = new Set(Object.values(factionData).filter(f=>f.joined).flatMap(f=>f.augmentations));
    const useful: Record<string, string[]> = Object.fromEntries(Object.entries(corporateFactions).map(([company,faction])=>[company,
        (factionData[faction]?.joined?[]:factionData[faction]?.unownedAugmentations()||[])
            .filter(a=>{ const aug = augmentationData[a]; return !accessible.has(a) && aug !== undefined && isPurchaseTargetAug(aug); })]));
    const alreadyJoined = !!prior && !!factionData[prior.faction]?.joined;
    if (!critical && !alreadyJoined && (!prior || now<prior.deadline) && Object.values(useful).some(a=>a.length)) {
        try {
            // The game API supplies the real backdoor-adjusted reputation target and all extra invitation requirements.
            // Formulas.exe is optional: unavailable rates fail open, except when rep is already sufficient.
            data = await getNsDataThroughFile(ns, `(() => {
                const p=ns.getPlayer(),w=ns.singularity.getCurrentWork(),map=JSON.parse(ns.args[0]),allowed=JSON.parse(ns.args[1]);
                if(w?.type!=="COMPANY"||!allowed.includes(w.companyName))return null;
                const company=w.companyName,faction=map[company],job=p.jobs[company];
                if(!job||p.factions.includes(faction))return {company,faction,joined:p.factions.includes(faction),eligible:false};
                const reqs=ns.singularity.getFactionInviteRequirements(faction);
                const req=reqs.find(r=>r.type==="companyReputation"&&r.company===company);
                const eligible=!!req&&reqs.every(r=>r===req||
                    (r.type==="employedBy"&&r.company===company&&!!job)||
                    (r.type==="backdoorInstalled"&&ns.getServer(r.server).backdoorInstalled));
                const rep=ns.singularity.getCompanyRep(company),favor=ns.singularity.getCompanyFavor(company);
                let repPerSec=null;
                if(ns.fileExists("Formulas.exe","home")) {
                    try {
                        const focus=ns.singularity.isFocused()||ns.singularity.getOwnedAugmentations().includes("Neuroreceptor Management Implant")?1:0.8;
                        repPerSec=5*focus*ns.formulas.work.companyGains(p,company,job,favor).reputation;
                    } catch {}
                }
                return {company,faction,job,rep,favor,target:req?.reputation??null,eligible,repPerSec};
            })()`, "/Temp/faction-manager-company-reset-input.txt",
                [JSON.stringify(corporateFactions),JSON.stringify(Object.keys(useful).filter(c=>Boolean(useful[c]?.length)))],false,1,50,true,
                parseCompanyResetObservation);
            exclusive = data?.company ? useful[data.company] ?? [] : [];
        } catch {} // Never block installation on missing APIs or insufficient helper RAM.
    }
    const plan = evaluateCompanyReset({ now, prior, company: data?.company ?? null, faction: data?.faction ?? null,
        rep: data?.rep ?? Number.NaN, target: data?.target ?? Number.NaN, favor: data?.favor ?? Number.NaN,
        repPerSec: data?.repPerSec ?? Number.NaN, eligible: data?.eligible ?? false, exclusive: exclusive.length,
        joined: alreadyJoined || !!data?.joined, critical });
    if (prior || plan.hold) {
        state.companyResetHold=plan.hold;
        writeInstallState(ns,state);
    }
    if (data || prior || critical) benchmarkPurchase(ns,"company_reset_evaluation",{
        company:data?.company??prior?.company??null,faction:data?.faction??prior?.faction??null,
        rep:data?.rep??null,target:data?.target??null,favor:data?.favor??null,repPerSec:data?.repPerSec??null,
        exclusiveAugs:exclusive,pendingUnique:summary.pendingAugCount,opensDaedalus,
        ...plan,heldMs:plan.hold?now-plan.hold.startedAt:0
    });
    if (plan.decision !== "hold" || !data || plan.hold === null) return null;
    return "Company unlock reset hold: " + data.company + " (" + formatNumberShort(data.rep ?? 0) + "/" +
        formatNumberShort(data.target ?? 0) + " rep, estimated " + formatDuration(plan.etaMs ?? 0) +
        " to threshold). Preserving current work for " + exclusive.length + " exclusive desired augmentation(s); " +
        "hard deadline in " + formatDuration(Math.max(0, plan.hold.deadline - now)) + ".";
}

async function shouldDelayAutomatedInstall(ns: NS, resetInfo: ResetSnapshot, status: AugmentationStatus,
    augsNeeded: number, augsNeededInclNf: number, ignoreFactionProgressBlocker = false): Promise<string | null> {
    if(inspectionPauseRemaining()>0)return '[MANUAL INSPECTION] Automatic reset paused.';
    if (await checkIfGrafting(ns))
        return `Grafting in progress. Not installing augmentations.`;
    if (!ignoreFactionProgressBlocker) {
        const factionProgressBlocker = getRecentFactionProgressBlocker(ns, resetInfo);
        if (factionProgressBlocker)
            return factionProgressBlocker;
    }
    const bn3DaedalusBlockers = getBn3DaedalusBatchBlockers(purchaseableAugs);
    if (bn3DaedalusBlockers.length > 0)
        return `BN3 Daedalus batch mode: not installing while higher-rep/price Daedalus target(s) remain outside the current purchase batch: ` +
            `${formatAugList(bn3DaedalusBlockers)}. Continuing faction work instead.`;
    const remainingNonNfAugs = Math.max(0, (status.unpurchased_count || 0) - 1);
    const affordableNowCount = (status.affordable_count_ex_nf || 0) + (status.affordable_count_nf || 0);
    const awaitingNonNfCount = Math.max(status.awaiting_install_count_ex_nf || 0,
        (status.purchased_count_ex_nf || 0) - (status.installed_count_ex_nf || 0));
    const awaitingInclNfCount = status.awaiting_install_count || 0;
    const alreadyMeetsInstallThreshold = awaitingNonNfCount >= augsNeeded || awaitingInclNfCount >= augsNeededInclNf;
    const bn8DelayForRedPill = getPlayerData().factions.includes("Daedalus") ||
        (status.installed_count >= getCurrentBitNodeMultipliers().DaedalusAugsRequirement && getPlayerData().skills.hacking >= (2500 * 0.9));
    if (bitNode == 8 && !installedAugmentations.includes(augTRP) && bn8DelayForRedPill &&
        !status.affordable_augs.includes(augTRP) && !status.awaiting_install_augs.includes(augTRP))
        return `BN8 Red Pill mode: not installing until "${augTRP}" is affordable or awaiting install.`;
    if (bitNode == 8 && awaitingInclNfCount > 0)
        return null;
    // This caller already approved an install. A second batch-size veto would contradict that decision.
    if (bitNode != 8 && !getOptions()['disable-wait-for-4s']) {
        const have4STixApi = await getNsDataThroughFile(ns, `ns.stock.has4SDataTixApi()`, '/Temp/facman-has-4s-tix.txt');
        if (!have4STixApi) {
            const have4SData = await getNsDataThroughFile(ns, `ns.stock.has4SData()`, '/Temp/facman-has-4s-data.txt');
            const totalWorth = getPlayerData().money + stockValue;
            const totalCost = 25E9 * getCurrentBitNodeMultipliers().FourSigmaMarketDataApiCost +
                (have4SData ? 0 : 1E9 * getCurrentBitNodeMultipliers().FourSigmaMarketDataCost);
            const ratio = totalWorth / totalCost;
            if (ratio >= getOptions()['wait-for-4s-threshold'])
                return `Not installing until scripts purchase the 4SDataTixApi because we have ` +
                    `${(100 * totalWorth / totalCost).toFixed(0)}% of the cost (controlled by --wait-for-4s-threshold)`;
        }
    }
    if (bitNode == 8) {
        if (getPlayerData().factions.includes("Daedalus")) {
            if (!installedAugmentations.includes(augTRP) && !status.affordable_augs.includes(augTRP) && !status.awaiting_install_augs.includes(augTRP))
                return `We're in Daedalus, so we won't install until we can afford to purchase "${augTRP}".`;
        } else if (status.installed_count >= getCurrentBitNodeMultipliers().DaedalusAugsRequirement && getPlayerData().skills.hacking >= (2500 * 0.9)) {
            return `Not installing because we're in BN8 and we have enough augs and ` +
                (getPlayerData().skills.hacking < 2500 ? 'nearly ' : '') +
                `enough hack level to get invited to Daedalus once we hit $100b.`;
        }
    }
    if (getOptions()['reserving-money-for-daedalus'])
        return `Not installing since we are close to earning an invite from Daedalus.`;
    if (bitNode == 10 && getPlayerData().money >= 10e15)
        return `Not installing anymore since we are nearing the 100q needed to purchase the 6th sleeve from the Covenant.`;
    return null;
}

async function refreshOwnedAfterAutomatedPurchase(ns: NS) {
    ownedAugmentations = await getNsDataValidated(ns, 'ns.singularity.getOwnedAugmentations(true)', '/Temp/player-augs-purchased.txt', parseStringArray);
    installedAugmentations = await getNsDataValidated(ns, 'ns.singularity.getOwnedAugmentations()', '/Temp/player-augs-installed.txt', parseStringArray);
    numAugsAwaitingInstall = ownedAugmentations.length - installedAugmentations.length;
    purchaseableAugs = [];
    purchaseFactionRepCosts = [];
}

async function purchaseManagedAugs(ns: NS, state: InstallState,
    purchaseMode: 'no-neuroflux' | 'cashroot-only' | null = null, ignoreFactionProgressBlocker = false): Promise<boolean> {
    if (purchaseMode && purchaseMode != getOptions()['purchase-mode']) {
        getOptions()['purchase-mode'] = purchaseMode;
        if (purchaseMode == "no-neuroflux") getOptions()['neuroflux-disabled'] = true;
        if (purchaseMode == "cashroot-only") {
            getOptions()['neuroflux-disabled'] = true;
            priorityAugs = [augCashRoot];
            desiredAugs = [augCashRoot];
            purchaseableAugs = purchaseableAugs.filter(aug => aug.name == augCashRoot);
        }
    }
    await ns.write("reserve.txt", "0", "w");
    const purchaseSucceeded = await purchaseDesiredAugs(ns, ignoreFactionProgressBlocker);
    await refreshOwnedAfterAutomatedPurchase(ns);
    state.reservedPurchase = 0;
    state.installCountdown = 0;
    state.installCountdownResets = 0;
    writeInstallState(ns, state);
    return purchaseSucceeded === true;
}

function appendAffordableNeuroFluxForInstallBatch(ns: NS) {
    if (getOptions()['neuroflux-disabled'] || bitNode == 8) {
        const reason = getOptions()['neuroflux-disabled'] ? 'disabled' : 'BN8';
        addInstallBatchTopUpStatus(`NF skipped: ${reason}`);
        log(ns, `INFO: Install-batch ${strNF} top-up skipped: ${reason}.`, false);
        return 0;
    }
    const augNf = augmentationData[strNF];
    const augNfFaction = factionData[augNf?.getFromJoined?.() ?? ""];
    if (!augNf || !augNfFaction || !augNf.canAfford()) {
        const reason = !augNf ? `augmentation data missing` :
            !augNfFaction ? `no joined provider` :
                `${augNfFaction.name} rep ${formatNumberShort(augNfFaction.reputation)}/${formatNumberShort(augNf.reputation)}`;
        addInstallBatchTopUpStatus(`NF skipped: ${reason}`);
        log(ns, `INFO: Install-batch ${strNF} top-up skipped: ${reason}.`, false);
        return 0;
    }
    let [purchaseCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
    let budget = Math.max(0, getPlayerData().money + stockValue - getReservedCash());
    // Level inferred once from the reputation requirement, independent of cash price multipliers.
    let nfPurchased = purchaseableAugs.filter(a => a.name == strNF).length;
    let added = 0;
    while (added < 200) {
        const nextNfCost = augNf.price * (nfCountMult ** nfPurchased) * (getAugCountMultiplier() ** purchaseableAugs.length);
        const nextNfRep = augNf.reputation * (nfCountMult ** nfPurchased);
        if (totalAugCost + totalRepCost + nextNfCost > budget || nextNfRep > augNfFaction.reputation) {
            const remainingBudget = Math.max(0, budget - totalAugCost - totalRepCost);
            addInstallBatchTopUpStatus(`NF +${added}; next ${formatMoney(nextNfCost)}/${formatNumberShort(nextNfRep)} rep; ` +
                `remaining ${formatMoney(remainingBudget)} of cash+stocks budget ${formatMoney(budget)}; ` +
                `${augNfFaction.name} rep ${formatNumberShort(augNfFaction.reputation)}`);
            log(ns, `INFO: Install-batch ${strNF} top-up stopped after ${added}: next level needs ` +
                `${getCostString(nextNfCost, 0)} and ${formatNumberShort(nextNfRep)} rep; ` +
                `remaining budget ${formatMoney(remainingBudget)}, ` +
                `${augNfFaction.name} rep ${formatNumberShort(augNfFaction.reputation)}.`, false);
            break;
        }
        const nfClone = new AugmentationData(augNf.name, nextNfRep, augNf.price * (nfCountMult ** nfPurchased), augNf.stats, augNf.prereqs);
        nfClone.displayName += ` Level ${getPurchasedNeuroFluxLevel() + nfPurchased + 1}`;
        purchaseableAugs.push(nfClone);
        totalAugCost += nextNfCost;
        nfPurchased++;
        added++;
    }
    if (added > 0) {
        [purchaseFactionRepCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
        if (!installBatchTopUpStatus.some(status => status.startsWith(`NF +${added};`)))
            addInstallBatchTopUpStatus(`NF +${added}; cash+stocks budget ${formatMoney(budget)}`);
        log(ns, `INFO: Added ${added} ${strNF} level${added == 1 ? '' : 's'} as install-batch leftover spend. ` +
            `New batch cost: ${getCostString(totalAugCost, totalRepCost)}.`, printToTerminal, 'info');
    }
    return added;
}

function appendAffordableConcreteAugsForInstallBatch(ns: NS) {
    if (getOptions()['purchase-mode'] == "cashroot-only" || getOptions()['purchase-mode'] == "soa-only") {
        addInstallBatchTopUpStatus(`concrete skipped: ${getOptions()['purchase-mode']}`);
        log(ns, `INFO: Install-batch concrete top-up skipped in ${getOptions()['purchase-mode']} mode.`, false);
        return 0;
    }
    if (bitNode == 8) {
        addInstallBatchTopUpStatus(`concrete skipped: BN8`);
        log(ns, `INFO: Install-batch concrete top-up skipped in BN8.`, false);
        return 0;
    }
    let added = 0;
    let lastCandidates = 0;
    let lastRemainingBudget = 0;
    let lastBudget = 0;
    let lastCheapestCandidateCost = Infinity;
    let lastCheapestCandidateName = null;
    while (added < 200) {
        purchaseableAugs = normalizePurchaseOrderPrereqs(ns, purchaseableAugs, 'install-batch concrete top-up current order');
        const plannedNames = new Set(purchaseableAugs.map(aug => aug.name));
        const [purchaseCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
        const budget = Math.max(0, getPlayerData().money + stockValue - getReservedCash());
        lastBudget = budget;
        const ownedOrPlanned = new Set([...simulatedOwnedAugmentations, ...plannedNames]);
        lastRemainingBudget = Math.max(0, budget - totalAugCost - totalRepCost);
        const candidates = Object.values(augmentationData)
            .filter(aug => aug.name != strNF && !aug.owned && !plannedNames.has(aug.name))
            .filter(aug => !(aug.name == augTRP && shouldDeferBn3TrpForDaedalusBatch(purchaseableAugs)))
            .filter(aug => aug.canAfford() || aug.canAffordWithDonation())
            .filter(aug => aug.prereqs.every(prereq => ownedOrPlanned.has(prereq)));
        lastCandidates = candidates.length;
        const candidatesWithCosts = candidates.map(aug => {
            const sortedWithCandidate = normalizePurchaseOrderPrereqs(ns, [...purchaseableAugs, aug], 'install-batch concrete candidate');
            const [, candidateRepCost, candidateAugCost] = computeCosts(sortedWithCandidate);
            return {
                aug,
                cost: Math.max(0, candidateRepCost + candidateAugCost - totalRepCost - totalAugCost),
                totalCost: candidateRepCost + candidateAugCost,
            };
        });
        const cheapestCandidate = candidatesWithCosts.sort((a, b) => a.cost - b.cost)[0];
        lastCheapestCandidateCost = cheapestCandidate?.cost ?? Infinity;
        lastCheapestCandidateName = cheapestCandidate?.aug?.name ?? null;
        const nextAug = sortAugs(ns, candidatesWithCosts
            .filter(candidate => candidate.totalCost <= budget)
            .map(candidate => candidate.aug))[0];
        if (!nextAug) break;
        purchaseableAugs.push(nextAug);
        purchaseFactionRepCosts = purchaseCosts;
        added++;
    }
    if (added > 0) {
        purchaseableAugs = normalizePurchaseOrderPrereqs(ns, purchaseableAugs, 'install-batch concrete top-up');
        const costs = computeCosts(purchaseableAugs);
        purchaseFactionRepCosts = costs[0];
        const totalRepCost = costs[1];
        const totalAugCost = costs[2];
        addInstallBatchTopUpStatus(`concrete +${added}; cash+stocks budget ${formatMoney(lastBudget)}`);
        log(ns, `INFO: Added ${added} extra non-NeuroFlux augmentation${added == 1 ? '' : 's'} as install-batch leftover spend. ` +
            `New batch cost: ${getCostString(totalAugCost, totalRepCost)}.`, printToTerminal, 'info');
    } else {
        addInstallBatchTopUpStatus(`concrete +0; candidates ${lastCandidates}; remaining ${formatMoney(lastRemainingBudget)}` +
            (Number.isFinite(lastCheapestCandidateCost) ? `; cheapest ${lastCheapestCandidateName ? `"${lastCheapestCandidateName}" ` : ''}${formatMoney(lastCheapestCandidateCost)}` : '') +
            `; cash+stocks budget ${formatMoney(lastBudget)}`);
        log(ns, `INFO: Install-batch concrete top-up added none: ${lastCandidates} candidate(s) within rep/prereq, ` +
            `remaining budget ${formatMoney(lastRemainingBudget)}` +
            (Number.isFinite(lastCheapestCandidateCost) ? `, cheapest ${lastCheapestCandidateName ? `"${lastCheapestCandidateName}" ` : ''}${formatMoney(lastCheapestCandidateCost)}` : '') +
            `.`, false);
    }
    return added;
}

function getInstallBatchNeuroFluxRepTopUpBlocker() {
    if (getOptions()['neuroflux-disabled'] || bitNode == 8) return null;
    const augNf = augmentationData[strNF];
    const augNfFaction = factionData[augNf?.getFromJoined?.() ?? ""];
    if (!augNf || !augNfFaction) return null;
    const [purchaseCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
    const budget = Math.max(0, getPlayerData().money + stockValue - getReservedCash());
    const nfPurchased = purchaseableAugs.filter(a => a.name == strNF).length;
    const nextNfCost = augNf.price * (nfCountMult ** nfPurchased) * (getAugCountMultiplier() ** purchaseableAugs.length);
    const nextNfRep = augNf.reputation * (nfCountMult ** nfPurchased);
    const remainingBudget = Math.max(0, budget - totalAugCost - totalRepCost);
    const repGap = nextNfRep - augNfFaction.reputation;
    if (repGap <= 0 || repGap > maxInstallBatchNeuroFluxRepTopUp) return null;
    if (nextNfCost > remainingBudget) return null;
    return { faction: augNfFaction.name, currentRep: augNfFaction.reputation, nextRep: nextNfRep, repGap, nextCost: nextNfCost, remainingBudget, budget };
}

async function launchAscendForManagedInstall(ns: NS, status: AugmentationStatus, summary: PendingAugmentationSummary,
    resetInfo: ResetSnapshot, minimumNeuroFlux = 0, finalRedPill = false): Promise<string> {
    if(inspectionPauseRemaining()>0)return '[MANUAL INSPECTION] Reset handoff postponed.';
    if(readPolicyOverrides(ns).holdInstalls)return '[DASHBOARD] Install held by policy override.';
    const ascendArgs: Array<string | boolean | number> = ['--install-augmentations', true, '--skip-faction-manager-purchase', '--spend-all-before-install',
        '--on-reset-script', getOptions()['on-reset-script']];
    const exclusions=getOptions()['omit-aug'].map(a=>a.replaceAll("_"," "));
    // Victory-only mode intentionally disables NF in the core batch, not the final sweep.
    if(explicitNoNeuroFlux || ["cashroot-only","soa-only"].includes(getOptions()['purchase-mode'] ?? "")) exclusions.push(strNF);
    ascendArgs.push("--sweep-exclusions",JSON.stringify({augs:exclusions,factions:getOptions()['ignore-faction'].map(f=>f.replaceAll("_"," "))}));
    if (usesDaedalusVictoryPriority(bitNode) && !["cashroot-only","soa-only"].includes(getOptions()['purchase-mode'] ?? "")) {
        ascendArgs.push("--managed-reset-sweep");
        if(bn3VictoryPreparation(bitNode,new Set(installedAugmentations).size,getCurrentBitNodeMultipliers().DaedalusAugsRequirement)&&!ownedAugmentations.includes(augTRP)&&!finalRedPill)ascendArgs.push('--disable-reset-sweep');
        if(getOptions()['disable-intelligence-harvest'] && (finalRedPill || ownedAugmentations.includes(augTRP)) && !installedAugmentations.includes(augTRP))
            ascendArgs.push("--disable-reset-sweep");
    }
    if (finalRedPill) ascendArgs.push("--final-red-pill");
    if (minimumNeuroFlux)
        ascendArgs.push("--minimum-neuroflux", minimumNeuroFlux);
    else if (summary.pendingAugInclNfCount == 0)
        ascendArgs.push("--allow-soft-reset");
    log(ns, `INFO: faction-manager.js invoking ascend.js to install: ${summary.augSummary}`, true, 'info');
    try {
        // BENCHMARK-V1: this is the selected batch, not confirmation of a reset.
        try {
            const now = Date.now();
            writeBenchmark(ns, {
                schema: 1, event: "install_requested", ts: now,
                node: resetInfo.currentNode, nodeStart: resetInfo.lastNodeReset,
                augStart: resetInfo.lastAugReset, elapsedMs: now - resetInfo.lastNodeReset,
                augAgeMs: now - resetInfo.lastAugReset,
                pendingUnique: summary.pendingAugCount,
                pendingNeuroFlux: summary.pendingNfCount,
                pendingTotal: summary.pendingAugInclNfCount,
                summary: summary.augSummary,
                installed: installedAugmentations, owned: ownedAugmentations,
                cash: getPlayerData().money, stocks: stockValue,
                factions: Object.values(factionData).filter(f => f.joined || f.reputation > 0)
                    .map(f => ({ name: f.name, rep: f.reputation, favor: f.favor }))
            }, "faction-manager");
        } catch { /* Telemetry must never prevent a reset. */ }
        if(numAugsAwaitingInstall>0 || minimumNeuroFlux){
            const previous=readResetIntent(ns,resetInfo);
            await ns.write("reset-intent.txt",JSON.stringify({nodeStart:resetInfo.lastNodeReset,augStart:resetInfo.lastAugReset,
                requestedAt:Date.now(),attempts:(previous?.attempts||0)+1,minimumNeuroFlux}),"w");
        }
        ns.spawn(getFilePath('ascend.js'), { threads: 1, spawnDelay: 1000 }, ...ascendArgs);
        return `Invoking ascend.js to install: ${summary.augSummary}`;
    } catch (error) {
        const message = `ERROR: Failed to launch ascend.js. Will try again later. Caught: ${getErrorInfo(error)}`;
        log(ns, message, true, 'error');
        return message;
    }
}

async function tryOpportunisticSoa(ns: NS, resetInfo: ResetSnapshot, ownedSourceFiles: Record<number, number>,
    trp: AugmentationData, donationReserve: number): Promise<number> {
    const reject = (reason: string): number => { benchmarkPurchase(ns,"soa_surplus_evaluation",{reason});return 0; };
    if(getOptions()['disable-opportunistic-soa']||getOptions()['disable-intelligence-harvest'])return reject("disabled");
    if(!(bitNode===5||(ownedSourceFiles[5] ?? 0)>0||getPlayerData().skills.intelligence>0))return reject("intelligence-locked");
    if(!getPlayerData().factions.includes(shadowsOfAnarchy)||!getPlayerData().factions.includes("Daedalus"))return reject("faction-not-joined");
    if(!installedAugmentations.includes(soaWksHarmonizer))return reject("wks-not-installed");
    if(soaNames.every(a=>ownedAugmentations.includes(a)))return reject("all-owned");
    const externalReserve=getReservedCash();
    const budget=surplusSoaBudget({cash:getPlayerData().money,pillPrice:trp.price,donationReserve,externalReserve,initialBudget:getPlayerData().money*.10});
    if(budget<=0){benchmarkPurchase(ns,"soa_surplus_evaluation",{reason:"no-surplus-budget",cash:getPlayerData().money,pillPrice:trp.price,donationReserve,externalReserve,budget});return 0;}
    const deadline=Date.now()+20000;
    const pass=await runHarvestPass(ns,{script:getFilePath("soa-surplus.js"),
        dependencies:["soa-policy.js","victory-policy.js","benchmark-policy.js"].map(getFilePath),
        args:[resetInfo.lastNodeReset,resetInfo.lastAugReset,donationReserve,externalReserve,deadline-500],deadline,
        resultFile:"/Temp/soa-surplus-result.txt",expected:{nodeStart:resetInfo.lastNodeReset,augStart:resetInfo.lastAugReset}});
    const {result,...diagnostic}=pass;
    benchmarkPurchase(ns,"soa_surplus_evaluation",{...diagnostic,budget,bought:result?.bought??[],estimatedIntelligenceXp:result?.estimatedIntelligenceXp??null});
    if(pass.workerStarted)try{await refreshOwnedAfterAutomatedPurchase(ns);}catch(e){benchmarkPurchase(ns,"soa_surplus_evaluation",{reason:"owned-refresh-failed",error:String(e)});}
    const n=Array.isArray(result?.bought) ? result.bought.length : 0;
    if(n)log(ns,"INFO: Bought "+n+" surplus SoA augmentation(s); preserving Red Pill progress.",true,"info");
    return n;
}
function getDaedalusFavorObservation(ns: NS, resetInfo: ResetSnapshot, daedalus: FactionData | undefined) {
    const file = "/Temp/daedalus-favor-observation.txt";
    const now = Date.now();
    let prior = null;
    try { prior = JSON.parse(ns.read(file) || "null"); } catch {}
    const observation = observeFavorCycle(prior, {
        nodeStart: resetInfo.lastNodeReset, augStart: resetInfo.lastAugReset, now,
        joined: !!daedalus?.joined, rep: daedalus?.reputation ?? 0,
        wealth: getPlayerData().money + stockValue
    });
    try { ns.write(file, JSON.stringify(observation), "w"); } catch {}
    return observation;
}

// Keep the funding target current even while a manual UI inspection pauses resets.
function publishRedPillFundingGoal(ns: NS, resetInfo: ResetSnapshot, daedalus: FactionData | undefined, trp: AugmentationData | undefined,
    observation: { netMoneyRate?: number | null } | null): void {
    if (!usesRedPillPriority(bitNode) || !trp || installedAugmentations.includes(augTRP) ||
        !(daedalus?.joined || ownedAugmentations.includes(augTRP)) ||
        getOptions()["money-focus-active"] || getOptions()["bn10-sleeves-incomplete"]) return;
    const unlocked = canDonateToFaction(daedalus);
    const donation = daedalus ? getReqDonationForAug(trp, daedalus) : 0;
    try {
        ns.write(infrastructureGoalFile, JSON.stringify({
            ts: Date.now(), nodeStart: resetInfo.lastNodeReset, augStart: resetInfo.lastAugReset,
            cashRequired: ownedAugmentations.includes(augTRP) ? 0 : Math.max(0, trp.price + (unlocked ? donation : 0)),
            kind: "red-pill", donationUnlocked: unlocked, stocks: Math.max(0, stockValue),
            remainingRep: Math.max(0, trp.reputation - (daedalus?.reputation ?? 0)),
            netMoneyRate: observation?.netMoneyRate ?? null
        }), "w");
    } catch {}
}

async function manageAutomatedAugmentations(ns: NS, resetInfo: ResetSnapshot, ownedSourceFiles: Record<number, number>, sf11Level: number) {
    const state = readInstallState(ns, resetInfo);
    const inspection=inspectionPauseRemaining();
    if(inspection>0){
        const daedalus=factionData["Daedalus"],trp=augmentationData[augTRP];
        if(usesRedPillPriority(bitNode)&&daedalus?.joined&&trp&&!installedAugmentations.includes(augTRP))
            publishRedPillFundingGoal(ns,resetInfo,daedalus,trp,getDaedalusFavorObservation(ns,resetInfo,daedalus));
        state.installCountdown=0;
        writeInstallState(ns,state);
        return {status:'[MANUAL INSPECTION] Automatic reset paused for '+formatDuration(inspection)+'.'};
    }
    if (getOptions()['money-focus-active']) {
        state.reservedPurchase = 0;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        return { status: `BN3 --money-focus is active. Not buying or installing augmentations while money-focus is enabled.` };
    }
    if (getOptions()['bn10-sleeves-incomplete']) {
        state.reservedPurchase = 0;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        return {
            status: `Not buying or installing augmentations because BN10 is complete and Covenant sleeves/memory are still missing. ` +
                `Reserving ${formatMoney(getOptions()['bn10-sleeve-reserve'])} for the next sleeve purchase.`
        };
    }

    const bn3FirstInstall = isBn3FirstAugReset(resetInfo) && installedAugmentations.filter(a => a != strNF).length == 0;
    if (bn3FirstInstall) {
        const nonNfAwaitingInstall = ownedAugmentations.slice(installedAugmentations.length).filter(a => a != strNF).length;
        if (nonNfAwaitingInstall > 0)
            purchaseableAugs = [];
        else {
            const firstNonNfAug = purchaseableAugs.find(aug => aug.name != strNF);
            purchaseableAugs = firstNonNfAug ? [firstNonNfAug] : purchaseableAugs.filter(aug => aug.name == strNF);
        }
        [purchaseFactionRepCosts] = computeCosts(purchaseableAugs);
    }

    const status = buildAugmentationStatus();
    const summary = getPendingAugmentationSummary(status);
    const totalCost = status.total_rep_cost + status.total_aug_cost;
    // Ordinary hacking victory path: preserve reputation and purchase the Red Pill first.
    const daedalus = factionData["Daedalus"];
    const trp = augmentationData[augTRP];
    const favorObservation = usesRedPillPriority(bitNode) && !installedAugmentations.includes(augTRP)
        ? getDaedalusFavorObservation(ns, resetInfo, daedalus) : null;
    if (usesRedPillPriority(bitNode) && trp && !installedAugmentations.includes(augTRP) &&
        (daedalus?.joined || ownedAugmentations.includes(augTRP))) {
        const trpDonation = daedalus ? getReqDonationForAug(trp, daedalus) : 0;
        publishRedPillFundingGoal(ns, resetInfo, daedalus, trp, favorObservation);
        const trpReady = (trp.canAfford() || trp.canAffordWithDonation()) &&
            trp.prereqs.every(a => ownedAugmentations.includes(a)) &&
            trp.price + trpDonation <= getPlayerData().money + stockValue;
        benchmarkPurchase(ns, "daedalus_victory_evaluation", {
            rep: daedalus?.reputation ?? null, favor: daedalus?.favor ?? null,
            targetRep: trp.reputation, donationCost: trpDonation, price: trp.price,
            cash: getPlayerData().money, stocks: stockValue, ready: trpReady,
            queued: ownedAugmentations.includes(augTRP)
        });
        const graftActive=await checkIfGrafting(ns);
        if (graftActive) {
            // Keep the Pill reserve and rep observations fresh during grafting;
            // the faction worker may continue infiltration without changing focus.
            return { status: trpReady || ownedAugmentations.includes(augTRP)?
                "Daedalus priority: Red Pill ready, waiting for the existing paid graft to finish.":
                "Daedalus priority: continue Red Pill infiltration while grafting in the background." };
        }
        if (trpReady || ownedAugmentations.includes(augTRP)) {
            // The Red Pill is free but still raises later prices 1.9x, so ascend buys it last,
            // after the harvest (most expensive first) and the NeuroFlux sweep, and aborts if it fails.
            const finalRedPill = !ownedAugmentations.includes(augTRP);
            // ascend only buys the Pill; it never donates. When readiness relies on a donation, donate here
            // first (donations do not raise aug prices), or ascend kills everything and refuses the reset in a loop.
            if (finalRedPill && daedalus && daedalus.reputation < trp.reputation) {
                const donation = trpDonation * 1.001;
                if (getPlayerData().money < donation) {
                    const liquidation = await liquidateAugmentationStocks(ns);
                    benchmarkPurchase(ns, "augmentation_stock_liquidation", { ...liquidation, phase: "red-pill-donation" });
                    playerData = await getPlayerInfo(ns);
                }
                let ok = false;
                if (donation > 0 && getPlayerData().money >= donation)
                    ok = !!(await getNsDataThroughFile(ns, 'ns.singularity.donateToFaction(ns.args[0], ns.args[1])',
                        '/Temp/facman-donate-red-pill.txt', ["Daedalus", donation]));
                benchmarkPurchase(ns, "donation_batch", { phase: "red-pill", requested: [{ faction: "Daedalus", amount: donation }],
                    allSucceeded: ok, confirmedSpend: ok ? donation : 0, cash: getPlayerData().money });
                if (!ok) return { status: "Daedalus priority: Red Pill donation of " + formatMoney(donation) + " failed; will retry." };
                await updateFactionData(ns, getOptions()['ignore-faction'].map(f => f.replaceAll("_", " ")));
                playerData = await getPlayerInfo(ns);
                if ((factionData["Daedalus"]?.reputation ?? 0) < trp.reputation)
                    return { status: "Daedalus priority: Red Pill reputation still short after donation; will retry." };
            }
            const ready = buildAugmentationStatus();
            return { status: await launchAscendForManagedInstall(ns, ready,
                getPendingAugmentationSummary(ready), resetInfo, 0, finalRedPill), installing: true };
        }

        const threshold = getFavorToDonate();
        const now = Date.now();
        const target = getRecentFactionRepTargets(ns, resetInfo, 120000)
            .find(t => t.factionName === "Daedalus" && t.status === "active" &&
                Number(t.remainingRep) > 0 && Number(t.etaMs) > 0);
        const targetRate = target ? 1000 * Number(target.remainingRep) / Number(target.etaMs) : 0;
        const observedRate = favorObservation?.repRateAt != null && now - favorObservation.repRateAt <= 300000
            ? favorObservation.repRate : 0;
        // A short probe can capture multiple simulation ticks after a stall.
        // Prefer sustained wall-clock throughput, not the optimistic probe maximum.
        const observedFresh = Number.isFinite(favorObservation?.repRate) &&
            favorObservation?.repRateAt != null && now - favorObservation.repRateAt <= 300000;
        // Compare a reset with the best credible no-reset route, not just a slow active job.
        // Discount estimated infiltration throughput for travel, claiming and solver overhead.
        const alternateRate = target?.method==="direct-work" ? .85*Math.max(0,Number(target.alternativeInfiltrationRate)||0) : 0;
        const repRate = Math.max(0, observedFresh ? observedRate ?? 0 : targetRate || 0, alternateRate);
        const rejoinMs = favorObservation?.joinedAt == null ? null :
            Math.max(60000, favorObservation.joinedAt - resetInfo.lastAugReset);
        const netMoneyRate = favorObservation?.netMoneyRate ?? null;
        const donationMultiplier = getPlayerData().mults.faction_rep * getCurrentBitNodeMultipliers().FactionWorkRepGain;
        const plan = evaluateFavorReset({
            rep: daedalus?.reputation ?? 0, favor: daedalus?.favor ?? 0, threshold, targetRep: trp.reputation,
            repRate, rejoinMs: rejoinMs ?? 0, netMoneyRate: netMoneyRate ?? 0, donationMultiplier, price: trp.price,
            donationPermitted: !!daedalus && gangFaction !== "Daedalus" && shouldAllowDonationForAug(trp)
        });
        benchmarkPurchase(ns, "favor_reset_evaluation", {
            faction: "Daedalus", rep: daedalus?.reputation ?? 0, favor: daedalus?.favor ?? 0,
            threshold, targetRep: trp.reputation, repRate, observedRate, targetRate, rateSource: alternateRate > Math.max(0, observedFresh ? observedRate ?? 0 : targetRate || 0) ? "infiltration-alternative" : observedFresh ? "observed" : "target", alternateRate,
            rejoinMs, netMoneyRate, donationMultiplier, ...plan
        });
        if (plan.decision === "reset") {
            // Reset once to unlock donations. Install any useful affordable augs via normal ascend purchasing.
            try {
                writeBenchmark(ns, {
                    schema: 1, event: "daedalus_favor_reset_requested", ts: Date.now(),
                    node: bitNode, nodeStart: resetInfo.lastNodeReset, augStart: resetInfo.lastAugReset,
                    rep: daedalus?.reputation ?? 0, favor: daedalus?.favor ?? 0, requiredRep: plan.requiredRep,
                    estimatedGrindMs: plan.grindMs, estimatedResetMs: plan.resetMs
                }, "faction-manager");
            } catch {}
            state.reservedPurchase = 0;
            state.installCountdown = 0;
            writeInstallState(ns, state);
            await ns.write("reserve.txt", "0", "w");
            log(ns, `INFO: Daedalus favour reset: estimated ${formatDuration(plan.resetMs ?? 0)} vs ${formatDuration(plan.grindMs ?? 0)} continuing to grind.`, true);
            ns.spawn(getFilePath("ascend.js"), { threads: 1, spawnDelay: 1000 },
                "--reset", "--allow-soft-reset", "--spend-all-before-install", "--managed-reset-sweep",
                "--sweep-exclusions", JSON.stringify({augs:[...getOptions()['omit-aug'].map(a=>a.replaceAll("_"," ")),...(explicitNoNeuroFlux?[strNF]:[])],
                    factions:getOptions()['ignore-faction'].map(f=>f.replaceAll("_"," "))}),
                "--on-reset-script", getOptions()["on-reset-script"]);
            return { status: "Daedalus donation unlock reset requested.", installing: true };
        }
        state.reservedPurchase = 0;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        // Only on the continue-grinding branch, never when the Red Pill or favour reset is ready.
        const soaBought=bitNode===10?0:await tryOpportunisticSoa(ns,resetInfo,ownedSourceFiles,trp,trpDonation);
        return { status: `Daedalus priority: continuing current reset (${plan.reason}).`+
            (soaBought? ` Purchased ${soaBought} surplus SoA augmentation(s); no extra reset.`:"") };
    }
    // The Red Pill is not the finish line in nodes with a large daemon skill penalty.
    // Replace generic augmentation-count resets with an actual hacking completion estimate.
    if(usesDaedalusVictoryPriority(bitNode)&&installedAugmentations.includes(augTRP)&&
        !['cashroot-only','soa-only','any'].includes(getOptions()['purchase-mode'] ?? '')){
        let target=0;
        try{target=ns.getServerRequiredHackingLevel("w0r1d_d43m0n");}catch{}
        let snap=null;try{snap=JSON.parse(ns.read(infrastructureSnapshotFile)||"null");}catch{}
        const now=Date.now(),ageMs=now-resetInfo.lastAugReset;
        const fresh=snap?.nodeStart===resetInfo.lastNodeReset&&snap?.augStart===resetInfo.lastAugReset&&
            now>=snap.ts&&now-snap.ts<=180000;
        const xpRate=fresh&&snap.xpRate>0?snap.xpRate:0;
        const input={target,hacking:getPlayerData().skills.hacking,xp:getPlayerData().exp.hacking,
            mult:getPlayerData().mults.hacking*getCurrentBitNodeMultipliers().HackingLevelMultiplier,xpRate,ageMs};
        const names=[...status.awaiting_install_augs,...status.affordable_augs];
        const gain=(list: readonly string[],k: string): number=>list.reduce((n,name)=>n*Number(augmentationData[name]?.stats?.[k]||1),1);
        const uniquePlan=worldDaemonResetValue({...input,levelGain:gain(names,"hacking"),expGain:gain(names,"hacking_exp")});
        const nf=augmentationData[strNF];
        const nfDisabled=!!(getOptions()['neuroflux-disabled']||explicitNoNeuroFlux||
            getOptions()['omit-aug'].some(a=>a.replaceAll("_"," ")===strNF));
        const nfBudget=Math.max(0,getPlayerData().money+stockValue-getReservedCash());
        const nfSupplierRep=factionData[nf?.getFromJoined()??""]?.reputation??Number.NaN;
        const quote=nfDisabled?{levels:0,cost:0}:
            quoteNeuroFluxLevels({budget:nfBudget,
                price:nf?.price??Number.NaN,repRequired:nf?.reputation??Number.NaN,supplierRep:nfSupplierRep,
                queuePriceMultiplier:augCountMult??0});
        // Cash only helps the daemon route when the next NeuroFlux level is blocked by
        // price rather than reputation. Otherwise hack.ts must keep its RAM on XP.
        const nfStep=1.14*(augCountMult??Number.NaN);
        const nfCashLimited=!nfDisabled&&Number(nf?.reputation)*1.14**quote.levels<=nfSupplierRep&&
            Number(nf?.price)*nfStep**quote.levels>nfBudget-quote.cost;
        const nfLevelGain=Number(nf?.stats?.['hacking']??1),nfExpGain=Number(nf?.stats?.['hacking_exp']??1);
        const nfQueued=status.awaiting_install_count_nf||0;
        const nfPlan=worldDaemonResetValue({...input,
            levelGain:gain(status.awaiting_install_augs.filter(n=>n!==strNF),"hacking")*nfLevelGain**(quote.levels+nfQueued),
            expGain:gain(status.awaiting_install_augs.filter(n=>n!==strNF),"hacking_exp")*nfExpGain**(quote.levels+nfQueued)});
        const useNf=nfPlan.allow&&quote.levels>0&&(!uniquePlan.allow||(nfPlan.resetSeconds??Number.NaN)<(uniquePlan.resetSeconds??Number.NaN));
        const plan=useNf?nfPlan:uniquePlan;
        benchmarkPurchase(ns,"world_daemon_reset_evaluation",{...plan,uniquePlan,nfPlan,nfQuote:quote,useNf,names});
        // Let the other managers distinguish a near-term XP finish from a
        // multiplier-limited run. No generic cash goal should override a final XP rush.
        try{ns.write("/Temp/world-daemon-plan.txt",JSON.stringify({ts:now,nodeStart:resetInfo.lastNodeReset,
            augStart:resetInfo.lastAugReset,target,hacking:input.hacking,
            currentSeconds:Number.isFinite(plan.currentSeconds)?plan.currentSeconds:null,
            resetApproved:plan.allow,mode:Number.isFinite(plan.currentSeconds)&&(plan.currentSeconds??Number.NaN)<=3600?
                "finish-xp":"multipliers",nfLevels:quote.levels,cashLimited:nfCashLimited}),"w");}catch{}

        state.installCountdown=0;state.reservedPurchase=0;writeInstallState(ns,state);
        if(!plan.allow)return {status:"[WORLD DAEMON] "+getPlayerData().skills.hacking+"/"+target+
            " hacking; "+plan.reason+(Number.isFinite(plan.currentSeconds)?"; direct XP ETA "+formatDuration((plan.currentSeconds??Number.NaN)*1000):"")};
        const intent=readResetIntent(ns,resetInfo);
        if(intent&&now-intent.requestedAt<Math.min(900000,120000*2**Math.min(3,Math.max(0,intent.attempts-1))))
            return {status:"[WORLD DAEMON] Waiting for reset retry cooldown."};
        const delay=await shouldDelayAutomatedInstall(ns,resetInfo,status,0,0,true);
        if(delay)return {status:delay};
        if(!useNf&&status.affordable_augs.length>0&&!(await purchaseManagedAugs(ns,state,null,true)))
            return {status:"[WORLD DAEMON] Approved hacking batch purchase failed; retrying."};
        if(!useNf&&!numAugsAwaitingInstall)return {status:"[WORLD DAEMON] No purchased hacking batch to install."};
        return {status:await launchAscendForManagedInstall(ns,status,{...summary,augSummary:
            "[WORLD DAEMON] "+plan.reason+"; "+formatDuration((plan.currentSeconds??Number.NaN)*1000)+" -> "+formatDuration((plan.resetSeconds??Number.NaN)*1000)},
            resetInfo,useNf?quote.levels+nfQueued:0),installing:true};
    }

    const factionWorkIdleStatus = getRecentFactionWorkIdleStatus(ns, resetInfo);
    const inFirstBn9Aug = bitNode == 9 && Math.abs(resetInfo.lastNodeReset - resetInfo.lastAugReset) < 1000;
    let reducedAugReq = Math.floor(getOptions()['reduced-aug-requirement-per-hour'] * (Date.now() - resetInfo.lastAugReset) / 3.6E6);
    if (inFirstBn9Aug)
        reducedAugReq = -2;
    const augsNeeded = bn3FirstInstall ? 1 : Math.max(1, getOptions()['install-at-aug-count'] + sf11Level - reducedAugReq);
    const augsNeededInclNf = bn3FirstInstall ? 1 : Math.max(1, getOptions()['install-at-aug-plus-nf-count'] + sf11Level - reducedAugReq);
    const bn8FrequentInstall = bitNode == 8;
    const bn8TrpReady = status.affordable_augs.includes(augTRP) || status.awaiting_install_augs.includes(augTRP);
    const bn8DaedalusReady = getPlayerData().factions.includes("Daedalus") ||
        (status.installed_count >= getCurrentBitNodeMultipliers().DaedalusAugsRequirement && getPlayerData().skills.hacking >= (2500 * 0.9));
    const bn8RedPillMode = bn8FrequentInstall && !installedAugmentations.includes(augTRP) && (bn8DaedalusReady || bn8TrpReady);
    const soaPriorityMode = bitNode == 3 && getOptions()['purchase-mode'] == "soa-only" && !installedAugmentations.includes(soaWksHarmonizer);
    const cashRootPriorityEligible = bitNode == 3 && status.installed_count_ex_nf > 0;
    const cashRootReady = cashRootPriorityEligible && !installedAugmentations.includes(augCashRoot) &&
        (status.affordable_augs.includes(augCashRoot) || status.awaiting_install_augs.includes(augCashRoot));
    const cashRootGateActive = getOptions()['purchase-mode']==='cashroot-only' && !installedAugmentations.includes(augCashRoot) && !cashRootReady;
    const bn3FirstInstallNfFallback = bn3FirstInstall && status.affordable_count_ex_nf == 0 &&
        status.awaiting_install_count_ex_nf == 0 && (status.affordable_count_nf > 0 || status.awaiting_install_count_nf > 0);

    if (bn8RedPillMode && bn8TrpReady) {
        // Do not buy the Pill here: ascend.js sells stocks, buys the batch most-expensive-first and NeuroFlux,
        // then buys The Red Pill last. Buying it here first installed it alone with $146b still in stocks.
        return { status: await launchAscendForManagedInstall(ns, status, summary, resetInfo, 0, true) };
    }
    if (bn8RedPillMode && getPlayerData().factions.includes("Daedalus") && !bn8TrpReady) {
        const interval = 60 * 1000;
        if (Date.now() - state.lastBn8TrpPurchaseAttempt < interval) {
            writeInstallState(ns, state);
            return { status: `BN8 Red Pill mode: joined Daedalus but "${augTRP}" is not purchased. Waiting before retrying faction-manager purchase.` };
        }
        state.lastBn8TrpPurchaseAttempt = Date.now();
        writeInstallState(ns, state);
        log(ns, `INFO: BN8 Red Pill mode: forcing a faction-manager purchase attempt for "${augTRP}".`, true, 'info');
        await purchaseManagedAugs(ns, state, "no-neuroflux");
        return { status: `BN8 Red Pill mode: forced a purchase attempt for "${augTRP}".` };
    }
    if (cashRootGateActive) {
        state.reservedPurchase = 0;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        return {
            status: `CashRoot priority mode: not buying or installing non-CashRoot augmentation(s). ` +
                `Working toward "${augCashRoot}" from Sector-12 first.` + summary.detailLines.join("")
        };
    }
    if (bn8RedPillMode && status.affordable_count_ex_nf > 0 && !status.affordable_augs.includes(augTRP)) {
        state.reservedPurchase = 0;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        return {
            status: `BN8 Red Pill mode: not buying ${status.affordable_count_ex_nf} non-TRP augmentation(s). ` +
                `Preserving this reset and cash for Daedalus and "${augTRP}". Ready now: ${summary.augSummary}` + summary.detailLines.join("")
        };
    }

    let baseResetStatus = getInstallBatchPlanningStatus(totalCost, summary);
    let resetStatus = baseResetStatus;
    const bn3DaedalusBlockers = getBn3DaedalusBatchBlockers(purchaseableAugs);
    const labyrinthRelic = labyrinthRelicAwaitingInstall(bitNode, installedAugmentations, status.awaiting_install_augs);
    const installTargetReady = !!labyrinthRelic || getOptions()['install-for-augs'].some(a =>
        !(a == augTRP && bn3DaedalusBlockers.length > 0) &&
        (status.affordable_augs.includes(a) || status.awaiting_install_augs.includes(a)));
    if (labyrinthRelic)
        resetStatus = `[LABYRINTH] "${labyrinthRelic}" is queued; installing it unlocks the next darknet labyrinth tier toward "${augTRP}".\n${resetStatus}`;
    const nfLeftoverOnly = !bn3FirstInstallNfFallback; // Standard batching counts unique augmentations.
    let shouldReset = installTargetReady || meetsInstallCount({
        leftoverOnly: nfLeftoverOnly, unique: summary.pendingAugCount, total: summary.pendingAugInclNfCount,
        uniqueThreshold: augsNeeded, totalThreshold: augsNeededInclNf
    });
    let installCountdown = Number(getOptions()['install-countdown']) || 0;

    const progressionOrdinary = ![8, 10].includes(bitNode) &&
        !inFirstBn9Aug && !installedAugmentations.includes(augTRP);

    const progressionPending = new Set(
        [...status.purchased_augs, ...status.affordable_augs]
            .filter(a => a !== strNF && !status.installed_augs.includes(a))
    );

    // A batch that closes the actual invitation count gate is more valuable than ordinary batching.
    const countRoute = progressionOrdinary && usesDaedalusVictoryPriority(bitNode) &&
        !!trp && !getPlayerData().factions.includes("Daedalus") && !installTargetReady;
    const requiredCount = getCurrentBitNodeMultipliers().DaedalusAugsRequirement;
    const eligibility = evaluateDaedalusEligibility({
        installed: new Set(status.installed_augs).size, required: requiredCount,
        skills: getPlayerData().skills, cash: getPlayerData().money, stocks: stockValue
    });
    const countCrossing = countRoute ? daedalusCountCrossing({
        installedNames: status.installed_augs, pendingNames: [...progressionPending], required: requiredCount
    }) : 0;
    if (countRoute && ["join", "liquidate"].includes(eligibility.action)) {
        state.reservedPurchase = 0;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        return { status: "[DAEDALUS ELIGIBILITY] Count and skills ready; preserving cycle for cash/invitation." };
    }

    if (countRoute) {
        const xpHold = evaluateDaedalusXpHold({ now: Date.now(), priorDeadline: state.daedalusXpHoldDeadline,
            action: bitNode===3&&progressionPending.size>0?"skills":eligibility.action, pendingUnique: progressionPending.size });
        if (xpHold.deadline !== state.daedalusXpHoldDeadline) {
            state.daedalusXpHoldDeadline = xpHold.deadline;
            writeInstallState(ns, state);
        }
        if (xpHold.hold) {
            state.reservedPurchase = 0;
            state.installCountdown = 0;
            writeInstallState(ns, state);
            return { status: "[DAEDALUS ELIGIBILITY] Bounded XP rush: " + getPlayerData().skills.hacking +
                "/2500 hacking; reset protection expires in " + formatDuration(xpHold.deadline - Date.now()) + "." };
        }
    }

    // A previously committed install is not a new batch decision. Only resume in the
    // same cycle with a real queued batch, after the existing victory/XP checks above.
    const intent=readResetIntent(ns,resetInfo);
    const intentMinimum = intent?.minimumNeuroFlux || 0;
    const backoff = intent ? Math.min(900000,120000*2**Math.min(3,Math.max(0,intent.attempts-1))) : 0;
    if(intent && !intentMinimum && numAugsAwaitingInstall===0)ns.rm("reset-intent.txt");
    if(intent && numAugsAwaitingInstall>0 && status.awaiting_install_count_nf>=intentMinimum && bitNode!==8 && !inFirstBn9Aug){
        const active=await getNsDataThroughFile(ns,'ns.ps("home").some(p=>p.filename.split("/").pop()==="ascend.js")','/Temp/reset-intent-ascend-active.txt');
        if(active||Date.now()-intent.requestedAt<backoff)return {status:"Committed reset: waiting for ascend handoff/retry cooldown."};
        const delay=await shouldDelayAutomatedInstall(ns,resetInfo,status,0,0,true);
        if(delay)return {status:"Committed reset postponed: "+delay};
        purchaseableAugs=[];purchaseFactionRepCosts=[];
        const queuedStatus=buildAugmentationStatus();
        benchmarkPurchase(ns,"reset_resume",{attempts:intent.attempts,queued:numAugsAwaitingInstall});
        return {status:await launchAscendForManagedInstall(ns,queuedStatus,getPendingAugmentationSummary(queuedStatus),resetInfo,intentMinimum),installing:true};
    }
    // Keep specialist routes, gang batching, explicit priority installs and established economies unchanged.
    const earlyInput = {
        eligible: !countCrossing && progressionOrdinary && usesDaedalusVictoryPriority(bitNode) &&
            !getOptions()['disable-early-cycle-policy'] && !getOptions()['player-in-gang'] && !installTargetReady &&
            !getOptions()['reserving-money-for-daedalus'] && !getPlayerData().factions.includes("Daedalus"),
        installedUnique: new Set(status.installed_augs.filter(a => a !== strNF)).size,
        pendingUnique: progressionPending.size,
        ageMs: Date.now() - resetInfo.lastAugReset
    };
    let earlyCycle = evaluateEarlyCycle(earlyInput);
    if (earlyCycle.decision === "install" && earlyInput.ageMs < earlyCycle.graceUntilMs &&
        !state.companyResetHold) {
        const blocker = getShortRecentFactionRepTargetBlocker(ns, resetInfo);
        // Only wait for a budget-plausible imminent target, not a new long grind.
        const nearTarget = !!blocker && (blocker.status === "complete" ||
            (Number(blocker.etaMs) > 0 && Number(blocker.etaMs) <= 5 * 60000));
        earlyCycle = evaluateEarlyCycle({ ...earlyInput, nearTarget });
        if (earlyCycle.decision === "wait" && blocker) {
            state.reservedPurchase = 0;
            state.installCountdown = 0;
            writeInstallState(ns, state);
            return { status: "[EARLY CYCLE] Waiting briefly for " + blocker.factionName +
                "; fixed grace expires in " + formatDuration(earlyCycle.graceUntilMs - earlyInput.ageMs) +
                ". " + progressionPending.size + " unique augmentations ready." };
        }
    }
    // A fresh Daedalus membership (needs $100b again after any reset) with unowned Daedalus augs outside
    // the batch outranks the 60 min safeguard: BN6.2 joined at 06:42:48 and force-installed 4 augs at 06:42:52.
    // Bounded: the safeguard still fires at 2h.
    const daedalusHold = progressionOrdinary && hasUnclaimedDaedalusAugs(progressionPending);
    const legacyForceDue = progressionOrdinary &&
        Date.now() - resetInfo.lastAugReset >= (daedalusHold ? 120 : 60) * 60000 &&
        progressionPending.size >= 4;
    const forcedInstallMin = countCrossing || (earlyCycle.decision === "install" ? earlyCycle.minUnique : legacyForceDue ? 4 : null);
    const progressionForceDue = forcedInstallMin !== null;
    const adaptive=await evaluateCurrentReset(ns,resetInfo,status,factionWorkIdleStatus);
    if(adaptive.eligible)benchmarkPurchase(ns,"adaptive_reset_evaluation",{...adaptive});
    let earlyInstallReason = countCrossing ? "[DAEDALUS ELIGIBILITY] Batch closes the installed count gate (" +
        new Set(status.installed_augs).size + "/" + requiredCount + "); installing without normal batch delay."
        : earlyCycle.decision === "install"
        ? "[EARLY CYCLE] " + progressionPending.size + " unique augmentations ready; timed minimum " +
            forcedInstallMin + " after " + formatDuration(earlyInput.ageMs) + "."
        : legacyForceDue
            ? "[PROGRESSION] Timed reset safeguard: " + progressionPending.size + " unique augmentations ready."
            : getLongFactionRepGrindEarlyInstallReason(ns, status, summary) ||
                getImpracticalRepBlockedEarlyInstallReason(ns, resetInfo, summary) ||
                (adaptive.install ? "[ADAPTIVE RESET] "+adaptive.reason : null);
    if (earlyInstallReason && (!shouldReset || progressionForceDue || adaptive.install)) {
        shouldReset = true;
        installCountdown = 0;
        resetStatus = `${earlyInstallReason}\n${resetStatus}`;
    }
    // Idle or interrupted faction work alone is not a reason to reset.
    if (bn3FirstInstall) {
        resetStatus = (bn3FirstInstallNfFallback ?
            `BN3 first-install mode: no non-NeuroFlux augmentation is ready; installing maximum affordable NeuroFlux Governor levels instead.` :
            `BN3 first-install mode: installing after exactly one non-NeuroFlux augmentation is ready.`) +
            `\n${resetStatus}`;
        installCountdown = 0;
    }
    if (cashRootReady) {
        resetStatus = `"${augCashRoot}" is ready or awaiting install. Holding it until the normal install policy is ready.\n${resetStatus}`;
    }
    if (soaPriorityMode) {
        resetStatus = `BN3 SoA priority mode: buying/installing "${soaWksHarmonizer}" before CashRoot faction work.\n${resetStatus}`;
        installCountdown = 0;
    }
    if (bn8FrequentInstall && status.affordable_count_ex_nf > 0 && (!bn8RedPillMode || status.affordable_augs.includes(augTRP))) {
        shouldReset = true;
        resetStatus = `BN8 frequent-install mode: buying the current non-NeuroFlux batch immediately before installing.\n${resetStatus}`;
        installCountdown = 0;
    }
    if (bn8FrequentInstall && status.awaiting_install_count > 0 && status.affordable_count_ex_nf == 0 && (!bn8RedPillMode || bn8TrpReady)) {
        shouldReset = true;
        resetStatus = `BN8 frequent-install mode: installing already-purchased augmentations immediately after buying the current non-NeuroFlux batch.\n${resetStatus}`;
        installCountdown = 0;
    } else if (bn8RedPillMode && status.awaiting_install_count > 0 && !bn8TrpReady) {
        state.reservedPurchase = 0;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        return {
            status: `BN8 Red Pill mode: not installing already-purchased non-TRP augmentation(s). ` +
                `Preserving this reset for Daedalus and "${augTRP}". Ready now: ${summary.augSummary}` + summary.detailLines.join("")
        };
    }

    const quickInstallThreshold = getOptions()['player-in-gang'] ? 6 : 4;
    if (!cashRootGateActive && !inFirstBn9Aug && !bn8FrequentInstall &&
        (Date.now() - resetInfo.lastAugReset) < 20 * 60 * 1000 &&
        ((progressionOrdinary || nfLeftoverOnly) ? progressionPending.size : summary.pendingAugInclNfCount) >= quickInstallThreshold) {
        shouldReset = true;
        resetStatus = `We haven't been in this reset for long. We can do a quick reset immediately for a quick stat boost.\n${resetStatus}`;
        if (installCountdown > 30 * 1000 && !getOptions()['player-in-gang'])
            installCountdown = 30 * 1000;
    }

    if (progressionOrdinary && !installTargetReady && !earlyInstallReason &&
        Date.now() - resetInfo.lastAugReset < 60 * 60000 &&
        progressionPending.size < quickInstallThreshold) {
        shouldReset = false;
        state.installCountdown = 0;
    }

    // Post-count BN3: override ordinary count shortcuts with a value/recovery gate.
    const lateBn3=bn3VictoryPreparation(bitNode,new Set(status.installed_augs).size,requiredCount)&&!installTargetReady&&!countCrossing&&progressionOrdinary&&!['cashroot-only','soa-only'].includes(getOptions()['purchase-mode'] ?? '');
    if(lateBn3){
        const names=[...progressionPending];
        const gain=names.reduce((g,name)=>g*bn3ProgressionGain(augmentationData[name]?.stats),1);
        let snap=null;try{snap=JSON.parse(ns.read(infrastructureSnapshotFile)||"null");}catch{}
        const now=Date.now(),age=now-resetInfo.lastAugReset;
        const fresh=snap?.nodeStart===resetInfo.lastNodeReset&&snap?.augStart===resetInfo.lastAugReset&&now-snap.ts>=0&&now-snap.ts<180000;
        const product=(k: string): number=>names.reduce((n,name)=>n*(augmentationData[name]?.stats?.[k]||1),1);
        // Derive effective multiplier from the live stat and XP as a cross-check:
        // player.mults excludes the BitNode hacking penalty.
        const effectiveMult=getPlayerData().mults.hacking*getCurrentBitNodeMultipliers().HackingLevelMultiplier;
        const averageXpRate=age>0?getPlayerData().exp.hacking/(age/1000):0;
        const xpRate=fresh&&snap.xpRate>0?snap.xpRate:averageXpRate;
        // Use a conservative realized cycle-income rate excluding casino and
        // stock cash-flow (liquidation is not profit). Do not count principal twice.
        const sources: Record<string, unknown>={...ns.getMoneySources().sinceInstall};
        const passive=["darknet","hacking","hacknet","corporation","infiltration","gang","work","codingcontract","sleeves"]
            .reduce((n,k)=>n+Math.max(0,Number(sources[k])||0),0);
        const moneyRate=age>0?passive/(age/1000)*.7:0;
        const value=bn3ResetValue({ageMs:age,wealth:getPlayerData().money+stockValue,cost:totalCost,hacking:getPlayerData().skills.hacking,
            queued:status.awaiting_install_count_ex_nf,xp:getPlayerData().exp.hacking,mult:effectiveMult,xpRate,
            levelGain:product("hacking"),expGain:product("hacking_exp"),moneyRate,
            skillReady:eligibility.skillReady,joined:getPlayerData().factions.includes("Daedalus")});
        benchmarkPurchase(ns,'bn3_reset_value',{...value,gain,effectiveMult,names});
        if(!value.allow){state.installCountdown=0;state.reservedPurchase=0;writeInstallState(ns,state);return {status:'[BN3 VICTORY] '+value.reason+'; hacking multiplier gain '+product("hacking").toFixed(3)+'x.'};}
        shouldReset=true;earlyInstallReason='[BN3 VICTORY] '+value.reason;installCountdown=0;
        resetStatus=earlyInstallReason+"; projected hacking multiplier "+product("hacking").toFixed(3)+"x.\n"+baseResetStatus;
    }
    // Repeatable-only installs have their own break-even decision.
    if (nfLeftoverOnly && !installTargetReady && summary.pendingAugCount === 0) shouldReset = false;
    if (!shouldReset && adaptive.eligible && summary.pendingAugCount === 0 && !getOptions()['neuroflux-disabled'] &&
        !getOptions()['omit-aug'].some(aug => aug.replaceAll("_", " ") === strNF) &&
        !installedAugmentations.includes(augTRP) && !daedalus?.joined && getReservedCash() <= 0) {
        const targetEtas = getRecentConcreteFactionRepTargetBlockers(ns, resetInfo, factionWorkIdleStatus)
            .map(target => target.status === "active" && Number(target.etaMs) > 0 ? Number(target.etaMs) : 0);
        const nf = augmentationData[strNF];
        const plan = evaluateNeuroFluxReset({
            ageMs: Date.now() - resetInfo.lastAugReset,
            nextEtaMs: targetEtas.length ? Math.min(...targetEtas) : null,
            queued: status.awaiting_install_count_nf,
            budget: getPlayerData().money + stockValue,
            price: Number(nf?.price), repRequired: Number(nf?.reputation),
            supplierRep: Number(factionData[nf?.getFromJoined() ?? ""]?.reputation),
            queuePriceMultiplier: resetInfo.ownedSF instanceof Map
                ? queuedAugmentationPriceMultiplier(resetInfo.ownedSF.get(11) ?? 0) : getAugCountMultiplier(),
            levelGain: Number(nf?.stats?.['hacking_exp'])
        });
        if (plan.affordable || plan.queued)
            benchmarkPurchase(ns, "adaptive_reset_evaluation", { ...plan, batch: "neuroflux-only", version: factionManagerVersion });
        if (plan.install) {
            if (intent && intentMinimum && Date.now() - intent.requestedAt < backoff)
                return { status: "NeuroFlux reset: waiting for the ascend retry cooldown." };
            const delay = await shouldDelayAutomatedInstall(ns, resetInfo, status, 0, 0, true) ||
                await getCompanyResetHoldReason(ns, state, resetInfo, status, summary, false);
            if (delay) return { status: delay };
            state.reservedPurchase = 0;
            state.installCountdown = 0;
            writeInstallState(ns, state);
            const description = `${plan.queued} queued + ${plan.affordable} affordable NeuroFlux levels; ` +
                `${plan.minimumLevels} needed to cover ${formatDuration(plan.recoveryMs)} estimated recovery.`;
            return { status: await launchAscendForManagedInstall(ns, status, { ...summary, augSummary: description },
                resetInfo, plan.minimumLevels ?? 0), installing: true };
        }
    }
    if (!shouldReset && bn8RedPillMode && !status.affordable_augs.includes(augTRP)) {
        state.reservedPurchase = 0;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        return {
            status: `BN8 Red Pill mode is preserving this reset and cash until "${augTRP}" is affordable or awaiting install. ` +
                `Ready now: ${summary.augSummary}` + summary.detailLines.join("") +
                ` (\`run faction-manager.js --purchase-mode no-neuroflux\` for details)`
        };
    }
    if(adaptive.waitNear && !earlyInstallReason && !installTargetReady && !countCrossing && !progressionForceDue && !bn8FrequentInstall){
        state.reservedPurchase=Math.max(0,totalCost);
        state.installCountdown=0;
        writeInstallState(ns,state);
        return {status:"[ADAPTIVE RESET] "+adaptive.reason};
    }
    if (!shouldReset) {
        state.reservedPurchase = 0;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        if (bn3DaedalusBlockers.length > 0)
            return {
                status: `BN3 Daedalus batch mode: ${status.awaiting_install_augs.includes(augTRP) ? `"${augTRP}" is awaiting install, but ` : ''}` +
                    `higher-rep/price Daedalus target(s) remain: ${formatAugList(bn3DaedalusBlockers)}. ` +
                    `Continuing faction work instead of buying/installing "${augTRP}" early.`
            };
        if (bn8FrequentInstall)
            return {
                status: `BN8 frequent-install mode is waiting for an affordable or purchased non-NeuroFlux augmentation. ` +
                    `Ready now: ${summary.augSummary}` + summary.detailLines.join("") +
                    ` (\`run faction-manager.js --purchase-mode no-neuroflux\` for details)`
            };
        return {
            status: `Currently at ${formatDuration(Date.now() - resetInfo.lastAugReset)} since last aug. ` +
                `Waiting for ${augsNeeded} new augs (or ${augsNeededInclNf} including NeuroFlux levels) before installing.` +
                `\nReady now: ${summary.augSummary}` + summary.detailLines.join("") +
                ((status.affordable_count_ex_nf + status.affordable_count_nf) == 0 ? '' : `\n  Total Cost to buy remaining affordable augs: ${formatMoney(totalCost)}`) +
                `\n  ${getCashStocksBudgetStatus()}` +
                `\n  ${getNextConcreteAugBlockerStatus(ns)}` +
                ` (\`run faction-manager.js\` for details)`
        };
    }

    const delayReason = await shouldDelayAutomatedInstall(ns, resetInfo, status,
        progressionForceDue ? Math.min(augsNeeded, forcedInstallMin) : augsNeeded, augsNeededInclNf,
        !!earlyInstallReason);
    if (delayReason) {
        state.reservedPurchase = 0;
        writeInstallState(ns, state);
        return { status: delayReason };
    }

    const deferredTopUps=(adaptive.install||usesDaedalusVictoryPriority(bitNode))&&!["cashroot-only","soa-only"].includes(getOptions()['purchase-mode'] ?? "");
    const addedConcrete = deferredTopUps?0:appendAffordableConcreteAugsForInstallBatch(ns);
    const addedNf = bn3FirstInstallNfFallback ? appendAffordableNeuroFluxForInstallBatch(ns) : 0;
    if (addedConcrete > 0 || addedNf > 0) {
        const refreshedStatus = buildAugmentationStatus();
        const refreshedSummary = getPendingAugmentationSummary(refreshedStatus);
        status.affordable_augs = refreshedStatus.affordable_augs;
        status.affordable_count = refreshedStatus.affordable_count;
        status.affordable_count_nf = refreshedStatus.affordable_count_nf;
        status.affordable_count_ex_nf = refreshedStatus.affordable_count_ex_nf;
        status.total_rep_cost = refreshedStatus.total_rep_cost;
        status.total_aug_cost = refreshedStatus.total_aug_cost;
        summary.pendingAugCount = refreshedSummary.pendingAugCount;
        summary.pendingNfCount = refreshedSummary.pendingNfCount;
        summary.pendingAugInclNfCount = refreshedSummary.pendingAugInclNfCount;
        summary.augSummary = refreshedSummary.augSummary;
        summary.detailLines = refreshedSummary.detailLines;
    }
    const finalTotalCost = status.total_rep_cost + status.total_aug_cost;
    const finalBaseResetStatus = getInstallBatchPlanningStatus(finalTotalCost, summary);
    if (resetStatus.includes(baseResetStatus))
        resetStatus = resetStatus.replace(baseResetStatus, finalBaseResetStatus);
    baseResetStatus = finalBaseResetStatus;
    const nfRepTopUpBlocker = bn3FirstInstallNfFallback && !earlyInstallReason ? getInstallBatchNeuroFluxRepTopUpBlocker() : null;
    if (nfRepTopUpBlocker) {
        state.reservedPurchase = finalTotalCost;
        state.installCountdown = 0;
        writeInstallState(ns, state);
        return {
            status: `Waiting for short ${strNF} reputation top-up before installing current batch. ` +
                `${nfRepTopUpBlocker.faction} has ${formatNumberShort(nfRepTopUpBlocker.currentRep)}/${formatNumberShort(nfRepTopUpBlocker.nextRep)} rep ` +
                `(missing ${formatNumberShort(nfRepTopUpBlocker.repGap)}, cap ${formatNumberShort(maxInstallBatchNeuroFluxRepTopUp)}); ` +
                `next level costs ${formatMoney(nfRepTopUpBlocker.nextCost)} with ${formatMoney(nfRepTopUpBlocker.remainingBudget)} remaining budget. ` +
                `Ready now: ${summary.augSummary}` + summary.detailLines.join("")
        };
    }

    if (state.reservedPurchase < finalTotalCost) {
        if (state.reservedPurchase == 0)
            state.installCountdown = Date.now() + (bn8FrequentInstall ? 0 : installCountdown);
        else if (!progressionOrdinary && addedConcrete == 0 && addedNf == 0 && !status.affordable_augs.includes(augTRP) && !status.awaiting_install_augs.includes(augTRP)) {
            state.installCountdownResets++;
            const newCountdown = Date.now() + Math.max(10 * 1000,
                installCountdown * (1 - (state.installCountdownResets / augsNeededInclNf)));
            if (newCountdown > state.installCountdown)
                state.installCountdown = newCountdown;
        }
        state.reservedPurchase = finalTotalCost;
        writeInstallState(ns, state);
    }
    if (!progressionForceDue && !adaptive.install && state.installCountdown > Date.now()) {
        resetStatus += `\n  Waiting for ${formatDuration(installCountdown)} (--install-countdown) ` +
            `to elapse before we install, in case we're close to being able to purchase more augmentations...`;
        ns.toast(`Heads up: faction-manager plans to reset in ${formatDuration(state.installCountdown - Date.now())}`, 'info');
        writeInstallState(ns, state);
        return { status: resetStatus, install_countdown: state.installCountdown };
    }
    const companyHoldReason = await getCompanyResetHoldReason(ns, state, resetInfo, status, summary, installTargetReady || countCrossing > 0 || (lateBn3 && shouldReset));
    if (companyHoldReason) {
        // Keep the selected augmentation budget reserved, but keep all normal progression running.
        state.reservedPurchase = finalTotalCost;
        writeInstallState(ns,state);
        return { status: companyHoldReason + "\n" + resetStatus };
    }
    await ns.write("reserve.txt", "0", "w");
    if ((status.affordable_count_ex_nf + status.affordable_count_nf) > 0) {
        log(ns, `INFO: Buying the selected augmentation batch immediately before install handoff.`, true, 'info');
        const purchaseSucceeded = await purchaseManagedAugs(ns, state, bn8FrequentInstall ? "no-neuroflux" : null,
            !!earlyInstallReason);
        if (!purchaseSucceeded)
            return { status: `Augmentation purchase batch failed or was only partially purchased. Not installing; faction-manager will retry after the next refresh.` };
    }
    if (countCrossing && new Set(ownedAugmentations).size < requiredCount)
        return { status: "[DAEDALUS ELIGIBILITY] Purchased batch did not reach the count gate; retrying later." };
    if (progressionForceDue) {
        const actual = new Set(ownedAugmentations.filter(a =>
            a !== strNF && !installedAugmentations.includes(a)));

        if (actual.size < forcedInstallMin) return {
            status: "[PROGRESSION] Only " + actual.size +
                " unique augmentations purchased; retrying later."
        };
    }

    return { status: await launchAscendForManagedInstall(ns, status, summary, resetInfo), installing: true };
}

/** Ram-dodge getting updated player info.
 * @param {NS} ns
 * @returns {Promise<Player>} */
async function getPlayerInfo(ns: NS): Promise<PlayerSnapshot> {
    return getNsDataValidated(ns, `ns.getPlayer()`, null, parsePlayerSnapshot);
}

/** @param {NS} ns
 *  @returns {Promise<GangGenInfo|boolean>} Gang information, if we're in a gang, or False */
async function getGangInfo(ns: NS): Promise<{ faction: string } | false> {
    return await getNsDataValidated(ns, 'ns.gang.inGang() ? ns.gang.getGangInformation() : false', '/Temp/gang-stats.txt', (value) => {
        if (value === false) return false;
        if (!isRecord(value) || typeof value['faction'] !== 'string') throw new Error('The dynamic gang snapshot has an invalid shape.');
        return { faction: value['faction'] };
    });
}

// Helper function to make multi names shorter for display in a table
function shorten(mult: string): string {
    return mult.replace("_mult", "").replace("company", "cmp").replace("faction", "fac").replace("money", "$").replace("crime", "crm")
        .replace("agility", "agi").replace("strength", "str").replace("charisma", "cha").replace("defense", "def").replace("dexterity", "dex").replace("hacking", "hack")
        .replace("hacknet_node", "hn").replace("bladeburner", "bb").replace("stamina", "stam")
        .replace("success_chance", "success").replace("success", "prob").replace("chance", "prob");
}

// Helper function to take a shortened multi name provided by the user and map it to a real multi
function unshorten(strMult: string): string {
    if (!strMult) return strMult;
    if (stat_multis.includes(strMult)) return strMult; // They just omitted the "_mult" suffix shared by all
    if (stat_multis.includes(strMult.replace("_mult", ""))) return strMult.replace("_mult", ""); // _mult suffix no longer appears
    if (stat_multis.includes(strMult.replace("_level", ""))) return strMult.replace("_level", ""); // Users can explicitly request just the base mult (and not all mults that include it) by specifying the _level suffix
    if (strMult == "*") return "hacking"; // Default if no one stat was provided (* is the wildcard)
    let match = stat_multis.find(m => m == strMult || shorten(m) == strMult) || // Match exactly on the short-form of a multiplier
        stat_multis.find(m => m.startsWith(strMult)) || // Otherwise match on the first multiplier that starts with the provided string
        stat_multis.find(m => m.includes(strMult)); // Otherwise match on the first multiplier that contains the provided string
    if (match !== undefined) return match;
    throw `The specified stat name '${strMult}' does not match any of the known stat names: ${stat_multis.join(', ')}`;
}

let factionSortOrder = (a: FactionData, b: FactionData) => factionSortValue(a) - factionSortValue(b);
let factionSortValue = (faction: FactionData | string): number => {
    const factionName = typeof faction === "string" ? faction : faction.name;
    let preferredIndex = factionNames.indexOf(factionName);
    return preferredIndex == -1 ? 99 : preferredIndex;
};

/** Ram-dodging helper, runs a command for all items in a list and returns a dictionary.
 * @returns {string} */
const dictCommand = (command: string): string => `Object.fromEntries(ns.args.map(o => [o, ${command}]))`;

/** Get a dictionary from retrieving the same infromation for every server name
 * @param {NS} ns
 * @param {any[]} listItems
 * @returns {Promise<{[k: string]: any}>} */
async function getSingularityDict<T>(ns: NS, command: string, listItems: string[], parseValue: (value: unknown) => T): Promise<Record<string, T>> {
    return await getNsDataValidated(ns, dictCommand(`ns.singularity.${command}(o)`),
        `/Temp/singularity-${command}-all.txt`, (value) => {
            if (!isRecord(value)) throw new Error(`The dynamic ${command} result must be a record.`);
            return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, parseValue(entry)]));
        }, listItems);
}

/** @param {NS} ns
 * @param {string[]} factionsToOmit **/
async function updateFactionData(ns: NS, factionsToOmit: string[]): Promise<void> {
    // Gather a list of all faction names to collect information about. Start with any player joined and invited factions
    const invitations = await getNsDataValidated(ns, 'ns.singularity.checkFactionInvitations()', '/Temp/ns-singularity-checkFactionInvitations.txt', parseStringArray);
    factionNames = joinedFactions.concat(invitations);
    // Add in factions the user hasn't seen. All factions by default, or a small subset of easy-access factions if --hide-locked-factions is set
    factionNames.push(...(getOptions()['hide-locked-factions'] ? easyAccessFactions : allFactions).filter(f => !factionNames.includes(f)));
    // Unless "all factions" is requested, omit factions that are in no way accessible on this reset
    if (!getOptions().all) {
        if (!(13 in effectiveSourceFiles)) factionsToOmit.push("Church of the Machine God");
        if (!(6 in effectiveSourceFiles || 7 in effectiveSourceFiles)) factionsToOmit.push("Bladeburners");
    }
    // Finally, remove all factions marked as omitted
    log(ns, `We "know" about ${factionNames.length} factions, and will omit ${factionsToOmit.length} of them.`);
    factionNames = factionNames.filter(f => !factionsToOmit.includes(f));
    // Force-feed typescript information about the type of these dictionaries retrieved via ram-dodging
    const dictFactionAugs = await getSingularityDict(ns, 'getAugmentationsFromFaction', factionNames, parseStringArray);
    const dictFactionReps = await getSingularityDict(ns, 'getFactionRep', factionNames, parseFiniteNumber);
    const dictFactionFavors = await getSingularityDict(ns, 'getFactionFavor', factionNames, parseFiniteNumber);
    if (joinedFactions.includes("Bladeburners") && (bitNode == 7 || 7 in effectiveSourceFiles)) {
        try {
            bladeburnerRank = await getNsDataValidated(ns,
                `ns.bladeburner.inBladeburner() ? ns.bladeburner.getRank() : null`,
                '/Temp/facman-bladeburner-rank.txt', parseNumberOrNull);
        } catch { bladeburnerRank = null; }
    }

    // Need information about our gang to work around a TRP bug - gang faction appears to have it available, but it's not (outside of BN2)
    const gangOffers = gangFaction ? dictFactionAugs[gangFaction] : undefined;
    if (gangFaction && bitNode != 2 && gangOffers)
        dictFactionAugs[gangFaction] = gangOffers.filter(a => a != "The Red Pill");
    // Non-WKS SoA offers use the separate live-price surplus/harvest paths, not the generic reset planner.
    const soaOffers = dictFactionAugs[shadowsOfAnarchy];
    if (soaOffers)
        dictFactionAugs[shadowsOfAnarchy] = soaOffers.filter(a => a == soaWksHarmonizer);

    factionData = Object.fromEntries(factionNames.map(faction => [faction, new FactionData(
        faction, invitations.includes(faction), joinedFactions.includes(faction), dictFactionReps[faction] ?? 0,
        dictFactionFavors[faction] ?? Number.NaN, dictFactionAugs[faction] ?? []
    )]));
}

/** Custom class with all faction data we care to gather, plus some helper functions. */
class FactionData {
    name: string;
    invited: boolean;
    joined: boolean;
    reputation: number;
    favor: number;
    augmentations: string[];
    /** @param {string} faction The faction name
     * @param {boolean} invited Whether we have an invitation to this faction 
     * @param {boolean} joined Whether we have an already joined this faction 
     * @param {number} factionRep The amount of reputation we have with this faction
     * @param {number} factionFavor The amount of faction favour we have with this faction
     * @param {string[]} augmentationNames The names of all augmentations offered by this faction **/
    constructor(faction: string, invited: boolean, joined: boolean, factionRep: number, factionFavor: number, augmentationNames: string[]) {
        this.name = faction;
        this.invited = invited;
        this.joined = joined;
        this.reputation = factionRep || 0;
        this.favor = factionFavor;
        this.augmentations = augmentationNames;
    }
    /** @param {boolean} includeNf Whether to include NeuroFlux (generally offered by all factions) in the list of augmentations offered.
     * @returns {string[]} A list of augmentations we don't own that are offered by this faction */
    unownedAugmentations(includeNf = false): string[] {
        return this.augmentations.filter(aug => !simulatedOwnedAugmentations.includes(aug) && (aug != strNF || includeNf))
    }
    /** @returns {number} The most cost (monetary) of the most expensive augmentation offered by this faction. */
    mostExpensiveAugCost(): number {
        return this.augmentations.map(augName => augmentationData[augName]).filter((aug): aug is AugmentationData => aug !== undefined)
            .reduce((max, aug) => Math.max(max, aug.price), 0)
    }
    /** @returns {Map<string, AugmentationData>}  */
    totalUnownedMults(): Map<string, number> {
        const result = new Map<string, number>();
        for (const augName of this.unownedAugmentations()) {
            const aug = augmentationData[augName];
            if (!aug) continue;
            for (const stat of Object.keys(aug.stats)) {
                const previous = Reflect.get(result, stat);
                Reflect.set(result, stat, ((typeof previous === 'number' ? previous : 1) * Number(aug.stats[stat])));
            }
        }
        return result;
    }
}

/** Updates the global "augmentationData" property with information about every augmentation.
 * @param {NS} ns **/
async function updateAugmentationData(ns: NS): Promise<void> {
    const augmentationNames = [...new Set(Object.values(factionData).flatMap(f => f.augmentations))]; // augmentations.slice();
    const dictAugRepReqs = await getSingularityDict(ns, 'getAugmentationRepReq', augmentationNames, parseFiniteNumber);
    const dictAugPrices = await getSingularityDict(ns, 'getAugmentationPrice', augmentationNames, parseFiniteNumber);
    const dictAugStats = await getSingularityDict(ns, 'getAugmentationStats', augmentationNames, parseNumberRecord);
    const dictAugPrereqs = await getSingularityDict(ns, 'getAugmentationPrereq', augmentationNames, parseStringArray);
    // Create a new dictionary of augmentation data by augmentation name
    augmentationData = Object.fromEntries(augmentationNames.map(aug => [aug, new AugmentationData(
        aug, dictAugRepReqs[aug] ?? Number.NaN, dictAugPrices[aug] ?? Number.NaN, dictAugStats[aug] ?? {}, dictAugPrereqs[aug] ?? []
    )]));
    /** Helper function which will propagate the "desired" (priority) status to any dependencies of desired augs.
     * Note when --all mode is not enabled, it's possible some prereqs will be missing from our list
     * @param {AugmentationData} aug */
    function propagateDesired(aug: AugmentationData): void {
        if (!aug.desired || !aug.prereqs) return;
        aug.prereqs.forEach(prereqName => {
            let pa = augmentationData[prereqName];
            if (!pa) return log(ns, `WARNING: Missing info about aug ${aug.name} prerequisite ${prereqName}. We likely don't have access.`);
            if (pa.owned) return;
            if (!pa.desired) {
                log(ns, `INFO: Promoting aug "${prereqName}" to "desired" status, because desired aug "${aug.name}" depends on it.`);
                pa.desired = true;
            } // Also propagate the "priority" status to any dependencies of priority augs (dependency must be made a higher priority)
            if (priorityAugs.includes(aug.name) && !priorityAugs.includes(prereqName)) {
                log(ns, `INFO: Promoting aug "${prereqName}" to "priority" status, because priority aug "${aug.name}" depends on it.`, true);
                priorityAugs.splice(priorityAugs.indexOf(aug.name), 0, prereqName);
            }
            propagateDesired(pa); // Recurse on any nested prerequisites of this prerequisite aug.
        })
    }
    const allAugmentations = Object.values(augmentationData);
    allAugmentations.forEach(a => propagateDesired(a));
    // Prepare a collection of all augmentations' statistics
    allAugStats = allAugmentations.flatMap(aug => Object.keys(aug.stats)).filter((v, i, a) => a.indexOf(v) === i).sort();
}

/** Helper function to determine if the specified stat matches one of the requested desired stats.
 * @param {string} stat_name The name of the player multiplier affected */
function isStatDesired(stat_name: string): boolean {
    return desiredStatsFilters.includes('*') || desiredStatsFilters.includes('_') || // Wildcards - if all stats are desired, always return true (_ is for backwards compatibility when all stat names ended with '_mult')
        desiredStatsFilters.some(filter => stat_name.includes(filter) || // A stat is desired if any "desired stat" string appears anywhere in the stat name
            stat_name == filter.replace("_level", "")); // Users can explicitly request just the base mult (and not all mults that include it as a substring) by specifying the _level suffix
}

/** Custom class with all augmentation data we care to gather, plus some helper functions. */
class AugmentationData {
    name: string;
    displayName: string;
    owned: boolean;
    reputation: number;
    price: number;
    stats: Record<string, number>;
    prereqs: string[];
    desired: boolean;
    getFromAny: string;
    /** @param {string} aug The augmentation name
     * @param {number} reputationRequirement The required reputation to unlock this augmentation (it's the same for all factions that carry it)
     * @param {number} price The cost (money) of this augmentation
     * @param {Multipliers} augmentationStats The stats granted if this augmentation is installed.
     * @param {string[]} augmentationPrereqs The names of all augmentations which must be installed before this one. **/
    constructor(aug: string, reputationRequirement: number, price: number, augmentationStats: Record<string, number>, augmentationPrereqs: string[]) {
        this.name = aug;
        this.displayName = aug;
        this.owned = simulatedOwnedAugmentations.includes(aug);
        this.reputation = reputationRequirement;
        this.price = price;
        /** The stats for this augmentation, except that all properties with a value of 1.0 have been stripped out. @type {Multipliers} */
        this.stats = Object.fromEntries(Object.entries(augmentationStats).filter(([k, v]) => v != 1));
        this.prereqs = [...new Set([...(augmentationPrereqs || []), ...(hiddenAugmentationPrereqs[aug] || [])])];
        this.desired = desiredAugs.includes(aug) || // Mark as "desired" augs explicitly requested, or those with stats in the 'stat-desired' command line options
            desiredStatsFilters.includes('*') || desiredStatsFilters.includes('_') || // Wildcards - all stats are desired (_ is for backwards compatibility when all stat names ended with '_mult')
            Object.keys(this.stats).some(stat => isStatDesired(stat));
        // Get the name of the "most-early-game" faction from which we can buy this augmentation. Estimate this by cost of the most expensive aug the offer
        this.getFromAny = factionNames.map(f => factionData[f]).filter((f): f is FactionData => f !== undefined)
            .sort((a, b) => Number(a.mostExpensiveAugCost) - Number(b.mostExpensiveAugCost))
            .filter(f => f.augmentations.includes(aug))[0]?.name ?? "(unknown)";
    }
    /** @returns {FactionData[]} A list of joined factions that have this augmentation */
    joinedFactionsWithAug(): FactionData[] {
        return factionNames.map(f => factionData[f]).filter((f): f is FactionData => f !== undefined)
            .filter(f => f.joined && f.augmentations.includes(this.name));
    }
    /** @returns {boolean} Whether there is some joined faction which already has enough reputation to buy this augmentation */
    canAfford(): boolean {
        return this.joinedFactionsWithAug().some(f => f.reputation >= this.reputation);
    }
    /** @returns {boolean} Whether this augmentation can be unlocked with a donation in the current automation path. */
    canAffordWithDonation(): boolean {
        return shouldAllowDonationForAug(this) && this.joinedFactionsWithAug().some(f => canDonateToFaction(f));
    }
    /** @returns {string} Get the name of the joined faction from which we should purchase this augmentation. */
    getFromJoined(): string | undefined {
        // For most augmentations, choose to get the augmentation from the faction requiring the lowest cost 
        const augFactions = this.joinedFactionsWithAug();
        if (this.name != strNF)
            return (augFactions.filter(f => f.reputation >= this.reputation)[0] || // Any faction we can buy it from
                (shouldAllowDonationForAug(this) ? augFactions.filter(f => canDonateToFaction(f))
                    .sort((a, b) => getReqDonationForAug(this, a) - getReqDonationForAug(this, b))[0] : null) ||
                augFactions.sort((a, b) => b.reputation - a.reputation)[0] || // Faction we are closest to being able to get it from (most rep)
                augFactions[0])?.name; // First faction in our faction list order (which should be ordered by priority)

        return augFactions.sort((a, b) => b.reputation - a.reputation)[0]?.name;
    }
    /** @returns {string} A formatted row of information for this augmentation */
    toString(): string {
        const factionColWidth = 16, augColWidth = 40, statsColWidth = 60;
        const statKeys = Object.keys(this.stats);
        const statsString = `Stats:${statKeys.length.toFixed(0).padStart(2)}` + (statKeys.length == 0 ? '' : (` { ` +
            // Display a summary of stats (capped at a maximum length). Prioritize showing desired stats, then those with the largest mult
            statKeys.sort((a, b) => (Number(isStatDesired(b)) - Number(isStatDesired(a))) ||
                (Number(this.stats[b]) - Number(this.stats[a])))
                .map(prop => shorten(prop) + ': ' + Math.round((Number(this.stats[prop]) + Number.EPSILON) * 100) / 100).join(', ') + ` }`));
        const factionName = this.getFromJoined() || this.getFromAny;
        const fCreep = Math.max(0, factionName.length - factionColWidth);
        const budget = Math.max(0, getPlayerData().money + stockValue - getReservedCash());
        const augNameShort = this.displayName.length <= (augColWidth - fCreep) ? this.displayName :
            `${this.displayName.slice(0, Math.ceil(augColWidth / 2 - 3 - fCreep))}...${this.displayName.slice(this.displayName.length - Math.floor(augColWidth / 2))}`;
        return `${this.desired ? '*' : ' '} Price: ${formatMoney(this.price, 4).padEnd(7)} ${this.price <= budget ? '✓' : '✗'}  ` +
            `Rep: ${formatNumberShort(this.reputation, 4).padEnd(6)} ${this.canAfford() ? '✓' : this.canAffordWithDonation() ? '$' : '✗'}  ` +
            `Faction: ${factionName.padEnd(factionColWidth)}  Aug: ${augNameShort.padEnd(augColWidth - fCreep)}  ` +
            `${statsString.length <= statsColWidth ? statsString : (statsString.substring(0, statsColWidth - 4) + '... }')}`;
    }
}

/** Helper function to join any factions we have an invite to, and which have augmentations we want.
 * @param {NS} ns
 * @param {string[]} forceJoinFactions A list of factions to join even if they have no remaining augmentations. **/
async function joinFactions(ns: NS, forceJoinFactions: string[]): Promise<number> {
    let manualJoin = ["Sector-12", "Chongqing", "New Tokyo", "Ishima", "Aevum", "Volhaven"];
    // If we have already joined one of the "precluding" factions, we are free to join the remainder
    if (joinedFactions.some(f => manualJoin.includes(f)))
        manualJoin = [];
    // Collect the set of augmentations we already have access to given the factions we've joined
    const accessibleAugmentations = new Set(joinedFactions.flatMap(fac => factionData[fac]?.augmentations ?? []));
    log(ns, `${accessibleAugmentations.size} augmentations are already accessible from our ${joinedFactions.length} joined factions.`);
    // Check for faction invitations
    const invitations = Object.values(factionData).filter(f => f.invited);
    log(ns, `Outstanding invitations from ${invitations.length} factions: ${JSON.stringify(invitations.map(f => f.name))}`);
    let joined = 0;
    // Join all factions with remaining augmentations we care about
    for (const faction of invitations.sort(factionSortOrder)) {
        let unownedAugs = faction.unownedAugmentations(true); // Filter out augmentations we've already purchased
        let newAugs = unownedAugs.filter(aug => !accessibleAugmentations.has(aug)); //  Filter out augmentations we can purchase from another faction we've already joined
        let desiredAugs = newAugs.filter(aug => augmentationData[aug]?.desired ?? false); //  Filter out augmentations we have no interest in
        log(ns, `${faction.name} has ${faction.augmentations.length} augs, ${unownedAugs.length} unpurchased, ${newAugs.length} not offered by joined factions, ` +
            `${desiredAugs.length} with desirable stats` + (desiredAugs.length == 0 ? ' (not joining)' : `: ${JSON.stringify(desiredAugs)}`));
        if (desiredAugs.length == 0 && !forceJoinFactions.includes(faction.name)) continue;
        if (manualJoin.includes(faction.name) && !forceJoinFactions.includes(faction.name))
            log(ns, `INFO: You have an invite from faction ${faction.name}, but it will not be automatically joined, ` +
                `because this would prevent you from joining some other factions.`, printToTerminal, printToTerminal ? 'info' : undefined);
        else {
            log(ns, `Joining faction ${faction.name} which has ${desiredAugs.length} desired augmentations: ${desiredAugs}`);
            let response;
            if (response = await getNsDataThroughFile(ns, `ns.singularity.joinFaction(ns.args[0])`, null, [faction.name])) {
                faction.joined = true;
                faction.augmentations.forEach(aug => accessibleAugmentations.add(aug));
                joinedFactions.push(faction.name);
                log(ns, `SUCCESS: Joined faction ${faction.name} (Response: ${response})`, true, 'success');
                joined++;
            } else
                log(ns, `ERROR: Error joining faction ${faction.name}. Response: ${response}`, false, 'error');
        }
    }
    return joined;
}

/** @param {AugmentationData[]} augPurchaseOrder The augmentations we wish to purchase in order of purchase.
 * @returns The total cost of purchasing all these augmentations in the specified order */
let getTotalCost = (augPurchaseOrder: AugmentationData[]): number => {
    if (augCountMult === null) throw new Error('Augmentation price scaling is not initialized.');
    return getAugmentationPurchaseTotalCost(augPurchaseOrder, getAugCountMultiplier());
};

/** Sort augmentations such that high-rep/high-price targets are first, except when there are prerequisites to worry about
 * @param {NS} ns
 * @param {AugmentationData[]} augs augmentations to sort
 * @returns {AugmentationData[]} The input array of augs, which were sorted in place */
function sortAugs(ns: NS, augs: AugmentationData[] = []): AugmentationData[] {
    const result = sortAugmentationsInPurchaseOrder(augs, bitNode, strNF, simulatedOwnedAugmentations);
    if (result.unresolved.length > 0)
        log(ns, `WARNING: Could not find any augmentation with satisfied prerequisites while sorting purchase order. Keeping remaining order as-is.`);
    return result.augmentations;
}

function getPurchaseOrderPrereqIssues(augs: AugmentationData[], ownedNames: string[] = simulatedOwnedAugmentations) {
    return findPurchaseOrderPrereqIssues(augs, ownedNames, strNF);
}

function formatPrereqIssues(issues: ReturnType<typeof getPurchaseOrderPrereqIssues>, limit = 5): string {
    return formatPurchaseOrderPrereqIssues(issues, limit);
}

function normalizePurchaseOrderPrereqs(ns: NS, augs: AugmentationData[], context: string, terminal = false): AugmentationData[] {
    const filtered = sortAugs(ns, filterMissingPrereqs(ns, augs.slice()));
    const removed = augs.filter(aug => !filtered.includes(aug));
    if (removed.length > 0)
        log(ns, `WARNING: Removed ${removed.length} augmentation(s) from ${context} because their prerequisites are no longer in the purchase order: ` +
            `${formatAugList(removed, 8)}.`, terminal, terminal ? 'warning' : undefined);
    const issues = getPurchaseOrderPrereqIssues(filtered);
    if (issues.length > 0)
        log(ns, `WARNING: ${context} still has invalid prerequisite order after sorting: ${formatPrereqIssues(issues)}.`,
            terminal, terminal ? 'warning' : undefined);
    return filtered;
}

/** @param {AugmentationData[]} sortedAugs */
function getAffordablePrefixByPurchaseOrder(sortedAugs: AugmentationData[], budget: number): AugmentationData[] {
    return getAffordablePrefixByPurchaseOrderPolicy(sortedAugs, budget, getAugCountMultiplier());
}

function shouldDemoteTrpPriorityForBn3DaedalusBatch(augs: AugmentationData[]): boolean {
    const daedalus = factionData["Daedalus"];
    const trp = augmentationData[augTRP];
    return shouldDemoteRedPillBudgetPriority({
        bitNode,
        redPillInstalled: installedAugmentations.includes(augTRP),
        daedalusJoined: !!daedalus?.joined,
        redPillName: augTRP,
        redPill: trp,
        plannedAugmentations: augs,
        isDaedalusBatchTarget: isBn3DaedalusBatchTarget,
    });
}

function getBudgetProtectedPriorityAugs(augs: AugmentationData[]): string[] {
    const demoteTrp = shouldDemoteTrpPriorityForBn3DaedalusBatch(augs);
    return priorityAugs.filter(name => !(demoteTrp && name == augTRP));
}

function getBudgetDropCandidate(augs: AugmentationData[]): AugmentationData | null {
    const neuroFlux = augs.filter(a => a.name == strNF).slice().sort((a, b) => b.price - a.price)[0];
    if (neuroFlux) return getAugmentationBudgetDropCandidate(augs, [], strNF);
    const late = bn3VictoryPreparation(bitNode, new Set(installedAugmentations).size, bitNodeMults?.DaedalusAugsRequirement ?? Number.NaN);
    return getAugmentationBudgetDropCandidate(augs, getBudgetProtectedPriorityAugs(augs), strNF,
        late ? (a: AugmentationData) => Math.log(bn3ProgressionGain(a.stats)) / Math.max(1, a.price) : null);
}

/** @param {NS} ns
 * @param {string[]} ignoredAugs a list of augmentation names to ignore
 * Display all information about all augmentations, including lists of available / desired / affordable augmentations in their optimal purchase order.  */
async function manageUnownedAugmentations(ns: NS, ignoredAugs: string[]): Promise<void | string> {
    const reqDaedalusAugs = getCurrentBitNodeMultipliers().DaedalusAugsRequirement;
    let outputRows = [`Currently have ${ownedAugmentations.length}/${reqDaedalusAugs} Augmentations required for Daedalus.`];
    const unownedAugs = Object.values(augmentationData).filter(aug => (!aug.owned || aug.name == strNF) && !ignoredAugs.includes(aug.name));
    if (unownedAugs.length == 0) return log(ns, `All ${Object.keys(augmentationData).length} augmentations are either owned or ignored!`, printToTerminal)
    let unavailableAugs = unownedAugs.filter(aug => aug.getFromJoined() == null);
    let availableAugs = unownedAugs.filter(aug => aug.getFromJoined() != null);
    // List unavailable augs only if there are none available, or if the user specifically requested to see this list.
    if (availableAugs.length == 0 || unavailableAugs.length > 0 && getOptions()['show-unavailable-aug-purchase-order'])
        await manageFilteredSubset(ns, outputRows, 'Unavailable', unavailableAugs, true, false);
    // Prepare and display a little legend of what symbols in our augmentation list mean
    const legendTitle = 'Optimized Purchase Order Legend';
    outputRows.push(legendTitle, '-'.repeat(legendTitle.length), "✓  Can afford", "$  Can donate for Red Pill rep", "✗  Cannot afford",
        `*  Desired aug/stats (${desiredStatsFilters.join(", ")})`, '-'.repeat(legendTitle.length));
    const countAvailable = availableAugs?.length || 0; // Get a count of available augs (including NF) to determine whether to prepare a purchase order
    // Display available augs. We use the return value to "lock in" the new sort order. If enabled, subsequent tables are displayed if the filtered sort order changes.
    availableAugs = ignorePlayerData ? unavailableAugs : // Note: We omit NF from available augs here because as many as we can afford are added at the end.
        await manageFilteredSubset(ns, outputRows, 'Available', availableAugs.filter(aug => aug.name != strNF), true);
    if (countAvailable > 0) {
        let augsWithRep = availableAugs.filter(aug => aug.canAfford() || aug.canAffordWithDonation());
        let desiredAugs = availableAugs.filter(isPurchaseTargetAug);
        if (augsWithRep.length > desiredAugs.length) {
            augsWithRep = await manageFilteredSubset(ns, outputRows, 'Within Rep', augsWithRep)
            desiredAugs = await manageFilteredSubset(ns, outputRows, 'Desired', desiredAugs);
        } else {
            desiredAugs = await manageFilteredSubset(ns, outputRows, 'Desired', desiredAugs);
            augsWithRep = await manageFilteredSubset(ns, outputRows, 'Within Rep', augsWithRep);
        }
        let accessibleAugs = await manageFilteredSubset(ns, outputRows, 'Desired Within Rep', augsWithRep.filter(isPurchaseTargetAug));
        await managePurchaseableAugs(ns, outputRows, accessibleAugs);
    }
    // Print all rows of output that were prepped. Keep as many rows in one log as possible to avoid scrolling the history too much
    log(ns, outputRows.join("\n  "), printToTerminal);
    if (purchaseableAugs.length > 0)
        log(ns, `INFO: The above ${purchaseableAugs.length} augmentations ${getOptions().purchase ? 'will' : 'can'} be purchased ` +
            `${stockValue > 0 ? 'after liquidating stocks' : 'right now'}.` +
            (getOptions().purchase ? '' : ' Run with the --purchase flag to make the purchase.'), printToTerminal);
    else {
        const bladeburnerBlocker = getBladeburnerRepBlockerStatus();
        if (bladeburnerBlocker)
            log(ns, `INFO: ${bladeburnerBlocker}`, printToTerminal, 'info');
    }
}

/** Helper to compute the total purchase cost for augmentations, including Red Pill donations when available.
 * @param {AugmentationData[]} sortedAugs The augmentations we're purchasing, in the order we'll puchase them
 * @returns {[{[factionName: string]: number},number,number]} */
function computeCosts(sortedAugs: AugmentationData[]): [Record<string, number>, number, number] {
    const donations: Array<{ factionName: string; amount: number }> = [];
    for (const aug of sortedAugs) {
        if (!shouldAllowDonationForAug(aug)) continue;
        const factionName = aug.getFromJoined();
        const faction = factionName === undefined ? undefined : factionData[factionName];
        const reqDonation = getReqDonationForAug(aug, faction);
        if (reqDonation > 0 && faction)
            donations.push({ factionName: faction.name, amount: reqDonation });
    }
    const { costByFaction: repCostByFaction, totalCost: totalRepCost } = aggregateMaxFactionDonationCosts(donations);
    const totalAugCost = getTotalCost(sortedAugs);
    return [repCostByFaction, totalRepCost, totalAugCost];
}

function getFactionRepCost(costs: FactionRepCosts, faction: string): number {
    return Array.isArray(costs) ? 0 : costs[faction] ?? 0;
}

/** Helper to produce a summary of the cost of augs with reputation. */
function getCostString(augCost: number, repCost: number): string {
    return `${formatMoney(augCost + repCost, 4)}` + (repCost == 0 ? '' : ` (Augs: ${formatMoney(augCost, 4)} + Rep: ${formatMoney(repCost, 4)})`);
}

/** Helper to remove augs that cannot be purchased because their prerequisites are not owned and have been filtered out */
function filterMissingPrereqs(ns: NS, subset: AugmentationData[]): AugmentationData[] {
    let subsetLength;
    do {
        subsetLength = subset.length
        for (const aug of subset) {
            const missingPreqs = aug.prereqs.filter(prereq => !(simulatedOwnedAugmentations.includes(prereq) || subset.some(a => a.name === prereq)))
            if (missingPreqs.length > 0) {
                log(ns, `INFO: Removing from aug "${aug.name}" (${aug.getFromAny}) due to prerequisites having been filtered out: ${missingPreqs}`)
                subset.splice(subset.indexOf(aug), 1);
            }
        }
        // If any augs were removed, we mut loop back to the start and see if that means other augs need removing
    } while (subsetLength !== subset.length);
    return subset;
}

function getConcreteTargetAugsNotInPurchaseOrder() {
    const plannedNonNf = new Set(purchaseableAugs.filter(aug => aug.name != strNF).map(aug => aug.name));
    return Object.values(augmentationData)
        .filter(aug => aug.name != strNF && !aug.owned && isPurchaseTargetAug(aug) && !plannedNonNf.has(aug.name));
}

/** Helper to generate outputs for different subsets of the augmentations, each in optimal sort order
 * @param {NS} ns
 * @param {string[]} outputRows An array of strings to which we should log the cost of these augmentations, and other details as specified.
 * @param {AugmentationData[]} subset A list of augmentations to include in the output.
 * @param {boolean|undefined} printList Whether to print the list to the outputRows. If undefined, we will only automatically print only if the sort order changed.
 * @param {boolean}
 * @returns {Promise<AugmentationData[]>} The list of augmentations, with the requested operations performed */
async function manageFilteredSubset(ns: NS, outputRows: string[], subsetName: string, subset: AugmentationData[],
    printList: boolean | undefined = undefined, removeMissingPrereqs = true, reorder = true): Promise<AugmentationData[]> {
    subset = subset.slice(); // Take a copy so we don't mess up the original array sent in.
    // If enabled, filter out augs who are missing prerequisites
    if (removeMissingPrereqs)
        filterMissingPrereqs(ns, subset)
    let subsetLength = subset.length;
    if (subsetLength == 0) {
        outputRows.push(`There are 0 ${subsetName}`);
        return subset;
    }
    // Sort the filtered subset into its optimal purchase order
    let subsetSorted = reorder ? sortAugs(ns, subset.slice()) : subset;
    let [repCostByFaction, totalRepCost, totalAugCost] = computeCosts(subsetSorted);
    // By default, if the purchase order is unchanged after filtering out augmentations, don't bother reprinting the full list
    if (printList === true || printList !== false && getOptions()['show-all-purchase-lists'] && !subset.every((v, i) => v == subsetSorted[i]))
        outputRows.push(`${subset.length} ${subsetName} Augmentations in Optimized Purchase Order:\n  ${subsetSorted.join('\n  ')}`);
    outputRows.push(`Total Cost of ${subset.length} ${subsetName}:`.padEnd(37) + ` ${getCostString(totalAugCost, totalRepCost)}` +
        (totalRepCost == 0 ? '' : `  Donate: {${Object.keys(repCostByFaction).map(f => `"${f}":${formatNumberShort(repCostByFaction[f], 4)}`).join(", ")}}`));
    return subsetSorted;
}

/** @param {NS} ns
 * Prepares a "purchase order" of augs that we can afford.
 * Note: Stores this info in global properties `purchaseableAugs` and `purchaseFactionRepCosts` so that a final action in the main method will do the purchase. */
async function managePurchaseableAugs(ns: NS, outputRows: string[], accessibleAugs: AugmentationData[]): Promise<void | string> {
    // Refresh player data to get an accurate read of current money
    playerData = await getPlayerInfo(ns);
    let budget = Math.max(0, getPlayerData().money + stockValue - getReservedCash());
    if (getOptions()['manage-installs'] && bn3VictoryPreparation(bitNode, new Set(installedAugmentations).size, bitNodeMults?.DaedalusAugsRequirement ?? Number.NaN) &&
        !getPlayerData().factions.includes("Daedalus") && !['cashroot-only', 'soa-only', 'any'].includes(getOptions()['purchase-mode'] ?? ""))
        budget = Math.min(budget, bn3AugmentationBudget(getPlayerData().money + stockValue));
    if (shouldOnlyBuyTrpInBn8() || (getOptions()['manage-installs'] && shouldPrioritizeDaedalus(bitNode, getPlayerData().factions, ownedAugmentations.includes(augTRP)))) {
        const trp = augmentationData[augTRP];
        accessibleAugs = accessibleAugs.filter(aug => aug.name == augTRP);
        if (accessibleAugs.length == 0 && trp?.getFromJoined() != null && trp.canAfford())
            accessibleAugs = [trp];
        outputRows.push(`INFO: Red Pill victory mode: preserving cash and reset progress. Only ${augTRP} will be considered for purchase.`);
        getOptions()['neuroflux-disabled'] = true;
    }
    let totalRepCost, totalAugCost, dropped, restart;
    // We will make every effort to keep "priority" augs in the purchase order, but start dropping them if we find we cannot afford them all
    const inaccessiblePriorityAugs = priorityAugs.filter(name => {
        const aug = augmentationData[name];
        return !aug || !accessibleAugs.includes(aug) || aug.price + getReqDonationForAug(aug) > budget;
    });
    const droppedPriorityAugs = inaccessiblePriorityAugs;
    do { // Outer loop is only repeated if we have to drop a priority aug and start over with our purchasable augs determination
        restart = false; // Flag as to whether we need to loop again with different starting set of priority augs
        dropped = [];
        purchaseableAugs = filterMissingPrereqs(ns, accessibleAugs.slice().filter(a => !droppedPriorityAugs.includes(a.name) && a.price + getReqDonationForAug(a) <= budget));
        if (bitNode == 8)
            purchaseableAugs = getAffordablePrefixByPurchaseOrder(sortAugs(ns, purchaseableAugs), budget);
        purchaseableAugs = normalizePurchaseOrderPrereqs(ns, purchaseableAugs, 'purchase order');
        [purchaseFactionRepCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
        // Remove lower-value augmentations until we can afford all that remain.
        while (totalAugCost + totalRepCost > budget && purchaseableAugs.length > 0) {
            let augToDrop = getBudgetDropCandidate(purchaseableAugs);
            const protectedPriorityAugs = getBudgetProtectedPriorityAugs(purchaseableAugs);
            if (!augToDrop) { // If there is nothing but "priority augs" left, then we need the user to deprioritize one or the other
                const aPa = protectedPriorityAugs.filter(name => purchaseableAugs.some(a => a.name == name));
                const toDrop = aPa[aPa.length - 1];
                log(ns, `WARNING: We can afford ${aPa.length} priority augs on their own, but not together. We must drop the lowest-priority one: ${toDrop}`, true, 'warning');
                if (toDrop !== undefined) droppedPriorityAugs.push(toDrop);
                restart = true;
                break;
            }
            let costBefore = getCostString(totalAugCost, totalRepCost);
            purchaseableAugs = normalizePurchaseOrderPrereqs(ns, purchaseableAugs.filter(aug => aug !== augToDrop), 'purchase order after budget trimming');
            [purchaseFactionRepCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
            let costAfter = getCostString(totalAugCost, totalRepCost);
            dropped.unshift({ aug: augToDrop, costBefore, costAfter });
            log(ns, `Dropping lower-priority aug from the purchase order: \"${augToDrop.name}\". New total cost: ${costAfter}`);
        }
    } while (restart);
    // The trim above drops one aug at a time and never reconsiders it, so a cheap aug dropped while expensive ones
    // were still planned stays out even when it fits again (BN7 2026-12-06: 3 augs for $12.1b of a $27.7b budget,
    // Neurotrainer I fitting at $12.2b, install waiting for 5 for over 2 hours). Put such augs back.
    if (bitNode != 8 && dropped.length > 0) {
        const refilled = refillDroppedWithinBudget(purchaseableAugs, dropped.map(d => d.aug),
            order => { const [, rep, aug] = computeCosts(normalizePurchaseOrderPrereqs(ns, order, 'budget refill candidate')); return rep + aug; },
            budget, simulatedOwnedAugmentations);
        if (refilled.length > purchaseableAugs.length) {
            const readded = new Set(refilled.filter(aug => !purchaseableAugs.includes(aug)));
            purchaseableAugs = normalizePurchaseOrderPrereqs(ns, refilled, 'purchase order after budget refill');
            [purchaseFactionRepCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
            dropped = dropped.filter(d => !readded.has(d.aug));
            log(ns, `Re-added ${readded.size} dropped aug(s) that fit the budget after trimming: ${[...readded].map(a => a.name).join(", ")}. ` +
                `New total cost: ${getCostString(totalAugCost, totalRepCost)}`);
        }
    }

    const bn3DaedalusBlockers = getBn3DaedalusBatchBlockers(purchaseableAugs);
    if (bn3DaedalusBlockers.length > 0 && purchaseableAugs.some(aug => aug.name == augTRP)) {
        purchaseableAugs = normalizePurchaseOrderPrereqs(ns, purchaseableAugs.filter(aug => aug.name != augTRP), 'BN3 Daedalus purchase order');
        [purchaseFactionRepCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
        outputRows.push(`INFO: BN3 Daedalus batch mode: deferring "${augTRP}" purchase until higher-rep/price Daedalus target(s) are included: ` +
            `${formatAugList(bn3DaedalusBlockers)}.`);
    }

    // Display unique affordable augs, but only show the full list if we aren't adding NeuroFlux levels below
    manageFilteredSubset(ns, outputRows, 'Unique Affordable', purchaseableAugs, getOptions()['neuroflux-disabled']);

    // The the user know about some of the next upcoming augs / import augs that had to be dropped
    const firstDropped = dropped[0];
    let nextUpAug = !firstDropped ? null : `Next desired aug available at:`.padEnd(37) + ` ${firstDropped.costBefore}  ` +
        `for \"${firstDropped.aug.name}\" from "${firstDropped.aug.getFromJoined()}" (${dropped.length} dropped lower-priority aug${dropped.length == 1 ? '' : 's'})`
    if (nextUpAug && getOptions()['neuroflux-disabled']) outputRows.push(nextUpAug); // Output this now if we will be exiting early, otherwise save for after the last table.
    const genericQueued=ownedAugmentations.filter(a=>!a.startsWith("SoA - ")).length-
        installedAugmentations.filter(a=>!a.startsWith("SoA - ")).length;
    if (genericQueued > 0)
        outputRows.push(`WARNING: Ordinary augmentation prices have a x ${formatNumberShort(getAugCountMultiplier() ** genericQueued)} cost penalty, because `+
            `${genericQueued} ordinary augmentations were previously purchased but are not yet installed.`);
    if (inaccessiblePriorityAugs.length > 0)
        outputRows.push(`INFO: ${inaccessiblePriorityAugs.length} 'priority' augs are not yet accessible: ${inaccessiblePriorityAugs.map(n => `"${n}"`).join(", ")}`);
    const additionalDroppedPri = droppedPriorityAugs.filter(n => !inaccessiblePriorityAugs.includes(n));
    if (additionalDroppedPri.length > 0)
        outputRows.push(`INFO: ${additionalDroppedPri.length} 'priority' augs had to be droped: ${additionalDroppedPri.map(n => `"${n}"`).join(", ")}`);

    // NEXT STEP: Add as many NeuroFlux levels to our purchase as we can (unless disabled)
    if (getOptions()['neuroflux-disabled']) return;
    const bn3FirstInstall = isBn3FirstAugReset() && installedAugmentations.filter(a => a != strNF).length == 0;
    const bn3FirstInstallNeedsNfFallback = bn3FirstInstall && !purchaseableAugs.some(aug => aug.name != strNF);
    if ((getOptions()['manage-installs'] || getOptions()['reset-batch'] || getOptions()['defer-reset-topups']) && !bn3FirstInstallNeedsNfFallback) {
        outputRows.push("INFO: NeuroFlux reserved for ascend.js final live-cash sweep.");
        if (nextUpAug) outputRows.push(nextUpAug);
        return;
    }
    const remainingConcreteTargets = getConcreteTargetAugsNotInPurchaseOrder();
    // BN10 needs affordable repeatable stat gains to reach victory; inaccessible or unaffordable
    // unique targets must not prevent planning NF. The post-victory sleeve reserve still blocks installs.
    if (remainingConcreteTargets.length > 0 && !bn3FirstInstallNeedsNfFallback && bitNode != 10) {
        outputRows.push(`INFO: Not buying ${strNF} yet. ${remainingConcreteTargets.length} concrete target augmentation(s) remain, ` +
            `so ${strNF} is reserved for leftover cash after goals are complete: ` +
            remainingConcreteTargets.slice(0, 8).map(aug => `"${aug.name}"`).join(", ") +
            (remainingConcreteTargets.length > 8 ? `, ...` : ''));
        if (nextUpAug) outputRows.push(nextUpAug);
        return;
    } else if (bitNode == 10 && remainingConcreteTargets.length > 0) {
        outputRows.push(`INFO: BN10 progression: considering ${strNF} after affordable concrete augmentations despite ${remainingConcreteTargets.length} outstanding targets.`);
    } else if (bn3FirstInstallNeedsNfFallback && remainingConcreteTargets.length > 0) {
        outputRows.push(`INFO: BN3 first-install mode: no non-${strNF} augmentation is immediately purchasable, ` +
            `so ${strNF} is allowed as the fast first-reset fallback.`);
    }
    const augNf = augmentationData[strNF];
    if (!augNf) return log(ns, `Cannot plan ${strNF} because augmentation data is unavailable.`, printToTerminal, 'error');
    // We can reverse-engineer our current NeuroFlux level by looking at its current price, and knowing its cost scales at x1.14 per level.
    // Level inferred once from the reputation requirement, independent of cash price multipliers.
    let nextNfLevel = getPurchasedNeuroFluxLevel() + 1;
    let getFrom = augNf.getFromJoined();
    // If No currently joined factions can provide us with the next level of Neuroflux, look for the best joined **or unjoined** faction to get NF from.
    if (!augNf.canAfford()) {
        outputRows.push(`Cannot purchase any ${strNF}. The next level (${nextNfLevel}) requires ${formatNumberShort(augNf.reputation)} reputation, but ` +
            (!getFrom ? `it isn't being offered by any of our factions` : `the best faction (${getFrom}) has insufficient rep (${formatNumberShort(factionData[getFrom]?.reputation ?? 0)}).`));
        const factionSort = (a: FactionData, b: FactionData): number => (b.reputation - a.reputation) || (b.favor - a.favor);
        const factionsWithAug = Object.values(factionData).filter(f => f.augmentations.includes(augNf.name)).sort(factionSort);
        const factionsWithAugAndInvite = factionsWithAug.filter(f => f.invited || f.joined).sort(factionSort);
        const factionWithMostFavor = factionsWithAugAndInvite[0] ?? factionsWithAug[0];
        const bestProvider = factionsWithAug[0];
        if (!bestProvider || !factionWithMostFavor)
            return log(ns, `Cannot plan ${strNF} because no faction provider is available.`, printToTerminal, 'error');
        let joined = 0;
        if (getFrom != bestProvider.name && bestProvider != factionsWithAugAndInvite[0])
            outputRows.push(`SUGGESTION: Earn an invitation to faction ${bestProvider.name} to get rep for ${strNF}.`);
        else if (bestProvider.joined)
            outputRows.push(`SUGGESTION: Do infiltration/work for faction ${bestProvider.name} to earn rep for ${strNF}.`);
        else if (!getFrom || ((factionData[getFrom]?.favor ?? 0) < factionWithMostFavor.favor && factionWithMostFavor.invited)) {
            outputRows.push(`Attempting to join faction ${factionWithMostFavor.name} to make it easier to earn rep for ${strNF}.`);
            joined = await joinFactions(ns, [factionWithMostFavor.name]);
            if (!joinedFactions.includes(factionWithMostFavor.name))
                outputRows.push(`Failed to join ${factionWithMostFavor.name}. NeuroFlux will not be accessible.`);
            // If after the above potential attempt to join a faction offering NF we still can't afford it, we're done here
            getFrom = augNf.getFromJoined();
            if (!getFrom) return log(ns, "Cannot buy any NF due to no joined or joinable factions offering it.");
        }
        if (!augNf.canAfford())
            log(ns, `Cannot buy any NF due to best provider faction ${getFrom} having insufficient rep.`);
        else if (joined)
            outputRows.push(`SUCCESS: Joined ${joined} factions just to gain access to additional NeuroFlux levels.`);
    }
    // Start adding as many NeuroFlux levels as we can afford
    let nfPurchased = purchaseableAugs.filter(a => a.name === augNf.name).length;
    const augNfFaction = factionData[augNf.getFromJoined() ?? ""];
    if (augNfFaction && augNf.canAfford())
        log(ns, `Getting NF from faction ${augNfFaction.name} (rep: ${formatNumberShort(augNfFaction.reputation)}). Price of next NF (Level ${nextNfLevel}) is ` +
            `${formatMoney(augNf.price)}, requires reputation: ${formatNumberShort(augNf.reputation)} ` +
            `(have ${formatNumberShort(augNfFaction.reputation)})`);
    let nextUpNf; // Will tell the user when they will unlock the next NF level
    while (augNfFaction && nfPurchased < 200) { // Limit to 200 to avoid breaking the game if near infinite money.
        const nextNfCost = augNf.price * (nfCountMult ** nfPurchased) * (getAugCountMultiplier() ** purchaseableAugs.length);
        const nextNfRep = augNf.reputation * (nfCountMult ** nfPurchased);
        const nextNfRepCost = 0;
        const totalCostWithNextNf = totalAugCost + nextNfCost + totalRepCost + nextNfRepCost;
        log(ns, `Adding ${nfPurchased + 1} NF (Level ${nextNfLevel}) Requires ${formatNumberShort(nextNfRep, 4)} reputation, ` +
            `would cost another ${getCostString(nextNfCost, nextNfRepCost)} for a ` +
            `total of ${getCostString(totalAugCost + nextNfCost, totalRepCost + nextNfRepCost)}`);
        if (totalCostWithNextNf > budget || nextNfRep > augNfFaction.reputation) {
            nextUpNf = `Next NF (L${nextNfLevel}) will be available at:`.padEnd(37) +
                ` ${getCostString(totalAugCost + nextNfCost, totalRepCost + nextNfRepCost)}  Money (` +
                `${(totalCostWithNextNf > budget ? '✗' : '✓')}) and ${formatNumberShort(nextNfRep)} Reputation with "${augNfFaction.name}" (` +
                (nextNfRep > augNfFaction.reputation ? '✗' : '✓') +
                ` have ${formatNumberShort(augNfFaction.reputation)})`;
            break; // If we cannot afford the next NF, break
        }
        // Otherwise, add the next NF to the end of our purchase order as leftover spend after concrete goals.
        const nextNfPrice = augNf.price * (nfCountMult ** nfPurchased); // Note this should be the base price, before scaling for number of augs purchased
        const nfClone = new AugmentationData(augNf.name, nextNfRep, nextNfPrice, augNf.stats, augNf.prereqs); // { ...augNf };
        nfClone.displayName += ` Level ${nextNfLevel}`
        purchaseableAugs.push(nfClone);
        totalAugCost += nextNfCost;
        nextNfLevel++;
        nfPurchased++;
    }
    log(ns, `With ${formatMoney(budget)}, can afford to purchase ${nfPurchased} level${nfPurchased == 1 ? '' : 's'} of ${strNF}.` +
        ` New total cost: ${getCostString(totalAugCost, totalRepCost)}`);
    manageFilteredSubset(ns, outputRows, `(${purchaseableAugs.length - nfPurchased} Augs + ${nfPurchased} NF)`, purchaseableAugs, true, false, false);
    if (nextUpAug) outputRows.push(nextUpAug);
    if (nextUpNf) outputRows.push(nextUpNf);
};

/** @param {NS} ns
 * Purchase the desired augmentations */
async function purchaseDesiredAugs(ns: NS, ignoreFactionProgressBlocker = false): Promise<boolean | string> {
    installBatchTopUpStatus = [];
    if (bitNode == 8 && purchaseableAugs.some(aug => aug.name == strNF)) {
        purchaseableAugs = purchaseableAugs.filter(aug => aug.name != strNF);
        log(ns, `INFO: Removed ${strNF} from the purchase order because BN8 must not buy it.`, printToTerminal);
    }
    if (!ignoreFactionProgressBlocker) {
        const factionProgressBlocker = getRecentFactionProgressBlocker(ns);
        if (factionProgressBlocker)
            return log(ns, `INFO: ${factionProgressBlocker}`, printToTerminal, 'info');
    }
    const ordinary=usesDaedalusVictoryPriority(bitNode);
    const deferTopUps=ordinary&&(getOptions()['manage-installs']||getOptions()['defer-reset-topups'])&&
        !["cashroot-only","soa-only"].includes(getOptions()['purchase-mode'] ?? "");
    let settled=false;
    if((ordinary||bitNode==10)&&purchaseableAugs.length>0){
        const liquidation=await liquidateAugmentationStocks(ns);
        benchmarkPurchase(ns,"augmentation_stock_liquidation",{...liquidation});
        if(!liquidation.ok)return log(ns,"WARNING: Augmentation purchase deferred: "+(liquidation.reason ?? "unknown reason"),true,"warning");
        playerData=await getPlayerInfo(ns);
        stockValue=0;settled=true;
    }
    const victoryOnly = getOptions()['manage-installs'] && usesRedPillPriority(bitNode) &&
        !installedAugmentations.includes(augTRP) &&
        purchaseableAugs.length === 1 && purchaseableAugs[0]?.name === augTRP;
    if(deferTopUps){
        // Preserve every selected concrete augmentation and its prerequisites. NF is residual spending.
        if(purchaseableAugs.some(a=>a.name!==strNF)||numAugsAwaitingInstall>0)
            purchaseableAugs=purchaseableAugs.filter(a=>a.name!==strNF);
        if(!victoryOnly&&purchaseableAugs.length>0&&getOptions()['manage-installs']){
            try{
                const [,repCost,augCost]=computeCosts(purchaseableAugs);
                const homeRam=ns.getServerMaxRam("home");
                const cost=await getNsDataValidated(ns,"ns.singularity.getUpgradeHomeRamCost()", "/Temp/facman-home-ram-cost.txt", parseFiniteNumber);
                const cash=getPlayerData().money,protectedCost=repCost+augCost+getReservedCash();
                await tryUpgradeHomeCore(ns,getNsDataThroughFile,{protectedCost,resetMode:true,record:(event,fields)=>benchmarkPurchase(ns,event,{phase:"before-core-batch",...fields})});
                playerData=await getPlayerInfo(ns);
                const decision=checkResetHomeRam(ns,{cash:getPlayerData().money,protectedCost,cost,homeRam});
                benchmarkPurchase(ns,"reset_home_ram_evaluation",{cash:getPlayerData().money,cashBeforeCore:cash,protectedCost,cost,homeRam,...decision});
                if(decision.allow&&await claimInfrastructurePurchase(ns)){
                    try{
                        const liveCash=(await getPlayerInfo(ns)).money;
                        if(ns.getServerMaxRam("home")===homeRam&&checkResetHomeRam(ns,{cash:liveCash,protectedCost,cost,homeRam}).allow&&
                            await getNsDataValidated(ns,"ns.singularity.upgradeHomeRam()", "/Temp/facman-home-ram-upgrade.txt", parseBoolean)){
                            await markInfrastructurePurchase(ns,"home",cost,decision);
                            benchmarkPurchase(ns,"home_ram_upgrade",{phase:"before-core-batch",previousRam:homeRam,ram:homeRam*2,cost});
                        }
                    }finally{releaseInfrastructurePurchase(ns);}
                    playerData=await getPlayerInfo(ns);
                }
            }catch(e){benchmarkPurchase(ns,"reset_home_ram_evaluation",{reason:"error",error:String(e)});}
        }
        if(!victoryOnly)appendAffordableConcreteAugsForInstallBatch(ns);
    } else if (!victoryOnly) {
        const resetBatch = getOptions()['manage-installs'] || getOptions()['reset-batch'] || getOptions()['defer-reset-topups'];
        const firstBn3NfFallback = isBn3FirstAugReset() && installedAugmentations.filter(a => a != strNF).length == 0 &&
            numAugsAwaitingInstall == 0 && purchaseableAugs.length > 0 && purchaseableAugs.every(a => a.name == strNF);
        const leftoverPolicy = resetBatch && !firstBn3NfFallback;
        // Reset spending finishes in ascend; keep the BN3 first-install bootstrap exception.
        if (leftoverPolicy) purchaseableAugs = purchaseableAugs.filter(a => a.name !== strNF);
        appendAffordableConcreteAugsForInstallBatch(ns);
        if (!leftoverPolicy) appendAffordableNeuroFluxForInstallBatch(ns);
        if (leftoverPolicy) {
            const concrete = purchaseableAugs.filter(a => a.name !== strNF);
            const [,repCost,uniqueCost] = computeCosts(concrete);
            const [,totalRep,totalAug] = computeCosts(purchaseableAugs);
            const nf = purchaseableAugs.length - concrete.length;
            benchmarkPurchase(ns,"neuroflux_policy",{
                phase:"final-purchase", reason:"leftover-after-concrete", unique:concrete.length,
                neuroFlux:nf, uniqueCost:uniqueCost+repCost,
                neuroFluxCost:Math.max(0,totalRep+totalAug-repCost-uniqueCost),
                estimatedFactionRepMultiplier:Math.pow(augmentationData[strNF]?.stats?.['faction_rep'] || 1,nf)
            });
        }
    }
    if(ordinary&&!settled&&purchaseableAugs.length>0){
        const liquidation=await liquidateAugmentationStocks(ns);
        benchmarkPurchase(ns,"augmentation_stock_liquidation",{...liquidation});
        if(!liquidation.ok)return log(ns,"WARNING: Augmentation purchase deferred: "+(liquidation.reason ?? "unknown reason"),true,"warning");
        playerData=await getPlayerInfo(ns);stockValue=0;
    }
    purchaseableAugs = normalizePurchaseOrderPrereqs(ns, purchaseableAugs, 'final purchase order', printToTerminal);
    let [purchaseCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
    purchaseFactionRepCosts = purchaseCosts;
    if (purchaseableAugs.length == 0)
        return deferTopUps&&numAugsAwaitingInstall>0?true:log(ns, `INFO: Cannot afford to buy any augmentations at this time.`, printToTerminal)
    const externalReservedCash = getReservedCash();
    const restoreExternalReserve = async () => {
        if (Number(ns.read("reserve.txt") || 0) != externalReservedCash)
            await ns.write("reserve.txt", String(externalReservedCash), "w");
    };
    // Refresh player data to get an accurate read of current money
    playerData = await getPlayerInfo(ns);
    let spendableMoney = Math.max(0, getPlayerData().money - externalReservedCash);
    if (stockValue > 0 && totalAugCost + totalRepCost > spendableMoney) {
        const plannedCost = totalAugCost + totalRepCost;
        await ns.write("reserve.txt", String(Math.max(externalReservedCash, plannedCost)), "w");
        await ns.write(stockmasterLiquidationPauseFile, String(Date.now() + stockLiquidationPauseMs), "w");
        const pid = ns.run(getFilePath('stockmaster.js'), 1, '--liquidate', '--kill-trader', '--liquidation-pause-ms', stockLiquidationPauseMs);
        if (!pid) {
            await restoreExternalReserve();
            return log(ns, `ERROR: Could not launch stockmaster.js --liquidate while holding stocks worth ${formatMoney(stockValue)}.`, printToTerminal, 'error');
        }
        log(ns, `INFO: Liquidating stocks worth ${formatMoney(stockValue)} before purchasing augmentations. ` +
            `Need ${getCostString(totalAugCost, totalRepCost)}, spendable cash ${formatMoney(spendableMoney)}.`, printToTerminal, 'info');
        while (ns.isRunning(pid))
            await ns.sleep(100);
        await ns.sleep(200);
        playerData = await getPlayerInfo(ns);
        stockValue = await getStocksValue(ns);
        spendableMoney = Math.max(0, getPlayerData().money - externalReservedCash);
        if (plannedCost > spendableMoney && spendableMoney + stockValue >= plannedCost) {
            await restoreExternalReserve();
            return log(ns, `ERROR: Stock liquidation did not make enough cash available for augmentation purchase. ` +
                `Need ${getCostString(totalAugCost, totalRepCost)}, cash ${formatMoney(spendableMoney)}, ` +
                `stocks still ${formatMoney(stockValue)}. Refusing partial purchase.`, printToTerminal, 'error');
        }
    }
    while (purchaseableAugs.length > 0 && totalAugCost + totalRepCost > spendableMoney) {
        let augToDrop = getBudgetDropCandidate(purchaseableAugs);
        if (!augToDrop) {
            const prioritizedInOrder = getBudgetProtectedPriorityAugs(purchaseableAugs).filter(name => purchaseableAugs.some(a => a.name == name));
            if (prioritizedInOrder.length == 0) break;
            const priorityName = prioritizedInOrder[prioritizedInOrder.length - 1];
            augToDrop = priorityName === undefined ? null : purchaseableAugs.find(a => a.name == priorityName) ?? null;
            if (!augToDrop) break;
            log(ns, `WARNING: Post-liquidation budget is still too small, dropping lowest-priority priority aug "${augToDrop.name}".`, printToTerminal, 'warning');
        } else {
            log(ns, `INFO: Post-liquidation budget is smaller than the planned purchase order. Dropping lower-priority "${augToDrop.name}" and recalculating.`, printToTerminal, 'info');
        }
        purchaseableAugs = normalizePurchaseOrderPrereqs(ns, purchaseableAugs.filter(aug => aug !== augToDrop), 'post-liquidation purchase order', printToTerminal);
        [purchaseFactionRepCosts, totalRepCost, totalAugCost] = computeCosts(purchaseableAugs);
        spendableMoney = Math.max(0, getPlayerData().money - externalReservedCash);
    }
    if (purchaseableAugs.length == 0) {
        await restoreExternalReserve();
        return log(ns, `INFO: Cannot afford to buy any augmentations at this time.`, printToTerminal)
    }
    if (totalAugCost + totalRepCost > spendableMoney && totalAugCost + totalRepCost > spendableMoney * 1.1) // If we're way off affording this, something is probably wrong
    {
        await restoreExternalReserve();
        return log(ns, `ERROR: Purchase order total cost (${getCostString(totalAugCost, totalRepCost)})` +
            ` is far more than current spendable player money (${formatMoney(spendableMoney)} of ${formatMoney(getPlayerData().money)}). Your money may have recently changed (It was ${formatMoney(startingPlayerMoney)} at startup), ` +
            `or there may be a bug in purchasing logic.`, printToTerminal, 'error');
    }
    if (totalAugCost + totalRepCost > spendableMoney) {
        await restoreExternalReserve();
        return log(ns, `ERROR: Purchase order total cost (${getCostString(totalAugCost, totalRepCost)})` +
            ` is more than current spendable player money (${formatMoney(spendableMoney)} of ${formatMoney(getPlayerData().money)}). ` +
            `Refusing partial augmentation purchase.`, printToTerminal, 'error');
    }
    ownedAugmentations = await getNsDataValidated(ns, 'ns.singularity.getOwnedAugmentations(true)', '/Temp/player-augs-purchased.txt', parseStringArray);
    const prereqIssues = getPurchaseOrderPrereqIssues(purchaseableAugs, ownedAugmentations.filter(aug => aug != strNF));
    if (prereqIssues.length > 0) {
        await restoreExternalReserve();
        devConsole('warn', `[augs] refusing invalid purchase order; ${formatPrereqIssues(prereqIssues)}`);
        return log(ns, `ERROR: Refusing partial augmentation purchase because the final purchase order has missing prerequisites: ` +
            `${formatPrereqIssues(prereqIssues)}.`, printToTerminal, 'error');
    }
    if (Object.keys(purchaseFactionRepCosts).length > 0 && Object.values(purchaseFactionRepCosts).some(v => v > 0)) {
        const donations = Object.keys(purchaseFactionRepCosts).map(f => ({ faction: f, amount: getFactionRepCost(purchaseFactionRepCosts, f) }));
        // Preserve the original short-circuit: stop at the first failed donation.
        const donationResults = await getNsDataThroughFile(ns, `(() => {
            const results = [];
            for (const o of JSON.parse(ns.args[0])) {
                const ok = ns.singularity.donateToFaction(o.faction, o.amount);
                results.push({ ...o, ok });
                if (!ok) break;
            }
            return results;
        })()`, '/Temp/facman-donate-benchmark-v3.txt', [JSON.stringify(donations)]);
        const donated = Array.isArray(donationResults) &&
            donationResults.length === donations.length && donationResults.every(o => o.ok);
        benchmarkPurchase(ns, "donation_batch", {
            requested: donations, results: donationResults ?? null, allSucceeded: donated,
            confirmedSpend: Array.isArray(donationResults) ?
                donationResults.filter(o => o.ok).reduce((sum, o) => sum + o.amount, 0) : null
        });
        if (donated) {
            log(ns, `SUCCESS: Donated to ${donations.length} faction(s) to unlock ${augTRP} reputation.`, printToTerminal, 'success');
            await updateFactionData(ns, getOptions()['ignore-faction'].map(f => f.replaceAll("_", " ")));
        } else {
            await restoreExternalReserve();
            return log(ns, `ERROR: One or more faction donations failed. Aborting augmentation purchase.`, printToTerminal, 'error');
        }
    }
    const beforePurchaseMoney = getPlayerData().money;
    const beforePurchaseStocks = await getStocksValue(ns);
    const beforePurchaseNet = beforePurchaseMoney + beforePurchaseStocks;
    const plannedCost = totalAugCost + totalRepCost;
    const purchaseOrder = purchaseableAugs.map(aug => ({ faction: aug.getFromJoined(), augmentation: aug.name, prereqs: aug.prereqs }));
    const rawPurchaseResults = await getNsDataThroughFile(ns, `(() => {
        const order = JSON.parse(ns.args[0]);
        const results = [];
        const owned = new Set(ns.singularity.getOwnedAugmentations(true));
        for (let i = 0; i < order.length; i++) {
            const o = order[i];
            const beforeMoney = ns.getPlayer().money;
            let price = null, rep = null, requiredRep = null, offers = null;
            try { price = ns.singularity.getAugmentationPrice(o.augmentation); } catch { }
            try { rep = ns.singularity.getFactionRep(o.faction); } catch { }
            try { requiredRep = ns.singularity.getAugmentationRepReq(o.augmentation); } catch { }
            try { offers = ns.singularity.getAugmentationsFromFaction(o.faction).includes(o.augmentation); } catch { }
            const missingPrereqs = (o.prereqs || []).filter(prereq => !owned.has(prereq));
            const ok = ns.singularity.purchaseAugmentation(o.faction, o.augmentation);
            const afterMoney = ns.getPlayer().money;
            if (ok) owned.add(o.augmentation);
            results.push({ index: i, faction: o.faction, augmentation: o.augmentation, ok, beforeMoney, afterMoney, price, rep, requiredRep, offers, missingPrereqs });
            if (!ok) break;
        }
        return results;
    })()`, '/Temp/facman-purchase-augs-detailed.txt', [JSON.stringify(purchaseOrder)]);
    const purchaseResults = parseAugmentationPurchaseObservations(rawPurchaseResults);
    const purchased = purchaseResults.filter(result => result.ok).length;
    const failedPurchase = purchaseResults.find(result => !result.ok);
    benchmarkPurchase(ns, "augmentation_purchase_batch", {
        mode: getOptions()['purchase-mode'] ?? null,
        plannedOrder: purchaseOrder.map(o => ({ faction: o.faction, augmentation: o.augmentation })),
        results: purchaseResults, allSucceeded: purchased === purchaseOrder.length,
        purchasedUnique: purchaseResults.filter(o => o.ok && o.augmentation !== strNF).length,
        purchasedNeuroFlux: purchaseResults.filter(o => o.ok && o.augmentation === strNF).length,
        confirmedQuotedAugSpend: purchaseResults.filter(o => o.ok && Number.isFinite(o.price))
            .reduce((sum, o) => sum + (o.price ?? 0), 0),
        missingPriceCount: purchaseResults.filter(o => o.ok && !Number.isFinite(o.price)).length,
        plannedAugCost: totalAugCost, plannedDonationCost: totalRepCost
    });
    const afterPurchasePlayer = await getPlayerInfo(ns);
    const afterPurchaseStocks = await getStocksValue(ns);
    const afterPurchaseNet = afterPurchasePlayer.money + afterPurchaseStocks;
    await restoreExternalReserve();
    const nfCount = purchaseableAugs.filter(aug => aug.name == strNF).length;
    const nonNfNames = purchaseableAugs.filter(aug => aug.name != strNF).map(aug => aug.name);
    const batchSummary = [
        nonNfNames.length > 0 ? nonNfNames.join(", ") : null,
        nfCount > 0 ? `${strNF} x${nfCount}` : null,
    ].filter(Boolean).join("; ");
    devConsole('log', `[augs] bought ${purchased}/${purchaseableAugs.length}` +
        (batchSummary ? ` (${batchSummary})` : '') +
        `; spent ~${formatMoney(Math.max(0, beforePurchaseNet - afterPurchaseNet))}/${formatMoney(plannedCost)}` +
        `; left cash ${formatMoney(afterPurchasePlayer.money)}, stocks ${formatMoney(afterPurchaseStocks)}, net ${formatMoney(afterPurchaseNet)}` +
        (failedPurchase ? `; failed #${failedPurchase.index + 1} ${failedPurchase.augmentation} from ${failedPurchase.faction}` +
            ` price ${formatMoney(failedPurchase.price || 0)}, cash ${formatMoney(failedPurchase.beforeMoney || 0)}, ` +
            `rep ${formatNumberShort(failedPurchase.rep || 0)}/${formatNumberShort(failedPurchase.requiredRep || 0)}` +
            (failedPurchase.offers === false ? `, provider does not offer aug` : '') +
            (failedPurchase.missingPrereqs?.length > 0 ? `, missing prereqs: ${failedPurchase.missingPrereqs.join(", ")}` : '') : '') +
        (installBatchTopUpStatus.length > 0 ? `; top-up: ${installBatchTopUpStatus.join(" | ")}` : ''));
    if (purchased == purchaseableAugs.length)
        return !!log(ns, `SUCCESS: Purchased ${purchased} desired augmentations in optimal order!`, printToTerminal, 'success') || true;
    else {
        log(ns, `ERROR: We were only able to purchase ${purchased} of our ${purchaseableAugs.length} augmentations. ` +
            (failedPurchase ? `First failed purchase: "${failedPurchase.augmentation}" from "${failedPurchase.faction}" ` +
                `(price ${formatMoney(failedPurchase.price || 0)}, cash before ${formatMoney(failedPurchase.beforeMoney || 0)}, ` +
                `rep ${formatNumberShort(failedPurchase.rep || 0)}/${formatNumberShort(failedPurchase.requiredRep || 0)}` +
                (failedPurchase.offers === false ? `, provider does not offer aug` : '') +
                (failedPurchase.missingPrereqs?.length > 0 ? `, missing prereqs: ${failedPurchase.missingPrereqs.join(", ")}` : '') +
                `). ` : '') +
            `Expected cost was ${getCostString(totalAugCost, totalRepCost)}. Player money was ${formatMoney(getPlayerData().money)} right before purchase, ` +
            `is now ${formatMoney(afterPurchasePlayer.money)}`, printToTerminal, 'error');
        return false;
    }
}

/** @param {NS} ns **/
function displayJoinedFactionSummary(ns: NS) {
    let joinedFactions = Object.values(factionData).filter(f => f.joined);
    let summary = `${joinedFactions.length} Joined Factions:`
    let noaugs = joinedFactions.filter(f => f.unownedAugmentations().length == 0)
    if (noaugs.length > 0)
        summary += `\n  ${noaugs.length} joined factions have no unowned augs remaining: "${noaugs.map(f => f.name).join('", "')}"`;
    for (const faction of joinedFactions.filter(f => !noaugs.includes(f)))
        summary += `\n  ${faction.name}: ${faction.unownedAugmentations().length} augs remaining (${faction.unownedAugmentations().join(", ")})`;
    log(ns, summary, printToTerminal);
}

/** @param {NS} ns **/
function getLegacyMultiplier(values: Map<string, number>, key: string): number | undefined {
    const value: unknown = Reflect.get(values, key);
    return typeof value === 'number' ? value : undefined;
}

function legacyNumericLength(value: number): number {
    return Number(Reflect.get(Object(value), 'length'));
}

function displayFactionSummary(ns: NS, sortBy: string, unique: boolean, overrideFinishedFactions: string[], excludedStats: string[]): void {
    const actualJoinedFactions = joinedFactions.slice();
    const actualOwnedAugs = simulatedOwnedAugmentations.slice();
    try {
        let noAugs = Object.values(factionData).filter(f => f.unownedAugmentations().length == 0);
        let summary = "";
        if (noAugs.length > 0)
            summary += `${noAugs.length} factions have no augmentations to purchase (excluding NF): ${JSON.stringify(noAugs.map(a => a.name))}\n`;
        let summaryFactions = Object.values(factionData).filter(f => f.unownedAugmentations().length > 0 && !overrideFinishedFactions.includes(f.name));
        if (summaryFactions.length == 0) return;
        // Apply any override faction options only inside this summary calculation.
        joinedFactions.push(...overrideFinishedFactions.filter(f => !joinedFactions.includes(f)));
        for (const faction of overrideFinishedFactions)
            simulatedOwnedAugmentations.push(...factionData[faction]?.unownedAugmentations() || []);
        // Grab disctinct augmentations stats
        const relevantAugStats = allAugStats.filter(s => !excludedStats.find(excl => s.includes(excl)) &&
            undefined !== summaryFactions.find(f => f.unownedAugmentations().find(aug => 1 != (augmentationData[aug]?.stats[s] || 1))));
        summary += `${summaryFactions.length} factions with augmentations (✓=Joined ✉=Invited ✗=Locked, sorted by total ${sortBy}):`;
        // Creates the table header row
        let getHeaderRow = (countName: string): string => `\n   Faction Name ${countName.padStart(9)} / Total Augs ` + relevantAugStats.map(key => shorten(key).padStart(4)).join(' ');
        // Creates the string to display a single faction's stats in the table
        let getFactionSummary = (faction: FactionData): string => {
            const totalMults = faction.totalUnownedMults();
            return `\n ${faction.joined ? '✓' : faction.invited ? '✉' : '✗'} ${faction.name} `.padEnd(32) +
                `${String(faction.unownedAugmentations().length).padStart(2)} / ${String(faction.augmentations.length).padEnd(2)} ` +
                relevantAugStats.map(key => {
                    const value = getLegacyMultiplier(totalMults, key);
                    return (value === undefined ? '-' : value.toPrecision(3)).padStart(Math.max(shorten(key).length, 4));
                }).join(' ');
        };
        // Helper to sort the factions in order of most-contributing to the desired multiplier
        let sortFunction = (a: FactionData, b: FactionData): number => {
            let aMultiContrib = getLegacyMultiplier(a.totalUnownedMults(), sortBy) || 1, bMultiContrib = getLegacyMultiplier(b.totalUnownedMults(), sortBy) || 1;
            let sort1 = bMultiContrib - aMultiContrib; // Sort by the total amount of desired multi provided by this faction
            let sort2 = (a.joined ? 0 : 1) - (b.joined ? 0 : 1); // If tied, sort by which faction we've joined
            if (unique && bMultiContrib > 1 && aMultiContrib > 1 && sort2 != 0) return sort2; // When in "unique" mode it's important to first list contributing factions we've already joined
            if (sort1 != 0) return sort1;
            if (sort2 != 0) return sort2;
            let sort3 = b.reputation - a.reputation; // If tied, sort by which faction we have the most rep with
            if (sort3 != 0) return sort3;
            let sort4 = legacyNumericLength(a.mostExpensiveAugCost()) - legacyNumericLength(b.mostExpensiveAugCost()); // Preserve the original numeric .length comparison behavior.
            if (sort4 != 0) return sort4;
            return (a.name).localeCompare(b.name) // If still tied, sort by naeme
        };
        // Helper to insert a table separator between factions that do and don't contribute to the specified stat
        let moreContributors = true;
        let getSeparator = (faction: FactionData): string => (moreContributors && !(moreContributors = getLegacyMultiplier(faction.totalUnownedMults(), sortBy) !== undefined)) ?
            `\n---------------------------  (Factions below offer no augs that contribute to '${sortBy}')` : '';
        summary += getHeaderRow(unique ? 'New' : 'Unowned');
        const unownedAugCount = Object.values(augmentationData).length - simulatedOwnedAugmentations.length;
        if (!unique) // Each faction is summarized based on all the unowned augs it has, regardless of whether a faction higher up the list has the same augs
            for (const faction of summaryFactions.sort(sortFunction))
                summary += getSeparator(faction) + getFactionSummary(faction);
        else { // Each faction's stats computed as though the faction sorted above it was joined and bought out first, so only showing new augs
            const summaryFactionsInOrder = summaryFactions;
            do {
                summaryFactions.sort(sortFunction);
                const faction = summaryFactions.shift();
                if (!faction) break;
                summary += getSeparator(faction) + getFactionSummary(faction);
                joinedFactions.push(faction.name);  // Simulate that we've now joined and bought out all this factions augs
                simulatedOwnedAugmentations.push(...faction.unownedAugmentations())
            } while (summaryFactions.length > 0)
            summaryFactions = summaryFactionsInOrder;
        }
        log(ns, `INFO: The following is a summary of ${unownedAugCount} remaining augmentations available from each faction:\n` + summary, printToTerminal);
    } finally {
        joinedFactions = actualJoinedFactions;
        simulatedOwnedAugmentations = actualOwnedAugs;
    }
}

// Durable intent deliberately survives cleanup.js; stale cycles are never resumed.
function readResetIntent(ns: NS, reset: ResetSnapshot) {
    try{return parseResetIntent(ns.read("reset-intent.txt")||"",reset);}catch{return null;}
}
// This is a bounded heuristic, not a measured time-to-victory model.
function adaptiveResetDecision(input: Parameters<typeof adaptiveResetDecisionPolicy>[0]) {
    return adaptiveResetDecisionPolicy(input);
}
async function evaluateCurrentReset(ns: NS, reset: ResetSnapshot, status: AugmentationStatus, idleStatus: FactionIdleStatus | null) {
    const eligible=![6,7,8].includes(bitNode)&&!(bitNode===9&&Math.abs(reset.lastNodeReset-reset.lastAugReset)<1000)&&!getOptions()['disable-early-cycle-policy']&&
        !getOptions()['reserving-money-for-daedalus']&&!getOptions()['bn10-sleeves-incomplete']&&
        !installedAugmentations.includes(augTRP)&&!["cashroot-only","soa-only"].includes(getOptions()['purchase-mode'] ?? "");
    const names=[...new Set([...status.awaiting_install_augs,...status.affordable_augs])].filter(n=>n!==strNF&&!n.startsWith("SoA - "));
    const weights={hacking:.20,hacking_exp:.18,hacking_money:.12,hacking_speed:.10,hacking_grow:.05,
        hacking_chance:.03,faction_rep:.15,company_rep:.12,charisma:.02,charisma_exp:.01,
        strength:.005,defense:.005,dexterity:.005,agility:.005};
    let logGain=0;
    for(const name of names)for(const [key,w] of Object.entries(weights)){
        const v=augmentationData[name]?.stats?.[key]??1;
        if(Number.isFinite(v)&&v>0)logGain+=w*Math.log(v);
    }
    const gain=Math.exp(logGain),now=Date.now(),ageMs=now-reset.lastAugReset;
    const input={eligible,ageMs,ready:names.length,gain,queued:status.awaiting_install_augs.filter(n=>names.includes(n)).length};
    if(!eligible)return evaluateEconomicReset(input);
    const file="/Temp/economic-reset-observation.txt";
    let prior=null;try{prior=JSON.parse(ns.read(file)||"null");}catch{}
    const factions=Object.values(factionData).filter(f=>f.joined);
    const observation=observeEconomicCycle(prior,{nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,
        now,wealth:Math.max(0,getPlayerData().money+stockValue),joined:factions.map(f=>f.name)});
    const companies=Object.entries(corporateFactions).filter(([c,f])=>factionData[f]?.joined);
    if(companies.length&&(!Number.isFinite(observation.companySampleAt)||now-(observation.companySampleAt??Number.NaN)>=60000||
        companies.some(([c])=>!observation.companies?.[c]))){
        try{
            observation.companies=parseCompanyStandings(await getNsDataThroughFile(ns,
                'Object.fromEntries(ns.args.map(c=>[c,{rep:ns.singularity.getCompanyRep(c),favor:ns.singularity.getCompanyFavor(c)}]))',
                '/Temp/economic-reset-company-input.txt',companies.map(([c])=>c),false,1,50,true));
            observation.companySampleAt=now;
        }catch{}
    }
    try{ns.write(file,JSON.stringify(observation),"w");}catch{}
    const rate=Number.isFinite(observation.rate)&&now-(observation.rateAt??Number.NaN)<=300000?observation.rate:null;
    if(!names.length)return {...evaluateEconomicReset(input),netMoneyRate:rate};
    let grossRate: number | null=null;
    try{grossRate=grossIncomeRate(await getNsDataThroughFile(ns,'ns.getMoneySources().sinceInstall',
        '/Temp/economic-reset-money-sources.txt',[],false,1,50,true),ageMs);}catch{}
    // Fund gaps at the better of net-wealth and gross-income rates (see grossIncomeRate).
    const fundingRate=Math.max(rate??0,grossRate??0)||null;
    const planned=new Set(purchaseableAugs.map(a=>a.name)),available=new Set([...ownedAugmentations,...planned]);
    const remaining=Object.values(augmentationData).filter(a=>a.name!==strNF&&!a.name.startsWith("SoA - ")&&
        !a.owned&&!planned.has(a.name)&&isPurchaseTargetAug(a)&&a.prereqs.every(p=>available.has(p)));
    const remainingFor=(f: FactionData)=>remaining.filter(a=>f.augmentations.includes(a.name));
    const companyMilestone=companies.map(([company,faction])=>{
        const c=observation.companies?.[company],f=factionData[faction];
        const after=favorAfterInstall(c?.favor??Number.NaN,c?.rep??Number.NaN);
        const usable=!!f&&f.augmentations.some(n=>names.includes(n)||remaining.some(a=>a.name===n));
        return c&&after!==null&&usable&&after-c.favor>=20?{company,faction,rep:c.rep,favor:c.favor,after,
            observedJoinedAt:observation.joinedAt[faction]}:null;
    }).filter((m): m is NonNullable<typeof m> => m!==null).sort((a,b)=>(b.after-b.favor)-(a.after-a.favor))[0]??null;
    const threshold=getFavorToDonate();
    const favorMilestone=factions.map(f=>{
        const after=favorAfterInstall(f.favor,f.reputation);
        const useful=remainingFor(f).some(a=>a.reputation>f.reputation&&shouldAllowDonationForAug(a));
        return useful&&![gangFaction,...factionsWithoutDonation].includes(f.name)&&after!==null&&
            f.favor<threshold&&after>=threshold?{faction:f.name,rep:f.reputation,favor:f.favor,after,threshold}:null;
    }).filter((m): m is NonNullable<typeof m> => m!==null)[0]??null;
    const targets=getRecentFactionRepTargets(ns,reset,120000).filter(t=>t.status==="active"&&
        !isFactionRepTargetSuperseded(t,idleStatus)&&Number(t.remainingRep)>0&&Number(t.etaMs)>0);
    const repRates=new Map(targets.map(t=>[t.factionName,1000*Number(t.remainingRep)/Number(t.etaMs)]));
    const budget=getCashStocksAugBudget(),batchCost=status.total_rep_cost+status.total_aug_cost;
    const queued=status.awaiting_install_augs.filter(n=>!n.startsWith("SoA - ")).length;
    const candidates: MarginalAug[]=[];
    for(const aug of remaining){
        const providers=aug.joinedFactionsWithAug();
        if(!providers.length)continue;
        let best: MarginalAug | null=null;
        for(const f of providers){
            const repRate=repRates.get(f.name),gap=Math.max(0,aug.reputation-f.reputation);
            const donationNow=shouldAllowDonationForAug(aug)&&canDonateToFaction(f);
            const repEtaMs=gap===0||donationNow?0:repRate!==undefined&&repRate>0?1000*gap/repRate:null;
            if(repEtaMs===null)continue;
            const sorted=normalizePurchaseOrderPrereqs(ns,[...purchaseableAugs,aug],"economic marginal candidate");
            if(!sorted.includes(aug)||sorted.length!==purchaseableAugs.length+1)continue;
            const [,repCost,augCost]=computeCosts(sorted);
            // computeCosts chooses the real best joined supplier. Do not claim an
            // instant donation when the chosen provider is not donation eligible.
            const totalCost=repCost+augCost;
            const after=favorAfterInstall(f.favor,f.reputation);
            const favorBoost=after===null?1:(1+after/100)/(1+f.favor/100);
            const joinedAt=observation.joinedAt[f.name];
            const rejoinMs=joinedAt!==undefined&&Number.isFinite(joinedAt)?
                Math.max(120000,joinedAt-reset.lastAugReset):null;
            const resetRepEta=repRate!==undefined&&repRate>0?1000*aug.reputation/(repRate*Math.max(1,gain)*favorBoost):null;
            const row=estimateMarginalAug({name:aug.name,price:aug.price,totalCost,batchCost,budget,rate:fundingRate??Number.NaN,repEtaMs,
                queueMultiplier:augCountMult??0,queued,postResetRepEtaMs:resetRepEta,rejoinMs,gain});
            if(!best||(row.waitMs!==null&&(best.waitMs===null||row.waitMs<best.waitMs)))best=row;
            if(after!==null&&after>=threshold&&shouldAllowDonationForAug(aug)&&
                ![gangFaction,...factionsWithoutDonation].includes(f.name)){
                const d=estimateMarginalAug({name:aug.name,price:aug.price,totalCost,batchCost,budget,rate:fundingRate??Number.NaN,repEtaMs,
                    queueMultiplier:augCountMult??0,queued,postResetRepEtaMs:0,rejoinMs,gain,
                    postResetDonation:getCostOfReputation(aug.reputation)});
                if(best&&d.afterResetMs!==null&&(best.afterResetMs===null||d.afterResetMs<best.afterResetMs))
                    best={...best,afterResetMs:d.afterResetMs,postResetMethod:"donation"};
            }
        }
        if(best)candidates.push(best);
    }
    const nextActiveEtaMs=targets.length?Math.min(...targets.map(t=>Number(t.etaMs))):null;
    let plan=evaluateEconomicReset({...input,candidates,companyMilestone,favorMilestone,nextActiveEtaMs});
    // One fixed grace per augmentation cycle, not a rolling five-minute delay
    // whenever a different target becomes close.
    if(plan.waitNear){
        observation.nearGraceDeadline??=now+300000;
        try{ns.write(file,JSON.stringify(observation),"w");}catch{}
        if(now>=observation.nearGraceDeadline)
            plan=evaluateEconomicReset({...input,candidates,companyMilestone,favorMilestone,nextActiveEtaMs,allowNearWait:false});
    }
    // Keep the prior conservative adaptive fallback for non-economic cases, but
    // never let it veto an explicit economic decision.
    const fallback=adaptiveResetDecision({...input,nextEtaMs:nextActiveEtaMs});
    return {...plan,install:plan.install||(!plan.waitNear&&fallback.install),
        reason:!plan.install&&!plan.waitNear&&fallback.install?fallback.reason:plan.reason,
        netMoneyRate:rate,grossIncomeRate:grossRate,batchCost,budget,candidatesEvaluated:candidates.length,nextActiveEtaMs};
}

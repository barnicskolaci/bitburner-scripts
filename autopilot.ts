import type { AutocompleteData, NS } from '@ns';
import type { BenchmarkRecord } from './types/Telemetry.js';

type AutopilotResetInfo = ReturnType<NS['getResetInfo']>;
type AutopilotBitNodeMultipliers = Awaited<ReturnType<NS['getBitNodeMultipliers']>>;
type AutopilotPlayer = ReturnType<NS['getPlayer']>;
type AutopilotProcess = ReturnType<NS['ps']>[number] & { server: string };
type AutopilotScriptArgument = string | number | boolean;
type AutopilotSleeve = { memory: number };
type AutopilotPurchaseResult = { success: boolean; message?: string };
type AutopilotAutocompleteData = Omit<AutocompleteData, 'flags'> & {
    flags(schema: [string, string | number | boolean | string[] | null][]): Record<string, unknown>;
};
type EarlyBootstrapResult = {
    homeRamUpgrades: [number, number][];
    tor: boolean;
    programs: string[];
    homeRam: number;
    cash: number;
    nextHomeRamCost: number;
};
type AutopilotBenchmarkPrevious = {
    augStart: number;
    casinoComplete: boolean;
    navigator: boolean;
    portCrackers: boolean;
    darknetRunning: boolean;
    daedalusJoined: boolean;
    redPillInstalled: boolean;
};

import { writeBenchmark, benchmarkRevision, benchmarkClock } from './benchmark-policy.js';
import { readPolicyOverrides } from './policy-overrides.js';
import { runHarvestPass } from './harvest-launch.js';
import { liquidateAugmentationStocks } from './helpers.js';
import {
    log, getFilePath, getConfiguration, getNsDataThroughFile, runCommand, waitForProcessToComplete,
    getActiveSourceFiles, tryGetBitNodeMultipliers, getStocksValue, unEscapeArrayArgs,
    formatMoney, formatDuration, formatRam, getErrorInfo, tail, jsonReplacer, scanAllServers
} from './helpers.js'
import { usesDaedalusVictoryPriority, progressionHomeRamFloor } from './victory-policy.js';
import { sleeveFundingFile, observeSleeveFunding } from './infrastructure-policy.js';
import { evaluateDaedalusEligibility } from './daedalus-eligibility-policy.js';
import { decidePreCasinoInfiltrationLaunch, parsePreCasinoAttemptRecord } from './pre-casino-infiltration-policy.js';
import { dismissIdleNotification, dismissSafeNotification, deferFactionInvitation, returnToTerminal } from './ui-idle.js';

const autopilotVersion = "2026-12-05-casino-infiltration.1";
const stockValueHelperRam = 3.6;
const ownedAugmentationsHelperRam = 6.6;
const earlyBootstrapHelperRam = 12;
const factionManagerInstallRefreshInterval = 60 * 1000;
const preCasinoInfiltrationFile = "/Temp/autopilot-pre-casino-infiltration.txt";
const preCasinoInfiltrationResultFile = "/Temp/autopilot-pre-casino-infiltration-result.txt";
const preCasinoInfiltrationAttemptsFile = "/Temp/autopilot-pre-casino-infiltration-attempts.txt";
const casinoCompleteFile = "/Temp/autopilot-casino-complete.txt";
const casinoInfiltrationFile = "/Temp/autopilot-casino-infiltration.txt";
const casinoInfiltrationResultFile = "/Temp/autopilot-casino-infiltration-result.txt";
const earlyBootstrapPurchasesFile = `/Temp/early-bootstrap-purchases-${autopilotVersion}.txt`;
const casinoEarningsLimit = 10e9;
const casinoSkipMoneyThreshold = 10e9;

const preCasinoBlockedScripts = [
    'daemon.js',
    'work-for-factions.js',
    'stockmaster.js',
    'sleeve.js',
    'run-corporation.js',
    'corporation.js',
    'Tasks/darknet-manager.js',
    'graft-manager.js',
    'gangs.js',
    'go.js',
    'stats.js',
    'hacknet-upgrade-manager.js',
    'spend-hacknet-hashes.js',
    'Tasks/tor-manager.js',
    'Tasks/program-manager.js',
    'Tasks/contractor.js',
    'Tasks/ram-manager.js',
    'Tasks/backdoor-all-servers.js',
    'Tasks/crack-host.js',
    'host-manager.js',
    'faction-manager.js',
    'bladeburner.js',
    'stanek.js',
    'analyze-hack.js',
    '/Remote/weak-target.js',
    '/Remote/grow-target.js',
    '/Remote/hack-target.js',
    '/Remote/manualhack-target.js',
    '/Remote/share.js',
];
const earlyBootstrapBlockedScripts = [
    'daemon.js',
    'hack.js',
    'work-for-factions.js',
    'stockmaster.js',
    'sleeve.js',
    'run-corporation.js',
    'corporation.js',
    'Tasks/darknet-manager.js',
    'graft-manager.js',
    'gangs.js',
    'go.js',
    'stats.js',
    'faction-manager.js',
];
const moneyFocusBlockedScripts = [
    'work-for-factions.js',
    'go.js',
    'gangs.js',
    'sleeve.js',
    'bladeburner.js',
    'graft-manager.js',
    'faction-manager.js',
    'Tasks/backdoor-all-servers.js',
];

const argsSchema = [ // The set of all command line arguments
    ['next-bn', 0], // If we destroy the current BN, the next BN to start
    ['disable-auto-destroy-bn', false], // Set to true if you do not want to auto destroy this BN when done
    ['disable-intelligence-harvest', false], // Skip both bounded intelligence purchase passes.
    ['disable-dashboard', false], // Do not open the dashboard.js control panel when autopilot starts.
    ['disable-opportunistic-soa', false],
    ['disable-hybrid-rolling', false], // Retain hybrid allocation but restore burst scheduling.
    ['disable-early-cycle-policy', false], // Restore the previous ordinary early-install policy.
    ['install-at-aug-count', 6], // Automatically install when we can afford this many new augmentations (with NF only counting as 1). Note: This number will automatically be increased by 1 for every level of SF11 you have (up to 3)
    ['install-at-aug-plus-nf-count', 10], // or... automatically install when we can afford this many augmentations including additional levels of Neuroflux.  Note: This number will automatically be increased by 1 for every level of SF11 you have (up to 3)
    ['install-for-augs', ["The Red Pill"]], // or... automatically install as soon as we can afford one of these augmentations
    ['install-countdown', 5 * 60 * 1000], // If we're ready to install, wait this long first to see if more augs come online (we might just be gaining momentum)
    ['time-before-boosting-best-hack-server', 15 * 60 * 1000], // Wait this long before picking our best hack-income server and spending hashes on boosting it
    ['reduced-aug-requirement-per-hour', 0.5], // For every hour since the last reset, require this many fewer augs to install.
    ['interval', 2000], // Wake up this often (milliseconds) to check on things
    ['interval-check-scripts', 10000], // Get a listing of all running processes on home this frequently
    ['high-hack-threshold', 8000], // Once hack level reaches this, we start daemon in high-performance hacking mode
    ['enable-bladeburner', null], // (Deprecated) Bladeburner is now always enabled if it's available. Use '--disable-bladeburner' to explicitly turn off
    ['disable-bladeburner', false], // This will instruct daemon.js not to run the bladeburner.js, even if bladeburner is available.
    ['wait-for-4s-threshold', 0.9], // Set to 0 to not reset until we have 4S. If money is above this ratio of the 4S Tix API cost, don't reset until we buy it.
    ['disable-wait-for-4s', false], // If true, will doesn't wait for the 4S Tix API to be acquired under any circumstantes
    ['disable-rush-gangs', false], // Set to true to disable focusing work-for-faction on Karma until gangs are unlocked
    ['disable-casino', false], // Set to true to disable running the casino.js script automatically
    ['disable-casino-infiltration', false], // Set to true to skip the one MegaCorp cash infiltration tried before the casino
    ['disable-corporation', false], // Set to true to disable running corporation automation when BN3/SF3.3 makes it available
    ['disable-darknet', false], // Set to true to disable running Bitburner 3.0 darknet automation
    ['disable-grafting', false], // Set to true to disable conservative augmentation grafting automation
    ['stanek-max-charges', 10], // Passed to stanek.js as --max-charges. Charging holds all home RAM (no hacking, no faction work or infiltration) after every install; the charge-count bonus scales only ((n+1)/5)^0.07, so 10 charges keep ~93% of the 30-charge bonus while 30 charges cost 2-5 min of each 13-18 min cycle.
    ['spend-hashes-on-server-hacking-threshold', 0.1], // Threshold for how good hacking multipliers must be to merit spending hashes for boosting hack income. Set to a large number to disable this entirely.
    ['on-completion-script', null], // Spawn this script when we defeat the bitnode
    ['on-completion-script-args', []], // Optional args to pass to the script when we defeat the bitnode
    ['legacy-timed-xp', false], // Opt out of hybrid RAM scheduling and use the old timed XP-only windows.
    ['xp-mode-interval-minutes', 55], // Every time this many minutes has elapsed, toggle daemon.js to runing in --xp-only mode, which prioritizes earning hack-exp rather than money
    ['xp-mode-duration-minutes', 5], // The number of minutes to keep daemon.js in --xp-only mode before switching back to normal money-earning mode.
    ['money-focus', false], // In BN3 money mode, prioritize earning money and buying RAM over focus/side activities.
    ['no-tail-windows', false], // Set to true to prevent the default behaviour of opening a tail window for certain launched scripts. (Doesn't affect scripts that open their own tail windows)
    ['fixed-tail-layout', false], // Opt out of automatic top-centre docking and use the tail coordinates below.
    ['tail-x', 675], // Fallback/manual autopilot.js tail window x position.
    ['tail-y', 0], // Default autopilot.js tail window y position.
    ['tail-width', 1400], // Default autopilot.js tail window width.
    ['tail-height', 377], // Default autopilot.js tail window height.
    ['work-tail-x', 900], // Optional x position for the work-for-factions.js tail window.
    ['work-tail-y', 650], // Optional y position for the work-for-factions.js tail window.
    ['work-tail-width', 1400], // Optional width for the work-for-factions.js tail window.
    ['work-tail-height', 377], // Optional height for the work-for-factions.js tail window.
    ['cross-city-background-training', true], // Let work-for-factions start gym training in a gym city, then travel elsewhere for infiltration while training continues.
] as const;

type AutopilotOptions = NonNullable<ReturnType<typeof getConfiguration<typeof argsSchema>>>;

export function autocomplete(data: AutopilotAutocompleteData, args: string[]): string[] {
    const flagsSchema: [string, string | number | boolean | string[] | null][] = argsSchema.map(([name, value]): [string, string | number | boolean | string[] | null] => [
        name,
        value === null ? null : typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
            ? value
            : Array.from(value),
    ]);
    data.flags(flagsSchema);
    const lastFlag = args.length > 1 ? args[args.length - 2] : null;
    if (lastFlag === "--on-completion-script")
        return data.scripts;
    return [];
}

/** The entire program is now wrapped in the main functino to avoid objects in
 * global shared memory surviving between multiple invocations of this script.
 * @param {NS} ns **/
export async function main(ns: NS): Promise<void> {
    ns.ramOverride(4.2);
    ns.disableLog('disableLog');
    for (const logName of ['scan', 'getServerMaxRam', 'getServerUsedRam', 'getServerMoneyAvailable', 'ps', 'sleep'])
        ns.disableLog(logName);
    const persistentLog = "log.autopilot.txt";
    const factionManagerOutputFile = "/Temp/affordable-augs.txt"; // Temp file produced by faction manager with status information
    const lateGameNetburnersMoneyThreshold = 100e9;
    const lateGameCompanyWorkMoneyThreshold = 100e9;
    const defaultBnOrder: number[] = [ // The order in which we intend to play bitnodes
        // 1st Priority: Key new features and/or major stat boosts
        4.3,  // Normal. Need singularity to automate everything, and need the API costs reduced from 16x -> 4x -> 1x reliably do so from the start of each BN
        1.2,  // Easy.   Big boost to all multipliers (16% -> 24%), and no penalties to slow us down. Should go quick.
        5.1,  // Normal. Unlock intelligence stat early to maximize growth, getBitNodeMultipliers + Formulas.exe for more accurate scripts, and +8% hack mults
        1.3,  // Easy.   The last bonus is not as big a jump (24% -> 28%), but it's low-hanging fruit
        2.1,  // Easy.   Unlocks gangs, which reduces the need to grind faction and company rep for getting access to most augmentations, speeding up all BNs

        // 2nd Priority: More new features, from Harder BNs. Things will slow down for a while, but the new features should pay in dividends for all future BNs
        3.3,  // Hard.   Unlock full corporation APIs before BN10 to provide an independent economy for Covenant sleeve funding.
        10.1, // Hard.   Unlock sleeves and grafting after the corporation economy is available.
        8.2,  // Hard.   8.1 immediately unlocks stocks, 8.2 doubles stock earning rate with shorts. Stocks are never nerfed in any BN (4S can be made too pricey though), and we have a good pre-4S stock script.
        13.1, // Hard.   Unlock Stanek's Gift. We've put a lot of effort into min/maxing the Tetris, so we should try to get it early, even though it's a hard BN. I might change my mind and push this down if it proves too slow.
        7.1,  // Hard.   Unlocks the bladeburner API (and bladeburner outside of BN 6/7). Many recommend it before BN9 since it ends up being a faster win condition in some of the tougher bitnodes ahead.
        9.1,  // Hard.   Unlocks hacknet servers. Hashes can be earned and spent on cash very early in a tough BN to help kick-start things. Hacknet productin/costs improved by 12%
        14.2, // Hard.   Boosts go.js bonuses, but note that we can automate IPvGO from the very start (BN1.1), no need to unlock it. 14.1 doubles all bonuses. 14.2 unlocks the cheat API.

        // 3nd Priority: With most features unlocked, max out SF levels roughly in the order of greatest boost and/or easiest difficulty, to hardest and/or less worthwhile
        2.3,  // Easy.   Boosts to crime success / money / CHA will speed along gangs, training and earning augmentations in the future
        5.3,  // Normal. Diminishing boost to hacking multipliers (8% -> 12% -> 14%), but relatively normal bitnode, especially with other features unlocked
        11.3, // Normal. Decrease augmentation cost scaling in a reset (4% -> 6% -> 7%) (can buy more augs per reset). Also boosts company salary/rep (32% -> 48% -> 56%), which we have little use for with gangs.)
        14.3, // Hard.   Makes go.js cheats slightly more successful, increases max go favour from (100->120) and not too difficult to get out of the way
        13.3, // Hard.   Make stanek's gift bigger to get more/different boosts
        9.2,  // Hard.   Start with 128 GB home ram. Speeds up slow-starting new BNs, but less important with good ram-dodging scripts. Hacknet productin/costs improved by 12% -> 18%.
        9.3,  // Hard.   Start each new BN with an already powerful hacknet server, but *only until the first reset*, which is a bit of a damper. Hacknet productin/costs improved by 18% -> 21%
        10.3, // Hard.   Get the last 2 sleeves (6 => 8) to boost their productivity ~30%. These really help with Bladeburner below.

        // 4th Priority: Play some Bladeburners. Mostly not used to beat other BNs, because for much of the BN this can't be done concurrently with player actions like crime/faction work, and no other BNs are "tuned" to be beaten via Bladeburner win condition
        6.3,  // Normal. The 3 easier bladeburner BNs. Boosts combat stats by 8% -> 12% -> 14%
        7.3,  // Hard.   The remaining 2 hard bladeburner BNs. Boosts all Bladeburner mults by 8% -> 12% -> 14%, so no interaction with other BNs unless trying to win via Bladeburner.

        // Low Priority:
        8.3,  // Hard.   Just gives stock "Limit orders" which we don't use in our scripts,
        15.3, // ???.    The Secrets of the Dark Net
        12.9999 // Easy. Keep playing forever. Only stanek scales very well here, there is much work to be done to be able to climb these faster.
    ];
    const augTRP = "The Red Pill";
    const augCashRoot = "CashRoot Starter Kit";
    const augSoaWksHarmonizer = "SoA - phyzical WKS harmonizer";
    const augStanek = `Stanek's Gift - Genesis`;
    const portCrackerCosts: Record<string, number> = {
        "BruteSSH.exe": 500e3,
        "FTPCrack.exe": 1.5e6,
        "relaySMTP.exe": 5e6,
        "HTTPWorm.exe": 30e6,
        "SQLInject.exe": 250e6,
    };
    const portCrackerNames = Object.keys(portCrackerCosts);

    let options: AutopilotOptions; // The options used at construction time
    let playerInGang = false, rushGang = false; // Tells us whether we're should be trying to work towards getting into a gang
    let _: unknown;
    let playerInBladeburner = false; // Whether we've joined bladeburner
    let wdHack: number | null = null; // If the WD server is available (i.e. TRP is installed), caches the required hack level
    let ranCasino = false; // Flag to indicate whether we've finished the casino bootstrap for this reset.
    // Set when this reset's one Joe's Guns pre-casino infiltration ended without a retryable result (e.g. a
    // manual-inspection pause or exhausted hospital retries). Normal pre-casino automation then earns the
    // $300k casino stake instead of autopilot blocking every launch forever (BN11.2 2026-12-08 05:20-06:15:
    // $1262, hacking 1, nothing launched for 55 min after an install).
    let preCasinoInfiltrationEnded = false;
    let alreadyJoinedDaedalus = false, autoJoinDaedalusUnavailable = false, reservingMoneyForDaedalus = false, disableStockmasterForDaedalus = false; // Flags to indicate that we should be keeping 100b cash on hand to earn an invite to Daedalus
    let prioritizeHackForDaedalus = false, prioritizeHackForWd = false;
    let lastDaedalusJoinAttempt = 0;
    let lastScriptsCheck = 0; // Last time we got a listing of all running scripts
    let lastWdCrackAttempt = 0; // Last time we tried to root w0r1d_d43m0n ourselves
    let homeRam = 0; // Amount of RAM on the home server, last we checked
    let killScripts: string[] = []; // A list of scripts flagged to be restarted due to changes in priority
    let criticalAutopilotRamReserve = 0; // Home RAM needed for autopilot's own temp-helper scripts.
    let dictOwnedSourceFiles: Record<number, number> = {}; // Player owned source files
    let unlockedSFs: Record<number, number> = {}, nextBn = 0; // Info for the current bitnode
    let resetInfo: AutopilotResetInfo; // Information about the current bitnode, loaded before the main loop
    let bitNodeMults: AutopilotBitNodeMultipliers; // bitNode multipliers that can be automatically determined after SF-5
    let singularityAvailable = false; // Whether Singularity calls actually work in this runtime.
    let playerInstalledAugCount: number | null = null; // Number of augs installed, or null if we don't have SF4 and can't tell.
    let installedAugmentations: string[] = [];
    let acceptedStanek = false, stanekLaunched = false;
    let daemonStartTime = 0; // The time we personally launched daemon.
    let lastFactionManagerRefresh = 0; // Last time autopilot refreshed faction-manager output itself
    let bnCompletionSuppressed = false; // Flag if we've detected that we've won the BN, but are suppressing a restart
    let sleevesMaxedOut = false; // Flag used only when the player is replaying BN 10 with all sleeves but has suppressed auto-destroying the BN, to allow continued auto-installs
    let bn10SleevesIncomplete = false; // Flag used after BN10 is complete to preserve cash for Covenant sleeve purchases
    let bn10SleeveReserve = 0; // Current cash reserve needed for the next Covenant sleeve or memory purchase
    let autopilotHandoffLaunched = false;
    let cachedStocksValue = 0;
    let forceStockLiquidation = false;
    let startupTerminalPending = true;
    let loggedBnCompletion = false; // Flag set to ensure that if we choose to stay in the BN, we only log the "BN completed" message once per reset.

    // BENCHMARK-V1: JSON Lines in a supported, persistent Bitburner text file.
    let benchmarkLastSample = 0;
    let benchmarkPrevious: AutopilotBenchmarkPrevious | null = null;
    let benchmarkWarned = false;

    function benchmarkAppend(ns: NS, event: string, fields: object = {}) {
        try {
            const now = Date.now();
            writeBenchmark(ns, {
                schema: 1, event, ts: now, benchmarkRevision,
                node: resetInfo.currentNode,
                nodeLevel: (dictOwnedSourceFiles[resetInfo.currentNode] || 0) + 1,
                nodeStart: resetInfo.lastNodeReset,
                augStart: resetInfo.lastAugReset,
                elapsedMs: now - resetInfo.lastNodeReset,
                ...fields
            }, "autopilot");
        } catch (err) {
            if (!benchmarkWarned) {
                benchmarkWarned = true;
                ns.print("WARN: Benchmark write failed: " + String(err));
            }
        }
    }

    function benchmarkSample(ns: NS, player: AutopilotPlayer) {
        const now = Date.now();
        if (now - benchmarkLastSample < 60000) return;
        benchmarkLastSample = now;
        const collectionStart=benchmarkClock();
        try {
            const programs = ["BruteSSH.exe", "FTPCrack.exe", "relaySMTP.exe",
                "HTTPWorm.exe", "SQLInject.exe", "DarkscapeNavigator.exe", "Formulas.exe"]
                .filter(p => ns.fileExists(p, "home"));
            const processes = ns.ps("home");
            const scripts = processes.map(p => p.filename.split("/").pop());
            const managers = ["daemon.js", "work-for-factions.js", "stockmaster.js",
                "darknet-manager.js", "darknet.js", "infiltration-runner.js", "casino.js"]
                .filter(p => scripts.includes(p));
            const target = parseJsonSafe(ns.read("/Temp/work-for-factions-rep-target.txt"));
            const focus = parseJsonSafe(ns.read("/Temp/focus-stop.txt"));
            const sources = ns.getMoneySources();
            const state = {
                augStart: resetInfo.lastAugReset,
                casinoComplete: ranCasino || isCasinoMarkedComplete(ns),
                navigator: programs.includes("DarkscapeNavigator.exe"),
                portCrackers: programs.filter(p => !["DarkscapeNavigator.exe", "Formulas.exe"].includes(p)).length === 5,
                darknetRunning: managers.includes("darknet.js"),
                daedalusJoined: player.factions.includes("Daedalus"),
                redPillInstalled: installedAugmentations.includes("The Red Pill")
            };
            // Observed transitions, not exact acquisition times. A new process starts a new observation window.
            const stateKeys: (keyof AutopilotBenchmarkPrevious)[] = [
                'augStart', 'casinoComplete', 'navigator', 'portCrackers', 'darknetRunning', 'daedalusJoined', 'redPillInstalled',
            ];
            const changes = benchmarkPrevious ? stateKeys.filter(key => state[key] !== benchmarkPrevious?.[key]) : [];
            if (benchmarkPrevious === null) {
                // Persistent marker distinguishes an actual reset from a script restart.
                try {
                    const markerFile = "benchmark-state.txt";
                    const prior = parseJsonSafe(ns.read(markerFile));
                    const sameNode = prior?.nodeStart === resetInfo.lastNodeReset && prior?.node === resetInfo.currentNode;
                    const observed = prior?.nodeStart != null && prior?.augStart != null;
                    const transition = !observed ? "first-observation" : !sameNode ? "node-reset" :
                        prior.augStart !== resetInfo.lastAugReset ? "augmentation-reset" : "script-restart";
                    benchmarkAppend(ns, "session_start", {
                        transition, previous: observed ? prior : null,
                        pid: ns.pid, scriptVersion: autopilotVersion,
                        sourceFiles: dictOwnedSourceFiles, bitNodeMults, args: ns.args,
                        installedAugmentations: playerInstalledAugCount === null ? null : installedAugmentations,
                        installedNeuroFlux: resetInfo.ownedAugs instanceof Map ? (resetInfo.ownedAugs.get('NeuroFlux Governor') ?? 0) : null,
                        strategyRevisionChanged: observed ? prior.revision !== benchmarkRevision : null,
                        observedDelayMs: now - resetInfo.lastAugReset
                    });
                    ns.write(markerFile, JSON.stringify({
                        node: resetInfo.currentNode, nodeStart: resetInfo.lastNodeReset,
                        augStart: resetInfo.lastAugReset, observedAt: now, revision: benchmarkRevision
                    }), "w");
                } catch { /* Optional marker; ordinary samples must still be recorded. */ }
            }
            const sampleFields = {
                initialObservation: benchmarkPrevious === null,
                pid: ns.pid,
                augElapsedMs: now - resetInfo.lastAugReset,
                changes,
                state,
                money: player.money,
                cachedStocksValue,
                // BENCHMARK-V2: capture policy inputs without new dynamic API requests.
                mults: player.mults,
                jobs: player.jobs,
                city: player.city,
                reserveCash: Number(ns.read("reserve.txt") || 0),
                ramPriority: (() => {
                    const p = parseJsonSafe(ns.read("/Temp/home-ram-priority.txt"));
                    return p && p.homeRam === ns.getServerMaxRam("home") && now - p.updated < 120000 ? p : null;
                })(),
                installPlan: (() => {
                    const p = parseJsonSafe(ns.read("/Temp/faction-manager-install-state.txt"));
                    return p?.lastAugReset === resetInfo.lastAugReset ? p : null;
                })(),
                goal: { wdHack: isFiniteNumber(wdHack) ? wdHack : null,
                    prioritizeHackForWd, prioritizeHackForDaedalus, reservingMoneyForDaedalus, forceStockLiquidation },
                managerArgs: processes.filter(p => ["daemon.js", "hack.js", "work-for-factions.js", "stockmaster.js"].includes(p.filename.split("/").pop() ?? ''))
                    .map(p => ({ file: p.filename, pid: p.pid, args: p.args })),
                skills: player.skills,
                exp: player.exp,
                homeRam: ns.getServerMaxRam("home"),
                homeUsedRam: ns.getServerUsedRam("home"),
                installedAugCount: playerInstalledAugCount,
                installedNeuroFlux: resetInfo.ownedAugs instanceof Map ? (resetInfo.ownedAugs.get('NeuroFlux Governor') ?? 0) : null,
                augmentationsKnown: playerInstalledAugCount !== null,
                programs, managers,
                factions: player.factions,
                moneySources: sources,
                repTarget: target?.lastAugReset === resetInfo.lastAugReset &&
                    now - target.updated <= 240000 ? target : null,
                focus: focus && processes.some(p=>p.pid===focus.pid) ? focus : null,
                status: lastStatusLog
            };
            benchmarkAppend(ns,"sample",{...sampleFields,benchmarkCollectionMs:Math.max(0,benchmarkClock()-collectionStart)});
            benchmarkPrevious = state;
        } catch (err) {
            if (!benchmarkWarned) {
                benchmarkWarned = true;
                ns.print("WARN: Benchmark sample failed: " + String(err));
            }
        }
    }

    // Replacements for player properties deprecated since 2.3.0
    function getTimeInAug() { return Date.now() - resetInfo.lastAugReset; }
    function getTimeInBitnode() { return Date.now() - resetInfo.lastNodeReset; }

    /** @param {NS} ns **/
    async function main_start(ns: NS) {
        const runOptions = getConfiguration(ns, argsSchema);
        if (!runOptions || directInstanceCount(ns) > 1) return; // Prevent multiple instances of this script from being started, even with different args.
        options = runOptions; // We don't set the global "options" until we're sure this is the only running instance

        log(ns, `INFO: Auto-pilot engaged... version ${autopilotVersion}`, true, 'info');
        await dismissBlockingStartupModalsDirect(ns);
        try {
            dismissIdleNotification();
            startupTerminalPending = !(returnToTerminal() || eval("document").getElementById("terminal-input"));
        } catch {}
        const flagsSet: (keyof AutopilotOptions)[] = ['disable-auto-destroy-bn', 'disable-bladeburner', 'disable-wait-for-4s', 'disable-rush-gangs', 'disable-corporation', 'disable-darknet', 'disable-grafting'];
        for (const flag of flagsSet)
            if (options[flag] === true)
                log(ns, `INFO: --${flag} is enabled. To turn it off, start autopilot with --${flag} false.`, true);

        if (tryEarlyCasinoHandoffBeforeStartup(ns))
            return;
        ns.ramOverride(6.4);

        let startUpRan = false, keepRunning = true;
        while (keepRunning) {
            try {
                // Start-up actions, wrapped in error handling in case of temporary failures
                if (!startUpRan) startUpRan = await startUp(ns);
                // Main loop: Monitor progress in the current BN and automatically reset when we can afford TRP, or N augs.
                keepRunning = await mainLoop(ns);
            }
            catch (err) {
                log(ns, `WARNING: autopilot.js Caught (and suppressed) an unexpected error:` +
                    `\n${getErrorInfo(err)}`, false, 'warning');
                keepRunning = shouldWeKeepRunning(ns);
            }
            if (keepRunning)
                await ns.sleep(options['interval']);
        }
    }

    /** @param {NS} ns **/
    async function startUp(ns: NS) {
        await persistConfigChanges(ns);

        // Collect and cache some one-time data
        resetInfo = ns.getResetInfo();
        bitNodeMults = await tryGetBitNodeMultipliers(ns);
        dictOwnedSourceFiles = await getActiveSourceFiles(ns, false);
        unlockedSFs = await getActiveSourceFiles(ns, true);
        homeRam = ns.getServerMaxRam("home");
        try {
            ns.singularity.isFocused();
            singularityAvailable = true;
        } catch (err) {
            singularityAvailable = false;
            installedAugmentations = [];
            playerInstalledAugCount = null; // 'null' is treated as 'Unknown'
            log(ns, `WARNING: This script requires Singularity functions to assess purchasable augmentations and ascend automatically. ` +
                `Some functionality will be disabled and you'll have to manage working for factions, purchasing, and installing augmentations yourself.`, true);
        }
        if (singularityAvailable) {
            criticalAutopilotRamReserve = Math.max(criticalAutopilotRamReserve,
                ns.getScriptRam('/Temp/player-augs-installed.txt.js', 'home'));
            const freeRam = getHomeFreeRam(ns);
            if (freeRam >= ownedAugmentationsHelperRam) {
                try {
                    installedAugmentations = await getAutopilotData(ns, 'ns.singularity.getOwnedAugmentations()', parseStringArrayResult, '/Temp/player-augs-installed.txt');
                    playerInstalledAugCount = installedAugmentations.length;
                } catch (err) {
                    installedAugmentations = [];
                    playerInstalledAugCount = null;
                    log_once(ns, `WARNING: failed to refresh owned augmentations at startup. ` +
                        `Singularity is still available; continuing with cached/unknown augmentation data until the next successful refresh.`, true, 'warning');
                }
            } else {
                installedAugmentations = [];
                playerInstalledAugCount = null;
                log_once(ns, `INFO: Skipping owned augmentation refresh until home has enough free RAM. ` +
                    `Needs about ${formatRam(ownedAugmentationsHelperRam)}, free ${formatRam(freeRam)}.`);
            }
        }
        const currentBnProgress = `${resetInfo.currentNode}.${(dictOwnedSourceFiles[resetInfo.currentNode] || 0) + 1}`;
        log(ns, `INFO: Runtime capabilities: BN${currentBnProgress}, ` +
            `SF4=${unlockedSFs[4] || 0}, singularityAvailable=${singularityAvailable}.`, true, 'info');
        // We currently no longer have any one-time logic that needs to be run at the start of a new bitnode
        //if (getTimeInBitnode() < 60 * 1000) // Skip initialization if we've been in the bitnode for more than 1 minute
        //    await initializeNewBitnode(ns);

        // Decide what the next-up bitnode should be
        const getSFLevel = (bn: number) => Number(bn + "." + ((dictOwnedSourceFiles[bn] || 0) + (resetInfo.currentNode == bn ? 1 : 0)));
        const nextSfEarned = getSFLevel(resetInfo.currentNode);
        const nextRecommendedSf = defaultBnOrder.find(v => v - Math.floor(v) > getSFLevel(Math.floor(v)) - Math.floor(v));
        const nextRecommendedBn = Math.floor(nextRecommendedSf ?? Number.NaN);
        nextBn = options['next-bn'] || nextRecommendedBn;
        log(ns, `INFO: After the current BN (${nextSfEarned}), the next recommended BN is ${nextRecommendedBn} until you have SF ${nextRecommendedSf}.` +
            `\nYou are currently earning SF${nextSfEarned}, and you already own the following source files: ` +
            Object.keys(dictOwnedSourceFiles).map(bn => `${bn}.${dictOwnedSourceFiles[Number(bn)]}`).join(", "));
        if (nextBn != nextRecommendedBn)
            log(ns, `WARN: The next recommended BN is ${nextRecommendedBn}, but the --next-bn parameter is set to override this with ${nextBn}.`, true, 'warning');

        return true;
    }

    /** Count current script instances without temp-helper RAM overhead. */
    function directInstanceCount(ns: NS) {
        const scriptName = ns.getScriptName();
        return ns.ps("home").filter(process => process.filename == scriptName).length;
    }

    /** Write any configuration changes to disk so that they will survive resets and new bitnodes
     * @param {NS} ns **/
    async function persistConfigChanges(ns: NS) {
        // Because we cannot pass args to "install" and "destroy" functions, we write them to disk to override defaults
        const changedArgs = argsSchema
            .filter(a => JSON.stringify(options[a[0]], jsonReplacer) != JSON.stringify(a[1]), jsonReplacer)
            .map(a => [a[0], options[a[0]]]);
        // Fix Bug #237 - do not overwrite the config file if one of the arguments provided is of the wrong type
        // This is a copy of new code in helpers.js which generates warnings, but otherwise ignores the errors.
        // We evaluate the same logic here because we want to act on the errors (avoid persisting them)
        for (const [key, finalValue] of changedArgs) {
            const schemaEntry = argsSchema.find(kvp => kvp[0] == key);
            if (!schemaEntry) continue;
            const defaultValue = schemaEntry[1];
            const strFinalValue = JSON.stringify(finalValue, jsonReplacer);
            const strDefaultValue = JSON.stringify(defaultValue, jsonReplacer);
            log(ns, `INFO: Default config has been modified: ${key}=${strFinalValue} (type="${typeof finalValue})" ` +
                `does not match default value of ${key}=${strDefaultValue} (type="${typeof defaultValue}").`);
            if ((typeof finalValue) !== (typeof defaultValue) && defaultValue != null) {
                log(ns, `WARNING: A configuration value provided (${key}=${strFinalValue} - ` +
                    `type="${typeof finalValue}") does not match the expected type "${typeof defaultValue}" ` +
                    `based on the default value (${key}=${strDefaultValue}).` +
                    `\nThis configuration will NOT be persisted, and the script may behave unpredictably.`);
                return;
            }
            if (finalValue !== defaultValue && (typeof finalValue == 'number') && Number.isNaN(finalValue)) {
                log(ns, `WARNING: A numeric configuration value (--${key}) got a value of "NaN" (Not a Number), ` +
                    `which likely indicates it was set to a string value that could not be parsed. ` +
                    `Please double-check the script arguments for mistakes or typos.` +
                    `\nThis configuration will NOT be persisted, and the script may behave unpredictably.`);
                return;
            }
        }

        const strConfigChanges = JSON.stringify(changedArgs, jsonReplacer);
        // Only update the config file if it doesn't match the most resent set of run args
        const configPath = `${ns.getScriptName()}.config.txt`
        const currentConfig = ns.read(configPath);
        if ((strConfigChanges.length > 2 || currentConfig) && strConfigChanges != currentConfig) {
            ns.write(configPath, strConfigChanges, "w");
            log(ns, `INFO: Updated "${configPath}" to persist the most recent run args through resets: ${strConfigChanges}`, true, 'info');
        }
    }

    /** Logic run once at the beginning of a new BN
     * @param {NS} ns */
    async function initializeNewBitnode(ns: NS) {
        // Nothing to do here (yet)
    }

    /** Logic run periodically throughout the BN
     * @param {NS} ns */
    async function mainLoop(ns: NS) {
        // Saved story alerts and Decide later are safe even while UI automation is active.
        // Keep other notifications and terminal navigation behind the existing ownership guard.
        try {
            const safeDismissed = dismissSafeNotification();
            const uiBusy = ns.ps("home").some(p => /(?:^|\/)(?:infiltrate|infiltration-runner|money-infiltration|casino(?:-roulette|-blackjack)?|ascend|graft-manager|go)\.js$/.test(p.filename));
            if (!safeDismissed && !uiBusy && !eval("window").tmrAutoInf) {
                dismissIdleNotification();
                if (startupTerminalPending) {
                    const doc = eval("document");
                    if (doc.getElementById("terminal-input")) startupTerminalPending = false;
                    else if (!ns.ps("home").some(p => /(?:^|\/)work-for-factions\.js$/.test(p.filename)))
                        startupTerminalPending = !returnToTerminal(doc);
                }
            }
        } catch {}
        if (!options['no-tail-windows']) applyAutopilotTailLayout(ns);
        ensureAutoUpdater(ns);
        forceStockLiquidation = false;
        const player = await getPlayerInfo(ns);
        if (handlePreCasinoBootstrap(ns, player)) {
            benchmarkSample(ns, player);
            return !autopilotHandoffLaunched && shouldWeKeepRunning(ns);
        }
        await updateCachedData(ns);
        const stocksValue = await getStocksValueIfRamAvailable(ns);
        cachedStocksValue = stocksValue;
        benchmarkSample(ns, player);
        await checkOnDaedalusStatus(ns, player, stocksValue);
        await checkIfBnIsComplete(ns, player);
        // Publish outside daemon argument selection, including high-hack timing modes.
        if(resetInfo.currentNode===10&&bn10SleevesIncomplete&&bn10SleeveReserve>0){
            let prior=null;try{prior=JSON.parse(ns.read(sleeveFundingFile)||"null");}catch{}
            const goal=observeSleeveFunding(prior,{reset:resetInfo,now:Date.now(),target:bn10SleeveReserve,
                cash:(await getPlayerInfo(ns)).money,stocks:Math.max(0,stocksValue||0),income:ns.getMoneySources().sinceInstall});
            await ns.write(sleeveFundingFile,JSON.stringify(goal),"w");
        }else if(ns.read(sleeveFundingFile))ns.rm(sleeveFundingFile);
        if (await maybeBuyWorldDaemonPortCrackers(ns, player, stocksValue))
            return shouldWeKeepRunning(ns);
        manageReservedMoney(ns, player, stocksValue);
        await maybeAcceptStaneksGift(ns, player);
        if (await maybeDoCasino(ns, player))
            return !autopilotHandoffLaunched && shouldWeKeepRunning(ns);
        await checkOnRunningScripts(ns, player);
        if (autopilotHandoffLaunched)
            return false;
        await maybeInstallAugmentations(ns, player);
        if (autopilotHandoffLaunched)
            return false;
        return shouldWeKeepRunning(ns); // Return false to shut down autopilot.js if we installed augs, or don't have enough home RAM
    }

    /** Launch a tiny script that calls ns.spawn after autopilot exits. */
    function launchSpawnHandoff(ns: NS, targetScript: string, args: AutopilotScriptArgument[]) {
        const handoffScript = getFilePath('spawn-handoff.js');
        const rawArgs = JSON.stringify(args);
        const handoffRam = 3.6;
        let pid = 0, err;
        try {
            pid = ns.run(handoffScript, { threads: 1, ramOverride: handoffRam, temporary: true }, targetScript, rawArgs);
        } catch (error) {
            err = error;
        }
        if (pid) {
            autopilotHandoffLaunched = true;
            return pid;
        }
        throw new Error(`Failed to launch ${handoffScript}` + (err ? `: ${getErrorInfo(err)}` : ''));
    }

    /** Handle the low-RAM casino/pre-casino handoff before startup refreshes add too much dynamic RAM.
     * @param {NS} ns
     * @returns {boolean} true if autopilot should exit now. */
    function tryEarlyCasinoHandoffBeforeStartup(ns: NS) {
        if (options['disable-casino'])
            return false;
        homeRam = ns.getServerMaxRam("home");
        if (homeRam != 8)
            return false;
        const earlyResetInfo = ns.getResetInfo();
        if (earlyResetInfo.currentNode == 8)
            return false;
        resetInfo = earlyResetInfo;
        if (isCasinoMarkedComplete(ns)) {
            log(ns, `INFO: Skipping early casino handoff; casino completion marker is current.`, true, 'info');
            ranCasino = true;
            return false;
        }
        const cash = ns.getServerMoneyAvailable("home");
        const casinoEarnings = ns.getMoneySources().sinceInstall.casino;
        if (casinoEarnings >= casinoEarningsLimit) {
            log(ns, `INFO: Skipping early casino handoff; casino earnings already ${formatMoney(casinoEarnings)}.`, true, 'info');
            ranCasino = true;
            return false;
        }
        if (cash >= casinoSkipMoneyThreshold) {
            log(ns, `INFO: Skipping early casino handoff; cash ${formatMoney(cash)} already meets ${formatMoney(casinoSkipMoneyThreshold)} threshold.`, true, 'info');
            ranCasino = true;
            return false;
        }
        if (cash < 300000) {
            const infiltrationMarker = `${resetInfo.lastAugReset}:Joe's Guns:cash`;
            const decision = claimPreCasinoInfiltrationLaunch(ns, infiltrationMarker,
                parseJsonSafe(ns.read(preCasinoInfiltrationResultFile)));
            if (!decision.launch) {
                log(ns, `INFO: Skipping early pre-casino infiltration handoff (${decision.reason}, ` +
                    `${decision.record.launches} launches this reset).`, true, 'info');
                return false;
            }
            ns.write(preCasinoInfiltrationFile, infiltrationMarker, "w");
            ns.write(preCasinoInfiltrationResultFile, JSON.stringify({ success: false, reason: 'launching' }), "w");
            log(ns, `INFO: Casino bootstrap is below ${formatMoney(300000)}. ` +
                `Handing off to direct pre-casino infiltration at Joe's Guns before startup consumes RAM.`, true, 'info');
            launchSpawnHandoff(ns, getFilePath('infiltration-runner.js'), ['--city', 'Sector-12', '--company', "Joe's Guns", '--cash',
                '--result-file', preCasinoInfiltrationResultFile,
                '--on-completion-script', getFilePath('casino.js'),
                '--on-completion-script-args', JSON.stringify(['--game', 'roulette', ...(options['disable-darknet']?['--disable-darknet']:[]),
                    '--kill-all-scripts', true, '--on-completion-script', ns.getScriptName()])]);
            return true;
        }
        log(ns, `INFO: Handing off to casino.js for roulette before startup consumes RAM.`, true, 'info');
        launchSpawnHandoff(ns, getFilePath('casino.js'), ['--game', 'roulette', ...(options['disable-darknet']?['--disable-darknet']:[]),
            '--kill-all-scripts', true, '--on-completion-script', ns.getScriptName()]);
        return true;
    }

    /** On a fresh 8GB reset, do the casino cash bootstrap before any other helper-heavy orchestration.
     * @param {NS} ns
     * @param {Player} player
     * @returns {boolean} true when pre-casino handling should block the normal loop. */
    function handlePreCasinoBootstrap(ns: NS, player: AutopilotPlayer) {
        const casinoBootstrapPending = !options['disable-casino'] && !ranCasino && !preCasinoInfiltrationEnded &&
            resetInfo.currentNode != 8 && player.money < 300000;
        if (!casinoBootstrapPending)
            return false;

        const runningScripts = getRunningScriptsDirect(ns);
        const findScript = (baseScriptName: string, filter: ((process: AutopilotProcess) => boolean) | null = null) => findScriptHelper(baseScriptName, runningScripts, filter);
        const runningPreCasinoInfiltration = findScript('infiltration-runner.js',
            (process) => process.args.includes("--cash") && process.args.includes("--company") && process.args.includes("Joe's Guns"));
        const killedCount = stopPreCasinoAutomationDirect(ns, runningScripts);
        const infiltrationMarker = `${resetInfo.lastAugReset}:Joe's Guns:cash`;
        if (runningPreCasinoInfiltration) {
            if (ns.read(preCasinoInfiltrationFile) != infiltrationMarker)
                ns.write(preCasinoInfiltrationFile, infiltrationMarker, "w");
            log_once(ns, `INFO: Casino bootstrap is below ${formatMoney(300000)}. ` +
                `Waiting for the one direct pre-casino infiltration at Joe's Guns to finish` +
                `${killedCount > 0 ? `; stopped ${killedCount} existing background script${killedCount == 1 ? '' : 's'}` : ''}.`);
            return true;
        }

        const preCasinoResult = parseJsonSafe(ns.read(preCasinoInfiltrationResultFile));
        const preCasinoLaunch = claimPreCasinoInfiltrationLaunch(ns, infiltrationMarker, preCasinoResult);
        const shouldStartPreCasinoInfiltration = preCasinoLaunch.launch;
        if (shouldStartPreCasinoInfiltration) {
            ns.write(preCasinoInfiltrationFile, infiltrationMarker, "w");
            ns.write(preCasinoInfiltrationResultFile, JSON.stringify({ success: false, reason: 'launching' }), "w");
            log(ns, `INFO: Casino bootstrap is below ${formatMoney(300000)}. ` +
                `Spawning one direct pre-casino infiltration at Joe's Guns for cash.`, true, 'info');
            launchSpawnHandoff(ns, getFilePath('infiltration-runner.js'), ['--city', 'Sector-12', '--company', "Joe's Guns", '--cash',
                '--result-file', preCasinoInfiltrationResultFile,
                '--on-completion-script', getFilePath('casino.js'),
                '--on-completion-script-args', JSON.stringify(['--game', 'roulette', ...(options['disable-darknet']?['--disable-darknet']:[]),
                    '--kill-all-scripts', true, '--on-completion-script', ns.getScriptName()])]);
            return true;
        }

        preCasinoInfiltrationEnded = true;
        log_once(ns, `INFO: Casino bootstrap is below ${formatMoney(300000)}. ` +
            `The direct pre-casino infiltration at Joe's Guns already ended (${preCasinoResult?.reason ?? 'unknown'}, ${preCasinoLaunch.reason}, ${preCasinoLaunch.record.launches} launches); ` +
            `running normal pre-casino automation until the casino stake is earned.`, true, 'info');
        return false;
    }

    /** Apply the per-reset launch budget to the Joe's Guns pre-casino infiltration and persist the count. */
    function claimPreCasinoInfiltrationLaunch(ns: NS, marker: string, preCasinoResult: unknown) {
        const decision = decidePreCasinoInfiltrationLaunch(marker, String(ns.read(preCasinoInfiltrationFile) ?? ''),
            parsePreCasinoAttemptRecord(String(ns.read(preCasinoInfiltrationAttemptsFile) ?? '')),
            isRetryablePreCasinoInfiltrationResult(preCasinoResult));
        ns.write(preCasinoInfiltrationAttemptsFile, JSON.stringify(decision.record), "w");
        return decision;
    }

    function isRetryablePreCasinoInfiltrationResult(result: unknown) {
        if (!isRecord(result)) return true;
        if (result['success']) return false;
        const reason = String(result['reason'] ?? '');
        if (reason.startsWith('exception:') && reason.includes('/Temp/infiltration-'))
            return true;
        return ['launching', 'started', 'hospitalized-retrying', 'travel-failed',
            'go-to-location-failed', 'infiltrate.js-start-failed', 'start-failed',
            'button-not-found', 'timeout', 'reward-click-failed'].includes(reason);
    }

    /** Read player info directly. Temp-helper overhead is too high immediately after roulette on 8GB home.
     * @param {NS} ns
     * @returns {Player} */
    function getPlayerInfo(ns: NS) {
        return ns.getPlayer();
    }

    /** Dismiss UI modals/pages that can block automation after reset or casino handoff.
     * @param {NS} ns */
    async function dismissBlockingStartupModalsDirect(ns: NS) {
        try {
            const doc = eval("document");
            if (deferFactionInvitation(doc)) {
                log(ns, `INFO: Dismissed blocking faction invitation modal.`, false, 'info');
                return true;
            }

            const bodyText = doc.body?.innerText || doc.body?.textContent || "";
            if (!isBladeburnerCinematicText(bodyText)) return false;
            for (let i = 0; i < 140; i++) {
                const continueButton = Array.from(doc.querySelectorAll("button"))
                    .find((button): button is HTMLButtonElement => button instanceof HTMLButtonElement && button.textContent?.trim() == "Continue ...");
                if (continueButton) {
                    continueButton.click();
                    log(ns, `INFO: Dismissed blocking Bladeburner cinematic.`, false, 'info');
                    return true;
                }
                await ns.sleep(250);
            }
            log(ns, `WARNING: Bladeburner cinematic is open, but the Continue button did not appear yet.`, false, 'warning');
            return false;
        } catch {
            return false;
        }
    }

    function isBladeburnerCinematicText(text: string) {
        return text.includes("Synthoid Uprising") ||
            (text.includes("OmniTek Incorporated") && text.includes("Synthoids")) ||
            text.includes("Bladeburners divisions");
    }

    /** Update some information that can be safely cached for small periods of time
     * @param {NS} ns */
    async function updateCachedData(ns: NS) {
        // Now that grafting is a thing, we need to check if new augmentations have been installed between resets
        if (singularityAvailable) { // Note: Installed augmentations can also be obtained from getResetInfo() (without SF4), but this seems unintended and will probably be removed from the game.
            const freeRam = getHomeFreeRam(ns);
            if (freeRam < ownedAugmentationsHelperRam) {
                log_once(ns, `INFO: Skipping owned augmentation refresh until home has enough free RAM. ` +
                    `Needs about ${formatRam(ownedAugmentationsHelperRam)}, free ${formatRam(freeRam)}.`);
                return;
            }
            try {
                installedAugmentations = await getAutopilotData(ns, 'ns.singularity.getOwnedAugmentations()', parseStringArrayResult, '/Temp/player-augs-installed.txt');
                playerInstalledAugCount = installedAugmentations.length;
            } catch (err) {
                log_once(ns, `WARNING: failed to update owned augmentations (low RAM?). ` +
                    `Continuing with cached augmentation data until the next successful refresh.`, true, 'warning');
            }
        }
    }

    async function getStocksValueIfRamAvailable(ns: NS) {
        const freeRam = getHomeFreeRam(ns);
        if (homeRam == 8 || freeRam < stockValueHelperRam) {
            log_once(ns, `INFO: Skipping stock-value refresh until home has enough free RAM. ` +
                `Needs about ${formatRam(stockValueHelperRam)}, free ${formatRam(freeRam)}.`);
            return cachedStocksValue || 0;
        }
        try {
            return await getStocksValue(ns);
        } catch {
            return cachedStocksValue || 0;
        }
    }

    /** Logic run periodically to if there is anything we can do to speed along earning a Daedalus invite
     * @param {NS} ns
     * @param {Player} player **/
    async function checkOnDaedalusStatus(ns: NS, player: AutopilotPlayer, stocksValue: number) {
        const ordinaryDaedalus = usesDaedalusVictoryPriority(resetInfo.currentNode);
        // The ordinary route reevaluates the installed count, including grafts, rather than latching an old failure.
        if (alreadyJoinedDaedalus || (!ordinaryDaedalus && autoJoinDaedalusUnavailable && !player.factions.includes("Daedalus"))) {
            prioritizeHackForDaedalus = false;
            return;
        }
        // If we've already installed the red pill we no longer need to try to join this faction.
        // Even without SF4, we can "deduce" whether we've installed TRP by checking whether w0r1d_d43m0n has a non-zero hack level
        if (installedAugmentations.includes(augTRP) || (wdHack != null && isFiniteNumber(wdHack) && wdHack > 0)) {
            prioritizeHackForDaedalus = false;
            return alreadyJoinedDaedalus = true; // Set up an early exit condition for future checks
        }
        // See if we even have enough augmentations to attempt to join Daedalus (once we have a count of our augmentations)
        if (!ordinaryDaedalus && !player.factions.includes("Daedalus") && playerInstalledAugCount !== null && playerInstalledAugCount < bitNodeMults.DaedalusAugsRequirement) {
            prioritizeHackForDaedalus = false;
            if (!(10 in unlockedSFs))
                autoJoinDaedalusUnavailable = true; // Won't be able to unlock daedalus this ascend if we can't graft augs and have to install for them
            return; // Either way, for now we can't get into Daedalus without more augmentations
        }

        // See if we've already joined this faction
        if (player.factions.includes("Daedalus")) {
            alreadyJoinedDaedalus = true;
            disableStockmasterForDaedalus = false;
            if (usesDaedalusVictoryPriority(resetInfo.currentNode)) lastFactionManagerRefresh = 0;
            // If we previously took any action to "rush" Daedalus, keep the momentum going by restarting work-for-factions.js
            // so that it immediately re-assesses priorities and sees there's a new priority faction to earn reputation for.
            if (prioritizeHackForDaedalus || reservingMoneyForDaedalus) {
                let reason;
                if (prioritizeHackForDaedalus) {
                    prioritizeHackForDaedalus = false; // Can turn off this flag now so daemon.js can be reverted
                    reason = "by prioritizing hack exp gains";
                }
                if (reservingMoneyForDaedalus) {
                    reservingMoneyForDaedalus = false; // Turn this flag off now so we reset our reserve.txt
                    reason = (reason ? reason + " and" : "by") + " saving up our money";
                }
                log(ns, `SUCCESS: We sped along joining the faction 'Daedalus' ${reason}. ` + // Pat ourselves on the back
                    `Restarting daemon.js so managed faction work immediately re-assesses priorities.`, false, 'success');
                killScripts.push("daemon.js"); // Schedule this to be killed (will be restarted) on the next script loop.
                lastScriptsCheck = 0; // Reset cooldown on checking whether any changes need to be made to running scripts
            }
            return;
        }
        if (ordinaryDaedalus) {
            const liveOwned = ns.getResetInfo().ownedAugs;
            const installed = liveOwned instanceof Map ? liveOwned.size : playerInstalledAugCount;
            const plan = evaluateDaedalusEligibility({ installed, required: bitNodeMults.DaedalusAugsRequirement,
                skills: player.skills, cash: player.money, stocks: stocksValue });
            const wasReserving = reservingMoneyForDaedalus, wasXp = prioritizeHackForDaedalus;
            reservingMoneyForDaedalus = singularityAvailable && ["join", "liquidate"].includes(plan.action);
            prioritizeHackForDaedalus = singularityAvailable && plan.action === "hack-xp";
            disableStockmasterForDaedalus = reservingMoneyForDaedalus;
            if (wasReserving !== reservingMoneyForDaedalus || wasXp !== prioritizeHackForDaedalus) {
                lastScriptsCheck = 0;
                lastFactionManagerRefresh = 0;
            }
            benchmarkAppend(ns, "daedalus_eligibility_evaluation", {
                installed, required: bitNodeMults.DaedalusAugsRequirement, cash: player.money, stocks: stocksValue,
                hacking: player.skills.hacking, combat: (["strength","defense","dexterity","agility"] as const).map(k => player.skills[k]),
                ...plan, singularityAvailable
            });
            if (!singularityAvailable) {
                if (["join", "liquidate"].includes(plan.action))
                    log_once(ns, "Daedalus count and skills are ready; obtain $100b cash and accept the invitation manually.", true, "info");
                return;
            }
            if (plan.action === "liquidate") forceStockLiquidation = true;
            if (plan.action === "join" && Date.now() - lastDaedalusJoinAttempt >= 10000) {
                lastDaedalusJoinAttempt = Date.now();
                try {
                    await getNsDataThroughFile(ns, 'ns.singularity.joinFaction(ns.args[0])', null, ["Daedalus"]);
                } catch {} // Retry on a later pass; the invite may not have been generated yet.
            }
            return;
        }
        const moneyReq = 100E9;
        // If we've previously set a flag to wait for the daedalus invite and reserve money, try to speed-along joining them
        const skillReady = player.skills.hacking >= 2500 || (["strength", "defense", "dexterity", "agility"] as const).every(k => player.skills[k] >= 1500);
        const knownAugReady = playerInstalledAugCount !== null && playerInstalledAugCount >= bitNodeMults.DaedalusAugsRequirement;
        if ((reservingMoneyForDaedalus || (singularityAvailable && knownAugReady && skillReady)) && player.money >= moneyReq) { // If our cash has dipped below the threshold again, we may need to take action below
            prioritizeHackForDaedalus = false;
            return await getNsDataThroughFile(ns, 'ns.singularity.joinFaction(ns.args[0])', null, ["Daedalus"]); // Note, we should have already checked that we have SF4 access before reserving money
        }

        // Remaining logic below is for rushing a Daedalus invite in the current reset
        const totalWorth = player.money + stocksValue;
        // Check for sufficient hacking level before attempting to reserve money
        if (!skillReady) {
            prioritizeHackForDaedalus = false;
            // If we happen to already have enough money for daedalus and are only waiting on hack-level,
            // set a flag to switch daemon.js into --xp-only mode, to prioritize earning hack exp over money
            // HEURISTIC (i.e. Hack): Only do this if we naturally get within 75% of the hack stat requirement,
            //    otherwise, assume our hack gain rate is too low in this reset to make it all the way to 2500.
            if (totalWorth >= moneyReq && player.skills.hacking >= (2500 * 0.75))
                prioritizeHackForDaedalus = true;
            //log(ns, `total worth: ${formatMoney(totalWorth)} moneyReq: ${formatMoney(moneyReq)} prioritizeHackForDaedalus: ${prioritizeHackForDaedalus}`)
            return reservingMoneyForDaedalus = false; // Don't reserve money until hack level suffices
        }
        prioritizeHackForDaedalus = false;
        // If we have sufficient augs and hacking, the only requirement left is the money (100b)
        // If our net worth is sufficient, reserve our money and liquidate stocks if necessary until we get the invite
        if (player.money < moneyReq && totalWorth > moneyReq * 1.001 /* slight buffer to account for timing issues */) {
            // Note: Without SF4, we have no way of knowing how many augmentations we own, so we should probably
            //       never reserve money in case this requirement is not met, or we're potentially just wasting money
            if (!singularityAvailable) {
                log(ns, `SUCCESS: ${player.money < moneyReq ? "If you sell your stocks, y" : "Y"}ou should have enough money ` +
                    `(>=${formatMoney(moneyReq)}) and a sufficiently high hack level (>=${2500}) to get an invite from the faction Daedalus. ` +
                    `Before you attempt this though, ensure you have ${bitNodeMults.DaedalusAugsRequirement} ` +
                    `augmentations installed (scripts cannot check this without SF4).`, true, 'success');
                return autoJoinDaedalusUnavailable = true; // We won't show this again.
            }
            reservingMoneyForDaedalus = true; // Flag to pause all spending (set reserve.txt) until we've gotten the Daedalus invite
            if (player.money < moneyReq) { // Only liquidate stocks if we don't have enough cash lying around.
                if (resetInfo.currentNode != 8)
                    disableStockmasterForDaedalus = true; // Flag to keep stockmaster offline until we've gotten a daedalus invite
                log(ns, "INFO: Temporarily liquidating stocks to earn an invite to Daedalus...", true, 'info');
                forceStockLiquidation = true;
            } // else if we don't liquidate stocks, and our money dips below 100E9 again, we can always do it on the next loop
        } else if (resetInfo.currentNode == 8) {
            // In BN8, wait for the $100b Daedalus money requirement without writing a global reserve.
            // Stocks are the money engine here, so reserve.txt must stay clear and stockmaster must keep trading.
            reservingMoneyForDaedalus = true;
        } // Cancel the reserve if our money drops below the threshold before getting an invite (due to other scripts not respecting the reserve?)
        else if (reservingMoneyForDaedalus && totalWorth < moneyReq * 0.999 /* slight buffer to let cash recover */) {
            reservingMoneyForDaedalus = false; // Cancel the hold on funds, and wait for total worth to increase again
            disableStockmasterForDaedalus = false; // Allow stockmaster to be relaunched
            log(ns, `WARN: We previously had sufficient wealth to earn a Daedalus invite (>=${formatMoney(moneyReq)}), ` +
                `but our wealth somehow decreased (to ${formatMoney(totalWorth)}) before the invite was recieved, ` +
                `so we'll need to wait for it to recover and try again later.`, false, 'warning');
        }
    }

    /** Logic run periodically throughout the BN to see if we are ready to complete it.
     * @param {NS} ns
     * @param {Player} player */
    async function checkIfBnIsComplete(ns: NS, player: AutopilotPlayer) {
        if (bnCompletionSuppressed) return true;
        if (wdHack === null) { // If we haven't checked yet, see if w0r1d_d43m0n (server) has been unlocked and get its required hack level
            wdHack = ns.scan("The-Cave").includes("w0r1d_d43m0n") ?
                ns.getServerRequiredHackingLevel("w0r1d_d43m0n") : Number.POSITIVE_INFINITY;
        }
        // Detect if a BN win condition has been met
        let bnComplete = player.skills.hacking >= wdHack;

        // We cannot technically destroy WD until we have root. If we recently reset, we may have to wait a bit
        // for daemon.js to get a little money, buy the crack tools, and nuke the server first.
        if (bnComplete) {
            let caveRooted = ns.hasRootAccess("w0r1d_d43m0n");
            // Only hack.js roots servers, and it does not run while stanek.js holds home RAM for charging.
            // Root the World Daemon ourselves (throttled) so a finished BN is not held up by the charge.
            if (!caveRooted && Date.now() - lastWdCrackAttempt > 30000) {
                lastWdCrackAttempt = Date.now();
                const crackPid = launchScriptHelper(ns, '/Tasks/crack-host.js', ['w0r1d_d43m0n'], true, { silentSuccess: true });
                if (crackPid) await waitForProcessToComplete(ns, crackPid);
                caveRooted = ns.hasRootAccess("w0r1d_d43m0n");
            }
            if (!caveRooted)
                bnComplete = false;
        }

        // Detect the BB win condition (requires SF7 (bladeburner API) or being in BN6)
        if (7 in unlockedSFs) // No point making this async check if bladeburner API is unavailable
            playerInBladeburner = playerInBladeburner || await getAutopilotData(ns, 'ns.bladeburner.inBladeburner()', parseBooleanResult);
        if (!bnComplete && playerInBladeburner)
            bnComplete = await getAutopilotData(ns,
                `ns.bladeburner.getActionCountRemaining('Black Operations', 'Operation Daedalus') === 0`,
                parseBooleanResult, '/Temp/bladeburner-completed.txt');

        // HEURISTIC: If we naturally get within 75% of the if w0r1d_d43m0n hack stat requirement,
        //    switch daemon.js to prioritize earning hack exp for the remainder of the BN
        if(usesDaedalusVictoryPriority(resetInfo.currentNode)&&Number.isFinite(wdHack)&&wdHack>0){
            let plan=null;try{plan=JSON.parse(ns.read("/Temp/world-daemon-plan.txt")||"null");}catch{}
            const fresh=plan?.nodeStart===resetInfo.lastNodeReset&&plan?.augStart===resetInfo.lastAugReset&&
                Date.now()>=plan.ts&&Date.now()-plan.ts<=180000;
            prioritizeHackForWd=!bnComplete&&(fresh?plan.mode==="finish-xp":player.skills.hacking>=wdHack*.75);
        }else if(player.skills.hacking>=wdHack*.75)prioritizeHackForWd=!bnComplete;

        if (!bnComplete) return false; // No win conditions met


        if (!loggedBnCompletion) {
            const text = `BN ${resetInfo.currentNode}.${(dictOwnedSourceFiles[resetInfo.currentNode] || 0) + 1} completed at ` +
                `${formatDuration(getTimeInBitnode())} ` +
                `(${(player.skills.hacking >= wdHack ? `hack (${wdHack.toFixed(0)})` : 'bladeburner')} win condition)`;
            persist_log(ns, text);
            benchmarkAppend(ns, "node_complete", {
                completionMs: getTimeInBitnode(),
                hacking: player.skills.hacking,
                requiredHacking: isFiniteNumber(wdHack) ? wdHack : null,
                winCondition: player.skills.hacking >= wdHack ? "hacking" : "bladeburner",
                installedAugCount: playerInstalledAugCount
            });
            log(ns, `SUCCESS: ${text}`, true, 'success');
            loggedBnCompletion = true; // Flag set to ensure that if we choose to stay in the BN, we only log the "BN completed" message once per reset.
        }

        // Run the --on-completion-script if specified
        if (typeof options['on-completion-script'] === 'string') {
            const pid = launchScriptHelper(ns, options['on-completion-script'], unEscapeArrayArgs(options['on-completion-script-args']), false);
            if (pid) await waitForProcessToComplete(ns, pid);
        }

        // Check if there is some reason not to automatically destroy this BN
        if (resetInfo.currentNode == 10) { // Suggest the user doesn't reset until they buy all sleeves and max memory
            const shouldHaveSleeveCount = Math.min(8, 6 + (dictOwnedSourceFiles[10] || 0));
            const numSleeves = await getAutopilotData(ns, `ns.sleeve.getNumSleeves()`, parseNumberResult);
            let reasonToStay = null;
            bn10SleevesIncomplete = false;
            bn10SleeveReserve = 0;
            if (numSleeves < shouldHaveSleeveCount) {
                reasonToStay = `Detected that you only have ${numSleeves} sleeves, but you could have ${shouldHaveSleeveCount}.`;
                bn10SleevesIncomplete = true;
                bn10SleeveReserve = await getAutopilotData(ns, `ns.sleeve.getSleeveCost()`, parseNumberResult);
            } else {
    let sleeveInfo: AutopilotSleeve[] = [];
                sleeveInfo = await getAutopilotData(ns, `ns.args.map(i => ns.sleeve.getSleeve(i))`, parseSleeveArrayResult, '/Temp/sleeve-getSleeve-all.txt', [...Array(numSleeves).keys()]);
                if (sleeveInfo.some(s => s.memory < 100)) {
                    reasonToStay = `Detected that you have ${numSleeves}/${shouldHaveSleeveCount} sleeves, but they do not all have the maximum memory of 100:\n  ` +
                        sleeveInfo.map((s, i) => `- Sleeve ${i} has ${s.memory}/100 memory`).join('\n  ');
                    bn10SleevesIncomplete = true;
                    const next=sleeveInfo.findIndex(s=>s.memory<100);
                    bn10SleeveReserve = await getAutopilotData(ns,
                        'ns.sleeve.getMemoryUpgradeCost(ns.args[0],ns.args[1])', parseNumberResult,
                        '/Temp/sleeve-memory-next-cost.txt',[next,100-(sleeveInfo[next]?.memory ?? Number.NaN)]);
                } else
                    sleevesMaxedOut = true; // Flag is used elsewhere to allow continued installs
            }
            if (reasonToStay) {
                log_once(ns, `WARNING: ${reasonToStay}\nAutomation should keep buying sleeves and sleeve memory from "The Covenant" while you remain in BN10 and have enough money.` +
                    `\nNOTE: You can ONLY buy sleeves & memory from The Covenant in BN10, so auto-reset will keep waiting until this is done.`, true);
                return true; // Return true, but do not set `bnCompletionSuppressed = true` so we can auto-reset once sleeve automation finishes.
            }
        }
        if (options['disable-auto-destroy-bn']) {
            log(ns, `--disable-auto-destroy-bn is set, you can manually exit the bitnode when ready.`, true);
            return bnCompletionSuppressed = true;
        }
        if (!singularityAvailable) {
            log(ns, `You do not own SF4, so you must manually exit the bitnode (` +
                `${player.skills.hacking >= wdHack ? "by hacking W0r1dD43m0n" : "on the bladeburner BlackOps tab"}).`, true);
            return bnCompletionSuppressed = true;
        }

        try { await runFinalIntelligenceHarvest(ns); }
        catch (e) { log(ns, "Intelligence harvest skipped: "+String(e), false, "info"); }

        // Clean out our temp folder and flags so we don't have any stale data when the next BN starts.
        let pid = launchScriptHelper(ns, 'cleanup.js');
        if (pid) await waitForProcessToComplete(ns, pid);

        // In all likelihood, daemon.js has already nuked this like it does all servers, but in case it hasn't:
        pid = launchScriptHelper(ns, '/Tasks/crack-host.js', ['w0r1d_d43m0n']);
        if (pid) await waitForProcessToComplete(ns, pid);

        // Use the new special singularity function to automate entering a new BN
        pid = await runCommand(ns, `ns.singularity.destroyW0r1dD43m0n(ns.args[0], ns.args[1]` +
            `, { sourceFileOverrides: new Map() }` + // Work around a long-standing bug on bitburner-official.github.io TODO: Remove when no longer needed
            `)`, '/Temp/singularity-destroyW0r1dD43m0n.js', [nextBn, ns.getScriptName()]);
        if (pid) {
            log(ns, `SUCCESS: Initiated process ${pid} to execute 'singularity.destroyW0r1dD43m0n' with args: [${nextBn}, ${ns.getScriptName()}]`, true, 'success')
            await waitForProcessToComplete(ns, pid);
            log(ns, `WARNING: Process is done running, why am I still here? Sleeping 10 seconds...`, true, 'error')
            await ns.sleep(10000);
        }
        persist_log(ns, log(ns, `ERROR: Tried destroy the bitnode (pid=${pid}), but we're still here...`, true, 'error'));
        //return bnCompletionSuppressed = true; // Don't suppress bn Completion, try again on our next loop.
    }

    async function runFinalIntelligenceHarvest(ns: NS) {
        if (options['disable-intelligence-harvest'] || !singularityAvailable ||
            !usesDaedalusVictoryPriority(resetInfo.currentNode) ||
            !(resetInfo.currentNode === 5 || (dictOwnedSourceFiles[5] ?? 0) > 0)) return;
        if (!isFiniteNumber(wdHack) || !ns.hasRootAccess("w0r1d_d43m0n") ||
            (await getPlayerInfo(ns)).skills.hacking < wdHack) return;
        const file = "intelligence-harvest-state.txt"; // Survives cleanup.js if destruction fails.
        const prior = parseJsonSafe(ns.read(file));
        if (prior?.nodeStart === resetInfo.lastNodeReset) return;
        const deadline = Date.now() + 120000;
        await ns.write(file, JSON.stringify({nodeStart:resetInfo.lastNodeReset,deadline}), "w");
        let liquidation: Awaited<ReturnType<typeof liquidateAugmentationStocks>> | null = null;
        let pass: Awaited<ReturnType<typeof runHarvestPass>> | { workerStarted: false; completed: false; reason: string; error?: string } | null = null;
        try {
            liquidation=await liquidateAugmentationStocks(ns,Math.min(deadline-2000,Date.now()+30000));
            benchmarkAppend(ns,"augmentation_stock_liquidation",liquidation);
            if(!liquidation.ok)pass={workerStarted:false,completed:false,reason:"stock-"+liquidation.reason};
            else pass=await runHarvestPass(ns,{script:getFilePath("intelligence-harvest.js"),
                dependencies:["benchmark-policy.js","progression-investment-policy.js","victory-policy.js"].map(getFilePath),
                args:[deadline-1000,resetInfo.lastNodeReset,"final"],deadline,final:true,
                resultFile:"/Temp/intelligence-harvest-result.txt",
                expected:{nodeStart:resetInfo.lastNodeReset,augStart:resetInfo.lastAugReset,phase:"final"}});
        } catch(e){pass={workerStarted:false,completed:false,reason:"pass-exception",error:String(e)};}
        if (!pass) return;
        const result = 'result' in pass ? pass.result : null;
        const diagnostic = 'result' in pass
            ? { workerStarted: pass.workerStarted, completed: pass.completed, reason: pass.reason, error: pass.error, launch: pass.launch, timedOut: pass.timedOut }
            : pass;
        benchmarkAppend(ns,"intelligence_harvest_end",{phase:"final",deadline,stockLiquidation:liquidation,
            ...diagnostic,estimatedIntelligenceXp:result?.['estimatedIntelligenceXp']??null,bought:result?.['bought']??[]});
        const launchInfo = 'launch' in pass ? pass.launch : undefined;
        const passError = 'error' in pass ? pass.error : undefined;
        if(!pass.completed)log(ns,"WARNING: Final Intelligence harvest incomplete: "+String(pass.reason)+
            "; "+JSON.stringify(launchInfo??passError??null)+". Continuing BitNode destruction.",true,"warning");
        else log(ns,"INFO: Final Intelligence harvest bought "+(Array.isArray(result?.['bought']) ? result['bought'].length : 0)+" augmentation(s).",true,"info");
    }

    /** In BN8 the final WD path depends on port crackers, but most cash may be invested in stocks.
     * @param {NS} ns
     * @param {Player} player
     * @param {number} stocksValue */
    async function maybeBuyWorldDaemonPortCrackers(ns: NS, player: AutopilotPlayer, stocksValue: number) {
        if (!singularityAvailable || !installedAugmentations.includes(augTRP))
            return false;
        const missingPrograms = await getAutopilotData(ns,
            `ns.args.filter(program => !ns.fileExists(program, "home"))`,
            parseStringArrayResult, '/Temp/bn8-missing-port-crackers.txt', portCrackerNames);
        if (missingPrograms.length == 0)
            return false;
        const needsTor = !await getAutopilotData(ns, `ns.hasTorRouter()`, parseBooleanResult, '/Temp/has-tor-router.txt');
        const missingCost = missingPrograms.reduce((total, program) => total + (portCrackerCosts[program] || 0), needsTor ? 200e3 : 0);
        if (player.money < missingCost && stocksValue > 0 && player.money + stocksValue >= missingCost) {
            log(ns, `INFO: World Daemon final path needs ${missingPrograms.join(", ")} for w0r1d_d43m0n. ` +
                `Liquidating stocks so programs can be purchased. Need ${formatMoney(missingCost)}, ` +
                `cash ${formatMoney(player.money)}, stock ${formatMoney(stocksValue)}.`, true, 'info');
            forceStockLiquidation = true;
            return false;
        }
        if (player.money < missingCost) {
            log_once(ns, `INFO: World Daemon final path is waiting for ${formatMoney(missingCost)} cash to buy port crackers for w0r1d_d43m0n. ` +
                `Missing: ${missingPrograms.join(", ")}. Current cash ${formatMoney(player.money)}, stock ${formatMoney(stocksValue)}.`);
            return false;
        }
        if (needsTor)
            await getAutopilotData(ns, `ns.singularity.purchaseTor()`, parseBooleanResult, '/Temp/bn8-purchase-tor.txt');
        const purchasedPrograms = await getAutopilotData(ns,
            `ns.args.filter(program => ns.singularity.purchaseProgram(program))`,
            parseStringArrayResult, '/Temp/bn8-purchase-port-crackers.txt', missingPrograms);
        if (purchasedPrograms.length > 0) {
            log(ns, `SUCCESS: Purchased World Daemon final path port crackers: ${purchasedPrograms.join(", ")}.`, true, 'success');
            killScripts.push("daemon.js");
            lastScriptsCheck = 0;
            return true;
        }
        return false;
    }

    /** Helper to get a list of all scripts running across known servers.
     * @param {NS} ns */
    async function getRunningScripts(ns: NS): Promise<AutopilotProcess[]> {
        return getRunningScriptsDirect(ns);
    }

    /** Direct running-script scan for low-RAM paths where temp helpers cannot be used.
     * @param {NS} ns */
    function getRunningScriptsDirect(ns: NS): AutopilotProcess[] {
        return scanAllServers(ns).flatMap(server =>
            ns.ps(server).map(process => ({ ...process, server })));
    }

    /** Helper to get the first instance of a running script by name.
     * @param {NS} ns
     * @param {string} baseScriptName The name of a script (before applying getFilePath)
     * @param {ProcessInfo[]} runningScripts - (optional) Cached list of running scripts to avoid repeating this expensive request
     * @param {(value: ProcessInfo, index: number, array: ProcessInfo[]) => unknown} filter - (optional) Filter the list of processes beyond just matching on the script name */
    function findScriptHelper(baseScriptName: string, runningScripts: AutopilotProcess[], filter: ((process: AutopilotProcess) => boolean) | null = null): AutopilotProcess | undefined {
        return runningScripts.filter(s => s.filename == getFilePath(baseScriptName) && (!filter || filter(s)))[0];
    }

    /** Helper to kill a running script instance by name
     * @param {NS} ns
     * @param {ProcessInfo[]} runningScripts - (optional) Cached list of running scripts to avoid repeating this expensive request
     * @param {ProcessInfo} processInfo - (optional) The process to kill, if we've already found it in advance */
    async function killScript(ns: NS, baseScriptName: string, runningScripts: AutopilotProcess[] | null = null, processInfo: AutopilotProcess | null = null) {
        processInfo = processInfo || findScriptHelper(baseScriptName, runningScripts || (await getRunningScripts(ns))) || null;
        if (processInfo) {
            log(ns, `INFO: Killing script ${baseScriptName} with pid ${processInfo.pid} and args: [${processInfo.args.join(", ")}].`, false, 'info');
            return await getNsDataThroughFile(ns, 'ns.kill(ns.args[0])', null, [processInfo.pid]);
        }
        log(ns, `INFO: Skipping request to kill script ${baseScriptName}, no running instance was found...`, false, 'warning');
        return false;
    }

    /** Stop all autopilot-managed background scripts before the first casino run.
     * @param {NS} ns
     * @param {ProcessInfo[]} runningScripts */
    async function stopPreCasinoAutomation(ns: NS, runningScripts: AutopilotProcess[]) {
        const blockedScriptNames = new Set(preCasinoBlockedScripts.map(script => getFilePath(script)));
        let killedCount = 0;
        for (const processInfo of runningScripts.filter(process => blockedScriptNames.has(process.filename))) {
            log(ns, `INFO: Pre-casino mode: killing ${processInfo.filename} with pid ${processInfo.pid} and args: [${processInfo.args.join(", ")}].`, false, 'info');
            if (await getNsDataThroughFile(ns, 'ns.kill(ns.args[0])', null, [processInfo.pid]))
                killedCount++;
        }
        return killedCount;
    }

    /** Direct low-RAM variant of stopPreCasinoAutomation.
     * @param {NS} ns
     * @param {ProcessInfo[]} runningScripts */
    function stopPreCasinoAutomationDirect(ns: NS, runningScripts: AutopilotProcess[]) {
        const blockedScriptNames = new Set(preCasinoBlockedScripts.map(script => getFilePath(script)));
        let killedCount = 0;
        for (const processInfo of runningScripts.filter(process => blockedScriptNames.has(process.filename))) {
            log(ns, `INFO: Pre-casino mode: killing ${processInfo.filename} with pid ${processInfo.pid} and args: [${processInfo.args.join(", ")}].`, false, 'info');
            if (ns.kill(processInfo.pid))
                killedCount++;
        }
        return killedCount;
    }

    /** Stop home-only autopilot-managed workers if they are blocking the permanent RAM bootstrap helper.
     * @param {NS} ns
     * @param {ProcessInfo[]} runningScripts */
    function stopEarlyBootstrapBlockersDirect(ns: NS, runningScripts: AutopilotProcess[]) {
        const blockedScriptNames = new Set(earlyBootstrapBlockedScripts.map(script => getFilePath(script)));
        let killedCount = 0;
        for (const processInfo of runningScripts.filter(process =>
            process.server == "home" && blockedScriptNames.has(process.filename))) {
            log(ns, `INFO: Early RAM bootstrap: killing ${processInfo.filename} with pid ${processInfo.pid} and args: [${processInfo.args.join(", ")}].`, false, 'info');
            if (ns.kill(processInfo.pid))
                killedCount++;
        }
        return killedCount;
    }

    /** Logic to ensure scripts are running to progress the BN
     * @param {NS} ns
     * @param {Player} player */
    async function checkOnRunningScripts(ns: NS, player: AutopilotPlayer) {
        if (lastScriptsCheck > Date.now() - options['interval-check-scripts']) return;
        lastScriptsCheck = Date.now();
        const runningScripts = await getRunningScripts(ns); // Cache the list of running scripts for the duration
        const findScript = (baseScriptName: string, filter: ((process: AutopilotProcess) => boolean) | null = null) =>
            findScriptHelper(baseScriptName, runningScripts, filter);

        // Kill any scripts that were flagged for restart
        while (killScripts.length > 0) {
            const script = killScripts.pop();
            if (script) await killScript(ns, script, runningScripts);
        }

        // See if home ram has improved. We hold back on launching certain scripts if we are low on home RAM
        homeRam = ns.getServerMaxRam("home");

        // Keep the control panel open across resets and updates, unless the user hid it from the panel itself.
        if (!options['disable-dashboard'] && !options['no-tail-windows'] && homeRam >= 64 &&
            !readPolicyOverrides(ns).hideDashboard && !findScript('dashboard.js'))
            launchScriptHelper(ns, 'dashboard.js', [], true, { silentSuccess: true });

        const casinoBootstrapPending = !options['disable-casino'] && !ranCasino && !preCasinoInfiltrationEnded &&
            resetInfo.currentNode != 8 && player.money < 300000;
        if (casinoBootstrapPending) {
            const runningPreCasinoInfiltration = findScript('infiltration-runner.js',
                s => s.args.includes("--cash") && s.args.includes("--company") && s.args.includes("Joe's Guns"));
            const killedCount = await stopPreCasinoAutomation(ns, runningScripts);
            const infiltrationMarker = `${resetInfo.lastAugReset}:Joe's Guns:cash`;
            if (runningPreCasinoInfiltration) {
                if (ns.read(preCasinoInfiltrationFile) != infiltrationMarker)
                    ns.write(preCasinoInfiltrationFile, infiltrationMarker, "w");
                log_once(ns, `INFO: Casino bootstrap is below ${formatMoney(300000)}. ` +
                    `Waiting for the one direct pre-casino infiltration at Joe's Guns to finish` +
                    `${killedCount > 0 ? `; stopped ${killedCount} existing background script${killedCount == 1 ? '' : 's'}` : ''}.`);
                return;
            }
            const preCasinoResult = parseJsonSafe(ns.read(preCasinoInfiltrationResultFile));
            const preCasinoLaunch = claimPreCasinoInfiltrationLaunch(ns, infiltrationMarker, preCasinoResult);
            const shouldStartPreCasinoInfiltration = preCasinoLaunch.launch;
            if (shouldStartPreCasinoInfiltration) {
                ns.write(preCasinoInfiltrationFile, infiltrationMarker, "w");
                ns.write(preCasinoInfiltrationResultFile, JSON.stringify({ success: false, reason: 'launching' }), "w");
                log(ns, `INFO: Casino bootstrap is below ${formatMoney(300000)}. ` +
                    `Spawning one direct pre-casino infiltration at Joe's Guns for cash.`, true, 'info');
                launchSpawnHandoff(ns, getFilePath('infiltration-runner.js'), ['--city', 'Sector-12', '--company', "Joe's Guns", '--cash',
                    '--result-file', preCasinoInfiltrationResultFile,
                    '--on-completion-script', getFilePath('casino.js'),
                    '--on-completion-script-args', JSON.stringify(['--game', 'roulette', ...(options['disable-darknet']?['--disable-darknet']:[]),
                        '--kill-all-scripts', true, '--on-completion-script', ns.getScriptName()])]);
                return;
            }
            preCasinoInfiltrationEnded = true;
            log_once(ns, `INFO: Casino bootstrap is below ${formatMoney(300000)}. ` +
                `The direct pre-casino infiltration at Joe's Guns already ended (${preCasinoResult?.reason ?? 'unknown'}, ${preCasinoLaunch.reason}, ${preCasinoLaunch.record.launches} launches); ` +
                `running normal pre-casino automation until the casino stake is earned.`, true, 'info');
        }

        const earlyHomeRamTargetForCurrentBn = getEarlyHomeRamTarget();
        // Bootstrap is opportunistic. Never stop a functioning economy or faction
        // worker just because home has not reached a fixed RAM target.
        if(singularityAvailable&&homeRam<earlyHomeRamTargetForCurrentBn&&
            getHomeFreeRam(ns)>=earlyBootstrapHelperRam){
            const result=await tryEarlyPermanentBootstrapPurchases(ns,earlyHomeRamTargetForCurrentBn);
            if(result&&result!==true&&homeRam<earlyHomeRamTargetForCurrentBn){
                const cost=Number(result.nextHomeRamCost)||0;
                // Liquidate only to fund a concrete capacity shortfall, not a luxury target.
                const cash=Number(result.cash??player.money),reserve=Math.max(0,Number(ns.read("reserve.txt"))||0);
                if(cost>0&&cash-reserve<cost&&cash+Math.max(0,Number(cachedStocksValue)||0)-reserve>=cost*1.001&&
                    homeRam<getRequiredProgressionHomeRam())
                    forceStockLiquidation=true;
            }
        }

        if ((2 in unlockedSFs) && !playerInGang)
            playerInGang = await getAutopilotData(ns, 'ns.gang.inGang()', parseBooleanResult);
        if (bn10SleevesIncomplete && bn10SleeveReserve > 0 && player.money >= bn10SleeveReserve)
            await tryPurchaseBn10SleeveGoal(ns);

        if (!singularityAvailable) {
            const runningWorkForFactions = findScript('work-for-factions.js');
            if (runningWorkForFactions)
                await killScript(ns, 'work-for-factions.js', runningScripts, runningWorkForFactions);
        }

        const existingDaemon = findScript('daemon.js');
        let daemonArgs = []; // The args we currently want deamon to have
        let daemonRelaunchMessage; // Will hold any special messages we want to show the user if relaunching daemon.
        const pursueNetburnersLateGame = player.factions.includes("Netburners") || player.money >= lateGameNetburnersMoneyThreshold;
        const pursueCompanyFactionsLateGame = player.money >= lateGameCompanyWorkMoneyThreshold;
        const facmanOutput = getFactionManagerOutput(ns);
        const bn3FirstAugReset = resetInfo.currentNode == 3 &&
            Math.abs(resetInfo.lastAugReset - resetInfo.lastNodeReset) < 1000;
        const bn3FirstInstall = bn3FirstAugReset &&
            installedAugmentations.filter(aug => aug != "NeuroFlux Governor").length == 0;
        const shouldForceSector12 = isMoneyFocusActive(runningScripts) && resetInfo.currentNode == 3 &&
            !player.factions.includes("Daedalus") && player.money>=15e6 &&
            installedAugmentations.filter(aug => aug != "NeuroFlux Governor").length > 0 &&
            !installedAugmentations.includes(augCashRoot);
        const moneyFocus = isMoneyFocusActive(runningScripts);
        const stockCashFraction = resetInfo.currentNode == 8 ? 0.001 : 0.1;
        const stockBuyFraction = resetInfo.currentNode == 8 ? 0.001 : 0.4;
        const bladeburnerRepBlocked = isBladeburnerRepBlocked(facmanOutput);
        if (pursueNetburnersLateGame || pursueCompanyFactionsLateGame) {
            const enabledFeatures = [];
            if (pursueNetburnersLateGame) enabledFeatures.push("hacknet progression for Netburners");
            if (pursueCompanyFactionsLateGame) enabledFeatures.push("company work for company factions");
            log_once(ns, `INFO: Late-game faction mode is active. Enabling ${enabledFeatures.join(" and ")}.`);
        }

        // If daemon.js is already running in --looping-mode, we should not restart it, because
        // TODO: currently daemon.js has no ability to kill it's loops on shutdown (so the next instance will be stuck with no RAM available)
        if (existingDaemon?.args.includes("--looping-mode"))
            daemonArgs = existingDaemon.args;
        else {
            // Determine the arguments we want to run daemon.js with. We will either pass these directly, or through stanek.js if we're running it first.
            const hackThreshold = options['high-hack-threshold']; // If player.skills.hacking level is about 8000, tweak daemon to increase income rates
            // When our hack level gets sufficiently high, hack/grow/weaken go so fast that spawning new scripts for each cycle becomes very
            // expensive / laggy. To help with this, daemon.js supports "looping mode", to just spawn one long-lived script that does H/G/W in a loop.
            if (false /* TODO: LOOPING MODE DISABLED UNTIL WORKING BETTER */ && player.skills.hacking >= hackThreshold) {
                daemonArgs = ["--looping-mode", "--cycle-timing-delay", 40, "--queue-delay", 2000, "--initial-max-targets", 61, "--silent-misfires",
                    "--recovery-thread-padding", Math.min(5.0, player.skills.hacking / hackThreshold)]; // Use more recovery thread padding as our hack level increases
                // Log a special notice if we're going to be relaunching daemon.js for this reason
                if (!existingDaemon?.args.includes("--looping-mode"))
                    daemonRelaunchMessage = `Hack level (${player.skills.hacking}) is >= ${hackThreshold} (--high-hack-threshold): Starting daemon.js in high-performance hacking mode.`;
            } else if (player.skills.hacking >= hackThreshold) { // "tight" mode. Tighter batches to increase income rate, at the cost of more frequent misfires
                daemonArgs = ["--cycle-timing-delay", 40, "--queue-delay", 50, "--silent-misfires",
                    "--recovery-thread-padding", Math.min(5.0, player.skills.hacking / hackThreshold)]; // Use more recovery thread padding as our hack level increases
            }
            else if (homeRam < 32) { // If we're in early BN 1.1 (i.e. with < 32GB home RAM), avoid squandering RAM
                daemonArgs.push("--initial-max-targets", 1);
            } else { // XP-ONLY MODE: We can shift daemon.js to this when we want to prioritize earning hack exp rather than money
                // Only do this if we aren't in --looping mode because TODO: currently it does not kill it's loops on shutdown, so they'd be stuck in hack exp mode
                const legacyTimedXp=options['legacy-timed-xp']||resetInfo.currentNode===8;
                const urgentXp=prioritizeHackForDaedalus||prioritizeHackForWd;
                const noHackIncome=bitNodeMults.ScriptHackMoney*bitNodeMults.ScriptHackMoneyGain===0&&resetInfo.currentNode!==8;
                let useXpOnlyMode=!moneyFocus&&(noHackIncome||(legacyTimedXp&&urgentXp));
                try{ns.write("/Temp/hybrid-xp-demand.txt",JSON.stringify({ts:Date.now(),nodeStart:resetInfo.lastNodeReset,
                    augStart:resetInfo.lastAugReset,urgentXp:!!urgentXp,cashRequired:Math.max(0,Number(bn10SleeveReserve)||0)}),"w");}catch{}
                const timedXpModeHackCap = 2500;
                const allowTimedXpMode = player.skills.hacking < timedXpModeHackCap;
                if (legacyTimedXp && !moneyFocus && !useXpOnlyMode && allowTimedXpMode) { // Otherwise, respect the configured interval / duration while hack XP still has meaningful near-term value
                    const xpInterval = Number(options['xp-mode-interval-minutes']);
                    const xpDuration = Number(options['xp-mode-duration-minutes']);
                    const minutesInAug = getTimeInAug() / 60.0 / 1000.0;
                    const xpPhase = minutesInAug % (xpInterval + xpDuration);
                    if (bladeburnerRepBlocked) {
                        if (existingDaemon?.args.includes("--xp-only"))
                            daemonRelaunchMessage = `Bladeburner faction reputation is the next augmentation blocker, so relaunching daemon.js normally instead of timed hack xp-mode.`;
                    } else if (xpInterval > 0 && xpDuration > 0 && xpPhase >= xpInterval)
                        useXpOnlyMode = true; // We're in the time window where we should focus hack exp
                    // If daemon.js was previously running in hack exp mode, prepare a message indicating that we 're switching back
                    else if (existingDaemon?.args.includes("--xp-only"))
                        daemonRelaunchMessage = `Time is up for "xp-mode", Relaunching daemon.js normally to focus on earning money for ${xpInterval} minutes (--xp-mode-interval-minutes)`;
                } else if (!useXpOnlyMode && existingDaemon?.args.includes("--xp-only")) {
                    daemonRelaunchMessage = moneyFocus ?
                        `${getBn3MoneyFocusStatusPrefix()} is active. Relaunching daemon.js normally to focus on earning money.` :
                        !legacyTimedXp ? "Switching from XP-only to concurrent money and XP allocation." :
                        `Hack level (${player.skills.hacking}) is already high enough that timed "xp-mode" is no longer useful. Relaunching daemon.js normally to focus on earning money.`;
                }
                if (useXpOnlyMode) {
                    daemonArgs.push("--xp-only", "--silent-misfires");
                    // If daemon.js isn't already running in hack exp mode, prepare a message to communicate the change
                    if (!existingDaemon?.args.includes("--xp-only"))
                        daemonRelaunchMessage = prioritizeHackForWd ? `We're close to the required hack level destroy the BN.` :
                            prioritizeHackForDaedalus ? `Hack Level is the only missing requirement for Daedalus, so we will run daemon.js in --xp-only mode to try and speed along the invite.` :
                                (bitNodeMults.ScriptHackMoney * bitNodeMults.ScriptHackMoneyGain == 0) ?
                                    `The current BitNode does not give any money from hacking, so we will run daemon.js in --xp-only mode.` :
                                    `Relaunching daemon.js to focus on earning Hack Experience for ${options['xp-mode-duration-minutes']} minutes (--xp-mode-duration-minutes)`;
                }
            }
            if(options['legacy-timed-xp'])daemonArgs.push("--disable-hybrid-allocation");
            if(options['disable-hybrid-rolling'])daemonArgs.push('--disable-hybrid-rolling');
            daemonArgs.push('--enable-hacknet-upgrade-manager'); // All BitNodes support cheap infrastructure purchases.
            // Don't run the script to join and manage bladeburner if it is explicitly disabled
            if (options['disable-bladeburner']) daemonArgs.push('--disable-script', getFilePath('bladeburner.js'));
            if (disableStockmasterForDaedalus) daemonArgs.push('--disable-script', getFilePath('stockmaster.js'));
            // Relay the option to suppress tail windows
            if (options['no-tail-windows']) daemonArgs.push('--no-tail-windows');
            daemonArgs.push('--autopilot-mode');
            if (ranCasino || options['disable-casino']) daemonArgs.push('--casino-complete');
            if (singularityAvailable) daemonArgs.push('--singularity-confirmed');
            if (bn3FirstInstall) daemonArgs.push('--bn3-first-install');
            if (shouldForceSector12) daemonArgs.push('--cashroot-priority');
            if (options['disable-casino']) daemonArgs.push('--disable-casino');
            if (options['disable-corporation']) daemonArgs.push('--disable-corporation');
            if (options['disable-darknet']) daemonArgs.push('--disable-darknet');
            if (options['disable-grafting']) daemonArgs.push('--disable-grafting');
            if (options['disable-rush-gangs']) daemonArgs.push('--disable-rush-gangs');
            if (options['disable-bladeburner']) daemonArgs.push('--disable-bladeburner');
            if (options['cross-city-background-training']) daemonArgs.push('--cross-city-background-training');
            else daemonArgs.push('--disable-cross-city-background-training');
            if (moneyFocus) {
                daemonArgs.push('--money-focus');
                for (const script of moneyFocusBlockedScripts) {
                    if (shouldForceSector12 && script == 'work-for-factions.js')
                        continue;
                    daemonArgs.push('--disable-script', getFilePath(script));
                }
                daemonArgs.push('--disable-grafting', '--disable-bladeburner');
                log_once(ns, `INFO: ${getBn3MoneyFocusStatusPrefix()} is active. Prioritizing hacking income, Darknet phishing, stocks, and home RAM upgrades before side activities.`);
            }
            if (pursueNetburnersLateGame) daemonArgs.push('--late-netburners');
            if (pursueCompanyFactionsLateGame) daemonArgs.push('--late-company-work');
            if (forceStockLiquidation) daemonArgs.push('--force-stock-liquidate');
            daemonArgs.push('--stock-cash-frac', stockCashFraction, '--stock-buy-frac', stockBuyFraction);
            if (bn10SleeveReserve > 0)
                daemonArgs.push('--bn10-sleeve-reserve', bn10SleeveReserve);
            if (options['time-before-boosting-best-hack-server'] != 900000)
                daemonArgs.push('--time-before-boosting-best-hack-server', options['time-before-boosting-best-hack-server']);
            if (options['spend-hashes-on-server-hacking-threshold'] != 0.1)
                daemonArgs.push('--spend-hashes-on-server-hacking-threshold', options['spend-hashes-on-server-hacking-threshold']);
            if (Number(options['work-tail-x']) >= 0) daemonArgs.push('--work-tail-x', options['work-tail-x']);
            if (Number(options['work-tail-y']) >= 0) daemonArgs.push('--work-tail-y', options['work-tail-y']);
            if (Number(options['work-tail-width']) > 0) daemonArgs.push('--work-tail-width', options['work-tail-width']);
            if (Number(options['work-tail-height']) > 0) daemonArgs.push('--work-tail-height', options['work-tail-height']);
        }

        // Once stanek's gift is accepted, launch it once per reset before we launch daemon (Note: stanek's gift is auto-purchased by faction-manager.js on your first install)
        let stanekRunning = (13 in unlockedSFs) && findScript('stanek.js') !== undefined;
        if ((13 in unlockedSFs) && !stanekLaunched && !stanekRunning && installedAugmentations.includes(augStanek)) {
            stanekLaunched = true; // Once we've know we've launched stanek once, we never have to again this reset.
            const stanekArgs: AutopilotScriptArgument[] = ["--on-completion-script", getFilePath('daemon.js')]
            if (options['no-tail-windows']) stanekArgs.push('--no-tail'); // Relay the option to suppress tail windows
            stanekArgs.push('--max-charges', Number(options['stanek-max-charges']));
            if (daemonArgs.length >= 0) stanekArgs.push("--on-completion-script-args", JSON.stringify(daemonArgs)); // Pass in all the args we wanted to run daemon.js with
            launchScriptHelper(ns, 'stanek.js', stanekArgs);
            stanekRunning = true;
        }
        // If stanek is running, tell daemon to reserve all home RAM for it.
        if (stanekRunning)
            daemonArgs.push("--reserved-ram", 1E100);

        // Launch (or re-launch) daemon if it is not already running with all our desired args.
        // Hack: Ignore numeric arguments in the comparison, since we e.g. tweak --recovery-thread-padding over time
        let launchDaemon = !existingDaemon || daemonArgs.some(arg => !existingDaemon.args.includes(arg) && !Number.isFinite(arg)) ||
            // Special cases: We also must relaunch daemon if it is running with certain flags we wish to remove
            (["--xp-only", "--hack-only", "--money-focus", "--disable-hybrid-allocation", "--disable-hybrid-rolling", "--disable-grafting", "--disable-darknet", "--disable-bladeburner"]
                .some(arg => !daemonArgs.includes(arg) && existingDaemon.args.includes(arg))) ||
            (["--force-stock-liquidate", getFilePath('stockmaster.js'), getFilePath('bladeburner.js'), ...moneyFocusBlockedScripts.map(getFilePath)]
                .some(script => existingDaemon?.args.includes(script) && !daemonArgs.includes(script)));
        if (launchDaemon) {
            if (existingDaemon) {
                daemonRelaunchMessage ??= `Relaunching daemon.js with new arguments since the current instance doesn't include all the args we want.`;
                log(ns, daemonRelaunchMessage);
            }
            if (homeRam == 8 && !singularityAvailable) {
                log(ns, `INFO: Spawning daemon.js directly and exiting autopilot to free RAM on 8GB home.`, true, 'info');
                launchSpawnHandoff(ns, getFilePath('daemon.js'), daemonArgs);
                return;
            }
            let daemonPid = launchScriptHelper(ns, 'daemon.js', daemonArgs);
            if (!daemonPid) return;
            daemonStartTime = Date.now();
            // Open the tail window if it's the start of a new BN. Especially useful to new players.
            if (getTimeInBitnode() < 1000 * 60 * 5 || homeRam == 8) // First 5 minutes, or BN1.1 where we have 8GB ram
                tail(ns, daemonPid);
        }

    }

    /** Buy exactly one missing BN10 Covenant sleeve infrastructure item when cash is already available.
     * This prevents autopilot from waiting for sleeve.js while still allowing stockmaster to keep trading.
     * @param {NS} ns */
    async function tryPurchaseBn10SleeveGoal(ns: NS) {
        if (resetInfo.currentNode != 10 || !bn10SleevesIncomplete) return false;
        const shouldHaveSleeveCount = Math.min(8, 6 + (dictOwnedSourceFiles[10] || 0));
        const numSleeves = await getAutopilotData(ns, `ns.sleeve.getNumSleeves()`, parseNumberResult);
        if (numSleeves < shouldHaveSleeveCount) {
            const cost = await getAutopilotData(ns, `ns.sleeve.getSleeveCost()`, parseNumberResult);
            if ((await getPlayerInfo(ns)).money < cost) return false;
            const result = await getAutopilotData(ns, `ns.sleeve.purchaseSleeve()`, parsePurchaseResult);
            if (result?.success) {
                log(ns, `SUCCESS: Purchased Covenant sleeve ${numSleeves} for ${formatMoney(cost)}.`, true, 'success');
                lastScriptsCheck = 0;
                return true;
            }
            log(ns, `WARNING: Failed to purchase Covenant sleeve: ${result?.message || "unknown error"}`, true, 'warning');
            return false;
        }

        const sleeveInfo = await getAutopilotData(ns, `ns.args.map(i => ns.sleeve.getSleeve(i))`, parseSleeveArrayResult,
            '/Temp/autopilot-sleeve-getSleeve-all.txt', [...Array(numSleeves).keys()]);
        const sleeveToUpgrade = sleeveInfo.findIndex(sleeve => sleeve.memory < 100);
        if (sleeveToUpgrade == -1) {
            bn10SleevesIncomplete = false;
            bn10SleeveReserve = 0;
            return false;
        }
        const sleeve = sleeveInfo[sleeveToUpgrade];
        if (!sleeve) return false;
        const amount = 100 - sleeve['memory'];
        const cost = await getAutopilotData(ns, `ns.sleeve.getMemoryUpgradeCost(ns.args[0], ns.args[1])`, parseNumberResult, null, [sleeveToUpgrade, amount]);
        if ((await getPlayerInfo(ns)).money < cost) return false;
        const result = await getAutopilotData(ns, `ns.sleeve.upgradeMemory(ns.args[0], ns.args[1])`, parsePurchaseResult, null, [sleeveToUpgrade, amount]);
        if (result?.success) {
            log(ns, `SUCCESS: Upgraded Covenant sleeve ${sleeveToUpgrade} memory to 100 for ${formatMoney(cost)}.`, true, 'success');
            lastScriptsCheck = 0;
            return true;
        }
        log(ns, `WARNING: Failed to upgrade Covenant sleeve ${sleeveToUpgrade} memory: ${result?.message || "unknown error"}`, true, 'warning');
        return false;
    }

    /** Get the source of the player's earnings by category.
     * @param {NS} ns
     * @returns {MoneySources} */
    function getPlayerMoneySources(ns: NS) {
        return ns.getMoneySources();
    }

    /** Accept Stanek's gift immediately at the start of the BN (as opposed to just before the first install)
     * if it looks like it will scale well.
     * @param {NS} ns
     * @param {Player} player */
    async function maybeAcceptStaneksGift(ns: NS, player: AutopilotPlayer) {
        // Look for any reason not to accept stanek's gift (do the quickest checks first)
        if (acceptedStanek) return;
        // Don't get Stanek's gift too early if its size is reduced in this BN
        if (bitNodeMults.StaneksGiftExtraSize < 0) return;
        // If Stanek's gift size isn't reduced, but is penalized, don't get it too early 
        if (bitNodeMults.StaneksGiftExtraSize == 0 && bitNodeMults.StaneksGiftPowerMultiplier < 1) return;
        // Otherwise, it is not penalized in any way, it's probably safe to get it immediately despite the 10% penalty to all stats
        // If we won't have access to Stanek yet, skip this
        if (!(13 in unlockedSFs)) return;
        // If we've already accepted Stanek's gift (Genesis aug is installed), skip
        if (installedAugmentations.includes(augStanek)) return acceptedStanek = true;
        // If we have more than Neuroflux (aug) installed, we won't be allowed to accept the gift (but we can try)
        if (installedAugmentations.length > 1)
            log(ns, `WARNING: We think it's a good idea to accept Stanek's Gift, but it appears to be too late - other augmentations have been installed. Trying Anyway...`);
        // Use the API to accept Stanek's gift
        if (await getAutopilotData(ns, 'ns.stanek.acceptGift()', parseBooleanResult)) {
            log(ns, `SUCCESS: Accepted Stanek's Gift!`, true, 'success');
            installedAugmentations.push(augStanek); // Manually add Genesis to installed augmentations so checkOnRunningScripts picks up on the change.
        } else
            log(ns, `WARNING: autopilot.js tried to accepted Stanek's Gift, but was denied.`, true, 'warning');
        // Whether we succeded or failed, don't try again - if we're denied entry (due to having an augmentation) we will never be allowed in
        acceptedStanek = true;
    }

    /** Logic to steal bounded bootstrap cash from the casino
     * @param {NS} ns
     * @param {Player} player
     * @returns {Promise<boolean>} true when casino handling should block the rest of this autopilot loop. */
    async function maybeDoCasino(ns: NS, player: AutopilotPlayer) {
        if (ranCasino || options['disable-casino']) return false;
        if (isCasinoMarkedComplete(ns)) {
            log(ns, `INFO: Skipping running casino.js; casino completion marker is current.`);
            ranCasino = true;
            return false;
        }
        // Figure out whether we've already reached our casino earnings cap.
        const moneySources = await getPlayerMoneySources(ns);
        const casinoEarnings = moneySources.sinceInstall.casino;
        if (casinoEarnings >= casinoEarningsLimit) {
            log(ns, `INFO: Skipping running casino.js, as we've previously earned ${formatMoney(casinoEarnings)} from the casino.`);
            ranCasino = true;
            return false;
        }
        // If we already have enough wealth, don't bother. Another bounded casino run won't move the needle much.
        const playerWealth = player.money + (await getStocksValueIfRamAvailable(ns));
        if (playerWealth >= casinoSkipMoneyThreshold) {
            log(ns, `INFO: Skipping running casino.js, since we already have ${formatMoney(playerWealth)} >= ${formatMoney(casinoSkipMoneyThreshold)}.`);
            ranCasino = true;
            return false;
        }

        // If we're making more than ~5b / minute from the start of the BN, there's no need to run casino.
        // In BN8 this is impossible, so in that case we don't even check and head straight to the casino.
        // Do not wait for the baseline; before it exists, continue to the normal casino/cash checks.
        if (resetInfo.currentNode != 8 && homeRam > 8 && getTimeInAug() >= 60000) {
            // Since it's possible that the CashRoot Startker Kit could give a false income velocity, account for that.
            const cashRootBought = installedAugmentations.includes(`CashRoot Starter Kit`);
            const incomePerMs = (playerWealth - (cashRootBought ? 1e6 : 0)) / getTimeInAug();
            const incomePerMinute = incomePerMs * 60_000;
            if (incomePerMinute >= 5e9) {
                log(ns, `INFO: Skipping running casino.js this augmentation, since our income (${formatMoney(incomePerMinute)}/min) >= 5b/min`);
                ranCasino = true;
                return false;
            }
        }

        // One MegaCorp cash infiltration pays more than the whole casino cap in about a minute
        // (casino: ~8 minutes). On success the wealth check above skips the casino; on failure fall back.
        // The Joe's Guns bootstrap already failed this reset: let checkOnRunningScripts launch pre-casino
        // automation (daemon without --casino-complete) to earn the stake rather than block every launch.
        if (preCasinoInfiltrationEnded && player.money < 300000) {
            log_once(ns, `INFO: Earning ${formatMoney(300000)} with normal automation before the casino.`);
            return false;
        }
        if (await maybeCasinoInfiltration(ns, player)) return true;

        // If we aren't in Aevum already, wait until we have the 200K required to travel (plus some extra buffer to actually spend at the casino)
        if (player.city != "Aevum" && player.money < 300000) {
            log_once(ns, `INFO: Waiting until we have ${formatMoney(300000)} to travel to Aevum and run casino.js`);
            return true;
        }

        const casinoGameScript = getFilePath('casino-roulette.js');
        const casinoDispatcherScript = getFilePath('casino.js');
        const casinoRam = ns.getScriptRam(casinoGameScript, 'home');
        if (casinoRam > homeRam) {
            const logged: unknown = log_once(ns, `INFO: Waiting to run casino roulette until home RAM is upgraded. ` +
                `${casinoGameScript} needs ${formatRam(casinoRam)}, but home only has ${formatRam(homeRam)}.`);
            return Boolean(logged);
        }

        // Spawn the lightweight dispatcher so autopilot's RAM is freed before roulette starts.
        // Make sure conflicting automation is dead first, lest it steal focus before roulette can kill all scripts.
        if (homeRam == 8) {
            stopPreCasinoAutomationDirect(ns, getRunningScriptsDirect(ns));
        } else {
            await killScript(ns, 'work-for-factions.js');
            await killScript(ns, 'daemon.js'); // We also have to kill daemon which can make us study.
        }
        // Kill any action, in case we are studying or working out, as it might steal focus or funds before we can bet it at the casino.
        if (singularityAvailable && getHomeFreeRam(ns) >= 4.6) // No big deal if we can't, casino.js has logic to find the stop button and click it.
            _ = await getNsDataThroughFile(ns, `ns.singularity.stopAction()`);

        log(ns, `INFO: Spawning casino.js for roulette so autopilot frees RAM before roulette starts.`, true, 'info');
        launchSpawnHandoff(ns, casinoDispatcherScript, ['--game', 'roulette', ...(options['disable-darknet']?['--disable-darknet']:[]),
            '--kill-all-scripts', true, '--on-completion-script', ns.getScriptName()]);
        return true;
    }

    /** True while the pre-casino MegaCorp infiltration is running or was just launched.
     *  Ported from claude/exciting-bardeen-alynup b37bc32. */
    async function maybeCasinoInfiltration(ns: NS, player: { city: string }): Promise<boolean> {
        if (options['disable-casino-infiltration'] || homeRam <= 8) return false;
        // Cash infiltration pays nothing where InfiltrationMoney is 0 (e.g. BN8); go straight to the casino.
        if (!(Number(bitNodeMults?.InfiltrationMoney ?? 1) > 0)) return false;
        const runner = getFilePath('infiltration-runner.js');
        const running = findScriptHelper('infiltration-runner.js', getRunningScriptsDirect(ns),
            s => s.args.includes('--cash') && s.args.includes('MegaCorp'));
        if (running) { log_once(ns, `INFO: Waiting for the pre-casino MegaCorp cash infiltration (pid ${running.pid}).`); return true; }
        const state = parseJsonSafe(ns.read(casinoInfiltrationFile)) as { lastAugReset?: number } | null;
        if (state?.lastAugReset == resetInfo.lastAugReset) {
            const result = parseJsonSafe(ns.read(casinoInfiltrationResultFile)) as { success?: boolean; reason?: string } | null;
            if (!result?.success)
                log_once(ns, `INFO: Pre-casino MegaCorp infiltration ended (${result?.reason ?? 'unknown'}); falling back to the casino.`);
            return false;
        }
        if (player.city != "Sector-12") return false; // MegaCorp is in Sector-12; do not spend scarce cash on travel.
        const runnerRam = ns.getScriptRam(runner, 'home');
        if (!(runnerRam > 0) || getHomeFreeRam(ns) < runnerRam + 8) return false;
        await killScript(ns, 'work-for-factions.js'); // Faction work would steal UI focus from the solver.
        await killScript(ns, 'daemon.js');
        if (singularityAvailable && getHomeFreeRam(ns) >= runnerRam + 4.6)
            await getNsDataThroughFile(ns, `ns.singularity.stopAction()`);
        ns.write(casinoInfiltrationFile, JSON.stringify({ lastAugReset: resetInfo.lastAugReset, ts: Date.now() }), "w");
        ns.write(casinoInfiltrationResultFile, JSON.stringify({ success: false, reason: 'launching' }), "w");
        const pid = ns.run(runner, 1, '--city', 'Sector-12', '--company', 'MegaCorp', '--cash',
            '--result-file', casinoInfiltrationResultFile);
        if (!pid) {
            log(ns, `WARNING: Could not start the pre-casino MegaCorp infiltration; falling back to the casino.`, false, 'warning');
            return false;
        }
        log(ns, `INFO: Trying one MegaCorp cash infiltration (pid ${pid}) before the casino.`, true, 'info');
        return true;
    }

    function isCasinoMarkedComplete(ns: NS) {
        const marker = parseJsonSafe(ns.read(casinoCompleteFile));
        return marker?.lastAugReset == resetInfo.lastAugReset && marker?.currentNode == resetInfo.currentNode;
    }

    /** Buy the permanent early-game basics before daemon/host-manager can spend casino cash on temporary servers.
     * @param {NS} ns
     * @returns {Promise<boolean>} true if the helper ran, even if cash was insufficient for more purchases. */
    async function tryEarlyPermanentBootstrapPurchases(ns: NS, targetHomeRam = getEarlyHomeRamTarget()) {
        if (!singularityAvailable) return true;
        const freeRam = getHomeFreeRam(ns);
        if (freeRam < earlyBootstrapHelperRam) {
            log_once(ns, `INFO: Waiting to buy permanent bootstrap upgrades until home has enough free RAM. ` +
                `Needs about ${formatRam(earlyBootstrapHelperRam)}, free ${formatRam(freeRam)}.`);
            return false;
        }
        let result: EarlyBootstrapResult;
        try {
            result = await getAutopilotData(ns, `(() => {
            const targetHomeRam = Number(ns.args[0]);
            const portCrackerCosts = JSON.parse(ns.args[1]);
            const portCrackerNames = JSON.parse(ns.args[2]);
            const reserve=Math.max(0,Number(ns.read("reserve.txt"))||0);
            const result = { homeRamUpgrades: [], tor: false, programs: [] };
            let cash = ns.getServerMoneyAvailable("home");
            while (ns.getServerMaxRam("home") < targetHomeRam) {
                const cost = ns.singularity.getUpgradeHomeRamCost();
                if (!Number.isFinite(cost) || cash-reserve < cost) break;
                const before = ns.getServerMaxRam("home");
                if (!ns.singularity.upgradeHomeRam()) break;
                const after = ns.getServerMaxRam("home");
                result.homeRamUpgrades.push([before, after]);
                cash = ns.getServerMoneyAvailable("home");
            }
            const hadTor = ns.hasTorRouter ? ns.hasTorRouter() : ns.scan("home").includes("darkweb");
            if (!hadTor && cash-reserve >= 200000 && ns.singularity.purchaseTor()) {
                result.tor = true;
                cash = ns.getServerMoneyAvailable("home");
            }
            for (const program of portCrackerNames) {
                if (ns.fileExists(program, "home")) continue;
                const cost = portCrackerCosts[program];
                if (cash-reserve < cost) continue;
                if (ns.singularity.purchaseProgram(program)) {
                    result.programs.push(program);
                    cash = ns.getServerMoneyAvailable("home");
                }
            }
            result.homeRam = ns.getServerMaxRam("home");
            result.cash = cash;
            result.nextHomeRamCost = result.homeRam < targetHomeRam ? ns.singularity.getUpgradeHomeRamCost() : 0;
            return result;
        })()`, parseEarlyBootstrapResult, earlyBootstrapPurchasesFile, [
            targetHomeRam,
            JSON.stringify(portCrackerCosts),
            JSON.stringify(portCrackerNames),
        ]);
        } catch (err) {
            log_once(ns, `INFO: Permanent bootstrap purchase helper could not run yet. ` +
                `Waiting for more free home RAM before buying TOR/programs/home RAM.`);
            return false;
        }
        for (const [before, after] of result.homeRamUpgrades || [])
            log(ns, `SUCCESS: Upgraded home RAM from ${formatRam(before)} to ${formatRam(after)} before launching daemon.js.`, true, 'success');
        if (result.homeRamUpgrades?.length > 0)
            homeRam = result.homeRam || ns.getServerMaxRam("home");
        if (result.tor)
            log(ns, `SUCCESS: Purchased TOR router before launching daemon.js.`, true, 'success');
        if (result.programs?.length > 0)
            log(ns, `SUCCESS: Purchased port crackers before launching daemon.js: ${result.programs.join(", ")}.`, true, 'success');
        return result;
    }

    // Capacity, not transient free RAM: avoid toggling modes as helpers start/stop.
    // Only essential home-side orchestration and its reserve belong in the floor.
    // Corporation and faction workers can be admitted on other rooted RAM hosts.
    function getRequiredProgressionHomeRam(){
        const quote=(name: string)=>Math.max(0,Number(ns.getScriptRam(getFilePath(name),"home"))||0);
        return progressionHomeRamFloor([quote("autopilot.js"),quote("daemon.js"),
            singularityAvailable?quote("faction-manager.js"):0],
            getCriticalAutopilotRamReserve()+earlyBootstrapHelperRam);
    }
    function getEarlyHomeRamTarget(){return getRequiredProgressionHomeRam();}
    function isMoneyFocusActive(runningScripts: AutopilotProcess[] | null = null){
        // Only explicit money-focus is exclusive. A RAM shortfall is not a
        // reason to prohibit sleeves, training, factions or corporation startup.
        if(resetInfo.currentNode!==3||!options["money-focus"]||options["disable-corporation"])return false;
        runningScripts??=getRunningScriptsDirect(ns);
        return !findScriptHelper("corporation.js",runningScripts);
    }
    function getBn3MoneyFocusStatusPrefix(){return "BN3 --money-focus";}
    
    /** Retrieves the last faction manager output file, parses, and provides type-hints for it.
     * @returns {{ installed_augs: string[], installed_count: number, installed_count_nf: number, installed_count_ex_nf: number,
     *             owned_augs: string[], owned_count: number, owned_count_nf: number, owned_count_ex_nf: number,
     *             purchased_augs: string[], purchased_count: number, purchased_count_nf: number, purchased_count_ex_nf: number,
     *             awaiting_install_augs: string[], awaiting_install_count: number, awaiting_install_count_nf: number, awaiting_install_count_ex_nf: number,
     *             affordable_augs: string[], affordable_count: number, affordable_count_nf: number, affordable_count_ex_nf: number,
     *             total_rep_cost: number, total_aug_cost: number, unowned_count: number }} */
    function getFactionManagerOutput(ns: NS) {
        const facmanOutput = ns.read(factionManagerOutputFile)
        return !facmanOutput ? null : JSON.parse(facmanOutput)
    }

    function isBladeburnerRepBlocked(facmanOutput: unknown) {
        if (!isRecord(facmanOutput)) return false;
        const installStatus = facmanOutput['install_status'];
        const statusValue = isRecord(installStatus) ? installStatus['status'] : undefined;
        const status = String(statusValue || "");
        return status.includes("Bladeburner augmentation blocker") ||
            (status.includes('Next concrete desired aug by rep') && status.includes('from "Bladeburners"'));
    }

    function getFactionManagerManageArgs() {
        const shouldPrioritizeSoa = resetInfo.currentNode == 3 &&
            !installedAugmentations.includes(augSoaWksHarmonizer);
        const args = [
            "--manage-installs",
            "--install-at-aug-count", options['install-at-aug-count'],
            "--install-at-aug-plus-nf-count", options['install-at-aug-plus-nf-count'],
            "--install-countdown", options['install-countdown'],
            "--reduced-aug-requirement-per-hour", options['reduced-aug-requirement-per-hour'],
            "--wait-for-4s-threshold", options['wait-for-4s-threshold'],
            "--on-reset-script", ns.getScriptName(),
            "--verbose", "false",
        ];
        for (const aug of options['install-for-augs'])
            args.push("--install-for-augs", aug);
        // Prioritize an available harmonizer without blocking other affordable augs.
        if(shouldPrioritizeSoa)args.push("--priority-aug",augSoaWksHarmonizer,
            "--aug-desired",augSoaWksHarmonizer,"--install-for-augs",augSoaWksHarmonizer);
        if (options['disable-early-cycle-policy'])
            args.push("--disable-early-cycle-policy");
        if (options['disable-intelligence-harvest'])
            args.push("--disable-intelligence-harvest");
        if (options['disable-opportunistic-soa'])
            args.push("--disable-opportunistic-soa");
        if (options['disable-wait-for-4s'])
            args.push("--disable-wait-for-4s");
        if (isMoneyFocusActive())
            args.push("--money-focus-active");
        if (resetInfo.currentNode == 10 && bn10SleevesIncomplete)
            args.push("--bn10-sleeves-incomplete", "--bn10-sleeve-reserve", bn10SleeveReserve);
        if (reservingMoneyForDaedalus)
            args.push("--reserving-money-for-daedalus");
        if (playerInGang)
            args.push("--player-in-gang");
        return args;
    }

    async function runFactionManagerInstallManager(ns: NS) {
        ns.write(factionManagerOutputFile, "", "w");
        const pid = launchScriptHelper(ns, 'faction-manager.js', getFactionManagerManageArgs(), true, { silentSuccess: true });
        if (pid) await waitForProcessToComplete(ns, pid, false);
        return pid;
    }

    /** Logic to detect if it's a good time to install augmentations, and if so, do so
     * @param {NS} ns
     * @param {Player} player */
    async function maybeInstallAugmentations(ns: NS, player: AutopilotPlayer) {
        if (loggedBnCompletion && !bnCompletionSuppressed && usesDaedalusVictoryPriority(resetInfo.currentNode) &&
            !options['disable-auto-destroy-bn'] && player.skills.hacking >= (wdHack ?? 0) && ns.hasRootAccess("w0r1d_d43m0n"))
            return setStatus(ns, "Victory achieved; retrying BitNode destruction instead of installing more augmentations.");
        if (!singularityAvailable)  // Cannot automate augmentations or installs without singularity
            return setStatus(ns, `No singularity access, so you're on your own. You should manually work for factions and install augmentations!`);

        if (isMoneyFocusActive()) {
            const runningScripts = getRunningScriptsDirect(ns);
            const corporationRunning = !!findScriptHelper('corporation.js', runningScripts);
            const statusPrefix = getBn3MoneyFocusStatusPrefix();

            if (!options['disable-corporation'] && !corporationRunning)
                return setStatus(ns, `${statusPrefix} is active. Waiting for corporation.js to start before buying/installing augmentations.`);
            return setStatus(ns, `${statusPrefix} is active. Waiting for money engine bootstrap before buying/installing augmentations.`);
        }

        if (lastFactionManagerRefresh < resetInfo.lastAugReset || lastFactionManagerRefresh < Date.now() - factionManagerInstallRefreshInterval) {
            lastFactionManagerRefresh = Date.now();
            await runFactionManagerInstallManager(ns);
        }
        const facman = getFactionManagerOutput(ns);
        if (!facman) {
            setStatus(ns, `Faction manager output not available. Will try again later.`);
            return;
        }
        playerInstalledAugCount = facman.installed_count; // Augmentations bought *and installed* by the player (used for Daedalus requirement)
        setStatus(ns, facman.install_status?.status || `Faction-manager.js is managing augmentation purchase/install policy.`);
    }

    /** Consolidated logic for all the times we want to reserve money
     * @param {NS} ns
     * @param {Player} player */
    function manageReservedMoney(ns: NS, player: AutopilotPlayer, stocksValue: number) {
        if (resetInfo.currentNode == 8)
            return writeReserveForTarget(ns, 0, 0);
        if (reservingMoneyForDaedalus) // The invite needs actual cash; protect it while liquidating/joining.
            return usesDaedalusVictoryPriority(resetInfo.currentNode) ? writeCashReserve(ns, 100E9) :
                writeReserveForTarget(ns, 100E9, stocksValue);
        if (resetInfo.currentNode == 10 && bn10SleevesIncomplete && Number.isFinite(bn10SleeveReserve) && bn10SleeveReserve > 0) {
            return writeReserveForTarget(ns, bn10SleeveReserve, stocksValue);
        }
        // No default savings reserve: reserve.txt is only for concrete near-term purchases/actions.
        return writeReserveForTarget(ns, 0, stocksValue);
    }

    /** Write the cash-only reserve needed for a target reserve after accounting for stock liquidation value.
     * @param {NS} ns
     * @param {number} targetReserve
     * @param {number} stocksValue */
    function writeReserveForTarget(ns: NS, targetReserve: number, stocksValue = cachedStocksValue) {
        const reserve = Math.max(0, (Number(targetReserve) || 0) - Math.max(0, Number(stocksValue) || 0));
        return writeCashReserve(ns, reserve);
    }

    function writeCashReserve(ns: NS, reserve: number) {
        reserve = Math.max(0, Number(reserve) || 0);
        const currentReserve = Number(ns.read("reserve.txt") || 0);
        return currentReserve == reserve ? true : ns.write("reserve.txt", String(reserve), "w");
    }

    /** Logic to determine whether we should keep running, or shut down autopilot.js for some reason.
     * @param {NS} ns
     * @returns {boolean} true if we should keep running. False if we should shut down this script. */
    function shouldWeKeepRunning(ns: NS) {
        if (singularityAvailable)
            return true; // If Singularity is available - run always
        // If we've gotten daemon.js launched, but only have 8GB ram, we must shut down for now
        if (homeRam == 8 && daemonStartTime > 0) {
            log(ns, `WARN: (not an actual warning, just trying to make this message stand out.)` +
                `\n` + '-'.repeat(100) +
                `\n\n  Welcome to bitburner and thanks for using my scripts!` +
                `\n\n  Currently, your available RAM on home (8 GB) is too small to keep autopilot.js running.` +
                `\n  The priority should just be to run "daemon.js" for a while until you have enough money to` +
                `\n  purchase some home RAM (which you must do manually at a store like [alpha ent.] in the city),` +
                `\n\n  Once you have more home ram, feel free to 'run ${ns.getScriptName()}' again!` +
                `\n\n` + '-'.repeat(100), true);
            return false; // Daemon.js needs more room to breath
        }
        // Otherwise, keep running
        return true;
    }

    /** Helper to launch a script and log whether if it succeeded or failed
     * @param {NS} ns */
    function ensureAutoUpdater(ns: NS) {
        try {
            const cfg = JSON.parse(ns.read("auto-update.txt") || "{}");
            if (!cfg.enabled || ns.getServerMaxRam("home") < 64) return;
            if (ns.ps("home").some(p => p.filename === "auto-update.js")) return;
            if (ns.run("auto-update.js", 1)) log(ns, "INFO: Relaunched auto-update.js");
        } catch { }
    }

    function launchScriptHelper(ns: NS, baseScriptName: string, args: AutopilotScriptArgument[] = [], convertFileName = true, { silentSuccess = false } = {}) {
        if (!options['no-tail-windows']) {
            tail(ns); // If we're going to be launching scripts, show our tail window so that we can easily be killed if the user wants to interrupt.
            applyAutopilotTailLayout(ns, true);
        }
        const scriptName = convertFileName ? getFilePath(baseScriptName) : baseScriptName;
        let pid, err;
        try { pid = ns.run(scriptName, 1, ...args); }
        catch (e) { err = e; }
        if (pid) {
            if (!silentSuccess)
                log(ns, `INFO: Launched ${baseScriptName} (pid: ${pid}) with args: [${args.join(", ")}]`, true);
        } else {
            let ramDiagnostic = "";
            try {
                const requiredRam = ns.getScriptRam(scriptName, 'home');
                const homeMaxRam = ns.getServerMaxRam('home');
                const homeUsedRam = ns.getServerUsedRam('home');
                ramDiagnostic = requiredRam <= 0 ?
                    `\nScript RAM lookup returned 0 for "${scriptName}". The file is missing in Bitburner or failed to compile; sync/fix that script before retrying.` :
                    `\nRAM: needs ${formatRam(requiredRam)}, free ${formatRam(homeMaxRam - homeUsedRam)} / max ${formatRam(homeMaxRam)} on home.`;
            } catch { }
            log(ns, `ERROR: Failed to launch ${baseScriptName} with args: [${args.join(", ")}]` +
                ramDiagnostic +
                (err ? `\nCaught: ${getErrorInfo(err)}` : ''), true, 'error');
        }
        return pid;
    }

    function getCriticalAutopilotRamReserve() {
        return singularityAvailable ? Math.max(criticalAutopilotRamReserve, 8) : 0;
    }

    /** @param {NS} ns */
    function getHomeFreeRam(ns: NS) {
        return ns.getServerMaxRam('home') - ns.getServerUsedRam('home');
    }

    let lastTailLayout = "";
    function applyAutopilotTailLayout(ns: NS, force = false) {
        let width = Number(options['tail-width']);
        const height = Number(options['tail-height']);
        let x = Number(options['tail-x']), y = Number(options['tail-y']);
        if (!options['fixed-tail-layout']) {
            try {
                const doc = eval("document"), win = eval("window");
                const overview = doc.getElementById("overview-extra-hook-0")?.closest(".MuiCollapse-root")?.parentElement ??
                    doc.querySelector('[aria-label="expand or collapse character overview"]')?.closest(".MuiPaper-root");
                const viewport = win.innerWidth;
                const edge = Math.min(viewport, overview?.getBoundingClientRect().left ?? viewport - 265);
                if (Number.isFinite(edge) && edge > 0 && viewport > 0) {
                    // Start at the midpoint unless a narrow viewport requires shifting left.
                    x = Math.max(0, Math.min(Math.floor(viewport / 2), Math.floor(edge) - 220));
                    y = 0;
                    width = Math.floor(edge) - x;
                }
            } catch { /* Keep manual defaults if the game UI is not mounted. */ }
        }
        if (![width,height,x,y].every(Number.isFinite) || width <= 0 || height <= 0 || x < 0 || y < 0) return;
        const workPid = ns.ps("home").find(p => /(?:^|\/)work-for-factions\.js$/.test(p.filename))?.pid ?? 0;
        const key = [width,height,x,y,workPid].join(":");
        if (!force && key === lastTailLayout) return;
        try {
            ns.ui.resizeTail(width, height, ns.pid);
            ns.ui.moveTail(x, y, ns.pid);
            lastTailLayout = key;
        } catch { /* Tail may not yet be open. */ }
        if (workPid) try {
            const workHeight = Number(options['work-tail-height']) > 0 ? Number(options['work-tail-height']) : height;
            ns.ui.resizeTail(width, workHeight, workPid);
            ns.ui.moveTail(x, y + height, workPid);
        } catch { /* Work tail may not be open. */ }
    }

    function isRecord(value: unknown): value is Record<string, unknown> {
        return typeof value === 'object' && value !== null && !Array.isArray(value);
    }

    function isFiniteNumber(value: unknown): value is number {
        return typeof value === 'number' && Number.isFinite(value);
    }

    function parseBooleanResult(value: unknown): boolean {
        if (typeof value !== 'boolean') throw new Error('Expected a boolean helper result.');
        return value;
    }

    function parseNumberResult(value: unknown): number {
        if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Expected a finite numeric helper result.');
        return value;
    }

    function parseStringArrayResult(value: unknown): string[] {
        if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) throw new Error('Expected a string-array helper result.');
        return value;
    }

    function parseNumberArrayResult(value: unknown): number[] {
        if (!Array.isArray(value) || !value.every(item => typeof item === 'number' && Number.isFinite(item)))
            throw new Error('Expected a finite number-array helper result.');
        return value;
    }

    function parseSleeveArrayResult(value: unknown): AutopilotSleeve[] {
        if (!Array.isArray(value) || !value.every(isSleeveWithMemory))
            throw new Error('Expected sleeve records with memory values.');
        return value.map(item => ({ memory: item.memory }));
    }

    function isSleeveWithMemory(value: unknown): value is Record<string, unknown> & { memory: number } {
        return isRecord(value) && typeof value['memory'] === 'number';
    }

    function parsePurchaseResult(value: unknown): AutopilotPurchaseResult {
        if (!isRecord(value) || typeof value['success'] !== 'boolean' || (value['message'] !== undefined && typeof value['message'] !== 'string'))
            throw new Error('Expected a sleeve purchase result.');
        return typeof value['message'] === 'string'
            ? { success: value['success'], message: value['message'] }
            : { success: value['success'] };
    }

    function parseEarlyBootstrapResult(value: unknown): EarlyBootstrapResult {
        if (!isRecord(value) || !Array.isArray(value['homeRamUpgrades']) ||
            !value['homeRamUpgrades'].every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(isFiniteNumber)) ||
            typeof value['tor'] !== 'boolean' || typeof value['homeRam'] !== 'number' ||
            typeof value['cash'] !== 'number' || typeof value['nextHomeRamCost'] !== 'number')
            throw new Error('Expected a permanent bootstrap purchase result.');
        return {
            homeRamUpgrades: value['homeRamUpgrades'].map(pair => [pair[0], pair[1]]),
            tor: value['tor'],
            programs: parseStringArrayResult(value['programs']),
            homeRam: value['homeRam'],
            cash: value['cash'],
            nextHomeRamCost: value['nextHomeRamCost'],
        };
    }

    async function getAutopilotData<T>(
        ns: NS,
        command: string,
        parseResult: (value: unknown) => T,
        fileName: string | null = null,
        args: unknown[] | null = [],
    ): Promise<T> {
        return getNsDataThroughFile(ns, command, fileName, args, false, 5, 50, false, parseResult);
    }

    function parseJsonSafe(text: string) {
        if (!text) return null;
        try { return JSON.parse(text); }
        catch { return null; }
    }

    let lastTaskStatus = "";
    let lastStatusLog = ""; // The current or last-assigned long-term status (what this script is waiting to happen)

    /** Helper to set a global status and print it if it changes
     * @param {NS} ns */
    function setStatus(ns: NS, status: string, uniquePart: string | null = null) {
        uniquePart = uniquePart || status; // Can be used to consider a logs "the same" (not worth re-printing) even if they have some different text
        try {
            if (resetInfo && lastTaskStatus !== status) {
                ns.write("/Temp/autopilot-task-status.txt", JSON.stringify({pid:ns.pid, nodeStart:resetInfo.lastNodeReset,
                    augStart:resetInfo.lastAugReset, updated:Date.now(), status}), "w");
                lastTaskStatus = status;
            }
        } catch { /* UI telemetry must never affect automation. */ }
        if (lastStatusLog == uniquePart) return;
        lastStatusLog = uniquePart
        log(ns, status);
    }

    /** Append the specified text (with timestamp) to a persistent log in the home directory
     * @param {NS} ns */
    function persist_log(ns: NS, text: string) {
        ns.write(persistentLog, `${(new Date()).toISOString().substring(0, 19)} ${text}\n`, "a")
    }

    let logged_once = new Set();
    /** Helper to log a message, but only the first time it is encountered.
     * @param {NS} ns
     * @param {string} message The message to log, only if it hasn't been previously logged. 
     * @param {boolean} alsoPrintToTerminal Set to true to print not only to the current script's tail file, but to the terminal
     * @param {""|"success"|"warning"|"error"|"info"} toastStyle - If specified, your log will will also become a toast notification */
    function log_once(ns: NS, message: string, alsoPrintToTerminal = false, toastStyle = '') {
        if (logged_once.has(message))
            return;
        logged_once.add(log(ns, message, alsoPrintToTerminal, toastStyle));
    }

    // Invoke the main function
    await main_start(ns);
}


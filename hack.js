import { allowSpareXp, recoverSpareCeiling } from './infiltration-reward-policy.js';
import { writeBenchmark, benchmarkClock } from './benchmark-policy.js';
<<<<<<< HEAD
import { formatMoney, formatRam, formatDuration, formatDateTime, formatNumber, formatNumberShort, hashCode, disableLogs, log, getFilePath, getConfiguration, getNsDataThroughFile_Custom, runCommand_Custom, waitForProcessToComplete_Custom, tryGetBitNodeMultipliers_Custom, getActiveSourceFiles_Custom, getFnRunViaNsExec, tail, autoRetry, getErrorInfo } from './helpers.js';
import { infrastructureSnapshotFile, observeInfrastructure, measureInfrastructureUsage, homeWeakThreads } from './infrastructure-policy.js';
=======
import {
    formatMoney, formatRam, formatDuration, formatDateTime, formatNumber, formatNumberShort,
    hashCode, disableLogs, log, getFilePath, getConfiguration,
    getNsDataThroughFile_Custom, runCommand_Custom, waitForProcessToComplete_Custom,
    tryGetBitNodeMultipliers_Custom, getActiveSourceFiles_Custom,
    getFnRunViaNsExec, tail, autoRetry, getErrorInfo
} from './helpers.js'
import { infrastructureSnapshotFile, observeInfrastructure, measureInfrastructureUsage, homeWeakThreads, homeShareLeaseFile, pendingHomeShareRam, classifyInfrastructureWorker, hybridCashGoalFile, hybridMoneyFraction, hybridRamBudget, hybridXpAllowance, readSleeveFunding, tuneHybridDensity, rollingBatchPlan, hybridReclaimPlan, fitHybridBatches } from './infrastructure-policy.js';
>>>>>>> origin/main
import { stockPositionFile, darknetStockStatusFile, darknetStockLauncherFile, freshPromotionStatus, parseStockPositions, stockDirection, stockTargetBoost } from './stock-influence-policy.js';
import { buildHackBatchTiming, getDescendingThreadOrder, getFullStealGrowPlan, getGrowThreadsNeededAfterTheft, getHackPerformanceSnapshot, getHackThreadAdjustment, getHackThreadsNeeded, getBestXpFarmTarget as getBestXpFarmTargetPolicy, getXpFarmTargetsByExp as getXpFarmTargetsByExpPolicy, getWeakenThreadsNeededAfterGrowth, getWeakenThreadsNeededAfterTheft, isViableMoneyTarget as isViableMoneyTargetPolicy, scalePrepGrowAndWeakenThreads, } from './hack-schedule-policy.js';
let options;
const argsSchema = [
    // Behaviour-changing flags
    ['disable-hybrid-rolling', false], // Restore original hybrid burst scheduler without changing RAM allocation.
    ['disable-hybrid-allocation', false], // Opt out of concurrent money and XP allocation.
    ['xp-only', false], // Focus on a strategy that produces the most hack EXP rather than money
    ['money-focus', false], // Prioritize money over hack-XP kickstarts. Overrides --xp-only and startup study/XP bursts.
    ['initial-study-time', 10], // Seconds. Set to 0 to not do any studying at startup. By default, if early in an augmentation, will start with a little study to boost hack XP
    ['initial-hack-xp-time', 10], // Seconds. Set to 0 to not do any hack-xp grinding at startup. By default, if early in an augmentation, will start with a little study to boost hack XP
    ['money-focus-max-loop-time', 1000], // (ms) Main-loop scheduling budget for --money-focus, allowing abundant-RAM runs to schedule more targets per pass.
    ['money-focus-cycle-window-multiplier', 4], // Multiplier over one weaken-time scheduling horizon for --money-focus continuous batch pipelines.
    ['money-focus-min-batches', 40], // Rolling lookahead cycles for --money-focus; longer queues did not improve stabilized realized income.
    ['money-focus-initial-batches', 8], // Limit the initial per-target burst; the rolling top-up fills the remaining lookahead gradually.
    ['money-focus-max-top-up-batches-per-target', 8], // Bound each target's refill work per coordinator pass.
    ['money-focus-spare-xp-utilization', 0.90], // Fill otherwise-idle RAM with harmless weaken XP after all money pipelines are healthy.
    ['disable-stock-influence', false],
    ['preserve-hacknet-servers', false], // Keep Hacknet server RAM unused to preserve hash production, even in --money-focus.
    ['reserved-ram', 32], // Keep this much home RAM free when scheduling hack/grow/weaken cycles on home.
    ['double-reserve-threshold', 512], // in GB of RAM. Double our home RAM reserve once there is this much home max RAM.
    // Batch script fine-tuning flags
    ['initial-max-targets', undefined], // Initial number of servers to target / prep (default is 2 + 1 for every 500 TB of RAM on the network)
    ['cycle-timing-delay', 4000], // (ms) Length of a hack cycle. The smaller this is, the more batches (HWGW) we can schedule before the first cycle fires, but the greater the chance of a misfire
    ['money-focus-cycle-timing-delay', 2000], // (ms) Batch spacing for --money-focus when --cycle-timing-delay is left at its conservative default.
    ['queue-delay', 1000], // (ms) Delay before the first script begins, to give time for all scripts to be scheduled
    ['money-focus-queue-delay', 5000], // (ms) Scheduling headroom for high-density money-focus batches when --queue-delay is left at its default.
    ['recovery-thread-padding', 1], // Multiply the number of grow/weaken threads needed by this amount to automatically recover more quickly from misfires.
    ['max-batches', 40], // Maximum overlapping cycles to schedule in advance. Note that once scheduled, we must wait for all batches to complete before we can schedule mor
    ['money-focus-max-batches', 80], // Higher default --max-batches for --money-focus when RAM is abundant and --max-batches was not explicitly set.
    ['max-steal-percentage', 0.75], // Don't steal more than this in case something goes wrong with timing or scheduling, it's hard to recover frome
<<<<<<< HEAD
    ['money-focus-max-steal-percentage', 0.98], // Higher default steal cap for --money-focus when --max-steal-percentage was not explicitly set.
=======
    ['money-focus-max-steal-percentage', 0.75], // Higher default steal cap for --money-focus when --max-steal-percentage was not explicitly set.

>>>>>>> origin/main
    ['looping-mode', false], // Set to true to attempt to schedule perpetually-looping tasks.
    // Special-situation flags
    ['i', false], // Farm intelligence with manual hack.
    // Debugging flags
    ['silent-misfires', false], // Instruct remote scripts not to alert when they misfire
    ['no-tail-windows', false], // Set to true to prevent the default behaviour of opening a tail window for certain launched scripts. (Doesn't affect scripts that open their own tail windows)
    ['hack-only', false], // Do nothing but hack, no prepping (drains servers to 0 money, if you want to do that for some reason)
    ['verbose', false], // Detailed logs about batch scheduling / tuning
    ['run-once', false], // Good for debugging, run the main targeting loop once then stop, with some extra logs
];
export function autocomplete(data, _args) {
    data.flags(argsSchema);
    return [];
}
// script entry point
/** @param {NS} ns **/
export async function main(ns) {
    const isObjectRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
    const hasNumericValues = (value) => isObjectRecord(value) && Object.values(value).every(entry => typeof entry === 'number' && Number.isFinite(entry));
    const hasNumericKeys = (value, keys) => isObjectRecord(value) && keys.every(key => typeof value[key] === 'number' && Number.isFinite(value[key]));
    const isPlayerSnapshot = (value) => {
        if (!isObjectRecord(value) || !isObjectRecord(value['hp']) ||
            !hasNumericKeys(value['hp'], ['current', 'max']) ||
            !hasNumericValues(value['skills']) || !hasNumericKeys(value['skills'], ['hacking', 'strength', 'defense', 'dexterity', 'agility', 'charisma', 'intelligence']) ||
            !hasNumericValues(value['exp']) || !hasNumericKeys(value['exp'], ['hacking', 'strength', 'defense', 'dexterity', 'agility', 'charisma', 'intelligence']) ||
            !hasNumericValues(value['mults']) || !hasNumericKeys(value['mults'], ['hacking', 'hacking_grow', 'hacking_money']) ||
            typeof value['city'] !== 'string' || typeof value['location'] !== 'string' ||
            typeof value['money'] !== 'number' || typeof value['numPeopleKilled'] !== 'number' ||
            typeof value['entropy'] !== 'number' || typeof value['totalPlaytime'] !== 'number' || typeof value['karma'] !== 'number' ||
            !isObjectRecord(value['jobs']) || !Object.values(value['jobs']).every(job => typeof job === 'string') ||
            !Array.isArray(value['factions']) || !value['factions'].every(faction => typeof faction === 'string'))
            return false;
        return true;
    };
    const parsePlayerSnapshot = (value) => {
        if (!isPlayerSnapshot(value))
            throw new Error('The dynamic player snapshot has an invalid shape.');
        return value;
    };
    const parseResetSnapshot = (value) => {
        if (!isObjectRecord(value) || typeof value['currentNode'] !== 'number' || typeof value['lastAugReset'] !== 'number' ||
            (value['lastNodeReset'] !== undefined && typeof value['lastNodeReset'] !== 'number'))
            throw new Error('The dynamic reset snapshot has an invalid shape.');
        return {
            currentNode: value['currentNode'],
            lastAugReset: value['lastAugReset'],
            ...(typeof value['lastNodeReset'] === 'number' ? { lastNodeReset: value['lastNodeReset'] } : {}),
        };
    };
    const parseBooleanArray = (value) => {
        if (!Array.isArray(value) || !value.every(entry => typeof entry === 'boolean'))
            throw new Error('The dynamic file-existence snapshot has an invalid shape.');
        return value;
    };
    const parseBoolean = (value) => {
        if (typeof value !== 'boolean')
            throw new Error('The dynamic boolean result has an invalid shape.');
        return value;
    };
    const parseFiniteNumber = (value) => {
        if (typeof value !== 'number' || !Number.isFinite(value))
            throw new Error('The dynamic numeric result has an invalid shape.');
        return value;
    };
    const isServerSnapshot = (value) => {
        if (!isObjectRecord(value) || typeof value['hostname'] !== 'string' || typeof value['ip'] !== 'string' ||
            typeof value['sshPortOpen'] !== 'boolean' || typeof value['ftpPortOpen'] !== 'boolean' ||
            typeof value['smtpPortOpen'] !== 'boolean' || typeof value['httpPortOpen'] !== 'boolean' ||
            typeof value['sqlPortOpen'] !== 'boolean' || typeof value['hasAdminRights'] !== 'boolean' ||
            typeof value['cpuCores'] !== 'number' || typeof value['isConnectedTo'] !== 'boolean' ||
            typeof value['ramUsed'] !== 'number' || typeof value['maxRam'] !== 'number' ||
            typeof value['organizationName'] !== 'string' || typeof value['purchasedByPlayer'] !== 'boolean')
            return false;
        const optionalNumbers = ['baseDifficulty', 'hackDifficulty', 'minDifficulty', 'moneyAvailable', 'moneyMax',
            'numOpenPortsRequired', 'openPortCount', 'requiredHackingSkill', 'serverGrowth'];
        return optionalNumbers.every(key => value[key] === undefined || typeof value[key] === 'number');
    };
    const parseServerSnapshot = (value) => {
        if (!isServerSnapshot(value))
            throw new Error('The dynamic server snapshot has an invalid shape.');
        return value;
    };
    const parseServerProfitInfo = (value) => {
        if (!Array.isArray(value))
            throw new Error('The analyze-hack result must be an array.');
        const entries = value.map(entry => {
            if (!isObjectRecord(entry) || typeof entry['hostname'] !== 'string' ||
                typeof entry['gainRate'] !== 'number' || !Number.isFinite(entry['gainRate']) ||
                typeof entry['expRate'] !== 'number' || !Number.isFinite(entry['expRate']))
                throw new Error('The analyze-hack result contains an invalid server record.');
            return [entry['hostname'], { gainRate: entry['gainRate'], expRate: entry['expRate'] }];
        });
        return Object.fromEntries(entries);
    };
    const parseString = (value) => {
        if (typeof value !== 'string')
            throw new Error('The dynamic string result has an invalid shape.');
        return value;
    };
    const parseStringArray = (value) => {
        if (!Array.isArray(value) || value.some(entry => typeof entry !== 'string'))
            throw new Error('The dynamic string-array result has an invalid shape.');
        return value;
    };
    const parseNumberRecord = (value) => {
        if (!isObjectRecord(value))
            throw new Error('The dynamic numeric map has an invalid shape.');
        const result = {};
        for (const [key, entry] of Object.entries(value)) {
            if (typeof entry !== 'number' || !Number.isFinite(entry))
                throw new Error('The dynamic numeric map has an invalid shape.');
            result[key] = entry;
        }
        return result;
    };
    // --- CONSTANTS ---
    // track how costly (in security) a growth/hacking thread is.
    const growthThreadHardening = 0.004;
    const hackThreadHardening = 0.002;
    // initial potency of weaken threads before multipliers
    const weakenThreadPotency = 0.05;
    // unadjusted server growth rate, this is way more than what you actually get
    const unadjustedGrowthRate = 1.03;
    // max server growth rate, growth rates higher than this are throttled.
    const maxGrowthRate = 1.0035;
    // The name given to purchased servers (should match what's in host-manager.js)
    const purchasedServersName = "daemon";
    const isHacknetHostName = (serverName) => serverName.startsWith('hacknet-server-') || serverName.startsWith('hacknet-node-');
    // The name of the server to try running scripts on if home RAM is <= 16GB (early BN1)
    const backupServerName = 'harakiri-sushi'; // Somewhat arbitrarily chosen. It's one of several servers with 16GB which requires no open ports to crack.
    // The maximum current total RAM utilization before we stop attempting to schedule work for the next less profitable server. Can be used to reserve capacity.
    const maxUtilization = 0.95;
    const lowUtilizationThreshold = 0.80; // The counterpart - low utilization, which leads us to ramp up targets
    // If we have plenty of resources after targeting all possible servers, we can start to grow/weaken servers above our hack level - up to this utilization
    const maxUtilizationPreppingAboveHackLevel = 0.75;
    // Maximum number of milliseconds the main targeting loop should run before we take a break until the next loop
    const defaultMaxLoopTime = 1000; //ms
    // --- VARS ---
    // DISCLAIMER: Take any values you see assigned here with a grain of salt. Due to oddities in how Bitburner runs scripts,
    // global state can be shared between multiple instances of the same script. As such, many of these values must
    // be reset in the main method of this script (and if they aren't it's likely to manifest as a bug.)
    let loopInterval = 1000; //ms
    // the number of milliseconds to delay the grow execution after theft to ensure it doesn't trigger too early and have no effect.
    // For timing reasons the delay between each step should be *close* 1/4th of this number, but there is some imprecision
    let cycleTimingDelay = 0; // (Set in command line args)
    let queueDelay = 0; // (Set in command line args) The delay that it can take for a script to start, used to pessimistically schedule things in advance
    let maxBatches = 0; // (Set in command line args) The max number of batches this daemon will spool up to avoid running out of IRL ram (TODO: Stop wasting RAM by scheduling batches so far in advance. e.g. Grind XP while waiting for cycle start!)
    let maxLoopTime = defaultMaxLoopTime;
    let moneyFocusCycleWindowMultiplier = 1;
    let moneyFocusMinBatches = 1;
    let moneyFocusInitialBatches = 1;
    let moneyFocusMaxTopUpBatchesPerTarget = 1;
    let stockPositions = [], homeCoreCount = 1;
    let stockBoosts = new Map(), stockDirections = new Map();
    let influenceScheduled = { grow: 0, hack: 0, byTarget: {} };
    let homeWeakThreadsSaved = 0;
    let moneyFocusSpareXpUtilization = 0;
    let moneyFocusSpareXpEffectiveUtilization = 0;
    let moneyFocusSpareXpSafeCeiling = 0;
    let maxTargets = 0; // (Set in command line args) Initial value, will grow if there is an abundance of RAM
    let maxPreppingAtMaxTargets = 3; // The max servers we can prep when we're at our current max targets and have spare RAM
    // Allows some home ram to be reserved for ad-hoc terminal script running and when home is explicitly set as the "preferred server" for starting a helper
    let homeReservedRam = 0; // (Set in command line args)
<<<<<<< HEAD
    let allHostNames = []; // simple name array of servers that have been discovered
    let _allServers = []; // Array of Server objects - our internal model of servers for hacking
    let homeServer = null; // Quick access to the home server object.
=======
    let homeSharePendingRam = 0;
    let hybridEnabled=false, hybridMoneyPhase=false, hybridAllocation=null, hybridBudget=null;
    let hybridXpTarget=null, hybridXpTargets=new Set(), hybridMoneyTargets=new Set();
    let hybridSampleAt=0, hybridPassiveSample=null, hybridLastXpLaunch=0;
    let hybridRolling=false, hybridDensity=null, hybridPipelines=new Map(), hybridActive=new Map(), hybridOwnedXp=[], hybridLate=0, hybridLastTune=0, hybridReclaimed=0, hybridLastReclaim=0, hybridFailures=0, hybridRegressions=0, hybridExplicitSpacing=null, hybridExplicitCap=null;
    let hybridLaunchPids=null, hybridSeq=0,hybridLoopDeadline=0,hybridPriorMoneyDemand=false;
    // Limit game-engine process overhead, not only in-game RAM usage.
    const rollingWorkerLimit=384,rollingPassLimit=8;
    let rollingWorkers=0,rollingAdmitted=0,rollingRollbacks=0,rollingLastWarning=0;

    let allHostNames = (/**@returns {string[]}*/() => [])(); // simple name array of servers that have been discovered
    let _allServers = (/**@returns{Server[]}*/() => [])(); // Array of Server objects - our internal model of servers for hacking
    let homeServer = (/**@returns{Server}*/() => [])(); // Quick access to the home server object.
>>>>>>> origin/main
    // Lists of tools (external scripts) run
    let hackTools = [];
    // Helper dict for remembering the names and costs of the scripts we use the most
    let toolsByShortName = {}; // Dictionary of tools keyed by tool short name
    // Command line Flags
    let hackOnly = false; // --hack-only command line arg - don't grow or shrink, just hack (a.k.a. scrapping mode)
    let xpOnly = false; // --xp-only command line arg - focus on a strategy that produces the most hack EXP rather than money
    let moneyFocus = false; // --money-focus command line arg - skip startup XP helpers and optimize for money.
    let preserveHacknetServers = false;
    let maxStealPercentage = 0; // Effective cap on the percent stolen per HWGW batch.
    let verbose = false; // --verbose command line arg - Detailed logs about batch scheduling / tuning
    let runOnce = false; // --run-once command line arg - Good for debugging, run the main targeting loop once then stop
    let loopingMode = false;
    let recoveryThreadPadding = 1; // How many multiples to increase the weaken/grow threads to recovery from misfires automatically (useful when RAM is abundant and timings are tight)
    let daemonHost = null; // the name of the host of this daemon, so we don't have to call the function more than once.
    let hasFormulas = true;
<<<<<<< HEAD
    let currentTerminalServer = null; // Periodically updated when intelligence farming, the current connected terminal server.
    let dictSourceFiles = {};
    let bitNodeMults;
    let benchmarkResetInfo = null;
=======
    let currentTerminalServer = ""; // Periodically updated when intelligence farming, the current connected terminal server.
    let dictSourceFiles = (/**@returns{{[bitNode: number]: number;}}*/() => undefined)(); // Available source files
    let bitNodeMults = (/**@returns{BitNodeMultipliers}*/() => undefined)();
    let benchmarkResetInfo = null, bn3InstalledCount = 0;
>>>>>>> origin/main
    let bitNodeN = 1; // The bitnode we're in
    let _cachedPlayerInfo; // stores multipliers for player abilities and other player info
    // Property to avoid log churn if our status hasn't changed since the last loop
    let lastUpdate = "";
    let lastUpdateTime = Date.now();
    let lowUtilizationIterations = 0;
    let highUtilizationIterations = 0;
    let allTargetsPrepped = false;
    /** Ram-dodge getting updated player info.
     * @param {NS} ns
     * @returns {Promise<Player>} */
    async function getPlayerInfo(ns) {
        // return _cachedPlayerInfo = ns.getPlayer();
        return _cachedPlayerInfo = await getNsDataThroughFile(ns, `ns.getPlayer()`, null, null, null, null, null, null, parsePlayerSnapshot);
    }
    function playerHackSkill() {
        if (!_cachedPlayerInfo)
            throw new Error('Player data is not available before scheduler startup.');
        return _cachedPlayerInfo.skills.hacking;
    }
    function getPlayerHackingGrowMulti() {
        if (!_cachedPlayerInfo)
            throw new Error('Player data is not available before scheduler startup.');
        return _cachedPlayerInfo.mults.hacking_grow;
    }
    ;
    /** @param {NS} ns
     * @returns {Promise<{ type: "COMPANY"|"FACTION"|"CLASS"|"CRIME", cyclesWorked: number, crimeType: string, classType: string, location: string, companyName: string, factionName: string, factionWorkType: string }>} */
    async function getCurrentWorkInfo(ns) {
        const value = await getNsDataThroughFile(ns, 'ns.singularity.getCurrentWork()');
        return value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {};
    }
    /** Helper to check if a file exists.
     * A helper is used so that we have the option of exploring alternative implementations that cost less/no RAM.
     * @param {NS} ns
     * @returns {Promise<boolean>} */
    async function doesFileExist(ns, fileName, hostname = undefined) {
        // Fast (and free) - for local files, try to read the file and ensure it's not empty
        hostname ??= daemonHost ?? 'home';
        if (hostname === daemonHost && !fileName.endsWith('.exe'))
            return ns.read(fileName) != '';
        // return ns.fileExists(fileName, hostname);
        // TODO: If the approach below causes too much latency, we may wish to cease ram dodging and revert to the simple method above.
        const targetServer = getServerByName(hostname); // Each server object should have a cache of files on that server.
        if (!targetServer) // If the servers are not yet set up, use the fallback approach (filesExist)
            return await filesExist(ns, [fileName], hostname);
        return await targetServer.hasFile(fileName);
    }
    /** Helper to check which of a set of files exist on a remote server in a single batch ram-dodging request
     * @param {NS} ns
     * @param {string[]} fileNames
     * @returns {Promise<boolean[]>} */
    async function filesExist(ns, fileNames, hostname = undefined) {
        return await getNsDataThroughFile(ns, `ns.args.slice(1).map(f => ns.fileExists(f, ns.args[0]))`, '/Temp/files-exist.txt', [hostname ?? daemonHost ?? 'home', ...fileNames], null, null, null, null, parseBooleanArray);
    }
    let psCache = {};
    let nextMoneyFocusBatchStart = {};
    let nextMoneyFocusSpareXpEnd = 0;
    let moneyFocusSpareXpWorkersMayExist = true; // Also detect workers left behind by a previous hack.js instance.
    let moneyFocusSpareXpResumeAfter = 0;
    let lastSpareCeilingRecovery = 0;
    let lastEconomyBenchmark = 0;
    let previousInfrastructureSample = null;
    let lastObservedHackingIncome = null, lastObservedHackingIncomeTime = 0;
    /** PS can get expensive, and we use it a lot so we cache this for the duration of a loop
     * @param {NS} ns
     * @param {string} serverName
     * @returns {ProcessInfo[]} All processes running on this server. */
    let targetProcessIndexCache=null,targetProcessIndex=null;
    function processList(ns, serverName, canUseCache = true) {
        let psResult;
        if (canUseCache)
            psResult = psCache[serverName];
        // Note: We experimented with ram-dodging `ps`, but there's so much data involed that serializing/deserializing generates a lot of latency
        //psResult ??= await getNsDataThroughFile(ns, 'ns.ps(ns.args[0])', null, [serverName]));
        if(!canUseCache)targetProcessIndexCache=null;
        psResult ??= psCache[serverName] = ns.ps(serverName);
        return psResult;
    }
    /** Get the players own money
     * @param {NS} ns
     * @returns {number} */
    function getPlayerMoney(ns) {
        return ns.getServerMoneyAvailable("home");
    }
    /** @param {NS} ns **/
    async function startup(ns) {
        daemonHost = "home"; // ns.getHostname(); // get the name of this node (realistically, will always be home)
        const runOptions = getConfiguration(ns, argsSchema);
        if (!runOptions)
            return;
        // Ensure no other copies of this script are running (they share memory)
        const scriptName = ns.getScriptName();
        const competingDaemons = processList(ns, daemonHost ?? 'home', false /* Important! Don't use the (global shared) cache. */)
            .filter(s => s.filename == scriptName && s.pid != ns.pid);
        if (competingDaemons.length > 0) { // We expect only 1, due to this logic, but just in case, generalize the code below to support multiple.
            const firstCompetingDaemon = competingDaemons[0];
            if (!firstCompetingDaemon)
                return;
            const daemonPids = competingDaemons.map(p => p.pid);
            log(ns, `Info: Killing another '${scriptName}' instance running on home (pid: ${daemonPids} args: ` +
                `[${firstCompetingDaemon.args.join(", ")}]) with new args ([${ns.args.join(", ")}])...`, true);
            const killPid = await killProcessIds(ns, daemonPids);
            await waitForProcessToComplete_Custom(ns, getHomeProcIsAlive(ns), killPid);
            await ns.sleep(loopInterval); // The game can be slow to kill scripts, give it an extra bit of time.
        }
        disableLogs(ns, ['getServerMaxRam', 'getServerUsedRam', 'getServerMoneyAvailable', 'getServerGrowth', 'getServerSecurityLevel', 'exec', 'scan', 'sleep']);
        // Reset global vars on startup since they persist in memory in certain situations (such as on Augmentation)
        // TODO: Can probably get rid of all of this now that the entire script is wrapped in the main function.
        lastUpdate = "";
        lastUpdateTime = Date.now();
        maxTargets = 2;
        lowUtilizationIterations = highUtilizationIterations = 0;
        allHostNames = [], _allServers = [], homeServer = null;
        resetServerSortCache();
        ownedCracks = [];
        psCache = {};
        nextMoneyFocusBatchStart = {};
        lastObservedHackingIncome = null;
        lastObservedHackingIncomeTime = 0;
        // XpMode Related Caches
        singleServerLimit = 0, lastCycleTotalRam = 0; // Cache of total ram on the server to check whether we should attempt to lift the above restriction.
        targetsByExp = [], jobHostMappings = {}, farmXpReentryLock = {}, nextXpCycleEnd = {};
        loopsHackThreadsByServer = {}, loopsByServer_Grow = {}, loopsByServer_Weaken = {};
        // Get information about the player's current stats (also populates a cache)
        const playerInfo = await getPlayerInfo(ns);
        // Try to get "resetInfo", with a fallback for a failed dynamic call (i.e. low-ram conditions)
        let resetInfo;
        try {
            resetInfo = await getNsDataThroughFile(ns, `ns.getResetInfo()`, null, null, null, null, null, null, parseResetSnapshot);
        }
        catch {
            resetInfo = { currentNode: 1, lastAugReset: Date.now() };
        }
        benchmarkResetInfo = resetInfo;
        bitNodeN = resetInfo.currentNode;
        if(bitNodeN===3){
            try{bn3InstalledCount=await getNsDataThroughFile(ns, '(() => { const a=ns.getResetInfo().ownedAugs; return a instanceof Map?a.size:new Set(ns.singularity.getOwnedAugmentations()).size; })()', '/Temp/hack-bn3-installed-count.txt');}catch{bn3InstalledCount=0;}
        }
        dictSourceFiles = await getActiveSourceFiles_Custom(ns, getNsDataThroughFile);
        log(ns, "The following source files are active: " + JSON.stringify(dictSourceFiles));
        // Process configuration
        options = runOptions;
        hackOnly = options['hack-only'];
        moneyFocus = options['money-focus'];
        preserveHacknetServers = options['preserve-hacknet-servers'];
        xpOnly = options['xp-only'] && !moneyFocus;
        verbose = options['verbose'];
        runOnce = options['run-once'];
        loopingMode = options['looping-mode'];
        hybridEnabled=!options['disable-hybrid-allocation']&&!xpOnly&&!moneyFocus&&!hackOnly&&!loopingMode&&!options.i&&
            bitNodeN!==8&&ns.getServerMaxRam("home")>=32;
        hybridMoneyPhase=false;hybridAllocation=null;hybridBudget=null;hybridXpTarget=null;
        hybridSampleAt=0;hybridPassiveSample=null;hybridLastXpLaunch=0;
        hybridPriorMoneyDemand=false;hybridRolling=false;hybridDensity=null;hybridPipelines=new Map();hybridActive=new Map();hybridOwnedXp=[];hybridLate=0;hybridLastTune=0;hybridReclaimed=0;hybridLastReclaim=0;hybridFailures=0;hybridRegressions=0;hybridLaunchPids=null;hybridSeq=0;
        recoveryThreadPadding = options['recovery-thread-padding'];
        maxLoopTime = moneyFocus ? Math.max(defaultMaxLoopTime, options['money-focus-max-loop-time']) : defaultMaxLoopTime;
        moneyFocusCycleWindowMultiplier = moneyFocus ? Math.max(1, options['money-focus-cycle-window-multiplier']) : 1;
        moneyFocusMinBatches = moneyFocus ? Math.max(1, options['money-focus-min-batches']) : 1;
        moneyFocusInitialBatches = moneyFocus ? Math.max(1, Math.min(moneyFocusMinBatches, options['money-focus-initial-batches'])) : 1;
        moneyFocusMaxTopUpBatchesPerTarget = moneyFocus ? Math.max(1, options['money-focus-max-top-up-batches-per-target']) : 1;
        // ECONOMY-SAFE-V1: normal mode can use disposable weaken XP as well.
        moneyFocusSpareXpUtilization = xpOnly || hackOnly ? 0 :
            moneyFocus ? Math.min(0.99, Math.max(0, options['money-focus-spare-xp-utilization'])) : 0.92;
        moneyFocusSpareXpSafeCeiling = moneyFocusSpareXpUtilization;
        moneyFocusSpareXpEffectiveUtilization = moneyFocusSpareXpSafeCeiling;
        const configuredCycleTimingDelay = options['cycle-timing-delay'];
        const cycleTimingDelayExplicit = ns.args.some(arg => arg === '--cycle-timing-delay');
        cycleTimingDelay = moneyFocus && !cycleTimingDelayExplicit && configuredCycleTimingDelay === 4000 ?
            Math.max(100, options['money-focus-cycle-timing-delay']) : configuredCycleTimingDelay;
        const configuredQueueDelay = options['queue-delay'];
        const queueDelayExplicit = ns.args.some(arg => arg === '--queue-delay');
        queueDelay = moneyFocus && !queueDelayExplicit && configuredQueueDelay === 1000 ?
            Math.max(1000, options['money-focus-queue-delay']) : configuredQueueDelay;
        const maxBatchesExplicit = ns.args.some(arg => arg === '--max-batches');
        maxBatches = moneyFocus && !maxBatchesExplicit && options['max-batches'] === 40 ?
            Math.max(40, options['money-focus-max-batches']) : options['max-batches'];

        const maxStealPercentageExplicit = ns.args.some(arg => arg === '--max-steal-percentage');
        maxStealPercentage = moneyFocus && !maxStealPercentageExplicit && options['max-steal-percentage'] === 0.75 ?
            Math.min(0.98, Math.max(0.01, options['money-focus-max-steal-percentage'])) : options['max-steal-percentage'];
        homeReservedRam = options['reserved-ram'];
        maxTargets = options['initial-max-targets'] ?? 0;
        // Log which flags are active
        if (hackOnly)
            log(ns, '--hack-only - Hack-Only mode activated!');
        if (moneyFocus)
            log(ns, '--money-focus - Money-focused hacking mode activated; startup study/XP helpers are disabled.');
        if (moneyFocus && maxLoopTime !== defaultMaxLoopTime)
            log(ns, `INFO: money-focus loop scheduling budget is ${maxLoopTime}ms (override with --money-focus-max-loop-time).`);
        if (moneyFocus)
            log(ns, `INFO: money-focus cycle window multiplier is ${formatNumber(moneyFocusCycleWindowMultiplier)}x (override with --money-focus-cycle-window-multiplier).`);
        if (moneyFocus)
            log(ns, `INFO: money-focus rolling lookahead is ${moneyFocusMinBatches} batch cycles (override with --money-focus-min-batches).`);
        if (moneyFocus)
            log(ns, `INFO: money-focus initial scheduling is capped at ${moneyFocusInitialBatches} batches/target and rolling top-up at ` +
                `${moneyFocusMaxTopUpBatchesPerTarget} batches/target/pass.`);
        if (moneyFocus && moneyFocusSpareXpUtilization > 0)
            log(ns, `INFO: money-focus will fill healthy pipeline headroom to ` +
                `${formatNumber(moneyFocusSpareXpEffectiveUtilization * 100)}% RAM with weaken XP` +
                `${moneyFocusSpareXpUtilization > moneyFocusSpareXpEffectiveUtilization ?
                    ` (requested ${formatNumber(moneyFocusSpareXpUtilization * 100)}%; capped for money-pipeline headroom)` : ''} ` +
                `(override with --money-focus-spare-xp-utilization; use 0 to disable).`);
        if (moneyFocus)
            log(ns, `INFO: money-focus rolling pipeline will keep approximately ${formatDuration(moneyFocusMinBatches * cycleTimingDelay)} of batches queued per target.`);
        if (moneyFocus && !preserveHacknetServers)
            log(ns, 'INFO: money-focus will use Hacknet server RAM for batch workers (use --preserve-hacknet-servers to protect hash production).');
        if (moneyFocus && !cycleTimingDelayExplicit && configuredCycleTimingDelay === 4000)
            log(ns, `INFO: money-focus batch spacing is ${cycleTimingDelay}ms ` +
                `(${formatNumber(1000 / cycleTimingDelay)} batches/sec/target; override with --money-focus-cycle-timing-delay or an explicit --cycle-timing-delay).`);
        if (moneyFocus && !queueDelayExplicit && configuredQueueDelay === 1000)
            log(ns, `INFO: money-focus scheduling headroom is ${queueDelay}ms (override with --money-focus-queue-delay or an explicit --queue-delay).`);
        if (moneyFocus && !maxBatchesExplicit && options['max-batches'] === 40)
            log(ns, `INFO: money-focus max batches is ${maxBatches} (override with --money-focus-max-batches or an explicit --max-batches).`);
        if (moneyFocus && !maxStealPercentageExplicit && options['max-steal-percentage'] === 0.75)
            log(ns, `INFO: money-focus max steal is ${formatNumber(maxStealPercentage * 100)}% (override with --money-focus-max-steal-percentage or an explicit --max-steal-percentage).`);
        if (xpOnly)
            log(ns, '--xp-only - Hack XP Grinding mode activated!');
        if (verbose)
            log(ns, '--verbose - Verbose logging activated!');
        if (runOnce)
            log(ns, '--run-once - Run-once mode activated!');
        if (loopingMode) {
            log(ns, '--looping-mode - scheduled remote tasks will loop themselves');
            // cycleTimingDelay = 0;
            // queueDelay = 0;
            if (recoveryThreadPadding == 1)
                recoveryThreadPadding = 10; // Default if not specified (TODO: Improve timings so we don't need so much padding)
        }
        // Remote hacking tools may open tails unless disabled.
        const openTailWindows = !options['no-tail-windows'];
        if (openTailWindows) {
            log(ns, 'Opening the hack.js coordinator tail window (run with --no-tail-windows to disable)');
            tail(ns);
        }
        await establishMultipliers(ns); // figure out the various bitNode and player multipliers
<<<<<<< HEAD
=======
        hybridEnabled=hybridEnabled&&bitNodeMults.ScriptHackMoney*bitNodeMults.ScriptHackMoneyGain>0;
        hybridRolling=(hybridEnabled&&!options['disable-hybrid-rolling'])||
            (moneyFocus&&!hackOnly&&!loopingMode&&!options.i&&bitNodeMults.ScriptHackMoney*bitNodeMults.ScriptHackMoneyGain>0);
        hybridExplicitSpacing=options['cycle-timing-delay']!==4000?Math.max(100,Number(options['cycle-timing-delay'])):null;
        hybridExplicitCap=options['max-batches']!==40?Math.max(1,Number(options['max-batches'])):null;
        if(hybridRolling){
            hybridDensity=tuneHybridDensity(null,{now:Date.now(),homeRam:ns.getServerMaxRam('home'),explicitSpacing:hybridExplicitSpacing,explicitCap:hybridExplicitCap});
            if(moneyFocus){
                hybridDensity.spacing=Math.max(2000,cycleTimingDelay);
                hybridDensity.cap=Math.min(80,maxBatches);
            }
            cycleTimingDelay=Math.max(1000,hybridDensity.spacing);maxBatches=hybridDensity.cap;
            queueDelay=Math.max(queueDelay,2500);maxLoopTime=Math.min(1500,Math.max(1000,maxLoopTime));
            log(ns,"INFO: Bounded rolling scheduler: "+cycleTimingDelay+"ms spacing, "+rollingWorkerLimit+" batch workers network-wide, "+rollingPassLimit+" new batches per pass.");
        }


>>>>>>> origin/main
        // Helper to determine whether we meet a given home RAM requirement.
        const reqRam = (ram) => homeServer !== null && homeServer.totalRam(/*ignoreReservedRam:*/ true) >= ram;
        // HACK TOOLS (run with many threads)
        const hackToolConfigs = [
            { name: "/Remote/weak-target.js", shortName: "weak", threadSpreadingAllowed: true },
            { name: "/Remote/grow-target.js", shortName: "grow" }, // Don't want to split because of security hardening after each fire, reducing success chance of next chunk. Also, a minor reduction in gains due to loss of thread count in base money added before exponential growth.
            { name: "/Remote/hack-target.js", shortName: "hack" }, // Don't want to split because of security hardening, as above.
            { name: "/Remote/manualhack-target.js", shortName: "manualhack" },
        ];
        hackToolConfigs.forEach(tool => tool.ignoreReservedRam = false);
        hackTools = await buildToolkit(ns, hackToolConfigs); // build hacking/prep toolkit
        await buildServerList(ns, false); // create the exhaustive server list
        await syncHackToolsToWorkerHosts(ns);
        await killExistingBatchWorkers(ns, 'startup');
        // If we ascended less than 10 minutes ago, start with some study and/or XP cycles to quickly restore hack XP
        const timeSinceLastAug = Date.now() - resetInfo.lastAugReset;
        const shouldKickstartHackXp = !moneyFocus && (playerHackSkill() < 500 && timeSinceLastAug < 600000 && reqRam(16)); // RamReq ensures we don't attempt this in BN1.1
        // Immediately crack all servers we can to maximize RAM available on the first loop
        for (const server of getAllServers())
            if (!server.hasRoot() && server.canCrack())
                await doRoot(ns, server);
        if (shouldKickstartHackXp) {
            await kickstartHackXp(ns);
        }
        // Default the initial maximum number of targets of none was specified.
        if (maxTargets == 0) {
            const networkStats = getNetworkStats();
            maxTargets = 2 + Math.round(networkStats.totalMaxRam / (500 * 1024));
            log(ns, `Defaulting --initial-max-targets to ${maxTargets} since total ram available is ${formatRam(networkStats.totalMaxRam)}`);
        }
        await doTargetingLoop(ns);
    }
    /** @param {NS} ns
     * Gain a hack XP early after a new Augmentation by studying a bit, then doing a bit of XP grinding */
    async function kickstartHackXp(ns) {
        let startedStudying = false;
        try {
            if (4 in dictSourceFiles && options['initial-study-time'] > 0) {
                // The safe/cheap thing to do is to study for free at the local university in our current town
                // The most effective thing is to study Algorithms at ZB university in Aevum.
                // Depending on our money, try to do the latter.
                try {
                    const studyTime = options['initial-study-time'];
                    log(ns, `INFO: Studying for ${studyTime} seconds to kickstart hack XP and speed up initial cycle times. (set --initial-study-time 0 to disable this step.)`);
                    const money = getPlayerMoney(ns);
                    const { CityName, LocationName, UniversityClassType } = ns.enums;
                    if (money >= 200000) { // If we can afford to travel, we're probably far enough along that it's worthwhile going to Volhaven where ZB university is.
                        log(ns, `INFO: Travelling to Volhaven for best study XP gain rate.`);
                        await getNsDataThroughFile(ns, `ns.singularity.travelToCity(ns.args[0])`, null, [CityName.Volhaven]);
                    }
                    const playerInfo = await getPlayerInfo(ns); // Update player stats to be certain of our new location.
                    const university = playerInfo.city == CityName.Sector12 ? LocationName.Sector12RothmanUniversity :
                        playerInfo.city == CityName.Aevum ? LocationName.AevumSummitUniversity :
                            playerInfo.city == CityName.Volhaven ? LocationName.VolhavenZBInstituteOfTechnology : null;
                    if (!university)
                        log(ns, `WARN: Cannot study, because you are in city ${playerInfo.city} which has no known university, and you cannot afford to travel to another city.`, false, 'warning');
                    else {
                        const course = playerInfo.city == CityName.Sector12 ? UniversityClassType.computerScience : UniversityClassType.algorithms; // Assume if we are still in Sector-12 we are poor and should only take the free course
                        log(ns, `INFO: Studying "${course}" at "${university}" because we are in city "${playerInfo.city}".`);
                        startedStudying = await getNsDataThroughFile(ns, `ns.singularity.universityCourse(ns.args[0], ns.args[1], ns.args[2])`, null, [university, course, false], null, null, null, null, parseBoolean);
                        if (startedStudying)
                            await ns.sleep(studyTime * 1000); // Wait for studies to affect Hack XP. This will often greatly reduce time-to-hack/grow/weaken, and avoid a slow first cycle
                        else
                            log(ns, `WARNING: Failed to study to kickstart hack XP: ns.singularity.universityCourse("${university}", "${course}", false) returned "false".`, false, 'warning');
                    }
                }
                catch (err) {
                    log(ns, `WARNING: Caught error while trying to study to kickstart hack XP: ${getErrorInfo(err)}`, false, 'warning');
                }
            }
            // Immediately attempt to root initially-accessible targets before attempting any XP cycles
            for (const server of getAllServers().filter(s => !s.hasRoot() && s.canCrack()))
                await doRoot(ns, server);
            // Before starting normal hacking, fire a couple hack XP-focused cycle using a chunk of free RAM to further boost RAM
            if (!xpOnly) {
                let maxXpCycles = 10000; // Avoid an infinite loop if something goes wrong
                const maxXpTime = options['initial-hack-xp-time'];
                const start = Date.now();
                const xpTarget = getBestXPFarmTarget();
                if (!xpTarget)
                    throw new Error('No XP farming target is available.');
                const minCycleTime = xpTarget.timeToWeaken();
                if (minCycleTime > maxXpTime * 1000) {
                    log(ns, `INFO: Skipping XP cycle because the best target (${xpTarget.name}) time to weaken (${formatDuration(minCycleTime)})` +
                        ` is greater than the configured --initial-hack-xp-time of ${maxXpTime} seconds.`);
                    return;
                }
                log(ns, `INFO: Running Hack XP-focused cycles for ${maxXpTime} seconds to further boost hack XP and speed up main hack cycle times. (set --initial-hack-xp-time 0 to disable this step.)`);
                while (maxXpCycles-- > 0 && Date.now() - start < maxXpTime * 1000) {
                    let cycleTime = await farmHackXp(ns, 1, verbose, 1);
                    if (cycleTime)
                        await ns.sleep(typeof cycleTime === 'number' ? cycleTime : Number(cycleTime));
                    else {
                        log(ns, 'WARNING: Failed to schedule an XP cycle', false, 'warning');
                        return;
                    }
                    if (typeof cycleTime !== 'number')
                        throw new TypeError('cycleTime.toFixed is not a function');
                    log(ns, `INFO: Hacked ${xpTarget.name} for ${cycleTime.toFixed(1)}ms, (${Date.now() - start}ms total) of ${maxXpTime * 1000}ms`);
                }
            }
        }
        catch {
            log(ns, 'WARNING: Encountered an error while trying to kickstart hack XP (low RAM issues perhaps?)', false, 'warning');
        }
        finally {
            // Ensure we stop studying in case no other running scripts steal focus.
            if (startedStudying)
                await getNsDataThroughFile(ns, `ns.singularity.stopAction()`);
        }
    }
    /** Check running status of scripts on servers
     * @param {NS} ns
     * @param {string} scriptName
     * @returns {[string, pid]} */
    function whichServerIsRunning(ns, scriptName, canUseCache = true) {
        for (const server of getAllServers()) {
            const psList = processList(ns, server.name, canUseCache);
            const matches = psList.filter(p => p.filename == scriptName);
            const firstMatch = matches[0];
            if (firstMatch)
                return [server.name, firstMatch.pid];
        }
        return [null, null];
    }
    const scriptBaseName = (script) => String(script || "").split('/').pop() ?? '';
    /** Wrapper for ns.exec which automatically retries if there is a failure.
     * @param {NS} ns
     * @param {string} script - Filename of script to execute.
     * @param {string?} hostname - Hostname of the target server on which to execute the script.
     * @param {number|RunOptions?} numThreadsOrOptions - Optional thread count or RunOptions. Default is { threads: 1, temporary: true }
     * @param {any} args - Additional arguments to pass into the new script that is being run. Note that if any arguments are being passed into the new script, then the third argument numThreads must be filled in with a value.
     * @returns — Returns the PID of a successfully started script, and 0 otherwise.
     * Workaround a current bitburner bug by yeilding briefly to the game after executing something. **/
    async function exec(ns, script, hostname = null, numThreadsOrOptions = null, ...args) {
        // Defaults
        hostname ??= daemonHost;
        if (hostname === null)
            throw new Error('The hacking scheduler has not selected an execution host yet.');
        numThreadsOrOptions ??= { threads: 1, temporary: true };
        let fnRunScript = () => ns.exec(script, hostname, numThreadsOrOptions, ...args);
        // Wrap the script execution in an auto-retry if it fails to start
        // It doesn't make sense to auto-retry hack tools, only add error handling to other scripts
        if (hackTools.some(h => h.name === script))
            return fnRunScript();
        // Otherwise, run with auto-retry to handle e.g. temporary ram issues
        let p;
        const pid = await autoRetry(ns, async () => {
            p = fnRunScript();
            return p;
        }, p => {
            if (p == 0)
                log(ns, `WARNING: pid = ${p} after trying to exec ${script} on ${hostname}. Trying again...`, false, "warning");
            return p !== 0;
        }, () => `Failed to exec ${script} on ${hostname}. ` +
            `This is likely due to having insufficient RAM.\nArgs were: [${args}]`, undefined, undefined, undefined, verbose, verbose);
        return pid; // Caller is responsible for handling errors if final pid returned is 0 (indicating failure)
    }
    /** @param {NS} ns
     * @param {Server} server
     * Execute an external script that roots a server, and wait for it to complete. **/
    async function doRoot(ns, server) {
        if (verbose)
            log(ns, `Rooting Server ${server.name}`);
        const host = daemonHost ?? 'home';
        if (ns.getServerMaxRam(host) <= 8) {
            if (verbose)
                log(ns, `INFO: Deferring root of ${server.name}; 8GB home is reserved for the hack runner.`);
            return false;
        }
        const scriptName = getFilePath('/Tasks/crack-host.js');
        const scriptRam = ns.getScriptRam(scriptName, host);
        const freeHomeRam = ns.getServerMaxRam(host) - ns.getServerUsedRam(host);
        if (freeHomeRam < scriptRam) {
            if (verbose)
                log(ns, `INFO: Deferring root of ${server.name}; ${scriptName} needs ${formatRam(scriptRam)}, ` +
                    `free home RAM is ${formatRam(freeHomeRam)}.`);
            return false;
        }
        const pid = await exec(ns, scriptName, host, { temporary: true }, server.name);
        if (!pid)
            return false;
        await waitForProcessToComplete_Custom(ns, getHomeProcIsAlive(ns), pid);
        server.resetCaches(); // If rooted status was cached, we must now reset it
        return server.hasRoot();
    }
    // Main targeting loop
    /** @param {NS} ns **/
    async function doTargetingLoop(ns) {
        if (verbose)
            log(ns, "doTargetingLoop");
        let loops = -1;
        //let isHelperListLaunched = false; // Uncomment this and related code to keep trying to start helpers
        do {
            loops++;
            if (loops > 0)
                await ns.sleep(loopInterval);
            try {
                let start = Date.now();
                hybridLoopDeadline=start+maxLoopTime;
                hybridMoneyPhase=false;
                psCache = {}; // Clear the cache of the process list we update once per loop
                await buildServerList(ns, true); // Check if any new servers have been purchased by the external host_manager process
                await updateCachedServerData(ns); // Update server data that only needs to be refreshed once per loop
                await updatePortCrackers(ns); // Check if any new port crackers have been purchased
                await getPlayerInfo(ns); // Force an update of _cachedPlayerInfo
                // For early players, change behaviour slightly
                if (homeServer === null)
                    throw new Error('Home server data is not available after server discovery.');
                const homeRam = homeServer.totalRam(true);
<<<<<<< HEAD
                stockPositions = options['disable-stock-influence'] || xpOnly || Date.now() < Number(ns.read("/Temp/stockmaster-liquidation-pause.txt") || 0) ?
                    [] : parseStockPositions(ns.read(stockPositionFile));
                stockBoosts = new Map();
                stockDirections = new Map();
                for (const p of stockPositions) {
                    if (typeof p.server !== 'string')
                        continue;
                    stockBoosts.set(p.server, stockTargetBoost(stockPositions, p.server));
                    stockDirections.set(p.server, { grow: stockDirection(stockPositions, p.server, "grow"), hack: stockDirection(stockPositions, p.server, "hack") });
                }
                let targetingOrder = await getAllServersByTargetOrder(homeRam); // Sort the targets in the order we should prioritize spending RAM on them
=======
                // Only unfilled sharing capacity is reserved; running share workers already consume RAM.
                homeSharePendingRam=0;
                if(daemonHost==="home"){
                    try{
                        const lease=JSON.parse(ns.read(homeShareLeaseFile)||"null");
                        const target=JSON.parse(ns.read("/Temp/work-for-factions-rep-target.txt")||"null");
                        homeSharePendingRam=pendingHomeShareRam(lease,target,Date.now());
                    }catch{}
                    try{
                        const lease=JSON.parse(ns.read("/Temp/corporation-home-lease.txt")||"null");
                        const age=Date.now()-lease?.updated;
                        if(age>=0&&age<45000&&Number.isFinite(lease.pendingRam)&&lease.pendingRam>0&&
                            ns.ps("home").some(p=>p.pid===lease.pid&&p.filename.split("/").pop()==="daemon.js")&&
                            !ns.ps("home").some(p=>p.filename.split("/").pop()==="corporation.js"))
                            homeSharePendingRam+=lease.pendingRam;
                    }catch{}
                }
                stockPositions=options['disable-stock-influence']||xpOnly||Date.now()<Number(ns.read("/Temp/stockmaster-liquidation-pause.txt")||0)?
                    []:parseStockPositions(ns.read(stockPositionFile));
                stockBoosts=new Map();stockDirections=new Map();
                for(const p of stockPositions){
                    if(!p.server)continue;
                    stockBoosts.set(p.server,stockTargetBoost(stockPositions,p.server));
                    stockDirections.set(p.server,{grow:stockDirection(stockPositions,p.server,"grow"),hack:stockDirection(stockPositions,p.server,"hack")});
                }
                let targetingOrder = await getAllServersByTargetOrder(homeRam);
                rollingAdmitted=0;rollingWorkers=0;
                if(hybridEnabled)prepareHybridAllocation(ns,targetingOrder);
                else if(hybridRolling)scanRollingWorkers(ns);
                if(hybridRolling&&hybridBudget&&Date.now()-hybridLastReclaim>=5000&&hybridPriorMoneyDemand){
                    const plan=hybridReclaimPlan({workers:hybridOwnedXp,xpRam:hybridBudget.xp,xpTarget:hybridBudget.xpTarget,moneyRam:hybridBudget.money,moneyTarget:hybridBudget.moneyTarget,free:hybridBudget.free,capacity:hybridBudget.capacity});
                    if(plan.pids.length){
                        hybridLastReclaim=Date.now();const killer=await killProcessIds(ns,plan.pids);
                        if(killer)await waitForProcessToComplete_Custom(ns,getHomeProcIsAlive(ns),killer);
                        psCache={};prepareHybridAllocation(ns,targetingOrder);
                        hybridReclaimed+=plan.reclaimed;
                    }
                }

>>>>>>> origin/main
                if (!(4 in dictSourceFiles) && homeRam < 64) {
                    // Until the user buys the first home RAM upgrade, prioritize just one target, so that we see fast results.
                    if (homeRam == 8) // Note: getAllServersByTargetOrder should be sorting by
                        maxTargets = maxPreppingAtMaxTargets = 1;
                    // Periodically provide a hint to buy more home RAM asap
                    if (loops % 600 == 0)
                        log(ns, `Reminder: Daemon.js can do a lot more if you have more Home RAM. Right now, you must buy this yourself.` +
                            `\n  Head to the "City", visit [alpha ent.] (or other Tech store), and purchase at least 64 GB as soon as possible!` +
                            `\n  Also be sure to purchase TOR and run "buy -a" from the terminal until you own all hack tools.`, true, 'info');
                }
                if (loops % 60 == 0) { // For more expensive updates, only do these every so often
                    // Pull additional data about servers that infrequently changes
                    await refreshDynamicServerData(ns);
                    // Occassionally print our current targetting order (todo, make this controllable with a flag or custom UI?)
                    if (verbose || loops % 600 == 0) {
                        const targetsLog = 'Targetting Order: (* = prepped, ✓ = hackable)\n  ' + targetingOrder.filter(s => s.shouldHack()).map(s => `${s.isPrepped() ? '*' : ' '} ${s.canHack() ? '✓' : 'X'}` +
                            ` Money: ${formatMoney(s.getMoney(), 4)} of ${formatMoney(s.getMaxMoney(), 4)} ` +
                            // In Hack Exp mode, show estimated hack exp earned per second, otherwise show money per RAM-second.
                            (xpOnly ? `Exp: ${formatNumberShort(s.getExpPerSecond(), 4)}/sec` : `(${formatMoney(s.getMoneyPerRamSecond(), 4)}/ram.sec),`) +
                            ` Sec: ${formatNumber(s.getSecurity(), 3)} of ${formatNumber(s.getMinSecurity(), 3)},` +
                            ` TTW: ${formatDuration(s.timeToWeaken())}, Hack: ${s.requiredHackLevel} - ${s.name}`)
                            .join('\n  ');
                        if (verbose)
                            log(ns, targetsLog);
                        ns.write("/Temp/targets.txt", targetsLog, "w");
                    }
                }
                // Processed servers will be split into various lists for generating a summary at the end
                const n = () => []; // Trick to initialize new arrays with a strong type
                const prepping = n(), preppedButNotTargeting = n(), targeting = n(), notRooted = n(), cantHack = n(), cantHackButPrepped = n(), cantHackButPrepping = n(), noMoney = n(), failed = n(), skipped = n();
                const inefficientMoneyTargets = n();
                let moneyFocusTopUpRequested = 0, moneyFocusTopUpScheduled = 0, moneyFocusTopUpTargets = 0;
                let lowestUnhackable = 99999;
<<<<<<< HEAD
                let maxPossibleTargets = targetingOrder.filter(s => isViableMoneyTarget(s)).length;
=======
                let maxPossibleTargets = targetingOrder.filter(s => isViableMoneyTarget(s)&&
                    (!hybridEnabled||(!hybridXpTargets.has(s.name)&&s.canHack()&&(s.hasRoot()||s.canCrack())))).length;

>>>>>>> origin/main
                // Hack: We can get stuck and never improve if we don't try to prep at least one server to improve our future targeting options.
                // So get the first un-prepped server that is within our hacking level, and move it to the front of the list.
                let firstUnpreppedServerIndex = -1;
                for (let i = 0; i < targetingOrder.length; i++) {
                    const s = targetingOrder[i];
<<<<<<< HEAD
                    if (!s)
                        continue;
                    if (isViableMoneyTarget(s) && s.canHack() && !s.isPrepped() && !(await s.isTargeting())) {
=======
                    if (isViableMoneyTarget(s) && (!hybridEnabled||!hybridXpTargets.has(s.name)) && s.canHack() && !s.isPrepped() && !(await s.isTargeting())) {
>>>>>>> origin/main
                        firstUnpreppedServerIndex = i; // Note: Can't use array.findIndex due to await.
                        break;
                    }
                }
                if (firstUnpreppedServerIndex !== -1) {
                    const firstUnprepped = targetingOrder.splice(firstUnpreppedServerIndex, 1)[0];
                    if (firstUnprepped)
                        targetingOrder.unshift(firstUnprepped);
                }
                // If this gets set to true, the loop will continue (e.g. to gather information), but no more work will be scheduled
                let workCapped = false;
                // Function to assess whether we've hit some cap that should prevent us from scheduling any more work
                let isWorkCapped = () => workCapped = workCapped || (!hybridRolling&&failed.length > 0) || (hybridRolling&&hybridLoopDeadline===0) // Scheduling fails when there's insufficient RAM. We've likely encountered a "soft cap" on ram utilization e.g. due to fragmentation
                    || (hybridRolling&&(rollingWorkers>=rollingWorkerLimit-3||rollingAdmitted>=rollingPassLimit))
                    || (hybridMoneyPhase&&hybridBudget&&hybridMoneyAfter()>=hybridBudget.moneyTarget)
                    || getTotalNetworkUtilization() >= maxUtilization // "hard cap" on ram utilization, can be used to reserve ram or reduce the rate of encountering the "soft cap"
                    || targeting.length >= maxTargets // variable cap on the number of simultaneous targets
                    || (targeting.length + prepping.length) >= (maxTargets + maxPreppingAtMaxTargets); // Only allow a couple servers to be prepped in advance when at max-targets
                // check for servers that need to be rooted
                // simultaneously compare our current target to potential targets
                for (let i = 0; i < targetingOrder.length; i++) {
                    if ((Date.now() - start) >= maxLoopTime) { // To avoid lagging the game, completely break out of the loop if we start to run over
                        skipped.push(...targetingOrder.slice(i));
                        workCapped = true;
                        break;
                    }
                    const server = targetingOrder[i];
                    if (!server)
                        continue;
                    server.resetCaches(); // For each new loop, reset any cached properties
                    // Attempt to root any servers that are not yet rooted
                    if (!server.hasRoot() && server.canCrack())
                        await doRoot(ns, server);
                    // Spare XP is disposable. As soon as any hackable money target loses its pipeline,
                    // release that RAM before attempting prep or re-optimizing its batch size.
                    if(hybridEnabled&&hybridXpTargets.has(server.name)&&!hybridMoneyTargets.has(server.name)){
                        skipped.push(server);continue;
                    }
                    const viableMoneyTarget = isViableMoneyTarget(server);
                    const serverIsTargeting = viableMoneyTarget && server.hasRoot() && server.canHack() ?
                        await server.isTargeting() : false;
                    if (moneyFocus && viableMoneyTarget && server.hasRoot() && server.canHack() && !serverIsTargeting)
                        await stopMoneyFocusSpareXp(ns, `${server.name} needs its money pipeline restored`);
                    // Check whether we can / should attempt any actions on this server
                    if (!server.shouldHack()) { // Ignore servers we own (bought servers / home / no money)
                        noMoney.push(server);
                    }
                    else if (!viableMoneyTarget) {
                        // One hack thread already violates the configured steal cap. Hacking to zero and rebuilding
                        // is disproportionately RAM-heavy and contributes negligible money on these tiny targets.
                        inefficientMoneyTargets.push(server);
                    }
                    else if (!server.hasRoot()) { // Can't do anything to servers we have not yet cracked
                        notRooted.push(server);
                    }
                    else if (!server.canHack()) { // Note servers above our Hack skill. We can prep them a little if we have spare RAM at the end.
                        cantHack.push(server);
                        lowestUnhackable = Math.min(lowestUnhackable, server.requiredHackLevel);
                        // New logic allows for unhackable servers to be prepping. Keep tabs on how many we have of each
                        if (server.isPrepped())
                            cantHackButPrepped.push(server);
                        else if (await server.isPrepping())
                            cantHackButPrepping.push(server);
<<<<<<< HEAD
                    }
                    else if (serverIsTargeting) { // Note servers already being targeted from a prior loop
                        if (moneyFocus) {
                            const topUpResult = await topUpMoneyFocusPipeline(ns, server);
=======
                    } else if (serverIsTargeting) { // Note servers already being targeted from a prior loop
                        if (moneyFocus||hybridRolling) {
                            const topUpResult = hybridRolling?await scheduleHybridPipeline(ns,server,true):await topUpMoneyFocusPipeline(ns, server);
>>>>>>> origin/main
                            moneyFocusTopUpRequested += topUpResult.requested;
                            moneyFocusTopUpScheduled += topUpResult.scheduled;
                            moneyFocusTopUpTargets += topUpResult.requested > 0 ? 1 : 0;
                        }
                        targeting.push(server); // TODO: Switch to continuously queing batches in the seconds leading up instead of far in advance with large delays
                    }
                    else if (await server.isPrepping()) { // Note servers already being prepped from a prior loop
                        prepping.push(server);
                    }
                    else if (isWorkCapped() || xpOnly) { // Various conditions for which we'll postpone any additional work on servers
                        if (xpOnly && (((nextXpCycleEnd[server.name] || 0) > start - 10000) || (await server.isXpFarming())))
                            targeting.push(server); // A server counts as "targeting" if in XP mode and its due to be farmed or was in the past 10 seconds
                        else
                            skipped.push(server);
<<<<<<< HEAD
                    }
                    else if (!hackOnly && true == await prepServer(ns, server)) { // Returns true if prepping, false if prepping failed, null if prepped
=======
                    } else if (!hackOnly && true == await prepServer(ns, server)) { // Returns true if prepping, false if prepping failed, null if prepped
                        if(server.previouslyPrepped&&hybridRolling)hybridRegressions++;
>>>>>>> origin/main
                        if (server.previouslyPrepped)
                            log(ns, `WARNING ${server.prepRegressions++}: Server was prepped, but now at security: ${formatNumber(server.getSecurity())} ` +
                                `(min ${formatNumber(server.getMinSecurity())}) money: ${formatMoney(server.getMoney(), 3)} (max ${formatMoney(server.getMaxMoney(), 3)}). ` +
                                `Prior cycle: ${server.previousCycle}. ETA now (Hack ${playerHackSkill()}) is ${formatDuration(server.timeToWeaken())}`, !hybridRolling, hybridRolling?undefined:'warning');
                        prepping.push(server); // Perform weakening and initial growth until the server is "perfected" (unless in hack-only mode)
                    }
                    else if (!hackOnly && !server.isPrepped()) { // If prepServer returned false or null. Check ourselves whether it is prepped
                        log(ns, 'Prep failed for "' + server.name + '" (RAM Utilization: ' + (getTotalNetworkUtilization() * 100).toFixed(2) + '%)');
                        failed.push(server);
                    }
                    else if (targeting.length >= maxTargets) { // Hard cap on number of targets, changes with utilization
                        server.previouslyPrepped = true;
                        preppedButNotTargeting.push(server);
                    }
                    else { // Otherwise, server is prepped at min security & max money and ready to target
                        let performanceSnapshot = optimizePerformanceMetrics(ns, server); // Adjust the percentage to steal for optimal scheduling
                        if (server.actualPercentageToSteal() === 0) { // Not enough RAM for even one hack thread of this next-best target.
                            failed.push(server);
<<<<<<< HEAD
                        }
                        else if (true == await performScheduling(ns, server, performanceSnapshot)) { // once conditions are optimal, fire barrage after barrage of cycles in a schedule
=======
                        } else if (hybridRolling?((await scheduleHybridPipeline(ns,server,false,performanceSnapshot)).scheduled>0):true == await performScheduling(ns, server, performanceSnapshot)) { // once conditions are optimal, fire barrage after barrage of cycles in a schedule
>>>>>>> origin/main
                            targeting.push(server);
                        }
                        else {
                            log(ns, 'Targeting failed for "' + server.name + '" (RAM Utilization: ' + (getTotalNetworkUtilization() * 100).toFixed(2) + '%)');
                            failed.push(server);
                        }
                    }
                    // Hack: Quickly ramp up our max-targets without waiting for the next loop if we are far below the low-utilization threshold
                    if (lowUtilizationIterations >= 5 && targeting.length == maxTargets && maxTargets < maxPossibleTargets) {
                        let network = getNetworkStats();
                        let utilizationPercent = hybridEnabled?hybridMoneyUtilization():network.totalUsedRam / network.totalMaxRam;
                        const rampUtilizationThreshold = lowUtilizationThreshold;
                        if (utilizationPercent < rampUtilizationThreshold) {
                            maxTargets++;
                            log(ns, `Increased max targets to ${maxTargets} since utilization (${formatNumber(utilizationPercent * 100, 3)}%) ` +
                                `is less than ${formatNumber(rampUtilizationThreshold * 100, 3)}% after scheduling the first ${maxTargets - 1} targets.`);
                        }
                    }
                }
                // Mini-loop for servers that we can't hack yet, but might have access to soon, we can at least prep them.
                if (!isWorkCapped() && cantHack.length > 0 && !hackOnly && !xpOnly) {
                    // Prep in order of soonest to become available to us
                    cantHack.sort(function (a, b) {
                        const diff = a.requiredHackLevel - b.requiredHackLevel;
                        return diff != 0.0 ? diff : b.getMoneyPerRamSecond() - a.getMoneyPerRamSecond(); // Break ties by sorting by max-money
                    });
                    // Try to prep them all unless one of our capping rules are hit
                    // TODO: Something was not working right here (might be working now that prep code is fixed) so we can probably start prepping more than 1 server again.
                    for (let j = 0; j < 1 /*cantHack.length*/; j++) {
                        const server = cantHack[j];
                        if (!server)
                            break;
                        if (isWorkCapped())
                            break;
                        if (cantHackButPrepped.includes(server) || cantHackButPrepping.includes(server))
                            continue;
                        const prepResult = await prepServer(ns, server);
                        if (prepResult == true) {
                            cantHackButPrepping.push(server);
                        }
                        else if (prepResult == null) {
                            cantHackButPrepped.push(server);
                        }
                        else {
                            log(ns, 'Pre-Prep failed for "' + server.name + '" with ' + server.requiredHackLevel +
                                ' hack requirement (RAM Utilization: ' + (getTotalNetworkUtilization() * 100).toFixed(2) + '%)');
                            failed.push(server);
                            break;
                        }
                    }
                }
<<<<<<< HEAD
                if (!moneyFocus && !xpOnly && failed.length > 0)
                    await stopMoneyFocusSpareXp(ns, "normal hacking needs scheduling RAM");
                let network = getNetworkStats();
                let utilizationPercent = network.totalUsedRam / network.totalMaxRam;
                highUtilizationIterations = utilizationPercent >= maxUtilization ? highUtilizationIterations + 1 : 0;
                lowUtilizationIterations = utilizationPercent <= lowUtilizationThreshold ? lowUtilizationIterations + 1 : 0;
=======

                if (!hybridEnabled && !moneyFocus && !xpOnly && failed.length > 0)
                    await stopMoneyFocusSpareXp(ns, "normal hacking needs scheduling RAM");
                let network = getNetworkStats();
                let utilizationPercent = network.totalUsedRam / network.totalMaxRam;
                const allocationUtilization=hybridEnabled?hybridMoneyUtilization():utilizationPercent;
                highUtilizationIterations = allocationUtilization >= maxUtilization && (!hybridEnabled||failed.length>0) ? highUtilizationIterations + 1 : 0;
                lowUtilizationIterations = allocationUtilization <= lowUtilizationThreshold ? lowUtilizationIterations + 1 : 0;

>>>>>>> origin/main
                // If we've been at low utilization for longer than the max hack cycle out of all our targets, we can add a target.
                //
                // TODO: Make better use of RAM by prepping more targets. Try not scheduling batches way in advance with a sleep, but instead
                //       witholding batches until they're closer to when they need to be kicked off.
                //       We can add logic to kill lower priority tasks using RAM (such as scripts targetting low priority targets)
                //       if necessary to free up ram for new high-priority target batches.
                let intervalsPerTargetCycle = targeting.length == 0 ? 120 :
                    Math.ceil((targeting.reduce((max, t) => Math.max(max, t.timeToWeaken()), 0) + cycleTimingDelay) / loopInterval);
                //log(ns, `intervalsPerTargetCycle: ${intervalsPerTargetCycle} lowUtilizationIterations: ${lowUtilizationIterations} loopInterval: ${loopInterval}`);
                if (lowUtilizationIterations > intervalsPerTargetCycle) {
                    // Increase max targets if to make use of additional RAM
                    let actionTaken = null;
                    if (skipped.length > 0 && maxTargets < maxPossibleTargets) {
                        maxTargets++;
                        actionTaken = `Increased max targets to ${maxTargets}`;
<<<<<<< HEAD
                    }
                    else if (!moneyFocus && maxTargets >= maxPossibleTargets && recoveryThreadPadding < 10) {
                        // If we're already targetting every host and we have RAM to spare, increase the recovery padding
=======
                    } else if (!hybridEnabled && !moneyFocus && maxTargets >= maxPossibleTargets && recoveryThreadPadding < 10) {
                        // If we're already targetting every host and we have RAM to spare, increase the recovery padding 
>>>>>>> origin/main
                        // to speed up our recovering from misfires (at the cost of "wasted" ram on every batch)
                        recoveryThreadPadding = Math.min(10, recoveryThreadPadding * 1.5);
                        actionTaken = `Increased recovery thread padding to ${formatNumber(recoveryThreadPadding, 2, 1)}`;
                    }
                    if (actionTaken) {
                        log(ns, `${actionTaken} since utilization (${formatNumber(utilizationPercent * 100, 3)}%) has been quite low for ${lowUtilizationIterations} iterations.`);
                        lowUtilizationIterations = 0; // Reset the counter of low-utilization iterations
                    }
                }
                else if (highUtilizationIterations > 60) { // Decrease max-targets by 1 ram utilization is too high (prevents scheduling efficient cycles)
                    if (maxTargets > 1) {
                        maxTargets -= 1;
                        log(ns, `Decreased max targets to ${maxTargets} since utilization has been > ${formatNumber(maxUtilization * 100, 3)}% for 60 iterations and scheduling failed.`);
                    }
                    highUtilizationIterations = 0; // Reset the counter of high-utilization iterations
                }
                if (targeting.length - 1 > maxTargets) { // Ensure that after a restart, maxTargets start off with no less than 1 fewer max targets
                    maxTargets = targeting.length - 1;
                    log(ns, `Increased max targets to ${maxTargets} since we had previous scripts targetting ${targeting.length} servers at startup.`);
                }
                allTargetsPrepped = prepping.length == 0;
                // If there is still unspent utilization, we can use a chunk of it it to farm XP
                if (xpOnly) { // If all we want to do is gain hack XP
                    let time = await farmHackXp(ns, 1.00, verbose);
                    loopInterval = Math.min(1000, time ? Number(time) : 1000); // Wake up earlier if we're almost done an XP cycle
                    // Take note of any new exp targets for our summary, since these those targets aren't tracked in this main loop
                    for (let server of Object.keys(nextXpCycleEnd).filter(n => (nextXpCycleEnd[n] ?? 0) > start && skipped.some(s => s.name == n)).map(n => getServerByName(n))) {
                        if (!server)
                            continue;
                        targeting.push(server);
                        skipped.splice(skipped.findIndex(s => s.name == server.name), 1);
                    }
                }
                else if (moneyFocus && moneyFocusSpareXpUtilization > 0 && !isWorkCapped() &&
                    targeting.length === maxPossibleTargets && prepping.length === 0 && cantHackButPrepping.length === 0 &&
                    moneyFocusTopUpScheduled === moneyFocusTopUpRequested) {
                    await farmMoneyFocusSpareXp(ns, utilizationPercent);
<<<<<<< HEAD
                }
                else if (!moneyFocus && !isWorkCapped() &&
                    allowSpareXp({ xpOnly, hackOnly, failed: failed.length, idleIterations: lowUtilizationIterations,
                        utilization: utilizationPercent, ceiling: moneyFocusSpareXpEffectiveUtilization })) {
=======
                } else if (hybridEnabled) {
                    if(hybridRolling&&Date.now()-hybridLastTune>=15000){
                        hybridDensity=tuneHybridDensity(hybridDensity,{now:Date.now(),pressure:hybridMoneyUtilization()<.85&&targeting.length>0,late:hybridLate,failures:hybridFailures,regressions:hybridRegressions,loopMs:Date.now()-start,explicitSpacing:hybridExplicitSpacing,explicitCap:hybridExplicitCap});
                        cycleTimingDelay=Math.max(1000,hybridDensity.spacing);maxBatches=hybridDensity.cap;hybridLastTune=Date.now();hybridFailures=0;hybridRegressions=0;
                    }
                    hybridMoneyPhase=false;
                    const moneyDemand=failed.length>0||moneyFocusTopUpRequested>moneyFocusTopUpScheduled||skipped.some(s=>!hybridXpTargets.has(s.name)&&
                        s.canHack()&&s.hasRoot()&&isViableMoneyTarget(s));
                    hybridPriorMoneyDemand=moneyDemand;
                    await farmHybridXp(ns,moneyDemand);
                } else if (!moneyFocus && !isWorkCapped() &&
                    allowSpareXp({xpOnly,hackOnly,failed:failed.length,idleIterations:lowUtilizationIterations,
                    utilization:utilizationPercent,ceiling:moneyFocusSpareXpEffectiveUtilization})) {
>>>>>>> origin/main
                    await farmMoneyFocusSpareXp(ns, utilizationPercent);
                }
                if(moneyFocus&&hybridRolling&&Date.now()-hybridLastTune>=15000){
                    const old=hybridDensity;
                    hybridDensity=tuneHybridDensity(old,{now:Date.now(),pressure:false,late:hybridLate,failures:0,regressions:0,loopMs:Date.now()-start});
                    // Do not ramp toward 100ms in dedicated money mode. Recover slowly to 2s after a quiet period.
                    if(hybridLate===0&&Date.now()-start<=1500&&old.spacing>2000&&Date.now()-old.at>=60000)
                        hybridDensity={...hybridDensity,spacing:Math.max(2000,old.spacing/2),cap:Math.min(80,old.cap*2),at:Date.now()};
                    cycleTimingDelay=Math.max(2000,hybridDensity.spacing);maxBatches=Math.min(80,hybridDensity.cap);
                    hybridLastTune=Date.now();hybridFailures=0;hybridRegressions=0;
                }
                // A ceiling reduced during a conflict must recover even when it is too low to launch another XP cycle.
<<<<<<< HEAD
                if (failed.length > 0 || workCapped)
                    lastSpareCeilingRecovery = Date.now();
                if (!moneyFocus && !xpOnly && !hackOnly && !workCapped && failed.length === 0 && lowUtilizationIterations >= 10) {
                    const now = Date.now();
                    const quietMs = now - Math.max(lastSpareCeilingRecovery, moneyFocusSpareXpResumeAfter);
                    const next = recoverSpareCeiling({ current: moneyFocusSpareXpSafeCeiling, requested: moneyFocusSpareXpUtilization, quietMs });
                    if (next > moneyFocusSpareXpSafeCeiling) {
                        moneyFocusSpareXpSafeCeiling = moneyFocusSpareXpEffectiveUtilization = next;
                        lastSpareCeilingRecovery = now;
=======
                hybridMoneyPhase=false;
                if(failed.length>0 || workCapped)lastSpareCeilingRecovery=Date.now();
                if(!hybridEnabled&&!moneyFocus&&!xpOnly&&!hackOnly&&!workCapped&&failed.length===0&&lowUtilizationIterations>=10){
                    const now=Date.now();
                    const quietMs=now-Math.max(lastSpareCeilingRecovery,moneyFocusSpareXpResumeAfter);
                    const next=recoverSpareCeiling({current:moneyFocusSpareXpSafeCeiling,requested:moneyFocusSpareXpUtilization,quietMs});
                    if(next>moneyFocusSpareXpSafeCeiling){
                        moneyFocusSpareXpSafeCeiling=moneyFocusSpareXpEffectiveUtilization=next;
                        lastSpareCeilingRecovery=now;
>>>>>>> origin/main
                    }
                }
                // Refresh after XP scheduling only when sampling telemetry, not on every loop.
                if (Date.now() - lastEconomyBenchmark >= 60000) {
                    const collectionStart = benchmarkClock();
                    network = getNetworkStats();
                    utilizationPercent = network.totalMaxRam > 0 ? network.totalUsedRam / network.totalMaxRam : 0;
                    lastEconomyBenchmark = Date.now();
                    try {
                        const mode = xpOnly ? "xp" : moneyFocus ? "money" : "normal";
                        // Sample only on the existing minute heartbeat. Ignore helper and XP RAM as investment demand.
                        const hosts = getAllServers().filter(server => server.hasRoot()).map(server => {
                            const used = server.usedRam();
                            return { name: server.name, capacity: server.totalRam(), physical: server.totalRam(true), used,
                                processes: used > 0 ? processList(ns, server.name, false) : [] };
                        });
<<<<<<< HEAD
                        const costs = Object.fromEntries(["weak", "grow", "hack", "manualhack"].map(k => [k + "-target.js", getTool(k).cost]));
                        const usage = measureInfrastructureUsage(hosts, costs);
                        try {
                            const cores = Number(await getNsDataThroughFile(ns, 'ns.getServer("home").cpuCores', '/Temp/hack-home-core-count-v1.txt'));
                            if (Number.isInteger(cores) && cores >= 1)
                                homeCoreCount = cores;
                        }
                        catch { }
                        const pressure = usage.productiveUtilization >= 0.85 &&
                            (failed.length > 0 || preppedButNotTargeting.length > 0 || moneyFocusTopUpRequested > moneyFocusTopUpScheduled);
                        const sample = observeInfrastructure(previousInfrastructureSample, {
                            ts: lastEconomyBenchmark, nodeStart: benchmarkResetInfo?.lastNodeReset ?? null,
                            augStart: benchmarkResetInfo?.lastAugReset ?? null, pid: ns.pid, mode,
                            ...usage, homeCores: homeCoreCount, physicalRam: hosts.filter(h => !/^hacknet-(node|server)-/.test(h.name) ||
                                hosts.some(x => /^hacknet-(node|server)-/.test(x.name) && x.used > 0)).reduce((t, h) => t + h.physical, 0),
                            homeRam: ns.getServerMaxRam("home"), pressure,
                            hackingIncome: ns.getMoneySources()?.sinceInstall?.hacking ?? 0,
                            hackingXp: ns.getPlayer().exp.hacking, xpPressure: usage.networkRam > 0 && usage.xpRam / usage.networkRam >= 0.85
=======
                        const costs=Object.fromEntries(["weak","grow","hack","manualhack"].map(k=>[k+"-target.js",getTool(k).cost]));
                        const usage=measureInfrastructureUsage(hosts,costs);
                        try{
                            const cores=Number(await getNsDataThroughFile(ns,'ns.getServer("home").cpuCores','/Temp/hack-home-core-count-v1.txt'));
                            if(Number.isInteger(cores)&&cores>=1)homeCoreCount=cores;
                        }catch{}
                        const moneyTarget=hybridBudget?.moneyTarget>0?hybridBudget.moneyTarget:usage.networkRam;
                        const moneyLanePressure=moneyTarget>0&&usage.productiveRam>=.8*moneyTarget&&
                            usage.actualUsedRam>=.8*usage.networkRam&&
                            (hybridBudget?.moneyTarget>0||failed.length>0||preppedButNotTargeting.length>0||moneyFocusTopUpRequested>moneyFocusTopUpScheduled);
                        const pressure=usage.productiveUtilization>=0.85&&
                            (failed.length>0||preppedButNotTargeting.length>0||moneyFocusTopUpRequested>moneyFocusTopUpScheduled);
                        const sample=observeInfrastructure(previousInfrastructureSample,{
                            ts:lastEconomyBenchmark,nodeStart:benchmarkResetInfo?.lastNodeReset,
                            augStart:benchmarkResetInfo?.lastAugReset,pid:ns.pid,mode,
                            ...usage,homeCores:homeCoreCount,physicalRam:hosts.filter(h=>!/^hacknet-(node|server)-/.test(h.name)||
                                hosts.some(x=>/^hacknet-(node|server)-/.test(x.name)&&x.used>0)).reduce((t,h)=>t+h.physical,0),
                            availableRam:network.totalFreeRam,homeRam:ns.getServerMaxRam("home"),pressure,moneyTarget,moneyLanePressure,
                            hackingIncome:ns.getMoneySources()?.sinceInstall?.hacking??0,
                            hackingXp:ns.getPlayer().exp.hacking, xpPressure:usage.networkRam>0 && usage.xpRam/usage.networkRam>=0.85
>>>>>>> origin/main
                        });
                        previousInfrastructureSample = sample;
                        await ns.write(infrastructureSnapshotFile, JSON.stringify(sample), "w");
                        if (daemonHost !== "home")
                            await ns.scp(infrastructureSnapshotFile, "home", daemonHost ?? 'home');
                    }
                    catch { }
                    const infrastructureSampleMs = Math.max(0, benchmarkClock() - collectionStart);
                    try {
                        const sampleFields = {
                            // BENCHMARK-V2: identify why spare capacity cannot be scheduled.
                            schema: 1, event: "hack_scheduler", ts: Date.now(),
                            node: bitNodeN, nodeStart: benchmarkResetInfo?.lastNodeReset ?? null,
                            augStart: benchmarkResetInfo?.lastAugReset ?? null, pid: ns.pid, host: daemonHost,
                            mode: xpOnly ? "xp" : moneyFocus ? "money" : "normal",
                            networkRam: network.totalMaxRam, usedIncludingReserve: network.totalUsedRam,
                            targeting: targeting.map(t => t.name), prepping: prepping.length,
                            failed: failed.length, skipped: skipped.length, maxTargets,
                            loopMs: Date.now() - start, maxBatches, cycleTimingDelay,
                            queueDelay, loopInterval, maxStealPercentage, homeReservedRam,
                            availableRam: network.totalFreeRam,
                            infrastructure: previousInfrastructureSample,
                            stockInfluence: { held: stockPositions.map(p => ({ symbol: p.symbol, server: p.server, position: p.position, value: p.value, forecast: p.forecast })),
                                submittedThreads: influenceScheduled, darknet: (() => {
                                    try {
                                        const launch = JSON.parse(ns.read(darknetStockLauncherFile) || "null");
                                        return launch && Date.now() - launch.ts <= 180000 ? freshPromotionStatus(ns.read(darknetStockStatusFile), launch.pid) : null;
                                    }
                                    catch {
                                        return null;
                                    }
                                })() },
                            homeWeakThreadsSaved,
                            maxPossibleTargets, preppedButNotTargeting: preppedButNotTargeting.length,
                            cantHack: cantHack.length, prePrepping: cantHackButPrepping.length,
                            unrooted: notRooted.length, inefficientTargets: inefficientMoneyTargets.length,
                            lowUtilizationIterations, highUtilizationIterations,
                            spareXp: { requested: moneyFocusSpareXpUtilization,
                                ceiling: moneyFocusSpareXpSafeCeiling, effective: moneyFocusSpareXpEffectiveUtilization,
                                resumeAfter: moneyFocusSpareXpResumeAfter, expectedEnd: nextMoneyFocusSpareXpEnd },
                            topUp: { requested: moneyFocusTopUpRequested, scheduled: moneyFocusTopUpScheduled,
                                targets: moneyFocusTopUpTargets },
<<<<<<< HEAD
                            activeXpTargets: Object.keys(nextXpCycleEnd).filter(n => (nextXpCycleEnd[n] ?? 0) > start),
=======
                            activeXpTargets: Object.keys(nextXpCycleEnd).filter(n => nextXpCycleEnd[n] > start),
                             hybrid:hybridEnabled&&hybridBudget?{...hybridAllocation,xpTarget:hybridXpTarget,
                                 moneyRam:previousInfrastructureSample?.productiveRam??hybridBudget.money,
                                  xpRam:previousInfrastructureSample?.xpRam??hybridBudget.xp,moneyTarget:hybridBudget.moneyTarget,
                                 xpTargetRam:hybridBudget.xpTarget,capacity:hybridBudget.capacity}:null,
                            rolling:hybridRolling?{...hybridDensity,spacing:cycleTimingDelay,workerLimit:rollingWorkerLimit,activeWorkers:rollingWorkers,admittedThisPass:rollingAdmitted,rollbacks:rollingRollbacks,lateWorkers:hybridLate,reclaimedXpRam:hybridReclaimed,activeTargets:hybridActive.size,activeBatches:[...hybridActive.values()].reduce((n,v)=>n+v.ids.size,0)}:null,
>>>>>>> origin/main
                            prepRegressions: targeting.reduce((total, t) => total + (t.prepRegressions || 0), 0)
                        };
                        writeBenchmark(ns, { ...sampleFields, infrastructureSampleMs,
                            benchmarkCollectionMs: Math.max(0, benchmarkClock() - collectionStart - infrastructureSampleMs) }, "hack");
                    }
                    catch { }
                }
                // Log some status updates
                let keyUpdates = `Of ${allHostNames.length} total servers:\n > ${noMoney.length} were ignored (owned or no money)`;
                if (notRooted.length > 0 || ownedCracks.length < 5)
                    keyUpdates += `, ${notRooted.length} are not rooted (missing ${crackNames.filter(c => !ownedCracks.includes(c)).join(', ')})`;
                if (inefficientMoneyTargets.length > 0)
                    keyUpdates += `\n > ${inefficientMoneyTargets.length} money targets skipped because one hack thread exceeds the ` +
                        `${formatNumber(maxStealPercentage * 100)}% steal cap`;
                if (cantHack.length > 0)
                    keyUpdates += `\n > ${cantHack.length} cannot be hacked (${cantHackButPrepping.length} prepping, ` +
                        `${cantHackButPrepped.length} prepped, next unlock at Hack ${lowestUnhackable})`;
                if (preppedButNotTargeting.length > 0)
                    keyUpdates += `\n > ${preppedButNotTargeting.length} are prepped but are not a priority target`;
                if (skipped.length > 0)
                    keyUpdates += `\n > ${skipped.length} were skipped for now (time, RAM, or target + prepping cap reached)`;
                if (failed.length > 0)
                    keyUpdates += `\n > ${failed.length} servers failed to be scheduled (insufficient RAM?).`;
                keyUpdates += `\n > Targeting: ${targeting.length} servers, Prepping: ${prepping.length + cantHackButPrepping.length}`;
                if(hybridEnabled&&hybridAllocation)keyUpdates+=
                    `\n > Hybrid money/XP budget: ${Math.round(hybridAllocation.fraction*100)}%/${100-Math.round(hybridAllocation.fraction*100)}%; XP target: ${hybridXpTarget??"waiting"}`;
                if(hybridRolling)keyUpdates+=`\n > Rolling: ${moneyFocusTopUpScheduled}/${moneyFocusTopUpRequested} refills; ${cycleTimingDelay}ms spacing, ${maxBatches} active batch cap; ${hybridLate} late workers.`;
                if (xpOnly)
                    keyUpdates += targeting.length > 0 ? `\n > Grinding XP from ${targeting.map(s => s.name).join(", ")}` :
                        prepping.length > 0 ? `\n > Prepping to grind XP from ${prepping.map(s => s.name).join(", ")}` :
                            '\nERROR: In --xp-mode, but doing nothing!';
                // To reduce log spam, only log if some key status changes, or if it's been a minute
                if (keyUpdates != lastUpdate || (Date.now() - lastUpdateTime) > 60000) {
                    let moneyFocusDiagnostics = '';
                    if (moneyFocus) {
                        const activeBatchWorkers = allHostNames.reduce((total, hostName) => total +
                            processList(ns, hostName).filter(process => String(process.args?.[3] || '').startsWith('Batch')).length, 0);
                        const activeSpareXpThreads = allHostNames.reduce((total, hostName) => total +
                            processList(ns, hostName).filter(process => process.args?.[3] === 'weakenForXp')
                                .reduce((threads, process) => threads + (Number(process.threads) || 0), 0), 0);
                        const scriptIncome = ns.getTotalScriptIncome()[0];
                        const observedAt = Date.now();
                        const hackingIncome = ns.getMoneySources()?.sinceInstall?.hacking ?? 0;
                        const observedHackingRate = lastObservedHackingIncome == null || observedAt <= lastObservedHackingIncomeTime ? null :
                            Math.max(0, hackingIncome - lastObservedHackingIncome) * 1000 / (observedAt - lastObservedHackingIncomeTime);
                        lastObservedHackingIncome = hackingIncome;
                        lastObservedHackingIncomeTime = observedAt;
                        moneyFocusDiagnostics = `\n > Rolling Top-up: ${moneyFocusTopUpScheduled}/${moneyFocusTopUpRequested} batches ` +
                            `across ${moneyFocusTopUpTargets} targets; Active Batch Workers: ${activeBatchWorkers}; ` +
                            `Spare XP: ${formatNumber(activeSpareXpThreads)} threads @ ` +
                            `${formatNumber(moneyFocusSpareXpEffectiveUtilization * 100)}% RAM target; ` +
                            `Script Income: ${formatMoney(scriptIncome, 3, 1)}/sec; ` +
                            `Observed Hacking: ${observedHackingRate == null ? 'measuring...' : `${formatMoney(observedHackingRate, 3, 1)}/sec`}`;
                    }
                    log(ns, (lastUpdate = keyUpdates) + moneyFocusDiagnostics +
                        '\n > RAM Utilization: ' + formatRam(Math.ceil(network.totalUsedRam)) + ' of ' + formatRam(network.totalMaxRam) + ' (' + (utilizationPercent * 100).toFixed(1) + '%) ' +
                        `for ${lowUtilizationIterations || highUtilizationIterations} its, Max Targets: ${maxTargets}, Loop Took: ${Date.now() - start}ms`);
                    lastUpdateTime = Date.now();
                }
                //log(ns, 'Prepping: ' + prepping.map(s => s.name).join(', '))
                //log(ns, 'targeting: ' + targeting.map(s => s.name).join(', '))
            }
            catch (err) {
                // Sometimes a script is shut down by throwing an object containing internal game script info. Detect this and exit silently
                if (isObjectRecord(err) && isObjectRecord(err['env']) && err['env']['stopFlag'])
                    return;
                log(ns, `WARNING: daemon.js Caught an error in the targeting loop: ${getErrorInfo(err)}`, true, 'warning');
                continue;
            }
        } while (!runOnce);
    }
    // How much a weaken thread is expected to reduce security by
    let actualWeakenPotency = () => bitNodeMults.ServerWeakenRate * weakenThreadPotency;
    // Get a dictionary from retrieving the same infromation for every server name
    async function getServersDict(ns, command, serverNames, parseValue) {
        const value = await getNsDataThroughFile(ns, `Object.fromEntries(ns.args.map(server => [server, ns.${command}(server)]))`, `/Temp/${command}-all.txt`, serverNames);
        if (!isObjectRecord(value))
            throw new Error(`The dynamic ${command} server map has an invalid shape.`);
        return Object.fromEntries(Object.entries(value).map(([serverName, entry]) => [serverName, parseValue(entry)]));
    }
    let dictInitialServerInfos = {};
    let dictServerRequiredHackinglevels = {};
    let dictServerNumPortsRequired = {};
    let dictServerMinSecurityLevels = {};
    let dictServerMaxMoney = {};
    let dictServerMaxRam = {};
    let dictServerProfitInfo = null;
    let dictServerGrowths = {};
    /** Gathers up arrays of server data via external request to have the data written to disk.
     * This data should only need to be gathered once per run, as it never changes
     * @param {NS} ns */
    async function getStaticServerData(ns) {
        if (verbose)
            log(ns, `getStaticServerData: ${allHostNames}`);
        const targetServerNames = allHostNames.filter(serverName => !isHacknetHostName(serverName));
        dictServerRequiredHackinglevels = await getServersDict(ns, 'getServerRequiredHackingLevel', targetServerNames, parseFiniteNumber);
        dictServerNumPortsRequired = await getServersDict(ns, 'getServerNumPortsRequired', targetServerNames, parseFiniteNumber);
        dictServerGrowths = await getServersDict(ns, 'getServerGrowth', targetServerNames, parseFiniteNumber);
        // The "GetServer" object result is used with the formulas API (due to type checking that the parameter is a valid "server" instance)
        // TODO: There is now a "ns.formulas.mockServer()" function that we can switch to
        dictInitialServerInfos = await getServersDict(ns, 'getServer', targetServerNames, parseServerSnapshot);
        homeCoreCount = Math.max(1, dictInitialServerInfos['home']?.cpuCores ?? 1);
        // Also immediately retrieve the data which is occasionally updated
        await updateCachedServerData(ns);
        await refreshDynamicServerData(ns);
    }
    /** Refresh information about servers that should be updated once per loop, but doesn't need to be up-to-the-second.
     * @param {NS} ns */
    async function updateCachedServerData(ns) {
        //if (verbose) log(ns, `updateCachedServerData`);
        dictServerMaxRam = await getServersDict(ns, 'getServerMaxRam', allHostNames, parseFiniteNumber);
    }
    /** Refresh data that might change rarely over time, but for which having precice up-to-the-minute information isn't critical.
     * @param {NS} ns */
    async function refreshDynamicServerData(ns) {
        if (verbose)
            log(ns, `refreshDynamicServerData: ${allHostNames}`);
        // Min Security / Max Money can be affected by Hashnet purchases, so we should update this occasionally
        const targetServerNames = allHostNames.filter(serverName => !isHacknetHostName(serverName));
        dictServerMinSecurityLevels = await getServersDict(ns, 'getServerMinSecurityLevel', targetServerNames, parseFiniteNumber);
        dictServerMaxMoney = await getServersDict(ns, 'getServerMaxMoney', targetServerNames, parseFiniteNumber);
        // Get the information about relative profitability. On 8GB fresh starts this can be too large, so fall back.
        if (ns.getServerMaxRam(daemonHost ?? 'home') <= 8) {
            dictServerProfitInfo = null;
            log(ns, "INFO: Skipping analyze-hack.js on 8GB home; using fallback server ordering.");
<<<<<<< HEAD
=======
        } else try {
            const includeHacknetRam = moneyFocus && !preserveHacknetServers;
            const analyzeHackArgs = ['--all', '--silent', '--automated'];
            if (includeHacknetRam)
                analyzeHackArgs.push('--include-hacknet-ram');
            const pid = await exec(ns, getFilePath('analyze-hack.js'), null, null, ...analyzeHackArgs);
            await waitForProcessToComplete_Custom(ns, getHomeProcIsAlive(ns), pid);
            const analyzeHackResult = dictServerProfitInfo = ns.read(automatedProfitReportFile(includeHacknetRam));
            if (!analyzeHackResult)
                log(ns, "WARNING: analyze-hack info unavailable. Will use fallback approach.");
            else
                dictServerProfitInfo = Object.fromEntries(JSON.parse(analyzeHackResult).map(s => [s.hostname, s]));
        } catch (err) {
            dictServerProfitInfo = null;
            log(ns, `WARNING: Could not run analyze-hack.js; using fallback server ordering. ${getErrorInfo(err)}`, false, 'warning');
>>>>>>> origin/main
        }
        else
            try {
                const analyzeHackArgs = ['--all', '--silent'];
                if (moneyFocus && !preserveHacknetServers)
                    analyzeHackArgs.push('--include-hacknet-ram');
                const pid = await exec(ns, getFilePath('analyze-hack.js'), null, null, ...analyzeHackArgs);
                await waitForProcessToComplete_Custom(ns, getHomeProcIsAlive(ns), pid);
                const analyzeHackResult = ns.read('/Temp/analyze-hack.txt');
                if (!analyzeHackResult) {
                    dictServerProfitInfo = null;
                    log(ns, "WARNING: analyze-hack info unavailable. Will use fallback approach.");
                }
                else
                    dictServerProfitInfo = parseServerProfitInfo(JSON.parse(analyzeHackResult));
            }
            catch (err) {
                dictServerProfitInfo = null;
                log(ns, `WARNING: Could not run analyze-hack.js; using fallback server ordering. ${getErrorInfo(err)}`, false, 'warning');
            }
        // Double home reserved ram once we reach the configured threshold
        if (homeServer && homeServer.totalRam(true) >= options['double-reserve-threshold'])
            homeReservedRam = 2 * options['reserved-ram'];
        // If required, determine the current terminal server (used when intelligence farming)
        if (options.i)
            currentTerminalServer = getServerByName(await getNsDataThroughFile(ns, 'ns.singularity.getCurrentServer()', null, null, null, null, null, null, parseString)) ?? null;
        // Check whether we've purchased access to the formulas API ("formulas.exe")
        hasFormulas = Boolean(await doesFileExist(ns, "Formulas.exe"));
        // Update our cache of income / expenses by category
    }
    class Server {
        ns;
        name;
        server;
        requiredHackLevel;
        portsRequired;
        serverGrowth;
        percentageToSteal;
        previouslyPrepped;
        prepRegressions;
        previousCycle;
        _isPrepped;
        _isPrepping;
        _isTargeting;
        _isXpFarming;
        _percentStolenPerHackThread;
        _hasRootCached;
        _files;
        /** @param {NS} ns
         * @param {string} node - a.k.a host / server **/
        constructor(ns, node, verbose = false) {
            this.ns = ns; // TODO: This might get us in trouble
            this.name = node;
            const serverInfo = dictInitialServerInfos[node];
            const requiredHackLevel = dictServerRequiredHackinglevels[node];
            const portsRequired = dictServerNumPortsRequired[node];
            const serverGrowth = dictServerGrowths[node];
            if (!serverInfo || requiredHackLevel === undefined || portsRequired === undefined || serverGrowth === undefined)
                throw new Error(`Static server data is incomplete for ${node}.`);
            this.server = serverInfo;
            this.requiredHackLevel = requiredHackLevel;
            this.portsRequired = portsRequired;
            this.serverGrowth = serverGrowth;
            this.percentageToSteal = 1.0 / 16.0; // This will get tweaked automatically based on RAM available and the relative value of this server
            this.previouslyPrepped = false;
            this.prepRegressions = 0;
            this.previousCycle = null;
            this._isPrepped = null;
            this._isPrepping = null;
            this._isTargeting = null;
            this._isXpFarming = null;
            this._percentStolenPerHackThread = null;
            this._hasRootCached = null; // Once we get root, we never lose it, so we can stop asking
            this._files = null; // Unfortunately, can't cache this forever because a "kill-all-scripts.js" or "cleanup.js" run will wipe them.
        }
        resetCaches() {
            // Reset any caches that can change over time
            this._isPrepped = this._isPrepping = this._isTargeting = this._isXpFarming =
                this._percentStolenPerHackThread = this._files = null;
            // Once true - Does not need to be reset, because once rooted, this fact will never change
            if (this._hasRootCached == false)
                this._hasRootCached = null;
        }
        getMinSecurity() { return dictServerMinSecurityLevels[this.name] ?? 0; } // Servers not in our dictionary were purchased, and so undefined is okay
        getMaxMoney() { return dictServerMaxMoney[this.name] ?? 0; }
        getMoneyPerRamSecond() { return dictServerProfitInfo ? dictServerProfitInfo[this.name]?.gainRate ?? 0 : (dictServerMaxMoney[this.name] ?? 0); }
        getExpPerSecond() {
            if (dictServerProfitInfo)
                return dictServerProfitInfo[this.name]?.expRate ?? 0;
            const minSecurity = dictServerMinSecurityLevels[this.name];
            return minSecurity === undefined ? Number.NaN : 1 / minSecurity;
        }
        getMoney() { return this.ns.getServerMoneyAvailable(this.name); }
        getSecurity() { return this.ns.getServerSecurityLevel(this.name); }
        canCrack() { return this.portsRequired !== undefined && ownedCracks.length >= this.portsRequired; }
        canHack() { return this.requiredHackLevel !== undefined && this.requiredHackLevel <= playerHackSkill(); }
        shouldHack() {
            return this.getMaxMoney() > 0 && this.name !== "home" && !isHacknetHostName(this.name) &&
                !this.name.startsWith(purchasedServersName); // Hack, but beats wasting 1.05 GB on ns.cloud.getServerNames()
        }
        // "Prepped" means current security is at the minimum, and current money is at the maximum
        isPrepped() {
            if (this._isPrepped != null)
                return this._isPrepped;
            let currentSecurity = this.getSecurity();
            let currentMoney = this.getMoney();
            // Logic for whether we consider the server "prepped" (tolerate a 1% discrepancy)
            this._isPrepped = (currentSecurity == 0 || ((this.getMinSecurity() / currentSecurity) >= 0.99)) &&
                (this.getMaxMoney() != 0 && ((currentMoney / this.getMaxMoney()) >= 0.99));
            return this._isPrepped;
        }
        /** Does this server have a copy of this file on it last we checked?
         * @param {string} fileName */
        async hasFile(fileName) {
            this._files ??= new Set(await getNsDataThroughFile(ns, 'ns.ls(ns.args[0])', null, [this.name], null, null, null, null, parseStringArray));
            // The game does not start folder names with a slash, we have to remove this before searching the ls result
            if (fileName.startsWith('/'))
                fileName = fileName.substring(1);
            return this._files.has(fileName);
        }
        async isSubjectOfRunningScript(filter, useCache = true, count = false) {
            let total = 0;
            if(useCache){
                if(targetProcessIndexCache!==psCache){
                    targetProcessIndex=new Map();
                    for(const hostname of allHostNames)
                        for(const p of processList(this.ns,hostname)){
                            if(!p.args?.length)continue;
                            const key=String(p.args[0]),list=targetProcessIndex.get(key)??[];
                            list.push(p);targetProcessIndex.set(key,list);
                        }
                    targetProcessIndexCache=psCache;
                }
                for(const p of targetProcessIndex.get(this.name)??[]){
                    if(p.args[0]!=this.name||filter&&!filter(p))continue;
                    if(!count)return true;
                    total++;
                }
                return count?total:false;
            }
            for (const hostname of allHostNames) // For each server that could be running scripts (TODO: Maintain a smaller list of only servers with more than 1.6GB RAM)
                for (const process of processList(this.ns, hostname, useCache)) // For all scripts on the server
                    // Does the script's arguments suggest it is targetting this server and matches the filter criteria?
                    if (process.args.length > 0 && process.args[0] == this.name && (!filter || filter(process))) {
                        if (count)
                            total++;
                        else
                            return true;
                    }
            return count ? total : false;
        }
        async isPrepping(useCache = true) {
            this._isPrepping ??= await this.isSubjectOfRunningScript(process => process.args.length > 3 && process.args[3] == "prep", useCache);
            return this._isPrepping;
        }
        async isTargeting(useCache = true) {
<<<<<<< HEAD
            this._isTargeting ??= await this.isSubjectOfRunningScript(process => process.args.length > 3 && typeof process.args[3] === 'string' && process.args[3].startsWith('Batch'), useCache);
=======
            this._isTargeting ??= await this.isSubjectOfRunningScript(process => typeof process.args?.[3] === 'string' && process.args[3].startsWith('Batch'), useCache);
>>>>>>> origin/main
            return this._isTargeting;
        }
        async isXpFarming(useCache = true) {
            this._isXpFarming ??= await this.isSubjectOfRunningScript(process => process.args.length > 3 &&
                (typeof process.args[3] === 'string' && ['FarmXP', 'weakenForXp', 'growForXp'].includes(process.args[3])), useCache);
            return this._isXpFarming;
        }
        serverGrowthPercentage() {
            return (this.serverGrowth ?? Number.NaN) * bitNodeMults.ServerGrowthRate * getPlayerHackingGrowMulti() / 100;
        }
        adjustedGrowthRate() {
            return Math.min(maxGrowthRate, 1 + ((unadjustedGrowthRate - 1) / this.getMinSecurity()));
        }
        actualServerGrowthRate() {
            return Math.pow(this.adjustedGrowthRate(), this.serverGrowthPercentage());
        }
        // this is the target growth coefficient *immediately*
        targetGrowthCoefficient() {
            return this.getMaxMoney() / Math.max(this.getMoney(), 1);
        }
        // this is the target growth coefficient per cycle, based on theft
        targetGrowthCoefficientAfterTheft() {
            return 1 / (1 - (this.getHackThreadsNeeded() * this.percentageStolenPerHackThread()));
        }
        cyclesNeededForGrowthCoefficient() {
            return Math.log(this.targetGrowthCoefficient()) / Math.log(this.adjustedGrowthRate());
        }
        cyclesNeededForGrowthCoefficientAfterTheft() {
            return Math.log(this.targetGrowthCoefficientAfterTheft()) / Math.log(this.adjustedGrowthRate());
        }
        percentageStolenPerHackThread() {
            // Value is cached until the next call to resetCaches()
            if (this._percentStolenPerHackThread !== null)
                return this._percentStolenPerHackThread;
            // All calculations assume the server will be weakened to minimum security
            const hackDifficulty = this.getMinSecurity();
            if (hackDifficulty > 100)
                return 0; // Shouldn't happen, but cannot hack servers whose minimum security is over 100
            // Use the formulas API if we have access, to ensure the answer is accurate
            if (hasFormulas) {
                try {
                    // Mock the properties required to determine the hackPercent at minimum security
                    if (!this.server)
                        throw new Error('The server snapshot is unavailable for hacking formulas.');
                    this.server.hackDifficulty = hackDifficulty;
                    if (this.requiredHackLevel !== undefined)
                        this.server.requiredHackingSkill = this.requiredHackLevel;
                    if (!_cachedPlayerInfo)
                        throw new Error('Player data is unavailable for hacking formulas.');
                    return this._percentStolenPerHackThread =
                        this.ns.formulas.hacking.hackPercent(this.server, _cachedPlayerInfo);
                }
                catch {
                    hasFormulas = false;
                }
            }
            // Taken from https://github.com/bitburner-official/bitburner-src/blob/dev/src/Hacking.ts#L43 (calculatePercentMoneyHacked)
            const hackLevel = playerHackSkill();
            const difficultyMult = (100 - hackDifficulty) / 100;
            const skillMult = (hackLevel - (this.requiredHackLevel - 1)) / hackLevel;
            const playerInfo = _cachedPlayerInfo;
            if (!playerInfo)
                throw new Error('Player data is unavailable for hack percentage calculation.');
            const percentMoneyHacked = (difficultyMult * skillMult * playerInfo.mults.hacking_money * bitNodeMults.ScriptHackMoney) / 240;
            return this._percentStolenPerHackThread = Math.min(1, Math.max(0, percentMoneyHacked));
        }
        actualPercentageToSteal() {
            return this.getHackThreadsNeeded() * this.percentageStolenPerHackThread();
        }
        getHackThreadsNeeded() {
            // Force rounding of low-precision digits before taking the floor, to avoid double imprecision throwing us way off.
            return getHackThreadsNeeded(this.percentageToSteal, this.percentageStolenPerHackThread());
        }
        getGrowThreadsNeeded() {
            // TODO: Not true! Worst case is 1$ per thread and *then* it multiplies. We can return a much lower number here.
            return Math.max(0, Math.ceil(Math.min(this.getMaxMoney(), Number((this.cyclesNeededForGrowthCoefficient() / this.serverGrowthPercentage()).toPrecision(14)))));
        }
        getWeakenThreadsNeeded() {
            return Math.max(0, Math.ceil(Number(((this.getSecurity() - this.getMinSecurity()) / actualWeakenPotency()).toPrecision(14))));
        }
        getGrowThreadsNeededAfterTheft() {
            // Note: If recovery thread padding > 1.0, require a minimum of 2 recovery threads, no matter how scaled stats are
            return getGrowThreadsNeededAfterTheft(this.getMaxMoney(), this.cyclesNeededForGrowthCoefficientAfterTheft(), this.serverGrowthPercentage(), recoveryThreadPadding);
        }
        getWeakenThreadsNeededAfterTheft() {
            // Note: If recovery thread padding > 1.0, require a minimum of 2 recovery threads, no matter how scaled stats are
            return getWeakenThreadsNeededAfterTheft(this.getHackThreadsNeeded(), hackThreadHardening, actualWeakenPotency(), recoveryThreadPadding);
        }
        getWeakenThreadsNeededAfterGrowth() {
            // Note: If recovery thread padding > 1.0, require a minimum of 2 recovery threads, no matter how scaled stats are
            return getWeakenThreadsNeededAfterGrowth(this.getGrowThreadsNeededAfterTheft(), growthThreadHardening, actualWeakenPotency(), recoveryThreadPadding);
        }
        hasRoot() { return this._hasRootCached ??= this.ns.hasRootAccess(this.name); }
        isHost() { return this.name == daemonHost; }
        totalRam(ignoreReservedRam = false) {
            let maxRam = dictServerMaxRam[this.name]; // Use a cached max ram amount to save time.
            if (maxRam == null)
                throw new Error(`Dictionary of servers' max ram was missing information for ${this.name}`);
            // Complete HACK: but for most planning purposes, we want to pretend home has less ram to leave room for temp scripts to run
            if (!ignoreReservedRam && (this.name == "home" ||
<<<<<<< HEAD
                (this.name == backupServerName && (dictServerMaxRam["home"] ?? 0) <= 16))) // Double-hack: When home RAM sucks (start of BN 1.1) reserve a server for helpers.
                maxRam = Math.max(0, maxRam - homeReservedRam);
=======
                (this.name == backupServerName && dictServerMaxRam["home"] <= 16))) // Double-hack: When home RAM sucks (start of BN 1.1) reserve a server for helpers.
                maxRam = Math.max(0, maxRam - homeReservedRam - (this.name==="home"?homeSharePendingRam:0));
>>>>>>> origin/main
            return maxRam;
        }
        usedRam() { return this.ns.getServerUsedRam(this.name); }
        ramAvailable(ignoreReservedRam = false) {
            const free=this.totalRam(ignoreReservedRam)-this.usedRam();
            return hybridMoneyPhase&&!ignoreReservedRam&&hybridBudget?
                Math.min(free,hybridBudget.allowances.get(this.name)||0):free;
        }
        growDelay() { return this.timeToWeaken() - this.timeToGrow() + cycleTimingDelay; }
        hackDelay() { return this.timeToWeaken() - this.timeToHack(); }
        timeToWeaken() { return this.ns.getWeakenTime(this.name); }
        timeToGrow() { return this.ns.getGrowTime(this.name); }
        timeToHack() { return this.ns.getHackTime(this.name); }
    }
    // Helpers to get slices of info / cumulative stats across all rooted servers
    function getNetworkStats() {
        const rootedServers = getAllServers().filter(server => server.hasRoot());
        const listOfServersFreeRam = rootedServers.map(s => s.ramAvailable()).filter(ram => ram > 1.6); // Servers that can't run a script don't count
        const totalMaxRam = rootedServers.map(s => s.totalRam()).reduce((a, b) => a + b, 0);
        const totalFreeRam = hybridMoneyPhase ?
            rootedServers.reduce((sum,s)=>sum+Math.max(0,s.totalRam()-s.usedRam()),0) :
            Math.max(0, listOfServersFreeRam.reduce((a, b) => a + b, 0)); // Hack, free ram can be negative due to "pretending" reserved home ram doesn't exist. Clip to 0
        return {
            listOfServersFreeRam: listOfServersFreeRam,
            totalMaxRam: totalMaxRam,
            totalFreeRam: totalFreeRam,
            totalUsedRam: totalMaxRam - totalFreeRam,
            // The money we could make if we took 100% from every currently hackable server, to help us guage how relatively profitable each server is
            //totalMaxMoney: rootedServers.filter(s => s.canHack() && s.shouldHack()).map(s => s.getMaxMoney()).reduce((a, b) => a + b, 0)
        };
    }
    // Simpler function to get current total percentage of ram used across the network
    function getTotalNetworkUtilization() {
        const utilizationStats = getNetworkStats();
        return utilizationStats.totalUsedRam / utilizationStats.totalMaxRam;
    }
    /** return a "performance snapshot" (Ram required for the cycle) to compare against optimal, or another snapshot
     * TODO: Better gauge of performance might be money stolen per (RAM * time) cost
     * @param {} currentTarget
     * @param {{ listOfServersFreeRam: number[]; totalMaxRam: number; totalFreeRam: number; totalUsedRam: number; }} networkStats */
    function getPerformanceSnapshot(currentTarget, networkStats) {
<<<<<<< HEAD
        return getHackPerformanceSnapshot({
            weakenThreadsAfterTheft: currentTarget.getWeakenThreadsNeededAfterTheft(),
            weakenThreadsAfterGrowth: currentTarget.getWeakenThreadsNeededAfterGrowth(),
            growThreadsAfterTheft: currentTarget.getGrowThreadsNeededAfterTheft(),
            hackThreads: currentTarget.getHackThreadsNeeded(),
            weakenRamCost: getTool("weak").cost,
            growRamCost: getTool("grow").cost,
            hackRamCost: getTool("hack").cost,
            listOfServersFreeRam: networkStats.listOfServersFreeRam,
            hackOnly,
            maxBatches,
            percentageToSteal: () => currentTarget.actualPercentageToSteal(),
            timeToWeaken: currentTarget.timeToWeaken(),
            cycleTimingDelay,
            moneyFocus,
            moneyFocusMinBatches,
            moneyFocusCycleWindowMultiplier,
        });
    }
=======
        // The total RAM cost of running one weaken/hack/grow cycle to steal `currentTarget.percentageToSteal` of `currentTarget.money`
        const weaken1Cost = currentTarget.getWeakenThreadsNeededAfterTheft() * getTool("weak").cost;
        const weaken2Cost = currentTarget.getWeakenThreadsNeededAfterGrowth() * getTool("weak").cost;
        const growCost = currentTarget.getGrowThreadsNeededAfterTheft() * getTool("grow").cost;
        const hackCost = currentTarget.getHackThreadsNeeded() * getTool("hack").cost;
        if(hybridRolling){
            const optimalPacedCycles=Math.min(80,getOptimalPacedCycles(currentTarget));
            const fit=fitHybridBatches({freeRam:networkStats.listOfServersFreeRam,
                jobs:[{ram:hackCost,split:false},{ram:growCost,split:false},{ram:weaken1Cost,split:true},{ram:weaken2Cost,split:true}],
                weakCost:getTool("weak").cost,limit:Math.min(80,Math.max(12,optimalPacedCycles+1))});
            return {percentageToSteal:currentTarget.actualPercentageToSteal(),canBeScheduled:fit>0,optimalPacedCycles,maxCompleteCycles:fit};
        }
        // Simulate how many times we could schedule this batch given current server ram availability
        // (and hope that whatever executes the tasks in this batch is clever enough to slot them in as such (TODO: simulate using our actual executor logic?)
        const jobs = (hackOnly ? [hackCost] : [weaken1Cost, weaken2Cost, growCost, hackCost]).sort((a, b) => b - a); // Sort jobs largest to smallest
        const simulatedRemainingRam = networkStats.listOfServersFreeRam.slice()
            // Scheduler would sort servers by largest to smallest before slotting jobs
            // Technically, we should re-sort after each simulated job, but for performance (and because this is an estimate), don't bother.
            .sort((a, b) => b - a);
        let maxScheduled = -1;
        let canScheduleAnother = true;
        while (canScheduleAnother && maxScheduled++ <= maxBatches) {
            for (const job of jobs) {
                // Find a free slot for this job, starting with largest servers as the scheduler tends to do
                const freeSlot = simulatedRemainingRam/*.sort((a, b) => b - a)*/.findIndex(ram => ram >= job);
                if (freeSlot === -1)
                    canScheduleAnother = false;
                else
                    simulatedRemainingRam[freeSlot] -= job;
            }
        }
        return {
            percentageToSteal: currentTarget.actualPercentageToSteal(),
            canBeScheduled: maxScheduled > 0,
            // Given our timing delay, **approximately** how many cycles can we initiate before the first batch's first task fires?
            // TODO: Do a better job of calculating this *outside* of the performance snapshot, and only calculate it once.
            optimalPacedCycles: getOptimalPacedCycles(currentTarget),
            // Given RAM availability, how many cycles could we schedule across all hosts?
            maxCompleteCycles: Math.max(maxScheduled - 1, 1) // Fudge factor. The executor isn't perfect
        };
    }

    function getOptimalPacedCycles(currentTarget) {
        const conservativePacedCycles = Math.max(1, Math.floor(((currentTarget.timeToWeaken()) / cycleTimingDelay).toPrecision(14)) - 1);
        const moneyFocusPacedCycles = Math.max(moneyFocusMinBatches, Math.ceil(conservativePacedCycles * moneyFocusCycleWindowMultiplier));
        return Math.min(maxBatches, hybridRolling ? conservativePacedCycles : moneyFocus ? moneyFocusPacedCycles : conservativePacedCycles);
    }

>>>>>>> origin/main
    // Produce a summary string containing information about a hack batch for a given target configuration
    let getTargetSummary = (currentTarget) => `(H:${currentTarget.getHackThreadsNeeded()} W:${currentTarget.getWeakenThreadsNeededAfterTheft()} ` +
        `G:${currentTarget.getGrowThreadsNeededAfterTheft()} W²:${currentTarget.getWeakenThreadsNeededAfterGrowth()}) ` +
        `to steal ${formatNumber(currentTarget.actualPercentageToSteal() * 100)}% ` +
        `(${formatMoney(currentTarget.actualPercentageToSteal() * currentTarget.getMaxMoney(), 3, 1)}) ` +
        `ETA: ${formatDuration(currentTarget.timeToWeaken())} at Hack ${playerHackSkill()} (${currentTarget.name})`;
    // Adjusts the "percentage to steal" for a target based on its respective cost and the current network RAM available
    function optimizePerformanceMetrics(ns, currentTarget) {
        const maxAdjustments = hybridRolling?64:1000;
        const start = Date.now();
        const networkStats = getNetworkStats();
        const percentPerHackThread = currentTarget.percentageStolenPerHackThread();
        if (percentPerHackThread <= 0) {
            currentTarget.percentageToSteal = 0;
            return getPerformanceSnapshot(currentTarget, networkStats);
        }
        const oldHackThreads = currentTarget.getHackThreadsNeeded();
        const oldActualPercentageToSteal = currentTarget.percentageToSteal = currentTarget.actualPercentageToSteal();
        if (percentPerHackThread >= 1) {
            currentTarget.percentageToSteal = percentPerHackThread;
            currentTarget.percentageToSteal = 1;
            return getPerformanceSnapshot(currentTarget, networkStats);
        }
        let lastAdjustmentSign = 1;
        let attempts = 0;
        let increment = Math.ceil(Number((0.01 / percentPerHackThread).toPrecision(14))); // Initialize the adjustment increment to be the number of hack threads to steal roughly 1%
        let newHackThreads = oldHackThreads;
        let performanceSnapshot = null;
        currentTarget.percentageToSteal = Math.max(currentTarget.percentageToSteal, percentPerHackThread); // If the initial % to steal is below the minimum, raise it
        if (hackOnly)
            newHackThreads = Math.max(1, currentTarget.getHackThreadsNeeded());
        // Make adjustments to the number of hack threads until we zero in on the best amount
        while (++attempts < maxAdjustments) {
            performanceSnapshot = getPerformanceSnapshot(currentTarget, networkStats);
            const adjustment = analyzeSnapshot(ns, performanceSnapshot, currentTarget, networkStats, increment);
            if (runOnce && verbose)
                log(ns, `Adjustment ${attempts} (increment ${increment}): ${adjustment} to ${newHackThreads} hack threads ` +
                    `(from ${formatNumber(currentTarget.actualPercentageToSteal() * 100)}% or ${currentTarget.getHackThreadsNeeded()} hack threads)`);
            if (adjustment === 0.00 && increment == 1)
                break; // We've zeroed in on the exact number of hack threads we want
            if (adjustment === 0.00 || Math.sign(adjustment) != lastAdjustmentSign) { // Each time we change the direction of adjustments, slow the adjustment rate
                increment = Math.max(1, Math.floor(Number((increment / 2.0).toPrecision(14))));
                lastAdjustmentSign = adjustment === 0.00 ? lastAdjustmentSign : Math.sign(adjustment);
            }
            newHackThreads = Math.max(newHackThreads + adjustment, hackOnly ? 1 : 0); // Adjust the percentage to steal with pefect precision by actually adjusting the number of hack threads
            currentTarget.percentageToSteal = Math.max(0, newHackThreads * percentPerHackThread);
        }
        if (attempts >= maxAdjustments || verbose && currentTarget.actualPercentageToSteal() != oldActualPercentageToSteal) {
            log(ns, `Tuned % to steal from ${formatNumber(oldActualPercentageToSteal * 100)}% (${oldHackThreads} threads) to ` +
                `${formatNumber(currentTarget.actualPercentageToSteal() * 100)}% (${currentTarget.getHackThreadsNeeded()} threads) ` +
                `(${currentTarget.name}) Iterations: ${attempts} Took: ${Date.now() - start} ms`);
        }
        if (verbose && currentTarget.actualPercentageToSteal() == 0) {
            currentTarget.percentageToSteal = percentPerHackThread;
            log(ns, `Insufficient RAM for min cycle: ${getTargetSummary(currentTarget)}`);
            currentTarget.percentageToSteal = 0.0;
        }
        if (currentTarget.percentageToSteal != 0 && (currentTarget.actualPercentageToSteal() == 0 ||
            Math.abs(currentTarget.actualPercentageToSteal() - currentTarget.percentageToSteal) / currentTarget.percentageToSteal > 0.5))
            log(ns, `WARNING: Big difference between %ToSteal (${formatNumber(currentTarget.percentageToSteal * 100)}%) ` +
                `and actual%ToSteal (${formatNumber(currentTarget.actualPercentageToSteal() * 100)}%) after ${attempts} attempts. ` +
                `Min is: ${formatNumber(currentTarget.percentageStolenPerHackThread() * 100)}%`, false, 'warning');
<<<<<<< HEAD
        if (performanceSnapshot === null)
            throw new Error('Performance tuning finished without a snapshot.');
=======
        if(hybridRolling){
            if(currentTarget.getHackThreadsNeeded()<=0&&percentPerHackThread<=maxStealPercentage){
                currentTarget.percentageToSteal=percentPerHackThread;
            }
            return getPerformanceSnapshot(currentTarget,networkStats);
        }
>>>>>>> origin/main
        return performanceSnapshot;
    }
    // Suggests an adjustment to the percentage to steal based on how much ram would be consumed if attempting the current percentage.
    function analyzeSnapshot(ns, snapshot, currentTarget, networkStats, incrementalHackThreads) {
        const lastP2steal = currentTarget.percentageToSteal;
        const percentPerHackThread = currentTarget.percentageStolenPerHackThread();
        if (verbose && runOnce)
            log(ns, `canBeScheduled: ${snapshot.canBeScheduled},  maxCompleteCycles: ${snapshot.maxCompleteCycles}, optimalPacedCycles: ${snapshot.optimalPacedCycles}`);
        return getHackThreadAdjustment({
            snapshot,
            lastPercentageToSteal: lastP2steal,
            percentPerHackThread: percentPerHackThread,
            maxStealPercentage,
            incrementalHackThreads,
            currentHackThreads: () => currentTarget.getHackThreadsNeeded(),
            snapshotWithAdditionalHackThreads: hackThreadsToAdd => {
                currentTarget.percentageToSteal = (currentTarget.getHackThreadsNeeded() + hackThreadsToAdd) * percentPerHackThread;
                const comparisonSnapshot = getPerformanceSnapshot(currentTarget, networkStats);
                currentTarget.percentageToSteal = lastP2steal;
                return comparisonSnapshot;
            },
        });
    }
    /** @param {NS} ns **/
    async function performScheduling(ns, currentTarget, snapshot, requestedCycles = null, firstBatchStart = null) {
        const start = Date.now();
        const scheduledTasks = [];
        if (!snapshot)
            return;
        let maxCycles = requestedCycles == null ? Math.min(snapshot.optimalPacedCycles, snapshot.maxCompleteCycles) :
            Math.min(requestedCycles, snapshot.maxCompleteCycles);
        if (moneyFocus && requestedCycles == null)
            maxCycles = Math.min(maxCycles, moneyFocusInitialBatches);
        if (maxCycles === 0) {
            log(ns, `WARNING: Attempt to schedule ${getTargetSummary(currentTarget)} returned 0 max cycles? ${JSON.stringify(snapshot)}`, false, 'warning');
            return false;
        }
        if (currentTarget.getHackThreadsNeeded() === 0) {
            log(ns, `WARNING: Attempted to schedule empty cycle ${maxCycles} x ${getTargetSummary(currentTarget)}? ${JSON.stringify(snapshot)}`, false, 'warning');
            return false;
        }
        let firstEnding = null, lastStart = null, lastBatch = new Date(0), cyclesScheduled = 0;
        while (cyclesScheduled < maxCycles) {
            const newBatchStart = new Date((cyclesScheduled === 0) ? (firstBatchStart ?? Date.now() + queueDelay) : lastBatch.getTime() + cycleTimingDelay);
            lastBatch = new Date(newBatchStart.getTime());
            const batchTiming = getScheduleTiming(newBatchStart, currentTarget);
            if (verbose && runOnce)
                logSchedule(ns, batchTiming, currentTarget); // Special log for troubleshooting batches
            const newBatch = getScheduleObject(ns, batchTiming, currentTarget, scheduledTasks.length);
            if (firstEnding === null) { // Can't start anything after this first hack completes (until back at min security), or we risk throwing off timing
                firstEnding = new Date(newBatch.hackEnd.valueOf());
            }
            if (lastStart === null || lastStart < (newBatch.firstFire ?? newBatch.batchStart)) {
                lastStart = new Date(newBatch.lastFire.valueOf());
            }
            if (!moneyFocus && cyclesScheduled > 0 && lastStart >= firstEnding) {
                if (verbose)
                    log(ns, `Had to stop scheduling at ${cyclesScheduled} of ${maxCycles} desired cycles (lastStart: ${lastStart} >= firstEnding: ${firstEnding}) ${JSON.stringify(snapshot)}`);
                break;
            }
            scheduledTasks.push(newBatch);
            cyclesScheduled++;
        }
        for (const schedObj of scheduledTasks) {
            for (const schedItem of schedObj.scheduleItems) {
                const discriminationArg = `Batch ${schedObj.batchNumber}-${schedItem.description}`;
                // Args spec: [0: Target, 1: DesiredStartTime, 2: ExpectedEndTime, 3: Duration, 4: LegacyManipulationSlot, 5: DisableWarnings]
                const args = [currentTarget.name, schedItem.start.getTime(), schedItem.end.getTime() - schedItem.start.getTime(), discriminationArg];
                args.push(...getFlagsArgs(schedItem.toolShortName, currentTarget.name));
                if (options.i && currentTerminalServer?.name == currentTarget.name && schedItem.toolShortName == "hack")
                    schedItem.toolShortName = "manualhack";
                const result = await arbitraryExecution(ns, getTool(schedItem.toolShortName), schedItem.threadsNeeded, args, null, moneyFocus);
                if (result == false) { // If execution fails, we have probably run out of ram.
                    log(ns, `WARNING: Scheduling failed for ${getTargetSummary(currentTarget)} ${discriminationArg} of ${cyclesScheduled} Took: ${Date.now() - start}ms`, false, 'warning');
                    currentTarget.previousCycle = `INCOMPLETE. Tried: ${cyclesScheduled} x ${getTargetSummary(currentTarget)}`;
                    return false;
                }
            }
        }
        if (verbose)
            log(ns, `Scheduled ${cyclesScheduled} x ${getTargetSummary(currentTarget)} Took: ${Date.now() - start}ms`);
        if (moneyFocus && cyclesScheduled > 0)
            nextMoneyFocusBatchStart[currentTarget.name] = lastBatch.getTime() + cycleTimingDelay;
        currentTarget.previousCycle = `${cyclesScheduled} x ${getTargetSummary(currentTarget)}`;
        return true;
    }
<<<<<<< HEAD
=======

    // Admit small, bounded complete batches only when security is at its minimum.
    // Old/foreign pipelines drain rather than trying to infer their timing.
    function observeRollingWorker(p,now){
        const tag=String(p.args?.[3]??"");
        if(!tag.startsWith("Batch "))return;
        rollingWorkers++;
        const match=tag.match(/^Batch hybrid-(\d+)-(\d+)-/);
        if(!match)return;
        const name=p.args[0],active=hybridActive.get(name)??{ids:new Set(),lastEnd:0};
        active.ids.add(match[1]+":"+match[2]);
        const end=Number(p.args[1])+Number(p.args[2]);
        if(Number.isFinite(end)){
            active.lastEnd=Math.max(active.lastEnd,end);
            if(now>end+Math.max(100,cycleTimingDelay/2)){hybridLate++;active.late=true;}
        }
        hybridActive.set(name,active);
    }
    function scanRollingWorkers(ns){
        hybridActive=new Map();hybridLate=0;
        const now=Date.now();
        for(const host of getAllServers().filter(h=>h.hasRoot()))
            for(const p of processList(ns,host.name))
                if(classifyInfrastructureWorker(p)==="money")observeRollingWorker(p,now);
    }
    async function scheduleHybridPipeline(ns,target,active,snapshot=null){
        const now=Date.now(),running=hybridActive.get(target.name),prior=hybridPipelines.get(target.name);
        if(active&&(!prior||!running||prior.blocked))return {requested:0,scheduled:0};
        if(rollingWorkers>=rollingWorkerLimit-3||rollingAdmitted>=rollingPassLimit||Date.now()>=hybridLoopDeadline)
            return {requested:0,scheduled:0};
        // If the target has fallen behind, let the existing batch workers drain
        // before preparing it again. Do not compound timing failures.
        if(active&&(running.late||running.lastEnd<now-Math.max(500,cycleTimingDelay)))return {requested:0,scheduled:0};
        if(!active)hybridPipelines.delete(target.name);
        // On active pipelines avoid admitting work during a transient HWGW security spike.
        if(active&&target.getSecurity()>target.getMinSecurity()+.00001)return {requested:0,scheduled:0};
        if(target.getMoney()<target.getMaxMoney()*.99||target.getHackThreadsNeeded()<=0)return {requested:0,scheduled:0};
        if(hybridBudget&&hybridMoneyAfter()>=hybridBudget.moneyTarget)return {requested:0,scheduled:0};
        const duration=target.timeToWeaken(),spacing=cycleTimingDelay;
        const plan=rollingBatchPlan({now,queueDelay,duration,spacing,cap:maxBatches,
            active:active?running.ids.size:0,lastEnd:active?Math.max(prior.lastEnd,running.lastEnd):0,
            lastSpacing:prior?.spacing??spacing,maxPerPass:Math.min(rollingPassLimit-rollingAdmitted,Math.floor((rollingWorkerLimit-rollingWorkers)/4))});
        if(!plan.count)return {requested:0,scheduled:0};
        snapshot??=getPerformanceSnapshot(target,getNetworkStats());
        if(!snapshot.canBeScheduled)return {requested:plan.count,scheduled:0};
        const count=Math.min(plan.count,snapshot.maxCompleteCycles);
        let completed=0,lastEnd=active?prior.lastEnd:0;
        for(let i=0;i<count;i++){
            const start=plan.start+i*spacing;
            if(Date.now()>=hybridLoopDeadline||rollingAdmitted>=rollingPassLimit||rollingWorkers>=rollingWorkerLimit-3)break;
            if(Date.now()>start-100){hybridFailures++;break;}
            const timing=getScheduleTiming(new Date(start),target,start+duration);
            const batch=getScheduleObject(ns,timing,target,++hybridSeq);
            let ok=true;hybridLaunchPids=[];
            try{
                try{for(const job of batch.scheduleItems){
                    const args=[target.name,job.start.getTime(),job.end-job.start,
                        "Batch hybrid-"+ns.pid+"-"+batch.batchNumber+"-"+job.description,
                        ...getFlagsArgs(job.toolShortName,target.name,false,true)];
                    if(Date.now()>Math.min(start,job.start.getTime())-50||!await arbitraryExecution(ns,getTool(job.toolShortName),job.threadsNeeded,args)){
                        ok=false;break;
                    }
                }}catch(e){ok=false;ns.print('Rolling admission failed: '+String(e));}
                if(!ok){
                    hybridFailures++;hybridLoopDeadline=0;
                    // Direct PID rollback works even when home has no free RAM
                    // for a separate kill-helper script.
                    let killed=0;
                    for(const pid of hybridLaunchPids)if(ns.kill(pid))killed++;
                    rollingWorkers=Math.max(0,rollingWorkers-killed);
                    rollingRollbacks++;
                    if(Date.now()-rollingLastWarning>=60000){
                        rollingLastWarning=Date.now();
                        ns.print("Rolling batch admission failed on "+target.name+"; rolled back "+killed+"/"+hybridLaunchPids.length+" workers. Total rollbacks: "+rollingRollbacks);
                    }
                    psCache={};
                    hybridPipelines.set(target.name,{lastEnd,spacing,blocked:true});
                    break;
                }
            }finally{hybridLaunchPids=null;}
            completed++;rollingAdmitted++;lastEnd=batch.batchFinish.getTime();
            hybridPipelines.set(target.name,{lastEnd,spacing,blocked:false});
        }
        if(completed){target.previousCycle=completed+" rolling batches";target.previouslyPrepped=true;}
        return {requested:plan.count,scheduled:completed};
    }

>>>>>>> origin/main
    /** Keep a money-focus target's completion cadence continuous without waiting for its final worker to exit.
     * @param {NS} ns
     * @param {Server} currentTarget */
    async function topUpMoneyFocusPipeline(ns, currentTarget) {
        const nextBatchStart = nextMoneyFocusBatchStart[currentTarget.name];
        if (nextBatchStart == null)
            return { requested: 0, scheduled: 0 };
        const desiredQueueEnd = Date.now() + queueDelay + moneyFocusMinBatches * cycleTimingDelay;
        const batchesNeeded = Math.min(maxBatches, Math.max(0, Math.ceil((desiredQueueEnd - nextBatchStart) / cycleTimingDelay)));
        if (batchesNeeded === 0)
            return { requested: 0, scheduled: 0 };
        if (currentTarget.getHackThreadsNeeded() <= 0) {
            await stopMoneyFocusSpareXp(ns, `${currentTarget.name} was reduced to an empty money batch`);
            const percentPerHackThread = currentTarget.percentageStolenPerHackThread();
            if (percentPerHackThread > 0) {
                currentTarget.percentageToSteal = percentPerHackThread >= 1 ? 1 : Math.min(maxStealPercentage, percentPerHackThread);
                optimizePerformanceMetrics(ns, currentTarget);
            }
        }
        let snapshot = getPerformanceSnapshot(currentTarget, getNetworkStats());
        const desiredThisPass = Math.min(batchesNeeded, moneyFocusMaxTopUpBatchesPerTarget);
        if ((!snapshot.canBeScheduled || snapshot.maxCompleteCycles < desiredThisPass) &&
            await stopMoneyFocusSpareXp(ns, `${currentTarget.name} needs money-pipeline top-up RAM`))
            snapshot = getPerformanceSnapshot(currentTarget, getNetworkStats());
        if (!snapshot.canBeScheduled || snapshot.maxCompleteCycles <= 0)
            return { requested: batchesNeeded, scheduled: 0 };
        const batchesToSchedule = Math.min(desiredThisPass, snapshot.maxCompleteCycles);
        const succeeded = await performScheduling(ns, currentTarget, snapshot, batchesToSchedule, Math.max(nextBatchStart, Date.now() + queueDelay));
        return { requested: batchesNeeded, scheduled: succeeded === true ? batchesToSchedule : 0 };
    }
    /** Produces a special log for troubleshooting cycle schedules */
    let logSchedule = (ns, schedule, currentTarget) => {
        log(ns, `Current Time: ${formatDateTime(new Date())} Established a schedule for ${getTargetSummary(currentTarget)} from requested startTime ${formatDateTime(schedule.batchStart)}:` +
            `\n  Hack - End: ${formatDateTime(schedule.hackEnd)}  Start: ${formatDateTime(schedule.hackStart)}  Time: ${formatDuration(currentTarget.timeToHack())}` +
            `\n  Weak1- End: ${formatDateTime(schedule.firstWeakenEnd)}  Start: ${formatDateTime(schedule.firstWeakenStart)}  Time: ${formatDuration(currentTarget.timeToWeaken())}` +
            `\n  Grow - End: ${formatDateTime(schedule.growEnd)}  Start: ${formatDateTime(schedule.growStart)}  Time: ${formatDuration(currentTarget.timeToGrow())}` +
            `\n  Weak2- End: ${formatDateTime(schedule.secondWeakenEnd)}  Start: ${formatDateTime(schedule.secondWeakenStart)}  Time: ${formatDuration(currentTarget.timeToWeaken())}`);
    };
    /** Produce additional args based on the hack tool name and command line flags set */
    function getFlagsArgs(toolName, target, allowLooping = true, overrideSilentMisfires = undefined, influence = true) {
        const args = [];
        const silentMisfires = options['silent-misfires'] ||
            // Must disable misfire alerts in BNs where hack income is disabled because the money gained will always return 0
            (toolName == "hack" && (bitNodeMults.ScriptHackMoneyGain * bitNodeMults.ScriptHackMoney == 0));
        if (["hack", "grow"].includes(toolName))
            args.push(influence && !xpOnly && !loopingMode && stockDirections.get(target)?.[toolName] ? 1 : 0);
        args.push(overrideSilentMisfires === undefined ? (silentMisfires ? 1 : 0) : (overrideSilentMisfires ? 1 : 0)); // Optional arg to disable toast warnings about e.g. a failed hack or early grow/weaken
        args.push(allowLooping && loopingMode ? 1 : 0); // Argument to indicate whether the cycle should loop perpetually
        return args;
    }
    // returns an object that contains all 4 timed events start and end times as dates
<<<<<<< HEAD
    function getScheduleTiming(fromDate, currentTarget) {
        return buildHackBatchTiming(fromDate, {
            hackTime: currentTarget.timeToHack(),
            weakenTime: currentTarget.timeToWeaken(),
            growTime: currentTarget.timeToGrow(),
        }, cycleTimingDelay, hackOnly);
=======
    function getScheduleTiming(fromDate, currentTarget, absoluteHackEnd=null) {
        const delayInterval = cycleTimingDelay / 4; // spacing interval used to pace our script resolution
        const hackTime = currentTarget.timeToHack(); // first to fire
        const weakenTime = currentTarget.timeToWeaken(); // second to fire
        const growTime = currentTarget.timeToGrow(); // third to fire
        const slowestTool = Math.max(hackTime, weakenTime, growTime);
        // Determine the times we want tasks to complete at, working backwards, and plan the execution start time accordingly
        const t4_secondWeakenResolvesAt = new Date((absoluteHackEnd??fromDate.getTime()+slowestTool) + delayInterval * 3); // step 4 - weaken after grow fires last
        const t4_fireSecondWeakenAt = new Date(t4_secondWeakenResolvesAt.getTime() - weakenTime);
        const t3_growResolvesAt = new Date(t4_secondWeakenResolvesAt.getTime() - delayInterval); // step 3 (grow back) should resolve "delay" before the final weaken
        const t3_fireGrowAt = new Date(t3_growResolvesAt.getTime() - growTime);
        const t2_firstWeakenResolvesAt = new Date(t3_growResolvesAt.getTime() - delayInterval); // step 2 (weaken after hack) should resolve "delay" before the grow.
        const t2_fireFirstWeakenAt = new Date(t2_firstWeakenResolvesAt.getTime() - weakenTime);
        const t1_hackResolvesAt = new Date(t2_firstWeakenResolvesAt.getTime() - delayInterval); // step 1 (steal a bunch of money) should resolve "delay" before its respective weaken.
        const t1_fireHackAt = new Date(hackOnly ? fromDate.getTime() : t1_hackResolvesAt.getTime() - hackTime);
        // Track when the last task would be start (we need to ensure this doesn't happen after a prior batch has begun completing tasks)
        const lastThingThatFires = new Date(Math.max(t4_fireSecondWeakenAt.getTime(), t3_fireGrowAt.getTime(), t2_fireFirstWeakenAt.getTime(), t1_fireHackAt.getTime()));
        let schedule = {
            batchStart: fromDate,
            lastFire: lastThingThatFires,
            hackStart: t1_fireHackAt,
            hackEnd: t1_hackResolvesAt,
            firstWeakenStart: t2_fireFirstWeakenAt,
            firstWeakenEnd: t2_firstWeakenResolvesAt,
            growStart: t3_fireGrowAt,
            growEnd: t3_growResolvesAt,
            secondWeakenStart: t4_fireSecondWeakenAt,
            secondWeakenEnd: t4_secondWeakenResolvesAt
        };
        return schedule;
>>>>>>> origin/main
    }
    function getScheduleObject(ns, batchTiming, currentTarget, batchNumber) {
        const schedItems = [];
        const schedHack = getScheduleItem("hack", "hack", batchTiming.hackStart, batchTiming.hackEnd, currentTarget.getHackThreadsNeeded());
        const schedWeak1 = getScheduleItem("weak1", "weak", batchTiming.firstWeakenStart, batchTiming.firstWeakenEnd, currentTarget.getWeakenThreadsNeededAfterTheft());
        // Special end-game case, if we have no choice but to hack a server to zero money, schedule back-to-back grows to restore money
        // TODO: This approach isn't necessary if we simply include the `growThreadsNeeded` logic to take into account the +1$ added before grow.
        let schedGrow, schedWeak2;
        if (currentTarget.percentageStolenPerHackThread() >= 1) {
            // Use math and science to minimize total threads required to inject 1 dollar per threads, then grow that to max.
            const growPlan = getFullStealGrowPlan(() => currentTarget.getMaxMoney(), () => currentTarget.adjustedGrowthRate(), () => currentTarget.serverGrowthPercentage(), growthThreadHardening, () => actualWeakenPotency());
            schedItems.push(getScheduleItem("grow-from-zero", "grow", new Date(batchTiming.growStart.getTime() - (cycleTimingDelay / 8)), new Date(batchTiming.growEnd.getTime() - (cycleTimingDelay / 8)), growPlan.injectThreads)); // Will put $injectThreads on the server
            // This will then grow from whatever % $injectThreads is back to 100%
            schedGrow = getScheduleItem("grow", "grow", batchTiming.growStart, batchTiming.growEnd, growPlan.growThreads);
            schedWeak2 = getScheduleItem("weak2", "weak", batchTiming.secondWeakenStart, batchTiming.secondWeakenEnd, growPlan.weakenThreads);
            if (verbose)
                log(ns, `INFO: Special grow strategy since percentage stolen per hack thread is 100%: G1: ${growPlan.injectThreads}, G1: ${growPlan.growThreads}, W2: ${schedWeak2.threadsNeeded} (${currentTarget.name})`);
        }
        else {
            schedGrow = getScheduleItem("grow", "grow", batchTiming.growStart, batchTiming.growEnd, currentTarget.getGrowThreadsNeededAfterTheft());
            schedWeak2 = getScheduleItem("weak2", "weak", batchTiming.secondWeakenStart, batchTiming.secondWeakenEnd, currentTarget.getWeakenThreadsNeededAfterGrowth());
        }
        if (hackOnly) {
            schedItems.push(schedHack);
        }
        else {
            // Schedule hack/grow first, because they cannot be split, and start with whichever requires the biggest chunk of free RAM
            schedItems.push(...getDescendingThreadOrder(schedHack, schedHack.threadsNeeded, schedGrow, schedGrow.threadsNeeded));
            // Scheduler should ensure there's room for both, but splitting threads is annoying, so schedule the biggest first again to avoid fragmentation
            schedItems.push(...getDescendingThreadOrder(schedWeak1, schedWeak1.threadsNeeded, schedWeak2, schedWeak2.threadsNeeded));
        }
        const scheduleObject = {
            batchNumber: batchNumber,
            batchStart: batchTiming.batchStart,
            lastFire: batchTiming.lastFire,
            hackEnd: batchTiming.hackEnd,
            batchFinish: hackOnly ? batchTiming.hackEnd : batchTiming.secondWeakenEnd,
            scheduleItems: schedItems
        };
        return scheduleObject;
    }
    // initialize a new incomplete schedule item
    function getScheduleItem(description, toolShortName, start, end, threadsNeeded) {
        const schedItem = {
            description: description,
            toolShortName: toolShortName,
            start: start,
            end: end,
            threadsNeeded: threadsNeeded
        };
        return schedItem;
    }
    // Intended as a high-powered "figure this out for me" run command.
    // If it can't run all the threads at once, it runs as many as it can across the spectrum of daemons available.
    /** @param {NS} ns
     * @param {Tool} tool - An object representing the script being executed **/
    async function arbitraryExecution(ns, tool, threads, args, preferredServerName = null, balanceAcrossServers = false, allowThreadSplitting = null) {
        // We will be using the list of servers that is sorted by most available ram
        const igRes = tool.ignoreReservedRam; // Whether this tool ignores "reserved ram"
        const rootedServersByFreeRam = getAllServersByFreeRam().filter(server => server.hasRoot() && server.totalRam(igRes) > 1.6);
        // Normal scheduling prefers large hosts; money-focus balances jobs by each host's current utilization percentage.
        let preferredServerOrder = getAllServersByMaxRam().filter(server => server.hasRoot() && server.totalRam(igRes) > 1.6);
        if (balanceAcrossServers) {
            const utilizationByServer = new Map(preferredServerOrder.map(server => [server.name, server.usedRam() / server.totalRam(igRes)]));
            const freeRamByServer = new Map(preferredServerOrder.map(server => [server.name, server.ramAvailable(igRes)]));
            preferredServerOrder.sort((a, b) => {
                const utilizationDiff = (utilizationByServer.get(a.name) ?? 0) - (utilizationByServer.get(b.name) ?? 0);
                return utilizationDiff != 0 ? utilizationDiff : (freeRamByServer.get(b.name) ?? 0) - (freeRamByServer.get(a.name) ?? 0);
            });
        }
        // IDEA: "home" is more effective at grow() and weaken() than other nodes (has multiple cores) (TODO: By how much?)
        //       so if this is one of those tools, put it at the front of the list of preferred candidates, otherwise keep home ram free if possible
        //       TODO: This effort is wasted unless we also scale down the number of threads "needed" when running on home. We will overshoot grow/weaken
        const homeIndex = preferredServerOrder.findIndex(i => i.name == "home");
        if (!balanceAcrossServers && homeIndex > -1) { // Home server might not be in the server list at all if it has insufficient RAM
            const home = preferredServerOrder.splice(homeIndex, 1)[0];
            if (!home)
                return false;
            if (tool.shortName == "grow" || tool.shortName == "weak" || preferredServerName == "home")
                preferredServerOrder.unshift(home); // Send to front
            else
                preferredServerOrder.push(home); // Otherwise, send it to the back (reserve home for scripts that benefit from cores) and use only if there's no room on any other server.
        }
        // Outside balanced money-focus scheduling, preserve Hacknet productivity by using its RAM only as a last resort.
        if (!balanceAcrossServers) {
            const anyHacknetNodes = [];
            let hnNodeIndex;
            while (-1 !== (hnNodeIndex = preferredServerOrder.findIndex(s => s.name.startsWith('hacknet-server-') || s.name.startsWith('hacknet-node-'))))
                anyHacknetNodes.push(...preferredServerOrder.splice(hnNodeIndex, 1));
            preferredServerOrder.push(...anyHacknetNodes.sort((a, b) => b.totalRam(igRes) != a.totalRam(igRes) ? b.totalRam(igRes) - a.totalRam(igRes) : a.name.localeCompare(b.name)));
        }
<<<<<<< HEAD
=======

        if(hybridRolling&&hybridLaunchPids&&!preferredServerName&&["hack","grow"].includes(tool.shortName)){
            const required=threads*tool.cost;
            preferredServerOrder.sort((a,b)=>{
                const af=a.ramAvailable(igRes),bf=b.ramAvailable(igRes);
                const aFits=af>=required,bFits=bf>=required;
                if(aFits!==bFits)return aFits?-1:1;
                if(tool.shortName==="grow"&&(a.name==="home"||b.name==="home"))return a.name==="home"?-1:1;
                if(tool.shortName==="hack"&&(a.name==="home"||b.name==="home"))return a.name==="home"?1:-1;
                return aFits?af-bf:bf-af;
            });
        }
>>>>>>> origin/main
        // Allow for an overriding "preferred" server to be used in the arguments, and slot it to the front regardless of the above
        if (preferredServerName && preferredServerName != "home" /*home is handled above*/ && preferredServerOrder[0]?.name != preferredServerName) {
            const preferredServerIndex = preferredServerOrder.findIndex(i => i.name == preferredServerName);
            if (preferredServerIndex != -1) {
                const preferred = preferredServerOrder.splice(preferredServerIndex, 1)[0];
                if (preferred)
                    preferredServerOrder.unshift(preferred);
            }
            else
                log(ns, `ERROR: Configured preferred server "${preferredServerName}" for ${tool.name} is not a valid server name`, true, 'error');
        }
        if (verbose)
            log(ns, `Preferred Server ${preferredServerName ?? "(any)"} for ${threads} threads of ${tool.name} (balanced=` + `${balanceAcrossServers})` +
                ` resulted in preferred order:${preferredServerOrder.map(s => ` ${s.name} (${formatRam(s.ramAvailable(igRes))})`)}`);
        // Helper function to compute the most threads a server can run
        let computeMaxThreads = (server) => {
            if (tool.cost == 0)
                return 1;
            let ramAvailable = server.ramAvailable(igRes);
            // Note: To be conservative, we allow double imprecision to cause this floor() to return one less than should be possible,
            //       because the game likely doesn't account for this imprecision (e.g. let 1.9999999999999998 return 1 rather than 2)
            return Math.floor((ramAvailable / tool.cost) /*.toPrecision(14)*/);
        };
<<<<<<< HEAD
        let targetServer;
=======

        // An indivisible job that cannot fit must not launch a partial hack/grow.
        if(!(allowThreadSplitting||tool.isThreadSpreadingAllowed)&&!rootedServersByFreeRam.some(h=>computeMaxThreads(h)>=threads))return false;
        let targetServer = null;
>>>>>>> origin/main
        let remainingThreads = threads;
        let splitThreads = false;
        // Only scale a whole, finite money/prep weaken job on home. XP uses real threads,
        // and grow's additive money term prevents a naive core division.
<<<<<<< HEAD
        const tag = String(args?.[3] ?? "");
        const canScale = tool.shortName === "weak" && !preferredServerName && Number.isSafeInteger(threads) && threads > 0 &&
            (tag === "prep" || tag.startsWith("Batch "));
        const scaled = canScale ? homeWeakThreads(threads, homeCoreCount) : threads;
        const homeCandidate = rootedServersByFreeRam.find(s => s.name === "home");
        if (scaled < threads && homeCandidate && computeMaxThreads(homeCandidate) >= scaled) {
            let pid = 0;
            try {
                pid = await exec(ns, tool.name, "home", { threads: scaled, temporary: (tool.runOptions.temporary ?? true) }, ...(args || []));
            }
            catch { }
            if (pid) {
                homeWeakThreadsSaved += threads - scaled;
                return true;
            }
=======
        const tag=String(args?.[3]??"");
        const canScale=tool.shortName==="weak"&&!preferredServerName&&Number.isSafeInteger(threads)&&threads>0&&
            (tag==="prep"||tag.startsWith("Batch "));
        const scaled=canScale?homeWeakThreads(threads,homeCoreCount):threads;
        const homeCandidate=rootedServersByFreeRam.find(s=>s.name==="home");
        if(scaled<threads&&homeCandidate&&computeMaxThreads(homeCandidate)>=scaled&&(!hybridLaunchPids||rollingWorkers<rollingWorkerLimit)){
            let pid=0;
            try{pid=await exec(ns,tool.name,"home",{threads:scaled,temporary:(tool.runOptions.temporary??true)},...(args||[]));}catch{}
            if(pid){if(hybridLaunchPids){hybridLaunchPids.push(pid);rollingWorkers++;}consumeHybridMoneyRam("home",scaled*tool.cost);homeWeakThreadsSaved+=threads-scaled;return true;}
>>>>>>> origin/main
        }
        for (let i = 0; i < rootedServersByFreeRam.length && remainingThreads > 0; i++) {
            const initialTargetServer = rootedServersByFreeRam[i];
            if (!initialTargetServer)
                continue;
            let targetServer = initialTargetServer;
            const maxThreadsHere = Math.min(remainingThreads, computeMaxThreads(targetServer));
            if (maxThreadsHere <= 0 || (!(allowThreadSplitting||tool.isThreadSpreadingAllowed)&&maxThreadsHere<remainingThreads))
                continue; //break; HACK: We don't break here because there are cases when sort order can change (e.g. we've reserved home RAM)
            // If this server can handle all required threads, see if a more preferred server also has room.
            if (maxThreadsHere == remainingThreads) {
                for (let j = 0; j < preferredServerOrder.length; j++) {
                    const nextMostPreferredServer = preferredServerOrder[j];
                    if (!nextMostPreferredServer)
                        continue;
                    // If the next largest server is also the current server with the most capacity, then it's the best one to pack
                    if (nextMostPreferredServer == targetServer)
                        break;
                    // If the job can just as easily fit on this server, prefer to put the job there
                    if (remainingThreads <= computeMaxThreads(nextMostPreferredServer)) {
                        //log(ns, 'Opted to exec ' + tool.name + ' on preferred server ' + nextMostPreferredServer.name + ' rather than the one with most ram (' + targetServer.name + ')');
                        targetServer = nextMostPreferredServer;
                        break;
                    }
                }
            }
            // If running on a non-daemon host, do a script copy check before running
            if (targetServer.name != daemonHost && !(await tool.existsOnHost(targetServer))) {
                let missing_scripts = [tool.name];
                if (!(await doesFileExist(ns, getFilePath('helpers.js'), targetServer.name)))
                    missing_scripts.push(getFilePath('helpers.js')); // Some tools require helpers.js. Best to copy it around.
                if (tool.name.includes("/Tasks/contractor.js")) // HACK: When home RAM is low and we're running this tool on another sever, copy its dependencies
                    missing_scripts.push(getFilePath('/Tasks/contractor.js.solver.js'), getFilePath('/Tasks/run-with-delay.js'));
                if (verbose)
                    log(ns, `Copying ${tool.name} and ${missing_scripts.length - 1} dependencies from ${daemonHost} to ${targetServer.name} so that it can be executed remotely.`);
                await getNsDataThroughFile(ns, `ns.scp(ns.args.slice(2), ns.args[0], ns.args[1])`, '/Temp/copy-scripts.txt', [targetServer.name, daemonHost ?? 'home', ...missing_scripts]);
                missing_scripts.forEach(s => targetServer._files?.add(s)); // Make note that these files now exist on the target server
                //await ns.sleep(5); // Workaround for Bitburner bug https://github.com/danielyxie/bitburner/issues/1714 - newly created/copied files sometimes need a bit more time, even if awaited
            }
            // By default, tools executed in this way will be marked as "temporary" (not to be included in the save file or recent scripts history)
            if(hybridLaunchPids&&rollingWorkers>=rollingWorkerLimit)return false;
            // Recheck live free RAM after any asynchronous file copy.
            if(computeMaxThreads(targetServer)<maxThreadsHere)return false;
            const pid = await exec(ns, tool.name, targetServer.name, { threads: maxThreadsHere, temporary: (tool.runOptions.temporary ?? true) }, ...(args || []));
            if (pid == 0) {
                if(!hybridLaunchPids)log(ns, `ERROR: Failed to exec ${tool.name} on server ${targetServer.name} with ${maxThreadsHere} threads`, false, 'error');
                return false;
            }
<<<<<<< HEAD
            if ((tool.shortName === "hack" || tool.shortName === "grow") && args?.[4]) {
                const influenceType = tool.shortName === 'hack' ? 'hack' : 'grow';
                influenceScheduled[influenceType] += maxThreadsHere;
                const target = String(args[0]), row = influenceScheduled.byTarget[target] ??= { grow: 0, hack: 0 };
                row[influenceType] += maxThreadsHere;
=======
            if(hybridLaunchPids){hybridLaunchPids.push(pid);rollingWorkers++;}
            if((tool.shortName==="hack"||tool.shortName==="grow")&&args?.[4]){
                influenceScheduled[tool.shortName]+=maxThreadsHere;
                const target=String(args[0]),row=influenceScheduled.byTarget[target]??={grow:0,hack:0};
                row[tool.shortName]+=maxThreadsHere;
>>>>>>> origin/main
            }
            // Decrement the threads that have been successfully scheduled
            if(!igRes)consumeHybridMoneyRam(targetServer.name,maxThreadsHere*tool.cost);
            remainingThreads -= maxThreadsHere;
            if (remainingThreads > 0) {
                if (!(allowThreadSplitting || tool.isThreadSpreadingAllowed))
                    break;
                if (verbose)
                    log(ns, `INFO: Had to split ${threads} ${tool.name} threads across multiple servers. ${maxThreadsHere} on ${targetServer.name}`);
                splitThreads = true;
            }
        }
        // The run failed if there were threads left to schedule after we exhausted our pool of servers
<<<<<<< HEAD
        if (remainingThreads > 0 && threads < Number.MAX_SAFE_INTEGER) {
            const keepItQuiet = options['silent-misfires'] || (homeServer?.ramAvailable(true) ?? 0) <= 16; // Don't confuse new users with transient errors when first getting going
=======
        if (remainingThreads > 0 && threads < Number.MAX_SAFE_INTEGER && !hybridLaunchPids) {
            const keepItQuiet = options['silent-misfires'] || homeServer.ramAvailable(true) <= 16; // Don't confuse new users with transient errors when first getting going
>>>>>>> origin/main
            log(ns, `${keepItQuiet ? 'WARN' : 'ERROR'}: Ran out of RAM to run ${tool.name} on ${splitThreads ? 'all servers (split)' : `${targetServer?.name} `}- ` +
                `${threads - remainingThreads} of ${threads} threads were spawned.`, false, keepItQuiet ? undefined : 'error');
        }
        // if (splitThreads && !tool.isThreadSpreadingAllowed) return false; // TODO: Don't think this is needed anymore. We allow overriding with "allowThreadSplitting" in some cases, doesn't mean this is an error
        return remainingThreads == 0;
    }
    /** Brings the server to minimum security and maximum money to prepare for cycling scheduler activity
     * @param {NS} ns
     * @param {Server} currentTarget */
    async function prepServer(ns, currentTarget) {
        // Check if already prepped or in targeting mode, in which case presume prep server is to be skipped.
        if (currentTarget.isPrepped() || (await currentTarget.isTargeting()))
            return null;
        let start = Date.now();
        let now = new Date(start.valueOf());
        let weakenTool = getTool("weak"), growTool = getTool("grow");
        // Note: We must prioritize weakening before growing, or hardened security will make everything take longer
        let weakenThreadsAllowable = weakenTool.getMaxThreads(); // Note: Max is based on total ram across all servers (since thread spreading is allowed)
        let weakenThreadsNeeded = currentTarget.getWeakenThreadsNeeded();
        if (verbose)
            log(ns, `INFO: Need ${weakenThreadsNeeded} threads to weaken from ${currentTarget.getSecurity()} to ${currentTarget.getMinSecurity()}. There is room for ${weakenThreadsAllowable} threads (${currentTarget.name})`);
        // Plan grow if needed, but don't bother if we didn't have enough ram to schedule all weaken threads to reach min security
        let growThreadsAllowable, growThreadsNeeded, growThreadsScheduled = 0;
        if (weakenThreadsNeeded < weakenThreadsAllowable && (growThreadsNeeded = currentTarget.getGrowThreadsNeeded())) {
            // During the prep-phase only, we allow grow threads to be split, despite the risks of added security hardening, because in practice is speeds the prep phase along more than waiting for separate batches.
            growThreadsAllowable = growTool.getMaxThreads(/*^*/ true /*^*/) - weakenThreadsNeeded; // Take into account RAM that will be consumed by weaken threads scheduled
            growThreadsScheduled = Math.min(growThreadsNeeded, growThreadsAllowable - 1); // Cap at threads-1 because we assume we will need at least one of these threads for additional weaken recovery
            if (verbose)
                log(ns, `INFO: Need ${growThreadsNeeded} threads to grow from ${currentTarget.getMoney()} to ${currentTarget.getMaxMoney()}. There is room for ${growThreadsAllowable} threads (${currentTarget.name})`);
            // Calculate additional weaken threads which should be fired after the grow completes.
            let weakenForGrowthThreadsNeeded = Math.ceil(Number((growThreadsScheduled * growthThreadHardening / actualWeakenPotency()).toPrecision(14)));
            // If we don't have enough room for the new weaken threads, release grow threads to make room
            const growRecoveryPlan = scalePrepGrowAndWeakenThreads(growThreadsScheduled, weakenForGrowthThreadsNeeded, growThreadsAllowable);
            if (growRecoveryPlan.scaleFactor !== undefined) { // Scale down threads to schedule until we are no longer over-subscribed
                log(ns, `INFO: Insufficient RAM to schedule ${weakenForGrowthThreadsNeeded} required weaken threads to recover from ${growThreadsScheduled} prep grow threads. ` +
                    `Scaling both down by ${growRecoveryPlan.scaleFactor} to ${growRecoveryPlan.growThreadsScheduled} grow + ${growRecoveryPlan.weakenForGrowthThreadsNeeded} weaken (${currentTarget.name})`);
            }
            growThreadsScheduled = growRecoveryPlan.growThreadsScheduled;
            weakenForGrowthThreadsNeeded = growRecoveryPlan.weakenForGrowthThreadsNeeded;
            weakenThreadsNeeded += weakenForGrowthThreadsNeeded;
            growThreadsAllowable -= weakenForGrowthThreadsNeeded; // For purposes of logging this below if we fail to schedule all grow threads
        }
        // Schedule weaken first, in case ram conditions change, it's more important (security affects speed of future tools)
        let prepSucceeding = true;
        let weakenThreadsScheduled = Math.min(weakenThreadsAllowable, weakenThreadsNeeded);
        if (weakenThreadsScheduled) {
            if (weakenThreadsScheduled < weakenThreadsNeeded)
                log(ns, `INFO: At this time, we only have enough RAM to schedule ${weakenThreadsScheduled} of the ${weakenThreadsNeeded} ` +
                    `prep weaken threads needed to lower the target from current security (${formatNumber(currentTarget.getSecurity())}) ` +
                    `to min security (${formatNumber(currentTarget.getMinSecurity())}) (${currentTarget.name})`);
            // Because prep tasks fire ASAP, override the "silent misfires" argument to true.
            const prepWeakenArgs = [currentTarget.name, now.getTime(), currentTarget.timeToWeaken(), "prep", ...getFlagsArgs("weak", currentTarget.name, false, true)];
            prepSucceeding = await arbitraryExecution(ns, weakenTool, weakenThreadsScheduled, prepWeakenArgs);
            if (prepSucceeding == false)
                log(ns, `WARN: Failed to schedule ${weakenThreadsScheduled} prep weaken threads despite there ostensibly being room for ${weakenThreadsAllowable} (${currentTarget.name})`);
        }
        // Schedule any prep grow threads next
        if (prepSucceeding && growThreadsScheduled > 0) {
            prepSucceeding = await arbitraryExecution(ns, growTool, growThreadsScheduled, [currentTarget.name, now.getTime(), currentTarget.timeToGrow(), "prep", ...getFlagsArgs("grow", currentTarget.name, false, true)], undefined, undefined, /*allowThreadSplitting*/ true); // Special case: for prep we allow grow threads to be split
            if (prepSucceeding == false)
                log(ns, `WARN: Failed to schedule ${growThreadsScheduled} prep grow threads despite there ostensibly being room for ${growThreadsAllowable} (${currentTarget.name})`);
        }
        // Log a summary of what we did here today
        if (verbose && prepSucceeding && (weakenThreadsScheduled > 0 || growThreadsScheduled > 0))
            log(ns, `Prepping with ${weakenThreadsScheduled} weaken, ${growThreadsScheduled} grow threads (${weakenThreadsNeeded || 0} / ${growThreadsNeeded || 0} needed)` +
                ' ETA ' + Math.floor((currentTarget.timeToWeaken() + queueDelay) / 1000) + 's (' + currentTarget.name + ')' +
                ' Took: ' + (Date.now() - start) + 'ms');
        return prepSucceeding;
    }
    /** @returns {Server[]} All hackable servers, in order of best Hack Exp to worst */
    function getXPFarmTargetsByExp() {
        return getXpFarmTargetsByExpPolicy(getAllServers(), {
            hasRootOrCanCrack: server => server.hasRoot() || server.canCrack(),
            canHack: server => server.canHack(),
            shouldHack: server => server.shouldHack(),
            expPerSecond: server => server.getExpPerSecond(),
        });
    }
    /** @returns {Server} The best server to target for Hack Exp */
    function getBestXPFarmTarget() {
        return getBestXpFarmTargetPolicy(getAllServers(), {
            hasRootOrCanCrack: server => server.hasRoot() || server.canCrack(),
            canHack: server => server.canHack(),
            shouldHack: server => server.shouldHack(),
            expPerSecond: server => server.getExpPerSecond(),
        });
    }
    /** A money batch must contain at least one hack thread without violating the configured steal cap. */
    function isViableMoneyTarget(server) {
<<<<<<< HEAD
        return isViableMoneyTargetPolicy(server, moneyFocus, maxStealPercentage, target => target.shouldHack(), target => target.percentageStolenPerHackThread());
=======
        return server.shouldHack() && (!(moneyFocus||hybridRolling) || server.percentageStolenPerHackThread() <= maxStealPercentage);
    }

    function prepareHybridAllocation(ns,targetingOrder){
        hybridMoneyPhase=false;
        const now=Date.now(),reset=benchmarkResetInfo;
        const readFresh=file=>{
            try{
                const t=JSON.parse(ns.read(file)||"null");
                return t&&t.nodeStart===reset?.lastNodeReset&&t.augStart===reset?.lastAugReset&&
                    now>=t.ts&&now-t.ts<=180000?t:null;
            }catch{return null;}
        };
        if(!hybridAllocation||now-hybridSampleAt>=30000){
            const goal=readFresh(hybridCashGoalFile), urgent=readFresh("/Temp/hybrid-xp-demand.txt");
            const victory=readFresh("/Temp/infrastructure-progression-goal.txt");
            const world=readFresh("/Temp/world-daemon-plan.txt");
            const pillGoal=victory?.kind==="red-pill"&&reset?.currentNode===3?victory:null;
            const stocks=Math.max(0,Number(pillGoal?.stocks??goal?.stocks)||0);
            const reserve=Math.max(0,Number(ns.read("reserve.txt"))||0);
            let passivePerSecond=0;
            try{
                const income=ns.getMoneySources().sinceInstall;
                const passive=["infiltration","darknet","hacknet","crime","work","corporation","gang","stock"];
                const totals=Object.fromEntries(passive.map(k=>[k,Number(income[k])||0]));
                if(hybridPassiveSample&&now>hybridSampleAt)
                    passivePerSecond=passive.reduce((sum,k)=>sum+Math.max(0,totals[k]-hybridPassiveSample[k]),0)*1000/(now-hybridSampleAt);
                hybridPassiveSample=totals;
            }catch{}
            const sleeveGoal=readSleeveFunding(ns);
            hybridAllocation=hybridMoneyFraction({cash:ns.getServerMoneyAvailable("home"),stocks:sleeveGoal?.stocks??stocks,
                sleeveFunding:!!sleeveGoal,
                cashRequired:Math.max(pillGoal?0:Number(goal?.cashRequired)||0,Number(victory?.cashRequired)||0,
                    Number(urgent?.cashRequired)||0,reserve>0?reserve+stocks:0),
                passivePerSecond,urgentXp:urgent?.urgentXp===true,previous:hybridAllocation?.fraction??null});
            // Once donations are unlocked, liquid wealth buys the remaining Red Pill rep.
            // Keep XP running but do not taper the money lane before funding is complete.
            if(pillGoal?.donationUnlocked&&pillGoal.remainingRep>0&&hybridAllocation.wealth<Number(pillGoal.cashRequired)&&!sleeveGoal){
                hybridAllocation.desired=Math.max(.75,hybridAllocation.desired);
                hybridAllocation.fraction=Math.max(.75,hybridAllocation.fraction);
                hybridAllocation.reason="red-pill-donation-funding";
            }
            // BN3 with its augmentation count gate satisfied: ordinary hacking cash
            // is heavily penalized, while XP is essential to the Daedalus/daemon route.
            // Preserve a small money lane, rather than starving XP on a cash-goal estimate.
            if(reset?.currentNode===3&&!sleeveGoal){
                const p=ns.getPlayer();
                if(bn3InstalledCount>=(bitNodeMults?.DaedalusAugsRequirement??30)&&!p.factions.includes("Daedalus")&&p.skills.hacking<2500){
                    const measured=readFresh(infrastructureSnapshotFile);
                    const xpRate=Number(measured?.xpRate)||0;
                    const moneyRate=Math.max(0,Number(measured?.conservativeIncomeRate)||0);
                    const effectiveMult=p.mults.hacking*bitNodeMults.HackingLevelMultiplier;
                    const targetXp=effectiveMult>0?Math.exp((2500/effectiveMult+200)/32)-534.6:Infinity;
                    const skillSeconds=xpRate>0?Math.max(0,targetXp-p.exp.hacking)/xpRate:Infinity;
                    const cashRemaining=Math.max(0,100e9-hybridAllocation.wealth);
                    const cashSeconds=moneyRate>0?cashRemaining/moneyRate:Infinity;
                    // A demonstrated productive money lane can regain capacity if cash
                    // would otherwise arrive after the skill gate. Never base this on
                    // gross stock liquidation receipts or a single large batch.
                    const cap=moneyRate>=1e6&&cashRemaining>0&&cashSeconds>skillSeconds?.5:.25;
                    hybridAllocation.desired=Math.min(hybridAllocation.desired,cap);
                    hybridAllocation.fraction=Math.min(hybridAllocation.fraction,cap);
                    hybridAllocation.bn3={cap,moneyRate,xpRate,skillSeconds:Number.isFinite(skillSeconds)?skillSeconds:null,
                        cashSeconds:Number.isFinite(cashSeconds)?cashSeconds:null};
                }
            }
            if(world&&world.target>world.hacking&&!sleeveGoal){
                if(world.mode==="finish-xp"){
                    hybridAllocation.desired=.1;
                    hybridAllocation.fraction=.1;
                    hybridAllocation.reason="world-daemon-final-xp";
                }else if(world.mode==="multipliers"&&!world.resetApproved&&Number.isFinite(world.currentSeconds)&&world.currentSeconds>3600){
                    hybridAllocation.desired=Math.max(.75,hybridAllocation.desired);
                    hybridAllocation.fraction=Math.max(.75,hybridAllocation.fraction);
                    hybridAllocation.reason="world-daemon-multiplier-funding";
                }
            }
            hybridSampleAt=now;
        }
        const costs=Object.fromEntries(["weak","grow","hack","manualhack"].map(k=>[k+"-target.js",getTool(k).cost]));
        hybridMoneyTargets=new Set();hybridXpTargets=new Set();hybridActive=new Map();hybridOwnedXp=[];hybridLate=0;
        const hosts=getAllServers().filter(h=>h.hasRoot()).map(h=>{
            let money=0,xp=0;
            for(const p of processList(ns,h.name)){
                const kind=classifyInfrastructureWorker(p);
                const cost=costs[String(p.filename).split("/").pop()]||0;
                if(kind==="money"){
                    money+=cost*p.threads;hybridMoneyTargets.add(p.args[0]);
                    if(hybridRolling)observeRollingWorker(p,now);
                }
                if(kind==="xp"){xp+=cost*p.threads;hybridXpTargets.add(p.args[0]);
                    if(String(p.args[3])==="weakenForXp"&&p.args[6]==="hybrid-xp-"+ns.pid)
                        hybridOwnedXp.push({pid:p.pid,ram:cost*p.threads});
                }
            }
            return {name:h.name,capacity:h.totalRam(),used:h.usedRam(),money,xp};
        });
        const bestMoney=targetingOrder.find(t=>t.hasRoot()&&t.canHack()&&isViableMoneyTarget(t));
        const candidates=getXPFarmTargetsByExp().filter(t=>t.hasRoot()&&t.name!==bestMoney?.name&&!hybridMoneyTargets.has(t.name));
        // Keep the XP target stable while workers are alive. Never weaken a live HWGW target.
        const target=candidates.find(t=>t.name===hybridXpTarget)||
            candidates.find(t=>hybridXpTargets.has(t.name))||candidates[0];
        hybridXpTarget=target?.name??null;
        if(target)hybridXpTargets.add(target.name);
        hybridBudget=hybridRamBudget({hosts,moneyFraction:hybridAllocation.fraction,hasXpTarget:!!target});
        hybridMoneyPhase=true;
    }
    function consumeHybridMoneyRam(host,ram){
        if(hybridMoneyPhase&&hybridBudget)
            hybridBudget.allowances.set(host,Math.max(0,(hybridBudget.allowances.get(host)||0)-ram));
    }
    function hybridMoneyAfter(){
        return hybridBudget?hybridBudget.money+Math.max(0,hybridBudget.moneyAllowance-
            [...hybridBudget.allowances.values()].reduce((n,v)=>n+v,0)):0;
    }
    function hybridMoneyUtilization(){
        return hybridBudget?.moneyTarget>0?hybridMoneyAfter()/hybridBudget.moneyTarget:0;
    }
    async function farmHybridXp(ns,moneyDemand){
        if(!hybridXpTarget||!hybridBudget||Date.now()-hybridLastXpLaunch<5000)return;
        const target=getServerByName(hybridXpTarget);
        if(!target||!target.hasRoot()||!target.canHack()||await target.isTargeting(false)||await target.isPrepping(false))return;
        const weak=getTool("weak");
        // After money scheduling, borrow any idle RAM above 5% headroom. Active money
        // batches are never killed; extra XP naturally drains when the money budget rises.
        const free=getAllServers().filter(s=>s.hasRoot()).reduce((n,s)=>n+Math.max(0,s.ramAvailable()),0);
        const allowance=hybridXpAllowance({free,capacity:hybridBudget.capacity,xp:hybridBudget.xp,
            xpTarget:hybridBudget.xpTarget,moneyAfter:hybridMoneyAfter(),moneyTarget:hybridBudget.moneyTarget,moneyDemand});
        const threads=Math.min(weak.getMaxThreads(true),Math.floor(allowance/weak.cost));
        if(threads<=0||threads*weak.cost<Math.max(weak.cost,hybridBudget.capacity*.005))return;
        hybridLastXpLaunch=Date.now();
        const start=Date.now()+queueDelay;
        if(!hybridRolling){
            await arbitraryExecution(ns,weak,threads,[target.name,start,target.timeToWeaken(),"weakenForXp",
                ...getFlagsArgs("weak",target.name,false,true)],null,true,true);return;
        }
        // Chunk XP so excess workers can be reclaimed without sacrificing the XP floor.
        const chunk=Math.max(1,Math.floor(hybridBudget.capacity*.025/weak.cost));
        let remaining=threads,part=0;
        while(remaining>0&&part<40){
            const n=Math.min(remaining,chunk);
            if(!await arbitraryExecution(ns,weak,n,[target.name,start,target.timeToWeaken(),"weakenForXp",
                ...getFlagsArgs("weak",target.name,false,true),"hybrid-xp-"+ns.pid,part++],null,true,true))break;
            remaining-=n;
        }
>>>>>>> origin/main
    }
    /** Fill genuinely spare money-focus RAM with weaken-only XP without changing target money or security. */
    async function farmMoneyFocusSpareXp(ns, currentUtilization) {
        const now = Date.now();
        if (now < moneyFocusSpareXpResumeAfter || now < nextMoneyFocusSpareXpEnd - 1000 ||
            currentUtilization >= moneyFocusSpareXpEffectiveUtilization)
            return;
        const target = getBestXPFarmTarget();
        if (!target || await target.isXpFarming(false))
            return;
        if (nextMoneyFocusSpareXpEnd > 0 && now >= nextMoneyFocusSpareXpEnd - 1000)
            moneyFocusSpareXpEffectiveUtilization = Math.min(moneyFocusSpareXpUtilization, moneyFocusSpareXpSafeCeiling, moneyFocusSpareXpEffectiveUtilization + 0.005);
        const fractionOfFreeRam = Math.min(1, Math.max(0, (moneyFocusSpareXpEffectiveUtilization - currentUtilization) / Math.max(0.000001, 1 - currentUtilization)));
        const weakTool = getTool('weak');
        const threads = Math.floor(Number((weakTool.getMaxThreads(true) * fractionOfFreeRam).toPrecision(14)));
        if (threads <= 0)
            return;
        const startTime = Date.now() + queueDelay;
        const duration = target.timeToWeaken();
        const success = await arbitraryExecution(ns, weakTool, threads, [target.name, startTime, duration, 'weakenForXp', ...getFlagsArgs('weak', target.name, false, true)], null, true, true);
        if (success) {
            nextMoneyFocusSpareXpEnd = startTime + duration;
            moneyFocusSpareXpWorkersMayExist = true;
            if (verbose)
                log(ns, `INFO: Scheduled ${formatNumber(threads)} spare weaken-XP threads against ${target.name}; ` +
                    `target RAM utilization ${formatNumber(moneyFocusSpareXpEffectiveUtilization * 100)}% ` +
                    `(requested ${formatNumber(moneyFocusSpareXpUtilization * 100)}%), ETA ${formatDuration(queueDelay + duration)}.`);
        }
    }
    /** Stop disposable weaken-XP workers whenever money scheduling needs their RAM. */
    async function stopMoneyFocusSpareXp(ns, reason) {
        if (!moneyFocusSpareXpWorkersMayExist)
            return false;
        const processIds = allHostNames.flatMap(hostName => processList(ns, hostName, false)
            .filter(process => process.args?.[3] === 'weakenForXp')
            .map(process => process.pid));
        if (processIds.length === 0) {
            nextMoneyFocusSpareXpEnd = 0;
            moneyFocusSpareXpWorkersMayExist = false;
            return false;
        }
        const killPid = await killProcessIds(ns, processIds);
        if (killPid)
            await waitForProcessToComplete_Custom(ns, getHomeProcIsAlive(ns), killPid);
        await ns.sleep(20);
        psCache = {};
        nextMoneyFocusSpareXpEnd = 0;
        moneyFocusSpareXpWorkersMayExist = false;
        const utilizationAfterRelease = getTotalNetworkUtilization();
        moneyFocusSpareXpSafeCeiling = Math.min(moneyFocusSpareXpSafeCeiling, Math.max(utilizationAfterRelease + 0.02, moneyFocusSpareXpEffectiveUtilization - 0.02));
        moneyFocusSpareXpEffectiveUtilization = moneyFocusSpareXpSafeCeiling;
        moneyFocusSpareXpResumeAfter = Date.now() + Math.max(10000, queueDelay * 2);
        lastSpareCeilingRecovery = Date.now();
        log(ns, `INFO: Released ${processIds.length} spare weaken-XP worker(s): ${reason}. ` +
            `Backing off the safe XP RAM ceiling to ${formatNumber(moneyFocusSpareXpSafeCeiling * 100)}%.`);
        return true;
    }
    let singleServerLimit = 0; // If prior cycles failed to be scheduled, force one additional server into single-server mode until we aqcuire more RAM
    let lastCycleTotalRam = 0; // Cache of total ram on the server to check whether we should attempt to lift the above restriction.
    let targetsByExp = []; // Cached list of targets in order of best exp earning. We don't keep updating this, because we don't want the allocated host to change
    let jobHostMappings = {};
    /** @param {NS} ns
     * Grind hack XP by filling a bunch of RAM with hack() / grow() / weaken() against a relatively easy target */
    async function farmHackXp(ns, fractionOfFreeRamToConsume = 1, verbose = false, numTargets = undefined) {
        if (moneyFocus)
            return 0;
        if (!xpOnly) { // Only use basic single-target hacking unless we're in XP mode
            const target = getBestXPFarmTarget();
            if (!target)
                throw new Error('No XP farming target is available.');
            return await scheduleHackExpCycle(ns, target, fractionOfFreeRamToConsume, verbose, false); // Grind some XP from the single best target for farming XP
        }
        // Otherwise, target multiple servers until we can't schedule any more. Each next best host should get the next best (biggest) server
        getTool("grow").isThreadSpreadingAllowed = true; // Only true when in XP mode - where each grow thread is expected to give 1$. "weak" can always spread.
        const serversByMaxRam = getAllServersByMaxRam().filter(s => s.hasRoot());
        let jobHosts = serversByMaxRam.filter(s => s.totalRam() > 128); // Get the set of servers that can be reasonably expected to host decent-sized jobs
        if (jobHosts.length == 0) // Lower our standards if we're early-game and nothing qualifies
            jobHosts = serversByMaxRam.filter(s => s.totalRam() >= 16);
        if (verbose)
            log(ns, `INFO: Potential Exp Job Hosts (${jobHosts.length}): ` + jobHosts.map(s => ` ${s.name}: ${s.totalRam()}`));
        const currentHomeServer = homeServer;
        if (!currentHomeServer)
            throw new Error('The home server was not present in the scheduler network.');
        let homeRam = currentHomeServer.totalRam(); // If total home ram is large enough, the XP contributed by additional targets is insignificant compared to the risk of increased lag/latency.
        // Determine which servers to target for XP
        numTargets = Math.min(maxTargets, Math.floor(jobHosts.filter(s => s.totalRam() > 0.01 * homeRam).length)); // Limit targets (too many creates lag which worsens performance, and need a dedicated server for each)
        const newTargets = getXPFarmTargetsByExp();
        if (!loopingMode)
            targetsByExp = newTargets; // Normally, we just take the latests Xp targetting order (TODO: Perhaps cache this for a limited time (30 mins?) to keep the targetting order stable)
        else if (loopingMode && targetsByExp.length < numTargets) { // In looping mode, we must keep the target-host mapping stable, we only revisit if we have capacity for new targets
            targetsByExp = targetsByExp.concat(...(newTargets
                .filter(t => !targetsByExp.includes(t)) // Only take targets not already in the target list
                .slice(0, numTargets - targetsByExp.length))); // Only take as many as we have are willing to target right now, allowing for the future target priority order to change
            // Immediately map any new targets to the next largest available host.
            for (let target of targetsByExp)
                if (!(target.name in jobHostMappings))
                    jobHostMappings[target.name] = jobHosts.filter(h => !(h.name in Object.values(jobHostMappings)))[0];
            if (verbose) {
                log(ns, `INFO: Hack XP targetting order: ${targetsByExp.map(h => `${h.name} (${formatNumber(h.getExpPerSecond())})`).join(',')}`);
                log(ns, `INFO: Hack XP host (RAM) order: ${jobHosts.map(h => `${h.name} (${formatRam(h.totalRam())})`).join(',')}`);
            }
        }
        //log(ns, `INFO: numTargets ${numTargets}, maxTargets ${maxTargets}, targetsByExp.length ${targetsByExp.length}, homeRam ${homeRam}, hosts>homeRam ${jobHosts.filter(s => s.totalRam() > 0.01 * homeRam).length}, `);
        numTargets = Math.min(numTargets, targetsByExp.length);
        if (options.i) { // To farm intelligence, use manual hack on only the current connected server
            if (!currentTerminalServer)
                throw new Error('The current terminal server was not found in the discovered network.');
            if (currentTerminalServer.name != "home") {
                numTargets = 1;
                targetsByExp = [currentTerminalServer];
            }
        }
        const etas = [];
        const totalServerRam = jobHosts.reduce((total, s) => total + s.totalRam(), 0);
        if (totalServerRam > lastCycleTotalRam) { // If we've aqcuired more ram, remove restrictions and discover the new best balance
            singleServerLimit = 0;
            lastCycleTotalRam = totalServerRam;
        }
        let tryAdvanceMode = bitNodeMults.ScriptHackMoney != 0; // We can't attempt hack-based XP if it's impossible to drain server money (XP will always be 1/4) Note: We can still gain full Exp if ScriptHackMoneyGain is 0)
        let singleServerMode = false; // Start off maximizing hack threads for best targets by spreading their weaken/grow threads to other servers
        for (let i = 0; i < numTargets; i++) {
            // By defaults we match the host with the highest ram to the target with the largest exp-potential
            // but in looping-mode, targets are "locked" to a host once started.
            const selectedTarget = targetsByExp[i];
            if (!selectedTarget)
                continue;
            const selectedHost = loopingMode ? jobHostMappings[String(i)] : jobHosts[i];
            // If we aren't already configured for singleServerMode, switch to single-server mode if running out of hosts with high ram
            singleServerMode = singleServerMode || (i >= (jobHosts.length - 1 - singleServerLimit) || (jobHosts[i + 1]?.totalRam() ?? 0) < 1000);
            // We can disable singleServerMode if this is the last target, since we don't need to reserve room for other targets
            if (i == numTargets - 1)
                singleServerMode = false;
            const lastSchedulingResult = (await scheduleHackExpCycle(ns, selectedTarget, fractionOfFreeRamToConsume, verbose, tryAdvanceMode, selectedHost ?? null, singleServerMode)) || Number.MAX_SAFE_INTEGER;
            etas.push(Number(lastSchedulingResult));
            if (lastSchedulingResult == Number.MAX_SAFE_INTEGER)
                break; // Stop scheduling targets if the last attempt failed
        }
        if (verbose)
            log(ns, `INFO: farmHackXp has processed ${numTargets} targets.`);
        // Wait for all job scheduling threads to return, and sleep for the smallest cycle time remaining
        return Math.max(0, Math.min(...etas));
    }
    // In case we've misfired a bit, this helper can wait a short while to see if we can start a new cycle right as the last one completes.
    async function waitForCycleEnd(ns, server, maxWaitTime = 200, waitInterval = 5) {
        const eta = nextXpCycleEnd[server.name];
        if (verbose)
            return log(ns, `WARNING: ${server.name} FarmXP process is still in progress from a prior run. Completion time is unknown...`);
        const activeCycleTimeLeft = (eta || 0) - Date.now();
        let stillBusy;
        if (verbose)
            log(ns, `Waiting for last ${server.name} FarmXP process to complete... (ETA ${eta ? formatDuration(activeCycleTimeLeft) : 'unknown'})`);
        while (stillBusy = Boolean(server.isXpFarming(false)) && maxWaitTime > 0) {
            await ns.sleep(waitInterval); // Sleep a very short while, then get a fresh process list to check again whether the process is done
            maxWaitTime -= waitInterval;
        }
        if (stillBusy)
            log(ns, `WARNING: ${server.name} FarmXP process is ` + (eta ? `more than ${formatDuration(-activeCycleTimeLeft)} overdue...` : 'still in progress from a prior run...'));
        return !stillBusy;
    }
    let farmXpReentryLock = {}; // A dictionary of server names and whether we're currently scheduling / polling for its cycle to end
    let nextXpCycleEnd = {}; // A dictionary of server names and when their next XP farming cycle is expected to end
    let loopsHackThreadsByServer = {}, loopsByServer_Grow = {}, loopsByServer_Weaken = {}; // Tracks active looping scripts
    /** @param {NS} ns
     * @param {Server} server - The server that will be targetted
     * @param {Server} allocatedServer - You may designate a specific server on which to execute scripts. **/
    async function scheduleHackExpCycle(ns, server, percentOfFreeRamToConsume, verbose, advancedMode, allocatedServer = null, singleServer = false) {
        //if (verbose) log(ns, `scheduleHackExpCycle advancedMode=${advancedMode} singleServer=${singleServer} allocatedServer=${allocatedServer?.name ?? "(any)"} targetting=${server.name}`);
        if (!server.hasRoot() && server.canCrack())
            await doRoot(ns, server); // Get root if we do not already have it.
        if (!server.hasRoot())
            return log(ns, `ERROR: Cannot farm XP from unrooted server ${server.name}`, true, 'error');
        // If we are already farming XP from this server, wait for it to complete (if the last cycle is almost done) or skip scheduling more work
        const eta = nextXpCycleEnd[server.name];
        const activeCycleTimeLeft = (eta || 0) - Date.now();
        if (activeCycleTimeLeft > 1000)
            return activeCycleTimeLeft; // If we're more than 1s away from the expected fire time, just wait for the next loop, don't even check for early completion
        if (farmXpReentryLock[server.name] == true)
            return; // Ensure more than one concurrent callback isn't trying to schedule this server's faming cycle
        const logPrefix = options['silent-misfires'] ? 'INFO:' : 'WARNING:';
        const toastLevel = options['silent-misfires'] ? undefined : 'warning';
        try {
            farmXpReentryLock[server.name] = true;
            let expTool; // The tool we will use to farm XP (can be hack, grow, or weaken depending on the situation)
            let expTime; // The time this tool will take to run
            if (advancedMode) { // We get the most XP by using max possible hack threads while keeping money just above 0 (so that we get full hack() exp)
                expTool = options.i ? getTool("manualhack") : getTool("hack");
                expTime = server.timeToHack();
            }
            else if (server.getSecurity() > server.getMinSecurity()) { // If the server isn't at min-security, we should do that (to reduce hack/grow/weaken time to the minimum)
                expTool = getTool("weak");
                expTime = server.timeToWeaken();
            }
            else { // If the server is at min-security, we should farm grow(), since it takes less time (80%) than weaken(). Once at max-money, grow will no longer reduce security.
                expTool = getTool("grow");
                expTime = server.timeToGrow();
            }
            let threads = loopsHackThreadsByServer[server.name] ?? 0;
            let loopRunning = loopingMode && threads > 0;
            let getStrAllocatedServer = () => `allocated server ` + (allocatedServer == null ? '(any server)' : `${allocatedServer.name} with ${formatRam(allocatedServer.ramAvailable())} free RAM`);
            //log(ns, `loopingMode: ${loopingMode} loopRunning: ${loopRunning} for ${server.name} (loop threads: ${loopsHackThreadsByServer[server.name]})`);
            if (!loopRunning) {
                if (await server.isXpFarming()) {
                    if (verbose && activeCycleTimeLeft < -50) // Warn about big misfires (sign of lag)
                        log(ns, `${logPrefix} ${server.name} FarmXP process is ` + (eta ? `more than ${formatDuration(-activeCycleTimeLeft)} overdue...` :
                            `still in progress from a prior run. ETA unknown, assuming '${expTool.name}' time: ${formatDuration(expTime)}`));
                    return eta ? (activeCycleTimeLeft > 0 ? activeCycleTimeLeft : 10 /* If we're overdue, sleep only 10 ms before checking again */) : expTime /* Have no ETA, sleep for expTime */;
                }
                threads = Math.floor(Number(((allocatedServer == null ? expTool.getMaxThreads() : allocatedServer.ramAvailable() / expTool.cost) * percentOfFreeRamToConsume).toPrecision(14)));
                if (threads == 0)
                    return log(ns, `${logPrefix} Cannot farm XP from ${server.name}, threads == 0 for ${getStrAllocatedServer()}`, false, toastLevel);
            }
            let growThreadsNeeded = 0, weakenThreadsNeeded = 0; // Used in advanced mode
            if (advancedMode) { // Need to keep server money above zero, and security at minimum to farm xp from hack();
                const effectiveHackThreads = Math.ceil(1 / server.percentageStolenPerHackThread()); // Only this many hack threads "count" for stealing/hardening. The rest get a 'free ride'
                if (!loopRunning && threads <= effectiveHackThreads) {
                    // We don't have enough ram for advanced XP grind (no hack threads would get a 'free ride'). Revert to simple weak/grow farming mode.
                    farmXpReentryLock[server.name] = false;
                    return await scheduleHackExpCycle(ns, server, percentOfFreeRamToConsume, verbose, false, allocatedServer, singleServer);
                }
                growThreadsNeeded = Math.ceil(effectiveHackThreads * recoveryThreadPadding); // To hack for money, server must have at least 1$ per thread that "counts" for the steal (threads required to steal 100%)
                const securityHardeningToCombat = Math.max(effectiveHackThreads * hackThreadHardening + growThreadsNeeded * growthThreadHardening, // Security that will be incurred hack() + grow() threads
                server.getSecurity() - server.getMinSecurity()); // If the current security level is higher than this, add enough weaken threads to correct it
                weakenThreadsNeeded = Math.ceil(securityHardeningToCombat / actualWeakenPotency() * recoveryThreadPadding);
                const priorThreads = threads;
                if (singleServer) // If set to only use a single server, free up the hack threads to make room for recovery threads on the same host
                    threads = Math.max(0, threads - Math.ceil((growThreadsNeeded + weakenThreadsNeeded) * 1.75 / expTool.cost)); // Make room for recovery threads
                else { // If not in single-server mode, but the remaining hosts on the network can't fit 4 sets of grow + weaken recovery threads needed, we similarily need to reduce hack threads until required recovery threads can fit
                    const recoveryTool = getTool('weak'); // Weak and grow take the same ram, so we can just use this
                    const threadsOnExpToolHost = (allocatedServer == null ? recoveryTool.getMaxThreads() : allocatedServer.ramAvailable() / recoveryTool.cost); // If we ran on the same host as expTool, how many threads would fit?
                    const globalThreads = getTool('weak').getMaxThreads(true); // How many threads would fit on the entire server?
                    const schedulableThreads = globalThreads - threadsOnExpToolHost; // Subtract thread we cannot schedule due to the expTool using that entire host
                    const missingThreads = growThreadsNeeded + weakenThreadsNeeded - schedulableThreads; // This is the number of threads we won't be able to schedule
                    if (missingThreads > 0) // Note, we have to free up a slightly different number of hack threads, because the RAM cost is different
                        threads = Math.max(0, threads - Math.ceil(missingThreads * 1.75 / expTool.cost));
                }
                // If after making room for recovery threads, we would be scheduling fewer hack threads than effective threads, there's no point in farming in this mode
                if (threads <= effectiveHackThreads) {
                    log(ns, `INFO: Cannot farm XP from ${server.name} on ${getStrAllocatedServer()} in advanced mode: Hack threads=${threads} after releasing ` +
                        `${priorThreads - threads} for ${growThreadsNeeded} grow threads and ${weakenThreadsNeeded} weaken threads required to counter ` +
                        `${effectiveHackThreads} effective hack threads. Reverting to basic XP farming mode.`);
                    farmXpReentryLock[server.name] = false;
                    return await scheduleHackExpCycle(ns, server, percentOfFreeRamToConsume, verbose, false, allocatedServer, singleServer);
                }
            }
            let now = Date.now();
            let scheduleTime = now + queueDelay;
            let msToCycleEnd = queueDelay + (loopingMode ? expTime * 4.0 : expTime);
            nextXpCycleEnd[server.name] = now + msToCycleEnd; // Store how many MS before when this server's next cycle is expected to end
            const allowLoop = advancedMode /*&& singleServer*/ && allTargetsPrepped; // Allow looping mode only once all targets are prepped
            //log(ns, `allowLoop: ${allowLoop} advancedMode: ${advancedMode} singleServer: ${singleServer} allTargetsPrepped: ${allTargetsPrepped}`);
            // Schedule the FarmXP threads first, ensuring that they are not split (if they our split, our hack threads above 'effectiveHackThreads' lose their free ride)
            let success = true;
            if (!loopRunning) { // In looping mode, we only schedule one FarmXp (hack) loop, so skip this if one is already running
                const farmXpArgs = [server.name, scheduleTime, expTime, "FarmXP", ...getFlagsArgs(expTool.shortName, server.name, allowLoop, true, false)];
                if (verbose)
                    log(ns, `Scheduling ${threads}x ${expTool.shortName} on ${allocatedServer?.name ?? "(any)"} targetting ${server.name}`);
                success = await arbitraryExecution(ns, expTool, threads, farmXpArgs, allocatedServer?.name);
            }
            if (success && allowLoop)
                loopsHackThreadsByServer[server.name] = threads;
            if (advancedMode) { // Need to keep server money above zero, and security at minimum to farm xp from hack();
                const weakDesiredFireTime = (scheduleTime + expTime * 2 / 3); //  Time this to resolve at 2/3 * time-to-hack after each hack fires
                let scheduleWeak = weakDesiredFireTime - server.timeToWeaken();
                const growDesiredFireTime = (scheduleTime + expTime * 1 / 3); // Time this to resolve at 1/3 * time-to-hack after each hack fires
                let scheduleGrow = growDesiredFireTime - server.timeToGrow(); // TODO: This first grow will run at increased security, so it will take longer to fire. How much longer?
                // Scheduled times might be negative, because "grow" / "weaken" take longer to run than "hack"
                // This is fine, it just means we'll have one hack misfire before recovery threads "catch up" to the loop
                while (scheduleWeak < queueDelay)
                    scheduleWeak += expTime;
                while (scheduleGrow < queueDelay)
                    scheduleGrow += expTime;
                // Hack runs 4 times per weaken, so in looping mode we need to schedule 4 weaken loops to keep up with one hack loop.
                do {
                    const allWeakLoopsScheduled = loopingMode && (loopsByServer_Weaken[server.name] ?? 0) >= 4;
                    //log(ns, `allowLoop: ${allowLoop} allWeakLoopsScheduled: ${allWeakLoopsScheduled} for ${server.name} (loops: ${loopsByServer_Weaken[server.name]})`);
                    if (allWeakLoopsScheduled)
                        break;
                    if (verbose)
                        log(ns, `Scheduling ${weakenThreadsNeeded}x weak on ${allocatedServer?.name ?? "(any)"} targetting ${server.name}`);
                    success &&= await arbitraryExecution(ns, getTool("weak"), weakenThreadsNeeded, [server.name, scheduleWeak, server.timeToWeaken(), "weakenForXp", ...getFlagsArgs("weak", server.name, allowLoop, true)], singleServer ? allocatedServer?.name : null, !singleServer);
                    if (success && allowLoop && !allWeakLoopsScheduled)
                        loopsByServer_Weaken[server.name] = 1 + (loopsByServer_Weaken[server.name] ?? 0);
                    if (verbose)
                        log(ns, `Looping ${weakenThreadsNeeded} x Weak starting in ${Math.round(scheduleWeak - now)}ms, ` +
                            `Tick: ${Math.round(msToCycleEnd)}ms on ${allocatedServer?.name ?? '(any server)'} targeting "${server.name}"`);
                    // The next loop (if any) we schedule needs to be offset by an additional +expTime
                    scheduleWeak += expTime;
                } while (loopingMode); // In looping mode, set up additional recovery loops
                // Schedule 4 grow loops to fire after each hack/weaken
                do {
                    const allGrowLoopsScheduled = loopingMode && (loopsByServer_Grow[server.name] ?? 0) >= 4;
                    //log(ns, `allowLoop: ${allowLoop} allGrowLoopsScheduled: ${allGrowLoopsScheduled} for ${server.name} (loops: ${loopsByServer_Grow[server.name]})`);
                    if (allGrowLoopsScheduled)
                        break;
                    if (verbose)
                        log(ns, `Scheduling ${growThreadsNeeded}x grow on ${allocatedServer?.name ?? "(any)"} targetting ${server.name}`);
                    success &&= await arbitraryExecution(ns, getTool("grow"), growThreadsNeeded, [server.name, scheduleGrow, server.timeToGrow(), "growForXp", ...getFlagsArgs("grow", server.name, allowLoop, true, false)], singleServer ? allocatedServer?.name : null, !singleServer);
                    if (success && allowLoop && !allGrowLoopsScheduled)
                        loopsByServer_Grow[server.name] = 1 + (loopsByServer_Grow[server.name] ?? 0);
                    if (verbose)
                        log(ns, `Looping ${growThreadsNeeded} x Grow starting in ${Math.round(scheduleGrow - now)}ms, ` +
                            `Tick: ${Math.round(msToCycleEnd)}ms on ${allocatedServer?.name ?? '(any server)'} targeting "${server.name}"`);
                    // The next loop (if any) we schedule needs to be offset by an additional +expTime
                    scheduleGrow += expTime;
                } while (loopingMode); // In looping mode, set up additional recovery loops
                //log(ns, `XP Farm ${server.name} money available is ${formatMoney(server.getMoney())} and security is ` +
                //    `${server.getSecurity().toPrecision(3)} of ${server.getMinSecurity().toPrecision(3)}`);
                //log(ns, `Planned start: Hack: ${Math.round(scheduleTime - now)} Grow: ${Math.round(scheduleGrow - now)} ` +
                //    `Weak: ${Math.round(scheduleWeak - now)} Tick: ${Math.round(msToCycleEnd)} Cycle: ${threads} / ${growThreadsNeeded} / ${weakenThreadsNeeded}`);
                if (verbose)
                    log(ns, `Exp Cycle: ${threads} x Hack in ${Math.round(scheduleTime - now + expTime)}ms, ` +
                        `${growThreadsNeeded} x Grow in ${Math.round((scheduleGrow - now + server.timeToGrow()) % msToCycleEnd)}ms, ` + // TODO: This "in ...ms" time seems messed up. Need a comment at least
                        `${weakenThreadsNeeded} x Weak in ${Math.round((scheduleWeak - now + server.timeToWeaken()) % msToCycleEnd)}ms, ` +
                        `Tick: ${Math.round(msToCycleEnd)}ms on ${allocatedServer?.name ?? '(any server)'} targeting "${server.name}"`);
            }
            else if (verbose)
                log(ns, `In ${formatDuration(msToCycleEnd)}, ${threads} ${expTool.shortName} threads will fire against ${server.name} on ${allocatedServer?.name ?? '(any server)'} (for Hack Exp)`);
            if (!success) { // If some aspect scheduling fails, we should try adjusting our future scheduling tactics to attempt to use less RAM
                if (singleServerLimit >= maxTargets && maxTargets > 1)
                    maxTargets--;
                else
                    singleServerLimit++;
            }
            // Note: Plan to wake up soon after our planned exp cycle has fired
            return success ? msToCycleEnd + 10 : false; // TODO: In advance mode, we can probably return a longer delay, since there's no need to wake up often in looping mode
        }
        finally {
            farmXpReentryLock[server.name] = false;
        }
    }
    /** Helper to kill a list of process ids
     * @param {NS} ns **/
    async function killProcessIds(ns, processIds) {
        return await runCommand(ns, `ns.args.forEach(ns.kill)`, '/Temp/kill-pids.js', processIds);
    }
    /** Ensure remote hosts execute the current worker code instead of stale files from an earlier hack.js version.
     * @param {NS} ns */
    async function syncHackToolsToWorkerHosts(ns) {
        const workerFiles = [...new Set([...hackTools.map(tool => tool.name), getFilePath('helpers.js')])];
        let syncedHosts = 0;
        for (const server of getAllServers()) {
            if (server.name == daemonHost || !server.hasRoot() || server.totalRam() <= 1.6)
                continue;
            if (await ns.scp(workerFiles, server.name, daemonHost ?? 'home')) {
                workerFiles.forEach(file => server._files?.add(file.startsWith('/') ? file.substring(1) : file));
                syncedHosts++;
            }
        }
        if (syncedHosts > 0)
            log(ns, `INFO: Synchronized ${workerFiles.length} hack worker file(s) to ${syncedHosts} rooted RAM host(s).`);
    }
    /** Kill batch workers from a previous hack.js instance before this instance starts scheduling.
     * @param {NS} ns
     * @param {string} reason */
    async function killExistingBatchWorkers(ns, reason) {
        const batchToolNames = new Set(hackTools.map(tool => tool.name.split('/').pop() ?? ''));
        const findStalePids = () => allHostNames.flatMap(hostName => processList(ns, hostName, false)
            .filter(process => batchToolNames.has(String(process.filename || '').split('/').pop() ?? '') &&
            String(process.args?.[3] || '').startsWith('Batch'))
            .map(process => process.pid));
        const killInChunks = async (processIds) => {
            const chunkSize = 1000;
            for (let offset = 0; offset < processIds.length; offset += chunkSize) {
                const killPid = await killProcessIds(ns, processIds.slice(offset, offset + chunkSize));
                await waitForProcessToComplete_Custom(ns, getHomeProcIsAlive(ns), killPid);
            }
        };
        const stalePids = findStalePids();
        if (stalePids.length === 0)
            return;
        log(ns, `INFO: Killing ${stalePids.length} stale remote batch worker(s) on ${reason} before scheduling new batches.`);
        await killInChunks(stalePids);
        await ns.sleep(100);
        psCache = {};
        const survivors = findStalePids();
        if (survivors.length > 0) {
            log(ns, `WARN: ${survivors.length} stale batch worker(s) survived the first cleanup pass; retrying.`, false, 'warning');
            await killInChunks(survivors);
            await ns.sleep(100);
            psCache = {};
        }
    }
    /** @param {Server} server **/
    function addServer(ns, server, verbose) {
        if (verbose)
            log(ns, `Adding a new server to all lists: ${server}`);
        _allServers.push(server);
        if (server.name == daemonHost)
            homeServer = server;
        resetServerSortCache(); // Reset the cached sorted lists of objects
    }
    function removeServerByName(ns, deletedHostName) {
        // Remove from the list of server names
        let findIndex = allHostNames.indexOf(deletedHostName);
        if (findIndex === -1)
            log(ns, `ERROR: Failed to find server with the name "${deletedHostName}" in the allHostNames list.`, true, 'error');
        else
            allHostNames.splice(findIndex, 1);
        // Remove from the list of server objects
        const arrAllServers = getAllServers();
        findIndex = arrAllServers.findIndex(s => s.name === deletedHostName);
        if (findIndex === -1)
            log(ns, `ERROR: Failed to find server by name "${deletedHostName}".`, true, 'error');
        else {
            arrAllServers.splice(findIndex, 1);
            log(ns, `"${deletedHostName}" was found at index ${findIndex} of servers and removed leaving ${arrAllServers.length} items.`);
        }
        resetServerSortCache(); // Reset the cached sorted lists of objects
    }
    // Helper to construct our server lists from a list of all host names
    async function buildServerList(ns, verbose = false) {
        // Get list of servers (i.e. all servers on first scan, or newly purchased servers on subsequent scans)
        let scanResult = await getNsDataThroughFile(ns, 'scanAllServers(ns)', null, null, null, null, null, null, parseStringArray);
        // Normal mode preserves hash production. Money-focus may explicitly spend this RAM on hacking income.
        if (!moneyFocus || preserveHacknetServers)
            scanResult = scanResult.filter(hostName => !isHacknetHostName(hostName));
        // Remove all servers we currently have added that are no longer being returned by the above query
        for (const hostName of allHostNames.filter(hostName => !scanResult.includes(hostName)))
            removeServerByName(ns, hostName);
        // Check if any of the servers are new to us
        const newServers = scanResult.filter(hostName => !allHostNames.includes(hostName));
        if (newServers.length == 0)
            return; // If not, we're done
        // Update our list of known hostnames
        allHostNames.push(...newServers);
        // Need to refresh static server info, since there are now new servers to gather information from
        await getStaticServerData(ns);
        // Construct server objects for each new server added
        for (const hostName of newServers)
            addServer(ns, new Server(ns, hostName), verbose);
    }
    /** @returns {Server[]} A list of all server objects */
    function getAllServers() { return _allServers; }
    /** @returns {Server} A list of all server objects */
    function getServerByName(hostname) {
        const findResult = getAllServers().find(s => s.name == hostname);
        // Below can be used for debugging, but generally we allow a failed attempt to find a server (at startup)
        // if (!findResult) throw new Error(`Failed to find server for "${hostname}" in list of servers: ${getAllServers().map(s => s.name)}`);
        return findResult;
    }
    // Note: We maintain copies of the list of servers, in different sort orders, to reduce re-sorting time on each iteration
    let _serverListByFreeRam;
    let _serverListByMaxRam;
    let _serverListByTargetOrder;
    const resetServerSortCache = () => _serverListByFreeRam = _serverListByMaxRam = _serverListByTargetOrder = undefined;
    /** @param {Server[]} toSort
     * @param {(a: Server, b: Server) => number} compareFn
     * @returns {Server[]} List sorted by the specified compare function */
    function _sortServersAndReturn(toSort, compareFn) {
        toSort.sort(compareFn);
        return toSort;
    }
    /** @returns {Server[]} Sorted by most free (available) ram to least */
    function getAllServersByFreeRam() {
        return _sortServersAndReturn(_serverListByFreeRam ??= getAllServers().slice(), function (a, b) {
            const ramDiff = b.ramAvailable() - a.ramAvailable();
            return ramDiff != 0.0 ? ramDiff : sortServerTieBreaker(a, b);
        });
    }
    /** @returns {Server[]} Sorted by most max ram to least */
    function getAllServersByMaxRam() {
        return _sortServersAndReturn(_serverListByMaxRam ??= getAllServers().slice(), function (a, b) {
            const ramDiff = b.totalRam() - a.totalRam();
            return ramDiff != 0.0 ? ramDiff : sortServerTieBreaker(a, b);
        });
    }
    /** Comparison function that breaks ties when sorting two servers
     * @param {Server} a
     * @param {Server} b
     * @returns {0|1|-1} */
    function sortServerTieBreaker(a, b) {
        // Sort servers by name, except daemon servers are sorted by their prefix
        return (a.name.startsWith(purchasedServersName) && b.name.startsWith(purchasedServersName)) ?
            (Number("1" + a.name.substring(purchasedServersName.length + 1)) - Number("1" + b.name.substring(purchasedServersName.length + 1))) :
            a.name.localeCompare(b.name); // Other servers, basic sort by name
    }
    /** @param {number} homeRam Current ram on the home server (if low, priorities change slightly)
     * @returns {Promise<Server[]>} Sorted in the order we should prioritize spending ram on targeting them (for hacking) */
    async function getAllServersByTargetOrder(homeRam) {
        _serverListByTargetOrder ??= getAllServers().slice(); // Take a fresh copy if not already cached
        // The check for whether a server is being targetted is async, so we must collect this info upfront before using in a sort function
        const dictIsTargeting = {};
        for (const server of _serverListByTargetOrder)
            dictIsTargeting[server.name] = await server.isTargeting();
        return _sortServersAndReturn(_serverListByTargetOrder, function (a, b) {
            const aShouldHack = a.shouldHack(), bShouldHack = b.shouldHack();
            if (aShouldHack != bShouldHack)
                return aShouldHack ? -1 : 1;
            if (!aShouldHack)
                return sortServerTieBreaker(a, b);
            if (a.canHack() != b.canHack())
                return a.canHack() ? -1 : 1; // Sort all hackable servers first
            // In xp-only mode, make the targeting order consist with the current cached "targetsByExp" order
            if (xpOnly) {
                let targetIdxA = targetsByExp.indexOf(a);
                let targetIdxB = targetsByExp.indexOf(b);
                if (targetIdxA != -1 || targetIdxB != -1) // If one or both are in the targetsByExp list, sort based on this
                    return targetIdxA == -1 ? 1 : targetIdxB == -1 ? -1 : targetIdxA < targetIdxB ? -1 : 1;
            }
            // In BN8 stocks are the main income; prep held targets before unheld ones.
            if (bitNodeN === 8 && a.canHack() && b.canHack()) {
                const aHeld = (stockBoosts.get(a.name) ?? 1) > 1, bHeld = (stockBoosts.get(b.name) ?? 1) > 1;
                if (aHeld !== bHeld)
                    return aHeld ? -1 : 1;
            }
            // Next, Sort already-prepped servers to the front (they can be hacked now)
            let aIsPrepped = (a.isPrepped() || dictIsTargeting[a.name]); // Assume that if we're targetting a server, it's prepped
            let bIsPrepped = (b.isPrepped() || dictIsTargeting[b.name]);
            if (aIsPrepped != bIsPrepped)
                return aIsPrepped ? -1 : 1;
            if (!a.canHack())
                return a.requiredHackLevel - b.requiredHackLevel; // Not-yet-hackable servers are sorted by lowest hack requirement (earliest unlock)
            //if (!a.isPrepped()) return a.timeToWeaken() - b.timeToWeaken(); // Unprepped servers are sorted by lowest time to weaken
            // To speed things along for new players starting BN 1.1, select targetes by lowest security
            if (homeRam == 8) {
                let lowestSec = a.getSecurity() - b.getSecurity();
                if (lowestSec != 0)
                    return lowestSec;
            }
            // For ready-to-hack servers, the sort order is based on money, RAM cost, and cycle time
            const aBoost = stockBoosts.get(a.name) ?? 1, bBoost = stockBoosts.get(b.name) ?? 1;
            let bestGains = bitNodeN === 8 && aBoost !== bBoost ? bBoost - aBoost :
                b.getMoneyPerRamSecond() * bBoost - a.getMoneyPerRamSecond() * aBoost;
            if (bestGains === 0 && stockPositions.length)
                bestGains = bBoost - aBoost; // Groups of prepped and un-prepped servers are sorted by most money/ram.second
            if (bestGains != 0)
                return bestGains;
            // In the unlikely event that two servers have the same gains, sort them alphabetically to ensure a stable sort
            return a.name.localeCompare(b.name);
        });
    }
    async function runCommand(ns, command, fileName = null, args = [], verbose = false, maxRetries = 5, retryDelayMs = 50, silent = false) {
        return await runCommand_Custom(ns, getFnRunViaNsExec(ns, daemonHost ?? 'home'), command, fileName, args, verbose, maxRetries, retryDelayMs, silent);
    }
    async function getNsDataThroughFile(ns, command, fName = null, args = null, verbose = null, maxRetries = null, retryDelayMs = null, silent = null, parseResult) {
        const host = daemonHost;
        if (host === null)
            throw new Error('The hacking scheduler has not selected its helper host yet.');
        const runViaNsExec = getFnRunViaNsExec(ns, host);
        if (parseResult)
            return await getNsDataThroughFile_Custom(ns, runViaNsExec, command, fName, args, verbose, maxRetries, retryDelayMs, silent, parseResult);
        return await getNsDataThroughFile_Custom(ns, runViaNsExec, command, fName, args, verbose, maxRetries, retryDelayMs, silent);
    }
    function getHomeProcIsAlive(ns) {
        return (pid) => processList(ns, daemonHost ?? 'home', false).some(p => p.pid === pid);
    }
    async function establishMultipliers(ns) {
        if (verbose)
            log(ns, "establishMultipliers");
        bitNodeMults = await tryGetBitNodeMultipliers_Custom(ns, getNsDataThroughFile);
        if (verbose)
            log(ns, `Bitnode mults:\n  ${Object.entries(bitNodeMults)
                //.filter(([, value]) => value != 1.0)
                .map(([key, value]) => `${key}: ${value}`).join('\n  ')}`);
    }
    class Tool {
        name;
        shortName;
        shouldRun;
        args;
        shouldTail;
        cost;
        ignoreReservedRam;
        isThreadSpreadingAllowed;
        runOptions;
        /** @param {({name: string; shortName: string; shouldRun: () => Promise<boolean>; args: string[]; shouldTail: boolean; threadSpreadingAllowed: boolean; ignoreReservedRam: boolean; minRamReq: number, runOptions: RunOptions; })} toolConfig
         * @param {Number} toolCost **/
        constructor(toolConfig, toolCost) {
            this.name = toolConfig.name;
            this.shortName = toolConfig.shortName;
            this.shouldTail = toolConfig.shouldTail ?? false;
            this.args = toolConfig.args || [];
            this.shouldRun = toolConfig.shouldRun ?? (() => Promise.resolve(true));
            // If tools use ram-dodging, they can specify their "real" minimum ram requirement to run without errors on some host
            this.cost = toolConfig.minRamReq ?? toolCost;
            // "Reserved ram" is reserved for helper scripts and ram-dodging. Tools can specify whether or not they ignore reserved ram during execution.
            this.ignoreReservedRam = toolConfig.ignoreReservedRam ?? false;
            // Whether, in general, it's save to spread threads for this tool around to different servers (overridden in some cases)
            this.isThreadSpreadingAllowed = toolConfig.threadSpreadingAllowed === true;
            // New option to control script RunOptions. By default, they are marked as temporary.
            this.runOptions = toolConfig.runOptions ?? { temporary: true };
        }
        /** @param {Server} server
         * @returns {Promise<boolean>} true if the server has a copy of this tool. */
        async existsOnHost(server) {
            return await server.hasFile(this.name);
        }
        /** @param {Server} server
         * @returns {Promise<boolean>} true if the server has this tool and enough ram to run it. */
        async canRun(server) {
            return await server.hasFile(this.name) && server.ramAvailable(this.ignoreReservedRam) >= this.cost;
        }
        ;
        /** @param {boolean} allowSplitting - Whether max threads is computed across the largest server, or all servers (defaults to this.isThreadSpreadingAllowed)
         * @returns {number} The maximum number of threads we can run this tool with given the ram present. */
        getMaxThreads(allowSplitting) {
            if (allowSplitting === undefined)
                allowSplitting = this.isThreadSpreadingAllowed;
            // analyzes the servers array and figures about how many threads can be spooled up across all of them.
            let maxThreads = 0;
            for (const server of getAllServersByFreeRam().filter(s => s.hasRoot())) {
                // Note: To be conservative, we allow double imprecision to cause this floor() to return one less than should be possible,
                //       because the game likely doesn't account for this imprecision (e.g. let 1.9999999999999998 return 1 rather than 2)
                let serverRamAvailable = server.ramAvailable(this.ignoreReservedRam);
                // HACK: Temp script firing before the script gets scheduled can cause further available home ram reduction, don't promise as much from home
                // TODO: Revise this hack, it is technically messing further with the "servers by free ram" sort order. Perhaps an alternative to this approach
                //       is that the scheduler should not be so strict about home reserved ram enforcement if we use thread spreading and save scheduling on home for last?
                if (server.name == "home" && !this.ignoreReservedRam)
                    serverRamAvailable -= homeReservedRam; // Note: Effectively doubles home reserved RAM in cases where we plan to consume all available RAM
                const threadsHere = Math.max(0, Math.floor(serverRamAvailable / this.cost));
                //log(server.ns, `INFO: Can fit ${threadsHere} threads of ${this.shortName} on ${server.name} (ignoreReserve: ${this.ignoreReservedRam})`)
                if (!allowSplitting)
                    return threadsHere;
                maxThreads += threadsHere;
            }
            return maxThreads;
        }
    }
    /** @param {NS} ns
     * @param {({name: string; shortName: string; shouldRun: () => Promise<boolean>; args: string[]; shouldTail: boolean; threadSpreadingAllowed: boolean; ignoreReservedRam: boolean; minRamReq: number, runOptions: RunOptions; })[]} allTools **/
    async function buildToolkit(ns, allTools) {
        if (verbose)
            log(ns, "buildToolkit");
        // Fix the file path for each tool if this script was cloned to a sub-directory
        allTools.forEach(script => script.name = getFilePath(script.name));
        // Get the cost (RAM) of each tool from the API
        const toolCosts = await getNsDataThroughFile(ns, `Object.fromEntries(ns.args.map(s => [s, ns.getScriptRam(s, 'home')]))`, '/Temp/script-costs.txt', allTools.map(t => t.name), null, null, null, null, parseNumberRecord);
        // Construct a Tool class instance for each configured item
        const toolsTyped = allTools.map(toolConfig => {
            const cost = toolCosts[toolConfig.name];
            if (cost === undefined)
                throw new Error(`The dynamic RAM result omitted ${toolConfig.name}.`);
            return new Tool(toolConfig, cost);
        });
        toolsByShortName = Object.fromEntries(toolsTyped.map(tool => [tool.shortName || hashToolDefinition(tool), tool]));
        await updatePortCrackers(ns);
        return toolsTyped;
    }
    /** @returns {string} */
    const hashToolDefinition = (s) => String(hashCode(s.name + (s.args?.toString() || '')));
    /** @returns {Tool} */
    function getTool(s) {
        //return tools.find(t => t.shortName == (s.shortName || s) || hashToolDefinition(t) == hashToolDefinition(s))
        const tool = typeof s === 'string'
            ? toolsByShortName[s] ?? hackTools.find(candidate => candidate.name === s)
            : toolsByShortName[s.shortName || hashToolDefinition(s)] ?? hackTools.find(candidate => hashToolDefinition(candidate) === hashToolDefinition(s));
        if (!tool)
            throw new Error(`The hacking tool ${typeof s === 'string' ? s : s.name} was not found.`);
        return tool;
    }
    const crackNames = ["BruteSSH.exe", "FTPCrack.exe", "relaySMTP.exe", "HTTPWorm.exe", "SQLInject.exe"];
    let ownedCracks = [];
    /** Determine which port crackers we own
     * @param {NS} ns */
    async function updatePortCrackers(ns) {
        const owned = await filesExist(ns, crackNames);
        ownedCracks = crackNames.filter((s, i) => owned[i]);
    }
    // script entry point
    /** @param {NS} ns **/
    async function startup_withRetries(ns) {
        let startupAttempts = 0;
        while (startupAttempts++ <= 5) {
            try {
                await startup(ns);
            }
            catch (err) {
                if (startupAttempts == 5)
                    log(ns, `ERROR: daemon.js Keeps catching a fatal error during startup: ${getErrorInfo(err)}`, true, 'error');
                else {
                    log(ns, `WARN: daemon.js Caught an error during startup: ${getErrorInfo(err)}` +
                        `\nWill try again (attempt ${startupAttempts} of 5)`, false, 'warning');
                    await ns.sleep(5000);
                }
            }
        }
    }
    // Start daemon.js
    await startup_withRetries(ns);
}
import { automatedProfitReportFile } from './profit-analysis-policy.js';

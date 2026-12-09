import type { NS } from '@ns';
import { writeBenchmark } from './benchmark-policy.js';
import { readPolicyOverrides, isScriptDisabledByOverrides } from './policy-overrides.js';
import { cloudSpendingRevision, getTrackedCloudSpend, refreshCloudSpending, remainingCloudBudget, currentIncome, incomePurchaseCap, remainingIncomeBudget, homeShareLeaseFile, activeDirectRepTarget, homeSharePlan, readSleeveFunding } from './infrastructure-policy.js';
import { automatedProfitReportFile } from './profit-analysis-policy.js';
import { hackTargetsFile, pickHashBoostServer } from './hack-schedule-policy.js';
import { progressionHomeRamFloor, hackRunnerHomeRamFloor, workForFactionsHomeSlot } from './victory-policy.js';
// INFRASTRUCTURE-ECONOMY-V1
import {
    formatMoney, formatRam, formatDuration,
    hashCode, disableLogs, log, getFilePath, getConfiguration,
    getNsDataThroughFile_Custom, runCommand_Custom, waitForProcessToComplete_Custom,
    tryGetBitNodeMultipliers_Custom, getActiveSourceFiles_Custom,
    getFnRunViaNsExec, tail, autoRetry, getErrorInfo, getStocksValue
} from './helpers.js'


// These parameters are meant to let you tweak the script's behaviour from the command line (without altering source code)
type DaemonOptions = NonNullable<ReturnType<typeof getConfiguration<typeof argsSchema>>>;
let options!: DaemonOptions;
type BitNodeMultipliers = ReturnType<NS['getBitNodeMultipliers']>;
type Player = { skills: Partial<Record<'hacking' | 'strength' | 'defense' | 'dexterity' | 'agility', number>>; factions: string[] };
type IncomeSources = NonNullable<Parameters<typeof remainingCloudBudget>[0]>;
type MoneySources = { sinceInstall: IncomeSources };
type ProcessInfo = ReturnType<NS['ps']>[number];
type ScriptArg = string | number | boolean;
function isScriptArg(value: unknown): value is ScriptArg { return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'; }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function decodeScriptArgs(value: unknown): ScriptArg[] { if (!Array.isArray(value) || !value.every(isScriptArg)) throw new Error('Tool arguments must be an array of supported script values.'); return value; }
function decodeStringList(value: unknown): string[] { if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) throw new Error('Query did not return a string list.'); return value; }
function decodeNumberRecord(value: unknown, label: string): Record<string, number> { if (!isRecord(value)) throw new Error(`${label} returned invalid numeric data.`); const result: Record<string, number> = {}; for (const [key, item] of Object.entries(value)) { if (typeof item !== 'number') throw new Error(`${label} returned invalid numeric data.`); result[key] = item; } return result; }
function requireBoolean(value: unknown, label: string): boolean { if (typeof value !== 'boolean') throw new Error(`${label} was not boolean.`); return value; }
function requireMoneySources(value: unknown): MoneySources {
    if (!isRecord(value) || !isRecord(value['sinceInstall'])) throw new Error('Money source query returned invalid data.');
    const source = value['sinceInstall'];
    const amount = (key: string): number => { const value = source[key]; return typeof value === 'number' ? value : 0; };
    // hacknet_expenses must survive: the per-install Hacknet budget subtracts it. Dropping it gave every 28 s run a fresh 1%-of-cash cap.
    return { sinceInstall: { hacking: amount('hacking'), total: amount('total'), servers: amount('servers'), casino: amount('casino'), darknet: amount('darknet'), infiltration: amount('infiltration'), hacknet_expenses: amount('hacknet_expenses') } };
}
function requireProfitInfo(value: unknown): Record<string, { hostname: string; gainRate: number; expRate: number }> {
    if (!Array.isArray(value)) throw new Error('Hack analysis returned invalid data.');
    const parsed: Record<string, { hostname: string; gainRate: number; expRate: number }> = {};
    for (const row of value) {
        if (!isRecord(row) || typeof row['hostname'] !== 'string' || typeof row['gainRate'] !== 'number' || typeof row['expRate'] !== 'number') throw new Error('Hack analysis row has invalid data.');
        parsed[row['hostname']] = { hostname: row['hostname'], gainRate: row['gainRate'], expRate: row['expRate'] };
    }
    return parsed;
}
function requirePlayer(value: unknown): Player {
    if (!isRecord(value) || !isRecord(value['skills']) || !Array.isArray(value['factions']) || !value['factions'].every(item => typeof item === 'string')) throw new Error('Player query returned an invalid shape.');
    const skillKeys = ['hacking', 'strength', 'defense', 'dexterity', 'agility'] as const;
    const skills: Player['skills'] = {};
    for (const key of skillKeys) { const skill = value['skills'][key]; if (typeof skill === 'number') skills[key] = skill; }
    return { skills, factions: value['factions'] };
}
type ResetMetadata = { currentNode: number; lastAugReset: number; lastNodeReset?: number };
type CurrentWork = { type?: string; factionName?: string } | null;
function requireCurrentWork(value: unknown): CurrentWork { if (!isRecord(value)) return null; const type = value['type']; const factionName = value['factionName']; return typeof type === 'string' ? { type, ...(typeof factionName === 'string' ? { factionName } : {}) } : {}; }
function requireHacknetHashStatus(value: unknown): { nodes: number; hashes: number; capacity: number; unavailable?: boolean } { if (!isRecord(value) || typeof value['nodes'] !== 'number' || typeof value['hashes'] !== 'number' || typeof value['capacity'] !== 'number') throw new Error('Hacknet status query returned invalid data.'); return { nodes: value['nodes'], hashes: value['hashes'], capacity: value['capacity'], ...(value['unavailable'] === true ? { unavailable: true } : {}) }; }
function requireResetMetadata(value: unknown): ResetMetadata {
    if (!isRecord(value) || typeof value['currentNode'] !== 'number' || typeof value['lastAugReset'] !== 'number') throw new Error('Reset info query returned an invalid shape.');
    return { currentNode: value['currentNode'], lastAugReset: value['lastAugReset'], ...(typeof value['lastNodeReset'] === 'number' ? { lastNodeReset: value['lastNodeReset'] } : {}) };
}
type ToolRunOptions = Extract<Parameters<NS['exec']>[2], object>;
type ToolConfig = { name: string; shortName?: string | undefined; shouldRun?: (() => unknown) | undefined; args?: unknown; shouldTail?: boolean | undefined; threadSpreadingAllowed?: boolean | undefined; ignoreReservedRam?: boolean | undefined; minRamReq?: number | undefined; runOptions?: ToolRunOptions | undefined; restartOnArgsChange?: boolean | undefined; relaunchIfExited?: boolean | undefined; cooldownMs?: number | undefined; tailLayout?: { x?: number; y?: number; width?: number; height?: number } | 'work' | undefined; interval?: number | undefined; isLaunched?: boolean | undefined; lastRun?: number | undefined; lastLaunchAttempt?: number | undefined; lastTailedPid?: number | undefined; lastLaunchErrorAt?: number | undefined; cost?: number | undefined; };
const bladeburnerJoinStatRequirement = 100;
const argsSchema = [
    // Behaviour-changing flags
    ['spend-hashes-for-money-when-under', 10E6], // (Default 10m) Convert 4 hashes to money whenever we're below this amount
    ['disable-spend-hashes', false], // An easy way to set the above to a very large negative number, thus never spending hashes for Money

    ['disable-hybrid-rolling', false], // Revert rolling admission while keeping hybrid allocation.
    ['disable-hybrid-allocation', false], // Restore legacy single-mode hacking scheduler.
    ['xp-only', false], // Focus on a strategy that produces the most hack EXP rather than money
    ['money-focus', false], // Relay to hack.js to prioritize money and skip hack-XP kickstarts.
    ['initial-study-time', 10], // Seconds. Set to 0 to not do any studying at startup. By default, if early in an augmentation, will start with a little study to boost hack XP
    ['initial-hack-xp-time', 10], // Seconds. Set to 0 to not do any hack-xp grinding at startup. By default, if early in an augmentation, will start with a little study to boost hack XP
    ['money-focus-max-loop-time', 5000], // Relay to hack.js for a larger money-focus scheduling pass budget.
    ['money-focus-cycle-window-multiplier', 4], // Relay to hack.js for a bounded continuous money-focus batch pipeline.
    ['money-focus-min-batches', 400], // Relay to hack.js for the best stabilized income/worker-overhead balance.
    ['money-focus-initial-batches', 400], // Limit the initial per-target scheduling burst.
    ['money-focus-max-top-up-batches-per-target', 50], // Bound rolling refill work per target and pass.
    ['money-focus-spare-xp-utilization', 0.85], // Fill safe residual RAM with weaken XP after money pipelines are healthy.
    ['preserve-hacknet-servers', false], // Keep Hacknet server RAM free for hash production instead of money-focus batch workers.
    ['money-focus-cycle-timing-delay', 100], // Relay to hack.js for high-throughput money-focus batch spacing.

    ['home-faction-share-fraction', 0.05], // Home RAM allocated to sharing during direct faction reputation work.
    ['reserved-ram', 32], // Keep this much home RAM free when scheduling hack/grow/weaken cycles on home.
    ['double-reserve-threshold', 512], // in GB of RAM. Double our home RAM reserve once there is this much home max RAM.

    ['tail-windows', false], // Open tail windows for helper scripts. Disabled by default; pass --tail-windows to opt in.
    ['tail-go', false], // Open a tail window for go.js when it is launched
    ['work-tail-x', -1], // Optional x position for the work-for-factions.js tail window.
    ['work-tail-y', -1], // Optional y position for the work-for-factions.js tail window.
    ['work-tail-width', -1], // Optional width for the work-for-factions.js tail window.
    ['work-tail-height', -1], // Optional height for the work-for-factions.js tail window.

    ['autopilot-mode', false], // Let daemon own background automation launches requested by autopilot.js.
    ['singularity-confirmed', false], // Autopilot already verified Singularity access; avoid source-file false negatives for automation gating.
    ['casino-complete', false], // Casino bootstrap is complete, so daemon may launch post-casino automation.
    ['cashroot-priority', false], // Prioritize Sector-12/CashRoot before generic faction/crime work.
    ['bn3-first-install', false], // Prioritize faction work before hacking helpers until BN3 gets its first non-NeuroFlux install.
    ['disable-casino', false], // Relay autopilot casino setting for helper args that protect casino seed money.
    ['disable-corporation', false], // Disable corporation automation launch in autopilot mode.
    ['disable-darknet', false], // Disable darknet automation launch in autopilot mode.
    ['disable-grafting', false], // Disable grafting automation launch in autopilot mode.
    ['disable-rush-gangs', false], // Disable rush-gang work-for-factions mode in autopilot mode.
    ['disable-bladeburner', false], // Relay autopilot bladeburner disablement to managed helpers.
    ['cross-city-background-training', true], // Let work-for-factions start gym training in one city and then travel elsewhere for infiltration.
    ['disable-cross-city-background-training', false], // Disable cross-city background gym training.
    ['late-netburners', false], // Enable late-game Netburners/hacknet faction mode.
    ['late-company-work', false], // Enable late-game company faction work mode.
    ['force-stock-liquidate', false], // Autopilot requested a one-shot stock liquidation via stockmaster.js.
    ['stock-cash-frac', 0.1], // stockmaster --fracH in autopilot mode.
    ['stock-buy-frac', 0.4], // stockmaster --fracB in autopilot mode.
    ['bn10-sleeve-reserve', 0], // Reserve target for BN10 Covenant sleeves/memory.
    ['critical-home-ram-reserve', 0], // Extra home RAM to preserve for high-level orchestration helpers.
    ['time-before-boosting-best-hack-server', 900000], // Delay before spending hashes on the best hack-income server.
    ['spend-hashes-on-server-hacking-threshold', 0.1], // Minimum hack income rate to spend hashes boosting the best server.

    ['enable-hacknet-upgrade-manager', false], // By default, do not auto-launch hacknet-upgrade-manager.js from daemon/autopilot.
    ['disable-script', []], // The names of scripts that you do not want run by our scheduler
    ['run-script', []], // The names of additional scripts that you want daemon to run on home

    ['infrastructure-cash-fraction', 0.01], // Automatic small purchases, per live cash quote.
    ['cloud-income-fraction', 0.10], // Per-purchase limit as fraction of current augmentation-cycle income.
    ['hacknet-income-fraction', 0.001], // Per-run Hacknet budget as fraction of current augmentation-cycle income.
    ['max-purchased-server-spend', 0.25], // Percentage of total hack income earnings we're willing to re-invest in new hosts (extra RAM in the current aug only)

    // Batch script fine-tuning flags
    ['initial-max-targets', undefined], // Initial number of servers to target / prep (default is 2 + 1 for every 500 TB of RAM on the network)
    ['cycle-timing-delay', 4000], // (ms) Length of a hack cycle. The smaller this is, the more batches (HWGW) we can schedule before the first cycle fires, but the greater the chance of a misfire
    ['queue-delay', 1000], // (ms) Delay before the first script begins, to give time for all scripts to be scheduled
    ['money-focus-queue-delay', 5000], // Relay extra scheduling headroom for high-density money-focus batches.
    ['recovery-thread-padding', 1], // Multiply the number of grow/weaken threads needed by this amount to automatically recover more quickly from misfires.
    ['max-batches', 40], // Maximum overlapping cycles to schedule in advance. Note that once scheduled, we must wait for all batches to complete before we can schedule mor
    ['money-focus-max-batches', 1200], // Relay to hack.js for higher money-focus batch density.
    ['max-steal-percentage', 0.75], // Don't steal more than this in case something goes wrong with timing or scheduling, it's hard to recover frome
    ['money-focus-max-steal-percentage', 0.98], // Relay to hack.js for higher money-focus steal cap.

    ['looping-mode', false], // Set to true to attempt to schedule perpetually-looping tasks.

    // Special-situation flags
    ['i', false], // Farm intelligence with manual hack.

    // Debugging flags
    ['silent-misfires', false], // Instruct remote scripts not to alert when they misfire
    ['no-tail-windows', false], // Legacy explicit suppression flag. Tail windows are already disabled by default unless --tail-windows is passed.
    ['hack-only', false], // Do nothing but hack, no prepping (drains servers to 0 money, if you want to do that for some reason)
    ['verbose', false], // Detailed logs about batch scheduling / tuning
    ['run-once', false], // Good for debugging, run the main targeting loop once then stop, with some extra logs
] as const;

const hackForwardedOptionNames = new Set([
    'disable-hybrid-rolling', 'disable-hybrid-allocation', 'xp-only', 'money-focus', 'initial-study-time', 'initial-hack-xp-time', 'money-focus-max-loop-time',
    'money-focus-cycle-window-multiplier', 'money-focus-min-batches', 'money-focus-initial-batches',
    'money-focus-max-top-up-batches-per-target', 'money-focus-spare-xp-utilization', 'preserve-hacknet-servers', 'money-focus-cycle-timing-delay',
    'reserved-ram', 'double-reserve-threshold',
    'initial-max-targets', 'cycle-timing-delay', 'queue-delay', 'money-focus-queue-delay', 'recovery-thread-padding',
    'max-batches', 'money-focus-max-batches', 'max-steal-percentage', 'money-focus-max-steal-percentage', 'looping-mode',
    'i', 'silent-misfires', 'no-tail-windows', 'hack-only', 'verbose', 'run-once',
]);

function getHackArgs(rawArgs: unknown[]): ScriptArg[] {
    const forwarded: ScriptArg[] = [];
    for (let i = 0; i < rawArgs.length; i++) {
        const arg = rawArgs[i];
        if (typeof arg !== 'string' || !arg.startsWith('-'))
            continue;
        const optionName = arg.replace(/^-+/, '');
        if (!hackForwardedOptionNames.has(optionName))
            continue;
        forwarded.push(arg);
        if (i + 1 < rawArgs.length) {
            const nextArg = rawArgs[i + 1];
            if (!isScriptArg(nextArg)) continue;
            if (typeof nextArg !== 'string' || !nextArg.startsWith('-')) { const forwardedArg = rawArgs[++i]; if (isScriptArg(forwardedArg)) forwarded.push(forwardedArg); }
        }
    }
    return forwarded;
}

function setOrReplaceArg(args: unknown[], flag: string, value: ScriptArg): ScriptArg[] {
    const normalized = flag.startsWith("--") ? flag : `--${flag}`;
    const result: ScriptArg[] = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] == normalized) {
            if (i + 1 < args.length) {
                const nextArg = args[i + 1];
                if (typeof nextArg !== 'string' || !nextArg.startsWith('-')) i++;
            }
            continue;
        }
        const currentArg = args[i];
        if (isScriptArg(currentArg)) result.push(currentArg);
    }
    result.push(normalized, value);
    return result;
}

export function autocomplete(data: { flags: (schema: readonly (readonly [string, unknown])[]) => void; scripts: string[] }, args: unknown[]): string[] {
    data.flags(argsSchema);
    const lastFlag = args.length > 1 ? args[args.length - 2] : null;
    if (lastFlag == "--disable-script" || lastFlag == "--run-script")
        return data.scripts;
    return [];
}

// script entry point
/** @param {NS} ns **/
export async function main(ns: NS) {
    // --- CONSTANTS ---
    // The name given to purchased servers (should match what's in host-manager.js)
    const purchasedServersName = "daemon";
    // The name of the server to try running scripts on if home RAM is <= 16GB (early BN1)
    const backupServerName = 'harakiri-sushi'; // Somewhat arbitrarily chosen. It's one of several servers with 16GB which requires no open ports to crack.
    const corporationSelfFundingCost = 150e9;
    const getPriorityHomeRam = () => Math.max(
        progressionHomeRamFloor(['autopilot.js','daemon.js','faction-manager.js'].map(name=>ns.getScriptRam(getFilePath(name),'home')),Math.max(12,homeReservedRam||0)),
        getHackRunnerHomeRamFloor());
    const getHackRunnerHomeRamFloor = () => {
        const hackRunner = asynchronousHelpers?.find(tool => tool.name === "hack.js");
        if (!hackRunner || daemonHost !== "home") return 0;
        return hackRunnerHomeRamFloor({
            running: whichServerIsRunning(ns, hackRunner.name, false)[0] != null,
            homeMaxRam: ns.getServerMaxRam("home"), homeUsedRam: ns.getServerUsedRam("home"),
            hackRam: ns.getScriptRam(getFilePath("hack.js"), "home"), reserve: homeReservedRam });
    };
    const helperBurstRam = {
        stats: 3.6,
        go: 20.2,
        contractor: 14.2,
        ramManager: 6.6,
        factionManager: 6.6,
        workForFactions: 16.6,
    };
    const helperReservePadding = 4;

    // --- VARS ---
    // DISCLAIMER: Take any values you see assigned here with a grain of salt. Due to oddities in how Bitburner runs scripts,
    // global state can be shared between multiple instances of the same script. As such, many of these values must
    // be reset in the main method of this script (and if they aren't it's likely to manifest as a bug.)

    let loopInterval = 1000; //ms
    let nextPeriodicLaunchAt = 0;
    let periodicCursor = 0;
    // Allows some home ram to be reserved for ad-hoc terminal script running and when home is explicitly set as the "preferred server" for starting a helper
    let homeReservedRam = 0; // (Set in command line args)
    let lastHomeShareCheck = 0, lastHomeShareSignature = "";

    let allHostNames: string[] = []; // simple name array of servers that have been discovered
    let _allServers: Server[] = []; // Array of Server objects - our internal model of servers for hacking
    let homeServer: Server | null = null; // Quick access to the home server object.
    // Lists of tools (external scripts) run
    let asynchronousHelpers: ToolConfig[] = [];
    let periodicScripts: ToolConfig[] = [];
    // Helper dict for remembering the names and costs of the scripts we use the most
    let toolsByShortName: Record<string, Tool> = {}; // Dictionary of tools keyed by tool short name
    let allHelpersRunning = false; // Tracks whether all long-lived helper scripts have been launched
    let studying = false; // Whether we're currently studying
    let focusReservedUntil = 0; // While hack.js does initial study/XP, don't launch focus-stealing helpers.
    let openTailWindows = false;

    // Command line Flags
    let xpOnly = false; // --xp-only command line arg - focus on a strategy that produces the most hack EXP rather than money
    let verbose = false; // --verbose command line arg - Detailed logs about batch scheduling / tuning
    let runOnce = false; // --run-once command line arg - Good for debugging, run the main targeting loop once then stop
    let loopingMode = false;

    let daemonHost: string | null = null; // the name of the host of this daemon, so we don't have to call the function more than once.
    let dictSourceFiles: Record<number, number> = {}; // Available source files
    let bitNodeMults!: BitNodeMultipliers;
    let benchmarkResetInfo: ResetMetadata | null = null;
    let bitNodeN = 1; // The bitnode we're in
    let haveTixApi = false, have4sApi = false; // Whether we have WSE API accesses
    let _cachedPlayerInfo: Player | undefined = undefined; // stores multipliers for player abilities and other player info
    let moneySources: MoneySources | undefined = undefined; // Cache of player income/expenses by category
    let playerInGang = false;
    let corporationLaunchGateStatus: { hasCorporation: boolean; playerMoney: number; stockValue: number; netWorth: number } | null = null;
    let corporationLaunchGateStatusTime = 0;
    let lastBn3CorpAdmission = 0, lastCorpSnapshot = 0, directCorpFailures = 0;
    const corpLeaseFile = '/Temp/corporation-home-lease.txt';
    let hacknetHashStatus: { nodes: number; hashes: number; capacity: number; unavailable?: boolean } | null = null;
    let hacknetHashStatusTime = 0;

    // Property to avoid log churn if our status hasn't changed since the last loop
    let lastUpdate = "";
    let lastUpdateTime = Date.now();

    /** Ram-dodge getting updated player info.
     * @param {NS} ns
     * @returns {Promise<Player>} */
    async function getPlayerInfo(ns: NS) {
        // return _cachedPlayerInfo = ns.getPlayer();
        return _cachedPlayerInfo = requirePlayer(await getNsDataThroughFile(ns, `ns.getPlayer()`));
    }

    function playerHackSkill() { return _cachedPlayerInfo?.skills.hacking ?? 0; }

    /** @param {NS} ns
     * @returns {Promise<{ type: "COMPANY"|"FACTION"|"CLASS"|"CRIME", cyclesWorked: number, crimeType: string, classType: string, location: string, companyName: string, factionName: string, factionWorkType: string }>} */
    async function getCurrentWorkInfo(ns: NS) {
        return requireCurrentWork(await getNsDataThroughFile(ns, 'ns.singularity.getCurrentWork()'));
    }

    /** Helper to check if a file exists.
     * A helper is used so that we have the option of exploring alternative implementations that cost less/no RAM.
     * @param {NS} ns
     * @returns {Promise<boolean>} */
    async function doesFileExist(ns: NS, fileName: string, hostname: string | undefined = undefined) {
        // Fast (and free) - for local files, try to read the file and ensure it's not empty
        hostname ??= daemonHost ?? undefined;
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
    async function filesExist(ns: NS, fileNames: string[], hostname: string | undefined = undefined) {
        return await getNsDataThroughFile(ns, `ns.args.slice(1).map(f => ns.fileExists(f, ns.args[0]))`,
            '/Temp/files-exist.txt', [hostname ?? daemonHost, ...fileNames])
    }

    let psCache: Record<string, ProcessInfo[]> = {};
    /** PS can get expensive, and we use it a lot so we cache this for the duration of a loop
     * @param {NS} ns
     * @param {string} serverName
     * @returns {ProcessInfo[]} All processes running on this server. */
    function processList(ns: NS, serverName: string, canUseCache = true): ProcessInfo[] {
        let psResult: ProcessInfo[] | undefined = undefined;
        if (canUseCache)
            psResult = psCache[serverName];
        // Note: We experimented with ram-dodging `ps`, but there's so much data involed that serializing/deserializing generates a lot of latency
        //psResult ??= await getNsDataThroughFile(ns, 'ns.ps(ns.args[0])', null, [serverName]));
        psResult ??= psCache[serverName] = ns.ps(serverName);
        return psResult;
    }

    /** Get the players own money
     * @param {NS} ns
     * @returns {number} */
    function getPlayerMoney(ns: NS) {
        return ns.getServerMoneyAvailable("home");
    }

    function getManagedHelperBurstReserve(ns: NS): number {
        const homeMaxRam = ns.getServerMaxRam("home");
        const requirements = [];
        if (homeMaxRam >= 64) {
            requirements.push(helperBurstRam.stats, helperBurstRam.contractor, helperBurstRam.ramManager);
            requirements.push(helperBurstRam.go);
        }
        if (options?.['singularity-confirmed'] || 4 in dictSourceFiles) {
            requirements.push(helperBurstRam.factionManager, helperBurstRam.workForFactions);
            // Parent and worker coexist; use compiled costs (which vary with SF4).
            if(homeMaxRam>=128){
                const workerRam=Math.max(0,...["intelligence-harvest.js","soa-surplus.js","stockmaster.js"].map(p=>ns.getScriptRam(getFilePath(p),"home")));
                const parentRam=Math.max(helperBurstRam.factionManager,ns.getScriptRam(getFilePath("faction-manager.js"),"home"));
                if(workerRam>0)requirements.push(parentRam+workerRam);
            }
        }
        const largestBurst = Math.max(0, ...requirements);
        const practicalFloor = homeMaxRam >= 64 ? 32 : 0;
        return Math.max(practicalFloor, largestBurst + helperReservePadding);
    }

    function refreshHomeReservedRam(ns: NS) {
        const homeMaxRam = ns.getServerMaxRam("home");
        const requestedReserve = Math.max(options?.['reserved-ram'] ?? 0, options?.['critical-home-ram-reserve'] ?? 0);
        homeReservedRam = Math.min(homeMaxRam, Math.max(requestedReserve, getManagedHelperBurstReserve(ns)));
    }

    function darknetPendingHomeRam(ns: NS) {
        const running = new Set(
            ns.ps("home").map(p => p.filename.split("/").pop())
        );

        let ram = 0;

        for (const file of ["Tasks/darknet-manager.js", "darknet.js"]) {
            const cost = ns.getScriptRam(getFilePath(file), "home");

            if (!(cost > 0)) return Infinity;

            if (!running.has(file.split("/").pop()))
                ram += cost;
        }

        return ram;
    }

    async function reconcileHomeFactionShare(ns: NS): Promise<void> {
        if(daemonHost!=="home"||Date.now()-lastHomeShareCheck<10000)return;
        lastHomeShareCheck=Date.now();
        const file=getFilePath("share-home-worker.js"), tag="--home-faction-lease";
        const processes=ns.ps("home").filter(p=>p.filename===file);
        const managed=processes.filter(p=>p.args.includes(tag));
        const stopManaged=()=>{for(const p of managed)ns.kill(p.pid);};
        const release=()=>{stopManaged();if(ns.fileExists(homeShareLeaseFile,"home"))ns.rm(homeShareLeaseFile,"home");};
        let target=null;
        try{target=JSON.parse(ns.read("/Temp/work-for-factions-rep-target.txt")||"null");}catch{}
        const fraction=Number(options['home-faction-share-fraction']);
        if(!(fraction>0)||options['money-focus']||isScriptDisabled(file)||!activeDirectRepTarget(target,Date.now())){
            release();lastHomeShareSignature="";return;
        }
        // Check actual player focus, not just the worker's most recent requested activity.
        let work=null;
        try{work=await getCurrentWorkInfo(ns);}catch{}
        if(work?.type!=="FACTION"||work.factionName!==target.factionName){
            release();lastHomeShareSignature="";return;
        }
        const workerRam=ns.getScriptRam(file,"home"),homeRam=ns.getServerMaxRam("home");
        const manualThreads=processes.filter(p=>!p.args.includes(tag)).reduce((n,p)=>n+p.threads,0);
        let existingThreads=managed.reduce((n,p)=>n+p.threads,0);
        const makePlan=()=>homeSharePlan({homeRam,workerRam,fraction,existingThreads,manualThreads,
            freeRam:homeRam-ns.getServerUsedRam("home"),
            helperReserve:homeReservedRam+(options['autopilot-mode']&&!options['disable-darknet']?darknetPendingHomeRam(ns):0)});
        let plan=makePlan();
        if(existingThreads>plan.targetThreads){stopManaged();existingThreads=0;plan=makePlan();}
        if(plan.targetThreads===0){release();lastHomeShareSignature="";return;}
        // Announce pending RAM before launching so the hack scheduler leaves it available.
        const publish=()=>ns.write(homeShareLeaseFile,JSON.stringify({faction:target.factionName,
            updated:Date.now(),targetThreads:plan.targetThreads,pendingRam:plan.pendingRam}),"w");
        await publish();
        if(plan.launchThreads>0){
            const pid=ns.exec(file,"home",plan.launchThreads,tag,ns.pid,Date.now());
            if(pid>0){existingThreads+=plan.launchThreads;plan=makePlan();await publish();}
        }
        const signature=JSON.stringify([target.factionName,plan.targetThreads,existingThreads,manualThreads,plan.pendingRam]);
        if(signature!==lastHomeShareSignature){
            lastHomeShareSignature=signature;
            writeBenchmark(ns,{event:"home_faction_share",faction:target.factionName,homeRam,fraction,workerRam,
                targetThreads:plan.targetThreads,managedThreads:existingThreads,manualThreads,pendingRam:plan.pendingRam,
                sharingRam:(existingThreads+manualThreads)*workerRam},"daemon",benchmarkResetInfo);
        }
    }

    function getManagedHackArgs(ns: NS) {
        let args = getHackArgs(ns.args);
        const pending = options['autopilot-mode'] &&
            !options['disable-darknet'] ?
            darknetPendingHomeRam(ns) : 0;

        const total = ns.getServerMaxRam("home");

        const hackRam = ns.getScriptRam(getFilePath("hack.js"), "home");
        let reserve = total >= homeReservedRam + pending + hackRam ?
            homeReservedRam + pending : homeReservedRam;
        const wffDisabled = (options['disable-script'] ?? []).some(d => String(d).split('/').pop() == 'work-for-factions.js');
        reserve += workForFactionsHomeSlot({
            enabled: options['autopilot-mode'] && options['casino-complete'] && !options['money-focus'] && !wffDisabled &&
                !options['bn3-first-install'] && !options['cashroot-priority'] &&
                (options['singularity-confirmed'] || 4 in dictSourceFiles),
            homeMaxRam: total, reserve, hackRam,
            wffRam: Math.max(helperBurstRam.workForFactions, ns.getScriptRam(getFilePath("work-for-factions.js"), "home") || 0),
        });

        args = setOrReplaceArg(args, "--reserved-ram", reserve);
        args = setOrReplaceArg(args, "--double-reserve-threshold", Number.MAX_SAFE_INTEGER);
        if (!openTailWindows && !args.includes("--no-tail-windows"))
            args.push("--no-tail-windows");
        return args;
    }


    // BN3's corporation must not race an asynchronous launcher against new HWGW workers.
    function canAdmitBn3CorpOnHome(ns: NS) {
        const cost=ns.getScriptRam(getFilePath("corporation.js"),"home");
        return daemonHost==="home" && Number.isFinite(cost) && cost>0 &&
            ns.getServerMaxRam("home")>=cost+Math.max(128,homeReservedRam+32);
    }
    function corporationEnabled() {
        return options['autopilot-mode'] && options['casino-complete'] && !options['disable-corporation'] &&
            !isScriptDisabled("corporation.js") && !isScriptDisabled("run-corporation.js") &&
            (bitNodeN===3 || (dictSourceFiles[3]??0)>=3);
    }
    function findCorporationProcess(ns: NS) {
        const filename=getFilePath("corporation.js");
        for(const server of getAllServers()){
            const p=processList(ns,server.name,false).find(p=>p.filename===filename||p.filename==="corporation.js");
            if(p)return {host:server.name,pid:p.pid};
        }
        return null;
    }
    function maintainBn3Corporation(ns: NS) {
        if(Date.now()-lastBn3CorpAdmission<15000)return;
        lastBn3CorpAdmission=Date.now();
        if(daemonHost!=="home")return;
        const enabled=corporationEnabled()&&bitNodeN===3;
        const cost=enabled?ns.getScriptRam(getFilePath("corporation.js"),"home"):0;
        const direct=enabled&&canAdmitBn3CorpOnHome(ns);
        const running=enabled?findCorporationProcess(ns):null;
        const free=ns.getServerMaxRam("home")-ns.getServerUsedRam("home");
        // Lease only a viable missing manager; expire automatically if daemon stops.
        const pending=direct&&!running?cost:0;
        ns.write(corpLeaseFile,JSON.stringify({pid:ns.pid,updated:Date.now(),pendingRam:pending}),"w");
        if(!enabled||running){directCorpFailures=0;return;}
        let pid=0,reason=direct?"waiting-for-ram":"remote-fallback-or-invalid-script";
        if(directCorpFailures>=2)reason="diagnostic-launcher-fallback";
        if(direct&&directCorpFailures<2&&free>=cost+homeReservedRam){
            try {
                pid=ns.exec(getFilePath("corporation.js"),"home",{threads:1,temporary:false},
                    ...(!openTailWindows?["--no-tail-windows"]:[]));
                reason=pid?"started":"exec-returned-zero";
            }catch(error){reason="exec-error: "+getErrorInfo(error);}
            if(pid){
                directCorpFailures=0;
                ns.write(corpLeaseFile,JSON.stringify({pid:ns.pid,updated:Date.now(),pendingRam:0}),"w");
            }else{
                directCorpFailures++;
                ns.print('WARN: Corporation direct launch rejected: '+reason+' ('+directCorpFailures+'/2 before diagnostic fallback).');
            }
        }
        writeBenchmark(ns,{event:"corporation_admission",requiredRam:cost,freeRam:free,
            reserveRam:homeReservedRam,pendingRam:pid?0:pending,launchedPid:pid,reason},"daemon",benchmarkResetInfo);
    }
    async function collectCorporationSnapshot(ns: NS) {
        if(!corporationEnabled()||Date.now()-lastCorpSnapshot<60000)return;
        lastCorpSnapshot=Date.now();
        try{
            const running=findCorporationProcess(ns);
            const snapshot=await getNsDataThroughFile(ns,`(() => {
                let c;
                try { c=ns.corporation.getCorporation(); } catch(error) {
                    return {hasCorporation:false,error:String(error)};
                }
                let offer=null;
                try { offer=ns.corporation.getInvestmentOffer(); } catch {}
                return {hasCorporation:true,name:c.name,funds:c.funds,revenue:c.revenue,expenses:c.expenses,
                    profit:c.revenue-c.expenses,public:c.public,valuation:c.valuation,
                    shares:c.numShares,totalShares:c.totalShares,dividendRate:c.dividendRate,
                    dividendEarnings:c.dividendEarnings,divisions:c.divisions,
                    round:offer?.round??null,offerFunds:offer?.funds??null,offerShares:offer?.shares??null};
            })()`,"/Temp/daemon-corporation-snapshot.txt",[],false,1,0,true);
            let funding=null;
            if(running?.host==="home"){
                try{
                    const f=JSON.parse(ns.read("/Temp/corporation-funding-status.txt")||"null");
                    if(f?.pid===running.pid&&Date.now()-f.updated<120000)funding=f;
                }catch{}
            }
            writeBenchmark(ns,{event:"corporation_sample",manager:running,snapshot,funding},"daemon",benchmarkResetInfo);
        }catch(error){
            writeBenchmark(ns,{event:"corporation_sample",error:getErrorInfo(error)},"daemon",benchmarkResetInfo);
        }
    }

    /** Returns the amount of money we should currently be reserving. Dynamically adapts to save money for a couple of big purchases on the horizon
     * @param {NS} ns
     * @returns {number} */
    function reservedMoney(ns: NS, includeHomePriority = true) {
        let shouldReserve = Number(ns.read("reserve.txt") || 0);
        let playerMoney = getPlayerMoney(ns);
        // Conserve money if we get close to affording the last hack tool
        if (!ns.fileExists("SQLInject.exe", "home") && playerMoney > 200e6)
            shouldReserve += 250e6; // Start saving at 200m of the 250m required for SQLInject
        // Conserve money if we're close to being able to afford the Stock Market 4s API
        const fourSigmaCost = (bitNodeMults.FourSigmaMarketDataApiCost * 25000000000);
        if (!have4sApi && playerMoney >= fourSigmaCost / 2)
            shouldReserve += fourSigmaCost; // Start saving if we're half-way to buying 4S market access
        // Conserve money if we're in BN10 and nearing the cost of the last last sleeve
        if (bitNodeN == 10 && playerMoney >= 10e15) // 10q - 10% the cost of the last sleeve
            shouldReserve = 100e15; // 100q, the cost of the 6th sleeve from The Covenant
        if(includeHomePriority){
            try{
                const p=JSON.parse(ns.read("/Temp/home-ram-priority.txt")||"null");
                if(p?.homeRam===ns.getServerMaxRam("home")&&Date.now()-p.updated>=0&&Date.now()-p.updated<120000&&
                    Number.isFinite(p.cost)&&p.cost>0)
                    shouldReserve=Math.max(shouldReserve,Number(p.reserve)||0)+p.cost;
            }catch{}
        }
        return shouldReserve;
    }

    /** Returns the reserve to enforce for hacknet spending.
     * In late BN10 autopilot, allow a small bootstrap budget for hacknet without giving up the sleeve reserve entirely.
     * @param {NS} ns
     * @returns {number} */
    function hacknetReserve(ns: NS) {
        const shouldReserve = reservedMoney(ns);
        if (!options?.['enable-hacknet-upgrade-manager'])
            return shouldReserve;
        if (bitNodeN == 10 && shouldReserve >= 100e15) {
            const playerMoney = getPlayerMoney(ns);
            const bootstrapBudget = Math.min(playerMoney * 0.01, 1e15); // Allow up to 1% of cash, capped at 1q, for late-game hacknet ramp-up
            return Math.max(0, shouldReserve - bootstrapBudget);
        }
        return shouldReserve;
    }

    async function getHacknetHashStatus(ns: NS) {
        if (hacknetHashStatus && Date.now() - hacknetHashStatusTime < 30 * 1000)
            return hacknetHashStatus;
        try {
            hacknetHashStatus = requireHacknetHashStatus(await getNsDataThroughFile(ns, `(() => {
                try {
                    return {
                        nodes: ns.hacknet.numNodes(),
                        hashes: ns.hacknet.numHashes(),
                        capacity: ns.hacknet.hashCapacity(),
                    };
                } catch {
                    return { nodes: 0, hashes: 0, capacity: 0, unavailable: true };
                }
            })()`, '/Temp/daemon-hacknet-hash-status-v1.txt', [], false, 1, 0, true));
            hacknetHashStatusTime = Date.now();
            return hacknetHashStatus;
        } catch {
            hacknetHashStatus = null;
            hacknetHashStatusTime = Date.now();
            return null;
        }
    }

    async function hasHacknetHashCapacity(ns: NS) {
        if (!(9 in dictSourceFiles) || bitNodeMults.HacknetNodeMoney <= 0) return false;
        const status = await getHacknetHashStatus(ns);
        return (status?.nodes ?? 0) > 0 && (status?.capacity ?? 0) > 0;
    }

    /** @param {NS} ns **/
    async function startup(ns: NS) {
        daemonHost = "home"; // ns.getHostname(); // get the name of this node (realistically, will always be home)
        const runOptions = getConfiguration(ns, argsSchema);
        if (!runOptions) return;

        // Ensure no other copies of this script are running (they share memory)
        const scriptName = ns.getScriptName();
        const competingDaemons = processList(ns, daemonHost, false /* Important! Don't use the (global shared) cache. */)
            .filter(s => s.filename == scriptName && s.pid != ns.pid);
        if (competingDaemons.length > 0) { // We expect only 1, due to this logic, but just in case, generalize the code below to support multiple.
            const daemonPids = competingDaemons.map(p => p.pid);
            log(ns, `Info: Killing another '${scriptName}' instance running on home (pid: ${daemonPids} args: ` +
                `[${competingDaemons[0]?.args.join(", ") ?? ""}]) with new args ([${ns.args.join(", ")}])...`, true)
            const killPid = await killProcessIds(ns, daemonPids);
            await waitForProcessToComplete_Custom(ns, getHomeProcIsAlive(ns), killPid);
            await ns.sleep(loopInterval); // The game can be slow to kill scripts, give it an extra bit of time.
        }

        disableLogs(ns, ['getServerMaxRam', 'getServerUsedRam', 'getServerMoneyAvailable', 'getServerGrowth', 'getServerSecurityLevel', 'exec', 'scan', 'sleep']);
        // Reset global vars on startup since they persist in memory in certain situations (such as on Augmentation)
        // TODO: Can probably get rid of all of this now that the entire script is wrapped in the main function.
        lastUpdate = "";
        lastUpdateTime = Date.now();
        focusReservedUntil = 0;
        allHostNames = [], _allServers = [], homeServer = null;
        resetServerSortCache();
        psCache = {};

        // Process configuration
        options = runOptions;
        xpOnly = options['xp-only'] && !options['money-focus'];
        verbose = options['verbose'];
        runOnce = options['run-once'];
        loopingMode = options['looping-mode'];
        homeReservedRam = Math.max(options['reserved-ram'], options['critical-home-ram-reserve']);
        openTailWindows = options['tail-windows'] && !options['no-tail-windows'];
        if (ns.getServerMaxRam("home") <= 8) {
            const lowHomeHackArgs = setOrReplaceArg(
                setOrReplaceArg(getHackArgs(ns.args), "--reserved-ram", ns.getServerMaxRam("home")),
                "--double-reserve-threshold", Number.MAX_SAFE_INTEGER);
            if (!openTailWindows && !lowHomeHackArgs.includes("--no-tail-windows"))
                lowHomeHackArgs.push("--no-tail-windows");
            log(ns, `INFO: Home has only ${formatRam(ns.getServerMaxRam("home"))}. ` +
                `Spawning hack.js and exiting daemon.js before temp-helper startup scans.`, true, 'info');
            return ns.spawn(getFilePath('hack.js'), { threads: 1, spawnDelay: 100 }, ...lowHomeHackArgs);
        }

        // Get information about the player's current stats (also populates a cache)
        const playerInfo = await getPlayerInfo(ns);

        // Try to get "resetInfo", with a fallback for a failed dynamic call (i.e. low-ram conditions)
        let resetInfo: ResetMetadata;
        try {
            resetInfo = requireResetMetadata(await getNsDataThroughFile(ns, `ns.getResetInfo()`));
        } catch {
            resetInfo = { currentNode: 1, lastAugReset: Date.now() };
        }
        benchmarkResetInfo = resetInfo;
        bitNodeN = resetInfo.currentNode;
        dictSourceFiles = await getActiveSourceFiles_Custom(ns, getNsDataThroughFile);
        log(ns, "The following source files are active: " + JSON.stringify(dictSourceFiles));

        // Log which flags are active
        if (options['money-focus']) log(ns, '--money-focus - Money-focused hacking mode activated; daemon startup XP helpers are disabled.');
        if (xpOnly) log(ns, '--xp-only - Hack XP Grinding mode activated!');
        if (verbose) log(ns, '--verbose - Verbose logging activated!');
        if (runOnce) log(ns, '--run-once - Run-once mode activated!');
        if (loopingMode) {
            log(ns, '--looping-mode - scheduled remote tasks will loop themselves');
        }
        // These scripts are started once and expected to run forever (or terminate themselves when no longer needed)
        if (openTailWindows) log(ns, 'Opening tail windows for helper scripts (--tail-windows was enabled)');

        await establishMultipliers(ns); // figure out the various bitNode and player multipliers

        // Helper to determine whether we meed a given home RAM requirement (To avoid wasting precious early-BN RAM, many scripts don't launch unless we have more than a certain amount)
        // Helper registration happens before buildServerList initialises homeServer.
        // Query installed home capacity directly; this check never depends on cached server objects.
        const reqRam = (ram: number) => ns.getServerMaxRam("home") >= ram;
        // Helper to decide whether we should launch one of the hacknet upgrade manager scripts.
        const ordinaryHacknetRoiArgs=()=>options['money-focus']?[]:
            ["--calibrated-roi","--max-upgrades-per-run",32,"--hash-servers",bitNodeN===9||9 in dictSourceFiles,
                "--node-money-multiplier",bitNodeMults.HacknetNodeMoney];
        const useIncomePurchasePolicy = () => !options['money-focus'] && bitNodeN!==8;
        const cashFraction = () => Math.max(0,Math.min(1,Number(options['infrastructure-cash-fraction'])||0));
        const hardCashReserve = () => reservedMoney(ns,false);
        const hacknetIncomeCap = () => remainingIncomeBudget(
            Math.max(incomePurchaseCap(moneySources?.sinceInstall,options['hacknet-income-fraction']),getPlayerMoney(ns)*cashFraction()),
            Math.max(0,-(moneySources?.sinceInstall?.hacknet_expenses||0)));
        // BN3 uses a simple one-hour ROI rule, independent of gross income.
        const hacknetPurchaseArgs = (horizon: string, legacyFraction: number) => bitNodeN===3 ?
            ["--max-payoff-time","1h","--max-spend",Math.max(0,getPlayerMoney(ns)-hardCashReserve())*.005,
                "--reserve",hardCashReserve(),"--hash-servers",9 in dictSourceFiles,
                "--node-money-multiplier",bitNodeMults.HacknetNodeMoney] : useIncomePurchasePolicy() ?
            ["--max-payoff-time",horizon,"--max-spend",hacknetIncomeCap(),"--income-cap",hacknetIncomeCap(),"--cash-fraction",0,
                "--reserve",hardCashReserve(),...ordinaryHacknetRoiArgs()] :
            ["--max-payoff-time",horizon,"--max-spend",getPlayerMoney(ns)*legacyFraction,"--reserve",hacknetReserve(ns),
                "--cash-fraction",cashFraction(),"--cash-only",true,"--calibrated-roi","--max-upgrades-per-run",32,
                "--hash-servers",bitNodeN===9||9 in dictSourceFiles,"--node-money-multiplier",bitNodeMults.HacknetNodeMoney];
        const shouldUpgradeHacknet = () =>
            options['enable-hacknet-upgrade-manager'] &&
            (bitNodeMults.HacknetNodeMoney > 0 || cashFraction()>0) && // Cheap infrastructure also supports non-cash hash uses.
            reqRam(Math.min(64, homeReservedRam + 6.1)) && // These scripts consume 6.1 GB and keep running a long time, so we want to ensure we have more than the home reservered RAM amount available if home reserved RAM is a small number
            (bitNodeN===3?getPlayerMoney(ns)>hardCashReserve():useIncomePurchasePolicy()?hacknetIncomeCap()>0&&(!!readSleeveFunding(ns)||getPlayerMoney(ns)>hardCashReserve()):
                (cashFraction()>0?getPlayerMoney(ns)>hardCashReserve():getPlayerMoney(ns)>hacknetReserve(ns))); // Player money exceeds the hacknet reserve (which may intentionally allow a small late-game bootstrap budget)
        if (options['enable-hacknet-upgrade-manager']) {
            const fullReserve = reservedMoney(ns);
            const effectiveReserve = hacknetReserve(ns);
            if (effectiveReserve < fullReserve)
                log(ns, `INFO: Late-game BN10 hacknet bootstrap is active. Preserving ${formatMoney(fullReserve)} overall, but allowing hacknet to spend down to ${formatMoney(effectiveReserve)}.`);
            else
                log(ns, `INFO: Hacknet upgrade manager is enabled. Current hacknet reserve is ${formatMoney(effectiveReserve)}.`);
        }

        function hasSingularityAccess() {
            return options['singularity-confirmed'] || 4 in dictSourceFiles;
        }

        function isMoneyFocusSpendingLocked() {
            return !!options['money-focus'];
        }

        function isMoneyFocusBlockedHelper(helper: { name?: string }): boolean {
            if (!isMoneyFocusSpendingLocked()) return false;
            if (options['cashroot-priority'] && String(helper.name || '').split('/').pop() == 'work-for-factions.js')
                return false;
            return ['work-for-factions.js', 'go.js', 'gangs.js', 'sleeve.js', 'bladeburner.js',
                'graft-manager.js', 'faction-manager.js', 'backdoor-all-servers.js']
                .includes(String(helper.name || '').split('/').pop() ?? '');
        }

        function hasBladeburnerJoinStats() {
            const skills = _cachedPlayerInfo?.skills ?? {};
            return (skills['strength'] ?? 0) >= bladeburnerJoinStatRequirement &&
                (skills['defense'] ?? 0) >= bladeburnerJoinStatRequirement &&
                (skills['dexterity'] ?? 0) >= bladeburnerJoinStatRequirement &&
                (skills['agility'] ?? 0) >= bladeburnerJoinStatRequirement;
        }

        function shouldRunBladeburnerAutomation() {
            if (isMoneyFocusSpendingLocked() || options['disable-bladeburner'] || options['disable-script'].includes('bladeburner.js'))
                return false;
            if (!reqRam(64) || !(7 in dictSourceFiles) || bitNodeMults.BladeburnerRank == 0)
                return false;
            if (bitNodeN == 6 || bitNodeN == 7)
                return true;
            return hasBladeburnerJoinStats();
        }

        function shouldBypassCorporationHomeRamGate() {
            return bitNodeN === 3; // Seed-funded corporation is a priority, regardless of home capacity.
        }

        async function shouldRunCorporationAutomation(ns: NS) {
            if (!options['casino-complete'] || options['disable-corporation']) return false;
            if (!(bitNodeN == 3 || (dictSourceFiles[3] ?? 0) >= 3)) return false;
            if (whichServerIsRunning(ns, 'corporation.js', false)[0] != null) return false;
            if (!hasFreeRamForScript(ns, getFilePath('corporation.js'), shouldBypassCorporationHomeRamGate())) return false;
            if (bitNodeN == 3) return !canAdmitBn3CorpOnHome(ns) || directCorpFailures>=2; // Retain diagnostic/remote fallback.
            const status = await getCorporationLaunchGateStatus(ns);
            if (!status) return true; // If the lightweight preflight fails, let run-corporation.js perform its own startup checks.
            return status.hasCorporation || status.netWorth >= corporationSelfFundingCost;
        }

        async function getCorporationLaunchGateStatus(ns: NS) {
            if (corporationLaunchGateStatus && Date.now() - corporationLaunchGateStatusTime < 60 * 1000)
                return corporationLaunchGateStatus;
            try {
                const rawStatus = await getNsDataThroughFile(ns, `(() => {
                    let corporation = null;
                    try { corporation = ns.corporation.getCorporation(); } catch { corporation = null; }
                    const player = ns.getPlayer();
                    let stockValue = 0;
                    try {
                        for (const sym of ns.stock.getSymbols()) {
                            const [sharesLong, , sharesShort, avgShortCost] = ns.stock.getPosition(sym);
                            if (sharesLong > 0) stockValue += sharesLong * ns.stock.getBidPrice(sym) - 100000;
                            if (sharesShort > 0) stockValue += sharesShort * (2 * avgShortCost - ns.stock.getAskPrice(sym)) - 100000;
                        }
                    } catch { stockValue = 0; }
                    return { hasCorporation: !!corporation, playerMoney: player.money, stockValue, netWorth: player.money + stockValue };
                })()`, '/Temp/daemon-corporation-launch-gate-v1.txt', [], false, 1, 0, true);
                if (!isRecord(rawStatus) || typeof rawStatus['hasCorporation'] !== 'boolean' || typeof rawStatus['playerMoney'] !== 'number' || typeof rawStatus['stockValue'] !== 'number' || typeof rawStatus['netWorth'] !== 'number') throw new Error('Corporation launch preflight returned invalid data.');
                corporationLaunchGateStatus = { hasCorporation: rawStatus['hasCorporation'], playerMoney: rawStatus['playerMoney'], stockValue: rawStatus['stockValue'], netWorth: rawStatus['netWorth'] };
                corporationLaunchGateStatusTime = Date.now();
                return corporationLaunchGateStatus;
            } catch {
                corporationLaunchGateStatus = null;
                corporationLaunchGateStatusTime = Date.now();
                return null;
            }
        }

        function getEffectiveSf4Level() {
            if (bitNodeN == 4) return 3;
            return Math.max(0, dictSourceFiles[4] || (options['singularity-confirmed'] ? 3 : 0));
        }

        async function getAutopilotStockmasterArgs() {
            if (options['force-stock-liquidate'])
                return ["--liquidate"];
            const sleeveGoal=readSleeveFunding(ns);
            if (sleeveGoal || Number(options['bn10-sleeve-reserve']) > 0) {
                try {
                    const stockValue = await getStocksValue(ns);
                    const cash = getPlayerMoney(ns);
                    const target=sleeveGoal?.target??Number(options['bn10-sleeve-reserve']);
                    if (cash < target && cash + stockValue >= target)
                        return ["--liquidate"];
                } catch { }
            }
            return ["--fracH", options['stock-cash-frac'], "--fracB", options['stock-buy-frac']];
        }

        function getAutopilotSleeveArgs() {
            const args = [];
            if (!options['disable-casino'] && !options['casino-complete'])
                args.push("--training-reserve", 300000);
            if (options['disable-bladeburner'])
                args.push("--disable-bladeburner");
            return args;
        }

        function getAutopilotGangArgs() {
            return bitNodeN == 8 ? ["--money-focus", "--reserve", 0, "--equipment-budget", 0, "--augmentations-budget", 0] : [];
        }

        function shouldPrioritizeFactionWork() {
            return options['bn3-first-install'] || options['cashroot-priority'];
        }

        function shouldUseRushGangFactionMode() {
            // In BN3, do not divert the entire player progression into a long karma grind.
            // Sleeves accumulate karma in parallel when available; rush only when close.
            return (bitNodeN == 2 || (bitNodeN == 3 && ns.heart.break()<=-45000 && !_cachedPlayerInfo?.factions?.includes('Daedalus'))) &&
                !options['bn3-first-install'] && !options['cashroot-priority'] &&
                !options['disable-rush-gangs'] && !playerInGang;
        }

        function appendWorkTailArgs(args: ScriptArg[]): ScriptArg[] {
            if (Number(options['work-tail-x']) >= 0) args.push("--tail-x", Number(options['work-tail-x']));
            if (Number(options['work-tail-y']) >= 0) args.push("--tail-y", Number(options['work-tail-y']));
            if (Number(options['work-tail-width']) > 0) args.push("--tail-width", Number(options['work-tail-width']));
            if (Number(options['work-tail-height']) > 0) args.push("--tail-height", Number(options['work-tail-height']));
            return args;
        }

        function getAutopilotWorkForFactionsArgs(): ScriptArg[] {
            const args: ScriptArg[] = ["--fast-crimes-only"];
            if (hasSingularityAccess()) args.push("--singularity-confirmed");
            if (!options['late-company-work'] || bitNodeN===3&&_cachedPlayerInfo?.factions.includes("Daedalus")) args.push("--no-company-work");
            if (![6,7,8].includes(bitNodeN) && !options["money-focus"]) args.push("--parallel-progression","--bounded-background-combat");
            // BN10 retains its sleeve/Covenant strategy; pursue Syndicate before new company grinds.
            if (bitNodeN === 10 && !options["money-focus"]) args.push("--first", "The_Syndicate");
            if (!options['late-netburners'] && !_cachedPlayerInfo?.factions.includes("Netburners")) args.push("--skip", "Netburners");
            if (options['cashroot-priority'] || options['bn3-first-install']) args.push("--first", "Sector-12");
            if (options['disable-bladeburner']) args.push("--no-bladeburner-check");
            if (options['cross-city-background-training'] && !options['disable-cross-city-background-training'])
                args.push("--cross-city-background-training");
            else
                args.push("--disable-cross-city-background-training");
            if (options['no-tail-windows']) args.push("--no-tail-windows");
            if (shouldUseRushGangFactionMode()) {
                args.push("--crime-focus", "--training-stat-per-multi-threshold", 200, "--prioritize-invites");
            }
            return appendWorkTailArgs(args);
        }

        function getAutopilotGraftArgs() {
            let graftReserve = Math.max(Number(options['bn10-sleeve-reserve']) || 0, Number(ns.read("reserve.txt") || 0));
            const args: ScriptArg[] = ['--reserve', graftReserve];
            // In BN10, grafting can unlock stats before high-level factions become accessible.
            // Retain live affordability, entropy, duration and non-interruption checks.
            if (bitNodeN == 10) args.push('--min-net-worth', 0);
            if (bitNodeN == 8) {
                graftReserve = Math.max(graftReserve, 100e9);
                args[1] = graftReserve;
                args.push('--bn8-stock-mode', '--allow-interrupt', '--min-net-worth', 250e9, '--max-spend-frac', 0.10, '--max-time', 60 * 60 * 1000);
            }
            return args;
        }

        async function shouldRunAutopilotGrafting(ns: NS) {
            // Grafting has its own live price, usefulness, duration and focus checks.
            if (bitNodeN == 8 && getPlayerMoney(ns) < 100e9) return false;
            try {
                return (await getCurrentWorkInfo(ns))?.type != "GRAFTING";
            } catch {
                return false;
            }
        }

        // Last time (ms) hack.js reported each server among its live targets.
        const hashBoostTargetsSeen = new Map<string, number>();
        function getAutopilotSpendHashesArgs() {
            if (!(9 in dictSourceFiles)) return null;
            const repTarget = (() => {
                try { return JSON.parse(ns.read("/Temp/work-for-factions-rep-target.txt") || "null"); }
                catch { return null; }
            })();
            if (repTarget?.updated && Date.now() - repTarget.updated < 2 * 60 * 1000)
                return ["--liquidate", "--spend-on", "Generate_Coding_Contract"];
            if (Date.now() - resetInfo.lastAugReset < options['time-before-boosting-best-hack-server']) return null;
            // No boost target: sell hashes for money as they accrue, rather than returning null, which left an earlier
            // instance running with stale args (BN9: coding contracts long after the rep target ended). Plain [] only sold
            // near capacity and otherwise bought cache upgrades, hoarding hashes (BN9: ~8.7 h/s, hacknet income flat 35 min).
            const noBoostArgs: ScriptArg[] = ["--liquidate"];
            if (0 == bitNodeMults.ScriptHackMoney * bitNodeMults.ScriptHackMoneyGain) return noBoostArgs;
            const candidates = Object.values(dictServerProfitInfo || {})
                .filter(target => (dictServerRequiredHackinglevels?.[target.hostname] ?? Number.POSITIVE_INFINITY) <= playerHackSkill());
            try {
                const report = JSON.parse(ns.read(hackTargetsFile) || "null");
                if (report && Number.isFinite(report.ts) && Array.isArray(report.targeting))
                    for (const host of report.targeting)
                        if (typeof host === "string") hashBoostTargetsSeen.set(host, Math.max(hashBoostTargetsSeen.get(host) ?? 0, report.ts));
            } catch {}
            // Boosting a server hack.js never targets wastes every hash (BN9: rho-construction boosted all node, never hacked).
            const best = pickHashBoostServer(candidates, hashBoostTargetsSeen, Date.now());
            if (!best) return noBoostArgs;
            const threshold = Number(options['spend-hashes-on-server-hacking-threshold']);
            if (best.gainRate <= threshold && bitNodeN != 9) return noBoostArgs;
            const args: ScriptArg[] = ["--liquidate", "--spend-on-server", best.hostname, "--spend-on", "Increase_Maximum_Money"];
            if ((dictServerMinSecurityLevels?.[best.hostname] ?? 1) > 2)
                args.push("--spend-on", "Reduce_Minimum_Security");
            return args;
        }

        async function shouldRunSpendHashes(ns: NS) {
            if (!(await hasHacknetHashCapacity(ns))) return false;
            return options['autopilot-mode'] ? getAutopilotSpendHashesArgs() != null : reqRam(64);
        }

        function hasFreeRamForScript(ns: NS, scriptName: string, ignoreHomeReserve = false) {
            const scriptRam = ns.getScriptRam(scriptName, "home");
            if (!Number.isFinite(scriptRam) || scriptRam <= 0) return false;
            return getAllServers().some(server => server.hasRoot() &&
                server.ramAvailable(ignoreHomeReserve || server.name != "home") >= scriptRam);
        }

        // ASYNCHRONOUS HELPERS
        // Set up "asynchronous helpers" - standalone scripts to manage certain aspacts of the game. daemon.js launches each of these once when ready (but not again if they are shut down)
        const defaultStockmasterArgs = openTailWindows ? ["--show-market-summary"] : [];
        const defaultWorkForFactionsArgs = ['--fast-crimes-only', '--no-company-work'];
        if (options['cross-city-background-training'] && !options['disable-cross-city-background-training'])
            defaultWorkForFactionsArgs.push('--cross-city-background-training');
        else
            defaultWorkForFactionsArgs.push('--disable-cross-city-background-training');
        if (options['no-tail-windows']) defaultWorkForFactionsArgs.push('--no-tail-windows');
        appendWorkTailArgs(defaultWorkForFactionsArgs);
        refreshHomeReservedRam(ns);
        const isWorkForFactionsDisabled = () => options['disable-script'].some(disabled =>
            disabled == 'work-for-factions.js' || String(disabled).split('/').pop() == 'work-for-factions.js');
        const canRunWorkForFactionsAfterFocus = async () => !isWorkForFactionsDisabled() &&
            (!isMoneyFocusSpendingLocked() || options['cashroot-priority']) &&
            hasSingularityAccess() && (options['autopilot-mode'] ? options['casino-complete'] : true) &&
            hasFreeRamForScript(ns,getFilePath('work-for-factions.js'),shouldPrioritizeFactionWork());
        const shouldRunWorkForFactions = async () => await canRunWorkForFactionsAfterFocus() && !studying;
        const isWorkForFactionsPending = async () => {
            const workHelper = asynchronousHelpers?.find(helper => String(helper.name).split('/').pop() == 'work-for-factions.js');
            if (workHelper?.isLaunched || whichServerIsRunning(ns, getFilePath('work-for-factions.js'), false)[0] != null)
                return false;
            return await canRunWorkForFactionsAfterFocus();
        };
        const workForFactionsHelper = {
            name: "work-for-factions.js",
            args: () => options['autopilot-mode'] ? getAutopilotWorkForFactionsArgs() : defaultWorkForFactionsArgs,  // Singularity script to manage how we use our "focus" work.
            shouldRun: shouldRunWorkForFactions,
            restartOnArgsChange: true,
            relaunchIfExited: true,
            cooldownMs: 60 * 1000,
            ignoreReservedRam: shouldPrioritizeFactionWork(),
        };
        asynchronousHelpers = [
            ...((shouldPrioritizeFactionWork() || reqRam(64)) ? [workForFactionsHelper] : []),
            { name: "hack.js", args: () => getManagedHackArgs(ns), shouldTail: false, restartOnArgsChange: true, relaunchIfExited: true, ignoreReservedRam: false }, // Dedicated hacking/prep/targeting runner split out from daemon orchestration.
            { name: "stats.js", shouldRun: () => reqRam(64), shouldTail: false }, // Adds stats not usually in the HUD (nice to have)
            ...(!shouldPrioritizeFactionWork() && !reqRam(64) ? [workForFactionsHelper] : []),
            { name: "go.js", shouldRun: () => !isMoneyFocusSpendingLocked() && reqRam(64) &&
                homeServer!.ramAvailable(true) >= Math.max(20.2, ns.getScriptRam(getFilePath("go.js"), "home")),
                minRamReq: 20.2, shouldTail: options['tail-go'], relaunchIfExited: true, cooldownMs: 60000 }, // Go API does not require player focus or the infiltration UI.
            {
                name: "stockmaster.js",
                shouldRun: () => options['autopilot-mode'] ? options['casino-complete'] && reqRam(32) : reqRam(64),
                args: () => options['autopilot-mode'] ? getAutopilotStockmasterArgs() : defaultStockmasterArgs,
                restartOnArgsChange: true,
                relaunchIfExited: true,
                ignoreReservedRam: false,
            }, // Start our stockmaster
            {
                name: "money-infiltration.js",
                shouldRun: () => options['money-focus'] && (options['autopilot-mode'] ? options['casino-complete'] : true) &&
                    whichServerIsRunning(ns, getFilePath('infiltration-runner.js'), false)[0] == null &&
                    reqRam(64),
                args: () => ["--run-once"],
                restartOnArgsChange: true,
                relaunchIfExited: true,
                cooldownMs: 30 * 1000,
                ignoreReservedRam: false,
            },
            { name: "hacknet-upgrade-manager.js", shouldRun: () => shouldUpgradeHacknet(), args: () => hacknetPurchaseArgs("1h",0.02), shouldTail: false }, // One-time kickstart of hash income by buying everything with up to 1h payoff time immediately
            {
                name: "spend-hacknet-hashes.js",
                shouldRun: async () => await shouldRunSpendHashes(ns),
                args: () => options['autopilot-mode'] ? getAutopilotSpendHashesArgs() : [],
                restartOnArgsChange: true,
                relaunchIfExited: true,
                shouldTail: false,
            }, // Always have this running to make sure hashes aren't wasted
            {
                name: "sleeve.js",
                shouldRun: () => !isMoneyFocusSpendingLocked() && reqRam(64) && 10 in dictSourceFiles &&
                    (!options['autopilot-mode'] || options['casino-complete']),
                args: () => options['autopilot-mode'] ? getAutopilotSleeveArgs() : [],
                restartOnArgsChange: true,
                relaunchIfExited: true,
                cooldownMs: 60 * 1000,
                ignoreReservedRam: false,
            }, // Script to create manage our sleeves for us
            {
                name: "gangs.js",
                shouldRun: async () => !isMoneyFocusSpendingLocked() && !(await isWorkForFactionsPending()) &&
                    (options['autopilot-mode'] ? options['casino-complete'] && reqRam(64) && 2 in dictSourceFiles &&
                        (bitNodeN == 2 || await isPlayerInGang(ns) || ns.heart.break() <= -54000) : reqRam(64) && 2 in dictSourceFiles),
                args: () => options['autopilot-mode'] ? getAutopilotGangArgs() : [],
                restartOnArgsChange: true,
                relaunchIfExited: true,
                cooldownMs: 60 * 1000,
                shouldTail: false,
                ignoreReservedRam: false,
            }, // Script to create manage our gang for us
            {
                name: "bladeburner.js", // Script to manage bladeburner for us. Run automatically if not disabled and bladeburner API is available
                shouldRun: shouldRunBladeburnerAutomation, // Don't run bladeburner in BN's where it can't rank up (currently just BN8), or too early outside BN6/BN7.
                shouldTail: true,
                tailLayout: "work",
            },
        ];
        asynchronousHelpers = asynchronousHelpers.filter(helper => !isMoneyFocusBlockedHelper(helper));
        if (options['autopilot-mode']) {
            asynchronousHelpers.push(
                {
                    name: "run-corporation.js",
                    args: () => !openTailWindows ? ['--no-tail-windows'] : [],
                    shouldRun: async () => await shouldRunCorporationAutomation(ns),
                    cooldownMs: 60 * 1000,
                    relaunchIfExited: true,
                    ignoreReservedRam: shouldBypassCorporationHomeRamGate(),
                },
                {
                    // MANAGER-LAUNCH-FIX-V1
                    name: "Tasks/darknet-manager.js",
                    args: () => [
                        "--interval", 5000,
                        ...(!openTailWindows ?
                            ["--no-tail-windows"] : [])
                    ],
                    shouldRun: () =>
                        options["casino-complete"] &&
                        !options["disable-darknet"] &&
                        homeServer!.ramAvailable(true) >=
                            ns.getScriptRam(
                                getFilePath("Tasks/darknet-manager.js"),
                                "home"
                            ),
                    cooldownMs: 5000,
                    relaunchIfExited: true,
                    ignoreReservedRam: true,
                },
                {
                    name: "graft-manager.js",
                    args: () => getAutopilotGraftArgs(),
                    shouldRun: async () => !isMoneyFocusSpendingLocked() && options['casino-complete'] && !options['disable-grafting'] &&
                        (bitNodeN == 10 || 10 in dictSourceFiles) && await shouldRunAutopilotGrafting(ns),
                    restartOnArgsChange: true,
                    relaunchIfExited: true,
                    cooldownMs: 60 * 1000,
                    ignoreReservedRam: false,
                },
            );
            asynchronousHelpers = asynchronousHelpers.filter(helper => !isMoneyFocusBlockedHelper(helper));
        }
        // Prioritize the free BN3 seed opportunity over launching the hacking engine.
        if(bitNodeN===3){
            const corpIndex=asynchronousHelpers.findIndex(h=>h.name==="run-corporation.js");
            if(corpIndex>=0)asynchronousHelpers.unshift(...asynchronousHelpers.splice(corpIndex,1));
        }
        const dnetIndex = asynchronousHelpers.findIndex(
            h => h.name === "Tasks/darknet-manager.js");

        const hackIndex = asynchronousHelpers.findIndex(
            h => h.name === "hack.js");

        if (dnetIndex > hackIndex && hackIndex >= 0) {
            const [darknetHelper] = asynchronousHelpers.splice(dnetIndex, 1);
            if (darknetHelper) asynchronousHelpers.splice(hackIndex, 0, darknetHelper);
        }

        const earlyDarknetIndex =
            asynchronousHelpers.findIndex(tool =>
                tool.name.endsWith("darknet-manager.js"));

        if (earlyDarknetIndex >= 0)
            asynchronousHelpers.unshift(
                ...asynchronousHelpers.splice(
                    earlyDarknetIndex, 1
                )
            );

        asynchronousHelpers.sort((a, b) =>
            Number(b.name.endsWith("darknet-manager.js")) -
            Number(a.name.endsWith("darknet-manager.js"))
        );

        // Add any additional scripts to be run provided by --run-script arguments
        options['run-script'].forEach(s => asynchronousHelpers.push({ name: s }));
        // Set these helper functions to not be marked as "temporary" when they are run (save their execution state)
        asynchronousHelpers.forEach(helper => helper.runOptions = { temporary: false });
        asynchronousHelpers.forEach(helper => helper.isLaunched = false);
        asynchronousHelpers.forEach(helper => helper.ignoreReservedRam ??= false);
        if (openTailWindows) // Tools should be tailed unless they explicitly opted out in the config above
            asynchronousHelpers.forEach(helper => helper.shouldTail ??= true);

        // PERIODIC SCRIPTS
        // These scripts are spawned periodically (at some interval) to do their checks, with an optional condition that limits when they should be spawned
        // Note: Periodic script are generally run every 30 seconds, but intervals are spaced out to ensure they aren't all bursting into temporary RAM at the same time.
        periodicScripts = [
            // Buy tor as soon as we can if we haven't already, and all the port crackers
            {
                interval: 5000,
                name: "/Tasks/tor-manager.js",
                ignoreReservedRam: true,
                shouldRun: () =>
                    hasSingularityAccess() &&
                    !ns.hasTorRouter()
            },
            {
                interval: 26000,
                name: "/Tasks/program-manager.js",
                ignoreReservedRam: true,
                shouldRun: () =>
                    hasSingularityAccess() &&
                    ns.hasTorRouter() &&
                    [
                        "BruteSSH.exe",
                        "FTPCrack.exe",
                        "relaySMTP.exe",
                        "HTTPWorm.exe",
                        "SQLInject.exe",
                        "DarkscapeNavigator.exe",
                        "ServerProfiler.exe",
                        "DeepscanV1.exe",
                        "DeepscanV2.exe",
                        "AutoLink.exe",
                        "Formulas.exe"
                    ].some(p => !ns.fileExists(p, "home"))
            },
            { interval: 27000, name: "/Tasks/contractor.js", minRamReq: 14.2 }, // Periodically look for coding contracts that need solving
            // Ordinary routes use tighter finite Hacknet horizons. Specialist routes retain their existing policy.
            { interval: bitNodeN===3?120000:28000, name: "hacknet-upgrade-manager.js", shouldRun: shouldUpgradeHacknet, args: () => hacknetPurchaseArgs("30m",0.1) },
            { interval: 28500, name: "hacknet-upgrade-manager.js", shouldRun: () => bitNodeN!==3 && !useIncomePurchasePolicy() && cashFraction()===0 && shouldUpgradeHacknet(), args: () => hacknetPurchaseArgs("1h",0.01) },
            // Automatic upgrades always have a finite calibrated payoff horizon.
            {   // Spend about 50% of un-reserved cash on home RAM upgrades (permanent) when they become available
                interval: 30000, name: "/Tasks/ram-manager.js", args: () => {
                    const priorityHomeRam = getPriorityHomeRam();
                    const priority = ns.getServerMaxRam("home") < priorityHomeRam;

                    return [
                        '--budget', priority ? 1 : 0.5,
                        '--reserve', priority ?
                            Number(ns.read("reserve.txt") || 0) :
                            reservedMoney(ns,false),
                        '--priority-target',
                            priority ? priorityHomeRam : 0,
                        '--cash-fraction', cashFraction(),
                        '--wealth-policy', true,
                        '--adaptive-upgrades', false,
                        // BN8 uses RAM to influence stock prices, not to earn direct hack income.
                        '--roi-gate', bitNodeN!==8
                    ];
                },
                ignoreReservedRam: true,
                shouldRun: () => hasSingularityAccess() && (shouldImproveHacking()||cashFraction()>0||xpOnly||ns.getServerMaxRam("home")<getPriorityHomeRam())
            },
            {   // Periodically check for new faction invites and join if deemed useful to be in that faction. Also determines how many augs we could afford if we installed right now
                interval: 31000, name: "faction-manager.js", args: ['--verbose', 'false'],
                // Don't start auto-joining factions until we're holding 1 billion (so coding contracts returning money is probably less critical) or we've joined one already
                shouldRun: () => !isMoneyFocusSpendingLocked() && hasSingularityAccess() &&
                    hasFreeRamForScript(ns,getFilePath('faction-manager.js')) // Uses singularity functions, and higher SF4 levels result in lower RAM requirements
            },
            {   // Periodically look to purchase new servers, but note that these are often not a great use of our money (hack income isn't everything) so we may hold-back.
                interval: 32000, name: "host-manager.js", minRamReq: 6.55, ignoreReservedRam: true,
                // Restrict spending on new servers (i.e. temporary RAM for the current augmentation only) to be a % of total earned hack income.
                shouldRun: () => (shouldImproveHacking()||cashFraction()>0) && getHostManagerBudget() > 0,
                args: () => useIncomePurchasePolicy() ?
                    ['--cycle-income-cap',Math.max(incomePurchaseCap(moneySources?.sinceInstall,options['cloud-income-fraction']),getPlayerMoney(ns)*cashFraction()),'--cash-fraction',0,'--absolute-reserve',hardCashReserve(),'--min-ram-exponent',1] :
                    ['--budget', remainingCloudBudget(moneySources?.sinceInstall,getTrackedCloudSpend(ns),options['max-purchased-server-spend'],bitNodeN), '--cash-fraction',cashFraction(),'--legacy-budget-fallback',true,'--absolute-reserve', reservedMoney(ns),
                    // Mechanic to reserve more of our money the longer we've been in the BN. Starts at 0%, after 24h we should be reserving 92%.
                    '--reserve-by-time', true, '--reserve-by-time-decay-factor', 0.1, '--reserve-percent', 0,
                    '--utilization-trigger', [3, 8].includes(bitNodeN) ? 0 : 0.85,
                    '--compare-to-home-threshold', [3, 8, 10].includes(bitNodeN) ? 0.25 : 0.0625,
                    '--compare-to-network-ram-threshold', [3, 8, 10].includes(bitNodeN) ? 0.02 : 0.01,
                    '--roi-gate', ![6, 7, 8].includes(bitNodeN) && !options['money-focus']],
            },
            // Check if any new servers can be backdoored. If there are many, this can eat up a lot of RAM, so make this the last script scheduled at startup.
            { interval: 33000, name: "/Tasks/backdoor-all-servers.js", shouldRun: () => !isMoneyFocusSpendingLocked() && 4 in dictSourceFiles && playerHackSkill() > 10 }, // Don't do this until we reach hack level 10. If we backdoor too early, it's very slow and eats up RAM for a long time,
        ];
        periodicScripts.forEach(tool => tool.ignoreReservedRam ??= false);
        if (verbose) // In verbose mode, have periodic sripts persist their logs.
            periodicScripts.forEach(tool => tool.runOptions = { temporary: false });
        await buildToolkit(ns, [...asynchronousHelpers, ...periodicScripts]); // build launcher toolkit
        await buildServerList(ns, false); // create the exhaustive server list

        // If we ascended less than 10 minutes ago, start with some study and/or XP cycles to quickly restore hack XP
        const timeSinceLastAug = Date.now() - resetInfo.lastAugReset;
        const shouldKickstartHackXp = !options['money-focus'] && (playerHackSkill() < 500 && timeSinceLastAug < 600000 && reqRam(16)); // RamReq ensures we don't attempt this in BN1.1
        studying = shouldKickstartHackXp ? true : false; // Flag will be used to prevent focus-stealing scripts from running until hack.js is done studying.
        if (studying)
            focusReservedUntil = Date.now() + 5000 + 1000 * (options['initial-study-time'] + options['initial-hack-xp-time']);

        if (shouldKickstartHackXp) {
            log(ns, `INFO: ${getFilePath('hack.js')} will handle initial study/hack-XP kickstart.`);
        }

        await doDaemonOrchestrationLoop(ns);
    }

    /** Periodic scripts helper function: In bitnodes with hack income disabled, don't waste money on improving hacking infrastructure */
    function shouldImproveHacking() {
        return 0 != (bitNodeMults.ScriptHackMoneyGain * bitNodeMults.ScriptHackMoney) || // Check for disabled hack-income
            getPlayerMoney(ns) > 1e12 || // If we have sufficient money, we may consider improving hack infrastructure (to earn hack exp more quickly)
            bitNodeN === 8 // The exception is in BN8, we still want lots of hacking to take place to manipulate stocks, which requires this infrastructure (TODO: Strike a balance between spending on this stuff and leaving money for stockmaster.js)
    }

    /** Periodic scripts helper function: Get how much we're willing to spend on new servers (host-manager.js budget) */
    function getHostManagerBudget() {
        if (!options['money-focus'] && bitNodeN!==8)
            return remainingIncomeBudget(Math.max(incomePurchaseCap(moneySources?.sinceInstall,options['cloud-income-fraction']),getPlayerMoney(ns)*Math.max(0,Math.min(1,Number(options['infrastructure-cash-fraction'])||0))),getTrackedCloudSpend(ns));
        return Math.max(getPlayerMoney(ns)*Math.max(0,Math.min(1,Number(options['infrastructure-cash-fraction'])||0)),
            remainingCloudBudget(moneySources?.sinceInstall ?? {}, getTrackedCloudSpend(ns),options['max-purchased-server-spend'], bitNodeN));
    }

    /** Check running status of scripts on servers
     * @param {NS} ns
     * @param {string} scriptName
     * @returns {[string, pid]} */
    function whichServerIsRunning(ns: NS, scriptName: string, canUseCache = true): [string | null, number | null] {
        for (const server of getAllServers()) {
            const psList = processList(ns, server.name, canUseCache);
            const matches = psList.filter(p => p.filename == scriptName);
            const firstMatch = matches[0];
            if (firstMatch) return [server.name, firstMatch.pid];
        }
        return [null, null];
    }

    /** Helper to kick off external scripts
     * @param {NS} ns
     * @returns {Promise<boolean>} true if all scripts have been launched */
    async function runStartupScripts(ns: NS) {
        let launched = 0;
        for (const script of asynchronousHelpers) {
            if (script.relaunchIfExited && whichServerIsRunning(ns, script.name, false)[0] == null)
                script.isLaunched = false;
            if (script.isLaunched) continue;
            try {
                if (!(await tryRunTool(ns, getTool(script)))) continue;
            } catch (error) {
                // A broken or temporarily unavailable manager must not restart daemon
                // or prevent unrelated managers from starting.
                const now = Date.now();
                if (!script.lastLaunchErrorAt || now - script.lastLaunchErrorAt >= 60000) {
                    script.lastLaunchErrorAt = now;
                    log(ns, "WARN: Helper " + script.name + " launch deferred: " + getErrorInfo(error), false, "warning");
                }
                continue;
            }
            if (++launched > 1) await ns.sleep(1); // If we successfully launch more than 1 script at a time, yeild execution a moment to give them a chance to complete, so many aren't all fighting for temp RAM at the same time.
            script.isLaunched = true;
        }
        // if every helper is launched already return "true" so we can skip doing this each cycle going forward.
        return asynchronousHelpers.reduce((allLaunched, tool) => allLaunched && (tool.isLaunched ?? false), true);
    }

    /** Checks whether it's time for any scheduled tasks to run
     * @param {NS} ns */
    async function runPeriodicScripts(ns: NS) {
        const now = Date.now();
        let infiltrating = false;
        try {
            const game = eval("window");
            const solverTickAge = now - Number(game.bbInfPerformance?.lastTick);
            infiltrating = Boolean(game.tmrAutoInf) && solverTickAge >= 0 && solverTickAge < 2_000;
        } catch {}
        for (let offset = 0; now >= nextPeriodicLaunchAt && offset < periodicScripts.length; offset++) {
            const index = (periodicCursor + offset) % periodicScripts.length;
            const script = periodicScripts[index];
            if (!script) continue;
            if (infiltrating && script.name !== "faction-manager.js") continue;
            // Only run this tool if it's been more than <task.interval> milliseconds since it was last run
            const timeSinceLastRun = Date.now() - (script.lastRun || 0);
            const funding=readSleeveFunding(ns);
            const interval: number=funding&&["host-manager.js","/Tasks/ram-manager.js","hacknet-upgrade-manager.js"].includes(script.name)?8000:script.interval ?? 0;
            if (timeSinceLastRun <= interval) continue;
            script.lastRun = Date.now(); // Update the last run date whether we successfully ran it or not           
            try {
                if (await tryRunTool(ns, getTool(script))) {
                    nextPeriodicLaunchAt = Date.now() + 1000;
                    periodicCursor = (index + 1) % periodicScripts.length;
                    break;
                }
            } catch (error) {
                log(ns, "WARN: Periodic helper " + script.name + " deferred: " + getErrorInfo(error), false, "warning");
            }
        }

        // Hack: this doesn't really belong here, but is essentially a "temp script" we periodically run when needed
        // Super-early aug, if we are poor, spend hashes as soon as we get them for a quick cash injection. (Only applies if we have hacknet servers)
        if (!options['disable-spend-hashes'] && await hasHacknetHashCapacity(ns)) { // See if we have hash-producing hacknet servers, and spending hashes for money isn't disabled
            if (homeServer!.getMoney() < options['spend-hashes-for-money-when-under'] // Only if money is below the configured threshold
                && homeServer!.ramAvailable(/*ignoreReservedRam:*/true) >= 5.6) { // Ensure we have spare RAM to run this temp script
                await runCommand(ns, `0; if(ns.hacknet.spendHashes("Sell for Money")) ns.toast('Sold 4 hashes for \$1M', 'success')`, '/Temp/sell-hashes-for-money.js');
            }
        }
    }

    // Helper that gets the either invokes a function that returns a value, or returns the value as-is if it is not a function.
    const funcResultOrValue = async (fnOrVal: unknown): Promise<unknown> => typeof fnOrVal === 'function' ? await (fnOrVal as () => unknown)() : fnOrVal;
        const scriptBaseName = (script: string | null | undefined): string => String(script || "").split('/').pop() ?? '';
        const isScriptDisabled = (script: string) => options['disable-script'].some((disabled: string) =>
            disabled == script || scriptBaseName(disabled) == scriptBaseName(script)) ||
            isScriptDisabledByOverrides(readPolicyOverrides(ns), script); // dashboard.js module toggles
        const argsEqual = (a: unknown[] = [], b: unknown[] = []) => a.length == b.length && a.every((value, index) => String(value) == String(b[index]));
        const hasHomeRamAfterLaunch = (tool: Tool) => tool.ignoreReservedRam ||
            homeServer!.totalRam(true) < 32 ||
            (homeServer!.ramAvailable(true) - tool.cost) >= homeReservedRam;

    /** Returns true if the tool is running (including if it was already running), false if it could not be run.
     * @param {NS} ns
     * @param {Tool} tool */
    async function tryRunTool(ns: NS, tool: Tool | undefined) {
        if (!tool) return false;
        // Daedalus cash hold disables ordinary trading, not the explicit one-shot
        // liquidation that funds the invitation. No other disabled tool is exempt.
        const forcedStockSale=scriptBaseName(tool.name)==="stockmaster.js" &&
            options['autopilot-mode'] && options['force-stock-liquidate'];
        if (isScriptDisabled(tool.name) && !forcedStockSale) {
            if (verbose) log(ns, `Tool ${tool.name} was not launched as it was specified with --disable-script`);
            return false;
        }
        if (tool.shouldRun != null && !Boolean(await tool.shouldRun())) { // Check the script's own conditions for being run
            if (verbose) log(ns, `INFO: Tool ${tool.name} was not launched as its shouldRun() function returned false.`);
            return false;
        }
        if (!(await doesFileExist(ns, tool.name))) { // Ensure the script exists
            log(ns, `ERROR: Tool ${tool.name} was not found on ${daemonHost}`, true, 'error');
            return false;
        }
        const args = decodeScriptArgs((await funcResultOrValue(tool.args)) || []); // Support static args and functions returning args.
        let [runningOnServer, runningPid] = whichServerIsRunning(ns, tool.name, false);
        if (runningOnServer != null) { // Ensure the script isn't already running
            const runningProcess = processList(ns, runningOnServer, false).find(process => process.pid == runningPid);
            if (tool.restartOnArgsChange && runningProcess && runningPid !== null && !argsEqual(runningProcess.args, args)) {
                log(ns, `INFO: Restarting ${tool.name} with updated args [${args.join(", ")}].`, false, 'info');
                ns.kill(runningPid!);
                await ns.sleep(50);
            } else {
                if (verbose) log(ns, `INFO: Tool ${tool.name} is already running on server ${runningOnServer} as pid ${runningPid}.`);
                tailToolIfNeeded(ns, tool, runningPid, args, runningOnServer);
                return true;
            }
        }
        if (Date.now() - tool.lastLaunchAttempt < Math.max(5000, tool.cooldownMs || 0)) {
            if (verbose) log(ns, `INFO: Tool ${tool.name} was not launched because it is within its ${formatDuration(tool.cooldownMs)} launch cooldown.`);
            return false;
        }
        // If all criteria pass, launch the script on home, or wherever we have space for it.
        tool.lastLaunchAttempt = Date.now();
        const lowHomeRam = homeServer!.totalRam(true) < 32; // Special-case. In early BN1.1, when home RAM is <32 GB, allow certain scripts to be run on any host
        // The one-shot sale is a progression-critical burst, so it may use the
        // reserved helper RAM. Normal stock trading still obeys the RAM floor.
        if (!lowHomeRam && !forcedStockSale && !hasHomeRamAfterLaunch(tool)) {
            if (verbose)
                log(ns, `INFO: Tool ${tool.name} was not launched because daemon is preserving ${formatRam(homeReservedRam)} home RAM.`);
            return false;
        }
        const runResult = [
            "tor-manager.js",
            "program-manager.js",
            "darknet-manager.js"
        ].includes(scriptBaseName(tool.name)) ?
            await exec(ns, tool.name, "home",
                tool.runOptions, ...args) :
            scriptBaseName(tool.name) === "darknet-manager.js" ?
                await exec(ns, tool.name, "home",
                    tool.runOptions, ...args) :
            lowHomeRam ?
            (await arbitraryExecution(ns, tool, 1, args, getServerByName(backupServerName)?.hasRoot() === true ? backupServerName : (daemonHost ?? "home"))) :
            (await exec(ns, tool.name, daemonHost, tool.runOptions, ...args));
        if (runResult) {
            [runningOnServer, runningPid] = whichServerIsRunning(ns, tool.name, false);
            if (verbose)
                log(ns, `INFO: Ran tool: ${tool.name} ` + (args.length > 0 ? `with args ${JSON.stringify(args)} ` : '') +
                    (runningPid ? `on server ${runningOnServer} (pid ${runningPid}).` : 'but it shut down right away.'));
            tailToolIfNeeded(ns, tool, runningPid, args, runningOnServer);
            return true;
        } else {
            const errHost = getServerByName(daemonHost);
            log(ns, `WARN: Tool could not be run on ${lowHomeRam ? "any host" : errHost} at this time (likely due to insufficient RAM. Requires: ${formatRam(tool.cost)} ` +
                (lowHomeRam ? '' : `FREE: ${formatRam(errHost?.ramAvailable(/*ignoreReservedRam:*/true) ?? 0)})`) + `: ${tool.name} [${args}]`, false, lowHomeRam ? undefined : 'warning');
        }
        return false;
    }

    function tailToolIfNeeded(ns: NS, tool: Tool, runningPid: number | null, args: ScriptArg[] = [], runningOnServer: string | null = daemonHost) {
        if (tool.shouldTail != true || !runningPid || tool.lastTailedPid == runningPid) return;
        log(ns, `Tailing Tool: ${tool.name}` + (args.length > 0 ? ` with args ${JSON.stringify(args)}` : '') + ` on server ${runningOnServer} (pid ${runningPid})`);
        tail(ns, runningPid);
        applyToolTailLayout(ns, tool, runningPid);
        tool.lastTailedPid = runningPid;
    }

    function applyToolTailLayout(ns: NS, tool: Tool, pid: number) {
        if (tool.tailLayout != "work") return;
        const width = Number(options['work-tail-width']);
        const height = Number(options['work-tail-height']);
        const x = Number(options['work-tail-x']);
        const y = Number(options['work-tail-y']);
        if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0)
            ns.ui.resizeTail(width, height, pid);
        if (Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0)
            ns.ui.moveTail(x, y, pid);
    }

    /** Wrapper for ns.exec which automatically retries if there is a failure.
     * @param {NS} ns
     * @param {string} script - Filename of script to execute.
     * @param {string?} hostname - Hostname of the target server on which to execute the script.
     * @param {number|RunOptions?} numThreadsOrOptions - Optional thread count or RunOptions. Default is { threads: 1, temporary: true }
     * @param {any} args - Additional arguments to pass into the new script that is being run. Note that if any arguments are being passed into the new script, then the third argument numThreads must be filled in with a value.
     * @returns â€” Returns the PID of a successfully started script, and 0 otherwise.
     * Workaround a current bitburner bug by yeilding briefly to the game after executing something. **/
    async function exec(ns: NS, script: string, hostname: string | null = null, numThreadsOrOptions: number | ToolRunOptions | null = null, ...args: ScriptArg[]): Promise<number> {
        // Defaults
        hostname ??= daemonHost;
        if (hostname === null) throw new Error('No execution host is available.');
        numThreadsOrOptions ??= { threads: 1, temporary: true };
        let fnRunScript = () => ns.exec(script, hostname, numThreadsOrOptions, ...args);
        // Wrap the script execution in an auto-retry to handle e.g. temporary ram issues.
        let p;
        const pid = await autoRetry(ns, async () => {
            p = fnRunScript();
            return p;
        }, p => {
            if (p == 0) log(ns, `WARNING: pid = ${p} after trying to exec ${script} on ${hostname}. Trying again...`, false, "warning");
            return p !== 0;
        }, () => String(new Error(`Failed to exec ${script} on ${hostname}. ` +
            `This is likely due to having insufficient RAM.\nArgs were: [${args}]`)),
            undefined, undefined, undefined, verbose, verbose);
        return pid; // Caller is responsible for handling errors if final pid returned is 0 (indicating failure)
    }

    // Shared by startup helper admission and the ongoing orchestration loop.
    async function isPlayerInGang(ns: NS): Promise<boolean> {
        if (playerInGang) return true;
        if (!(2 in dictSourceFiles)) return false;
        try {
            return playerInGang = requireBoolean(await getNsDataThroughFile(ns, 'ns.gang.inGang()'), 'ns.gang.inGang()');
        } catch {
            return false;
        }
    }

    // Daemon orchestration loop. Hacking/prep/targeting is handled by hack.js.
    /** @param {NS} ns **/
    async function doDaemonOrchestrationLoop(ns: NS) {
        let loops = -1;
        do {
            loops++;
            if (loops > 0) await ns.sleep(loopInterval);
            psCache = {};
            await buildServerList(ns, true);
            await updateCachedServerData(ns);
            refreshHomeReservedRam(ns);
            await getPlayerInfo(ns);
            // Upstream refreshed this every 60 loops; the hack.js split (8eb194c) dropped it, so moneySources
            // (Hacknet/cloud per-install budgets) only updated when a new server appeared and froze in between.
            if (loops > 0 && loops % 60 == 0) {
                try { await refreshDynamicServerData(ns); }
                catch (err) { log(ns, `WARNING: Could not refresh dynamic server data. ${getErrorInfo(err)}`, false, 'warning'); }
            }
            if(bitNodeN===3&&!playerInGang&&loops%30===0&&await isPlayerInGang(ns)){
                const worker=asynchronousHelpers.find(t=>scriptBaseName(t.name)==="work-for-factions.js");
                if(worker){worker.isLaunched=false;allHelpersRunning=false;}
            }
            try{maintainBn3Corporation(ns);}catch(error){ns.print('WARN: Corporation admission: '+getErrorInfo(error));}
            try{await reconcileHomeFactionShare(ns);}catch(error){ns.print("WARN: Home faction sharing: "+getErrorInfo(error));}
            if (studying && Date.now() >= focusReservedUntil)
                studying = false;
            const hackRunner = asynchronousHelpers.find(tool => scriptBaseName(tool.name) == 'hack.js');
            if (hackRunner && !whichServerIsRunning(ns, hackRunner.name, false)[0]) {
                hackRunner.isLaunched = false;
                allHelpersRunning = false;
            }
            if (!allHelpersRunning || loops % 60 == 0)
                allHelpersRunning = await runStartupScripts(ns);
            await runPeriodicScripts(ns);
            await collectCorporationSnapshot(ns);
        } while (!runOnce);
    }

    // Get a dictionary from retrieving the same infromation for every server name
    async function getServersDict(ns: NS, command: string): Promise<Record<string, number>> {
        const result = await getNsDataThroughFile(ns, `Object.fromEntries(ns.args.map(server => [server, ns.${command}(server)]))`,
            `/Temp/${command}-all.txt`, allHostNames);
        if (!isRecord(result) || !Object.values(result).every(value => typeof value === 'number')) throw new Error(`Server data query '${command}' returned invalid data.`);
        return Object.fromEntries(Object.entries(result).map(([name, value]) => [name, value as number]));
    }

    let dictServerRequiredHackinglevels: Record<string, number> = {};
    let dictServerMinSecurityLevels: Record<string, number> = {};
    let dictServerMaxRam: Record<string, number> = {};
    let dictServerProfitInfo: Record<string, { hostname: string; gainRate: number; expRate: number }> | null = null;

    /** Gathers up arrays of server data via external request to have the data written to disk.
     * This data should only need to be gathered once per run, as it never changes
     * @param {NS} ns */
    async function getStaticServerData(ns: NS) {
        if (verbose) log(ns, `getStaticServerData: ${allHostNames}`);
        dictServerRequiredHackinglevels = await getServersDict(ns, 'getServerRequiredHackingLevel');
        // Also immediately retrieve the data which is occasionally updated
        await updateCachedServerData(ns);
        await refreshDynamicServerData(ns);
    }

    /** Refresh information about servers that should be updated once per loop, but doesn't need to be up-to-the-second.
     * @param {NS} ns */
    async function updateCachedServerData(ns: NS) {
        //if (verbose) log(ns, `updateCachedServerData`);
        dictServerMaxRam = await getServersDict(ns, 'getServerMaxRam');
    }

    /** Refresh data that might change rarely over time, but for which having precice up-to-the-minute information isn't critical.
     * @param {NS} ns */
    async function refreshDynamicServerData(ns: NS) {
        if (verbose) log(ns, `refreshDynamicServerData: ${allHostNames}`);
        // Min Security / Max Money can be affected by Hashnet purchases, so we should update this occasionally
        dictServerMinSecurityLevels = await getServersDict(ns, 'getServerMinSecurityLevel');
        // Get relative profitability for hash spending. If RAM is tight, fall back rather than crashing orchestration.
        try {
            const includeHacknetRam = options['money-focus'] && !options['preserve-hacknet-servers'];
            const analyzeHackArgs = ['--all', '--silent', '--automated'];
            if (includeHacknetRam) analyzeHackArgs.push('--include-hacknet-ram');
            const pid = await exec(ns, getFilePath('analyze-hack.js'), null, null, ...analyzeHackArgs);
            await waitForProcessToComplete_Custom(ns, getHomeProcIsAlive(ns), pid);
            const analyzeHackResult = ns.read(automatedProfitReportFile(includeHacknetRam));
            if (!analyzeHackResult) dictServerProfitInfo = null;
            if (!analyzeHackResult)
                log(ns, "WARNING: analyze-hack info unavailable. Will use fallback approach.");
            else
                dictServerProfitInfo = requireProfitInfo(JSON.parse(analyzeHackResult));
        } catch (err) {
            dictServerProfitInfo = null;
            log(ns, `WARNING: Could not run analyze-hack.js; hash spending will wait for profitability data. ${getErrorInfo(err)}`, false, 'warning');
        }
        // Hack: Below concerns aren't related to "server data", but are things we also wish to refresh just once in a while
        // Determine whether we have purchased stock API accesses yet (affects reserving and attempts to manipulate stock markets)
        haveTixApi = haveTixApi || requireBoolean(await getNsDataThroughFile(ns, `ns.stock.hasTixApiAccess()`), 'TIX API status');
        have4sApi = have4sApi || requireBoolean(await getNsDataThroughFile(ns, `ns.stock.has4SDataTixApi()`), '4S API status');
        // Update our cache of income / expenses by category
        moneySources = requireMoneySources(await getNsDataThroughFile(ns, 'ns.getMoneySources()'));
        try { await refreshCloudSpending(ns, getNsDataThroughFile); }
        catch (err) { log(ns, `WARNING: Could not refresh cloud spending. ${getErrorInfo(err)}`, false, 'warning'); }
        // Compare observed hacking economics against cash-equivalent hash production.
        // This is diagnostic only; a hash can have higher progression value than cash.
        if(9 in dictSourceFiles){
            try{
                const hash=await getHacknetHashStatus(ns);
                const sample=JSON.parse(ns.read('/Temp/infrastructure-roi.txt')||'null');
                const now=Date.now();
                // Upstream referenced startup()'s local resetInfo here (a ReferenceError swallowed by catch); use the shared reset snapshot.
                const resetInfo=benchmarkResetInfo;
                if(resetInfo&&(hash?.capacity??0)>0&&sample?.nodeStart===resetInfo.lastNodeReset&&sample?.augStart===resetInfo.lastAugReset&&now>=sample.ts&&now-sample.ts<=150000){
                    // Keep optional diagnostic RAM requirements separate from the
                    // existing hash-status helper, so hash spending cannot be blocked.
                    const fleet=await getNsDataThroughFile(ns,`Array.from({length:ns.hacknet.numNodes()},(_,i)=>{
                        const n=ns.hacknet.getNodeStats(i);
                        return {ram:n.ram,ramUsed:n.ramUsed??0,production:n.production};
                    })`,'/Temp/hacknet-ram-opportunity.txt',[],false,1,0,true);
                    if(!Array.isArray(fleet))throw Error("Hacknet fleet diagnostic unavailable");
                    const ram=fleet.reduce((n,v)=>n+Math.max(0,Number(v.ram)||0),0);
                    const used=fleet.reduce((n,v)=>n+Math.max(0,Number(v.ramUsed)||0),0);
                    const hashesPerSecond=fleet.reduce((n,v)=>n+Math.max(0,Number(v.production)||0),0);
                    const hashCashPerFreeGbSecond=ram>used?hashesPerSecond*250000/(ram-used):null;
                    const hackingCashPerProductiveGbSecond=sample.productiveRam>0&&Number.isFinite(sample.conservativeIncomeRate)?sample.conservativeIncomeRate/sample.productiveRam:null;
                    writeBenchmark(ns,{event:'hacknet_ram_opportunity',ram,used,hashesPerSecond,hashCashPerFreeGbSecond,hackingCashPerProductiveGbSecond,productiveUtilization:sample.productiveUtilization,estimated:true},'daemon',resetInfo);
                }
            }catch{}
        }
        // BENCHMARK-V2: record the spending allowance even when no purchasing manager launches.
        try {
            writeBenchmark(ns, {
                schema: 1, event: "spending_snapshot", ts: Date.now(),
                node: bitNodeN, nodeStart: benchmarkResetInfo?.lastNodeReset ?? null, augStart: benchmarkResetInfo?.lastAugReset ?? null,
                cash: getPlayerMoney(ns), globalReserve: Number(ns.read("reserve.txt") || 0),
                effectiveReserve: reservedMoney(ns), cloudBudget: getHostManagerBudget(),
                cloudSpentSinceInstall: getTrackedCloudSpend(ns), cloudSpendingRevision,
                have4sApi, haveTixApi, homePriorityTarget: getPriorityHomeRam(),
                cloudHackIncomeFraction: options['max-purchased-server-spend'],
                currentCycleIncome:currentIncome(moneySources?.sinceInstall),
                infrastructureCashFraction:options['infrastructure-cash-fraction'],
                infrastructureCashCap:getPlayerMoney(ns)*Number(options['infrastructure-cash-fraction']),
                cloudIncomeFraction:options['cloud-income-fraction'],
                hacknetIncomeFraction:options['hacknet-income-fraction'],
                hacknetIncomeCap:remainingIncomeBudget(
                     Math.max(incomePurchaseCap(moneySources?.sinceInstall,options['hacknet-income-fraction']),getPlayerMoney(ns)*Math.max(0,Math.min(1,Number(options['infrastructure-cash-fraction'])||0))),
                     Math.max(0,-(moneySources?.sinceInstall?.hacknet_expenses||0))),
                incomePurchasePolicy:!options['money-focus']&&bitNodeN!==8,
                hacknetEnabled: options['enable-hacknet-upgrade-manager'],
                hackingInvestmentEnabled: shouldImproveHacking()
            }, "daemon");
        } catch { /* Telemetry must not interfere with manager scheduling. */ }
    }

    class Server {
        ns: NS;
        name: string;
        _hasRootCached: boolean | null = null;
        _files: Set<string> | null = null;
        /** @param {NS} ns
         * @param {string} node - a.k.a host / server **/
        constructor(ns: NS, node: string) {
            this.ns = ns; // TODO: This might get us in trouble
            this.name = node;
            this._hasRootCached = null; // Once we get root, we never lose it, so we can stop asking
            this._files = (/**@returns{Set<string>}*/() => null)(); // Unfortunately, can't cache this forever because a "kill-all-scripts.js" or "cleanup.js" run will wipe them.
        }
        resetCaches() {
            this._files = null;
            // Once true - Does not need to be reset, because once rooted, this fact will never change
            if (this._hasRootCached == false) this._hasRootCached = null;
        }
        getMoney() { return this.ns.getServerMoneyAvailable(this.name); }
        /** Does this server have a copy of this file on it last we checked?
         * @param {string} fileName */
        async hasFile(fileName: string): Promise<boolean> {
            this._files ??= new Set(decodeStringList(await getNsDataThroughFile(ns, 'ns.ls(ns.args[0])', null, [this.name])));
            // The game does not start folder names with a slash, we have to remove this before searching the ls result
            if (fileName.startsWith('/')) fileName = fileName.substring(1);
            return this._files.has(fileName);
        }
        hasRoot() { return this._hasRootCached ??= this.ns.hasRootAccess(this.name); }
        isHost() { return this.name == daemonHost; }
        totalRam(ignoreReservedRam = false) {
            let maxRam = dictServerMaxRam[this.name]; // Use a cached max ram amount to save time.
            if (maxRam == null) throw new Error(`Dictionary of servers' max ram was missing information for ${this.name}`);
            // Complete HACK: but for most planning purposes, we want to pretend home has less ram to leave room for temp scripts to run
            if (!ignoreReservedRam && (this.name == "home" ||
                (this.name == backupServerName && (dictServerMaxRam["home"] ?? 0) <= 16))) // Double-hack: When home RAM sucks (start of BN 1.1) reserve a server for helpers.
                maxRam = Math.max(0, maxRam - homeReservedRam);
            return maxRam;
        }
        usedRam() { return this.ns.getServerUsedRam(this.name); }
        ramAvailable(ignoreReservedRam = false) { return this.totalRam(ignoreReservedRam) - this.usedRam(); }
    }

    // Helpers to get slices of info / cumulative stats across all rooted servers
    function getNetworkStats() {
        const rootedServers = getAllServers().filter(server => server.hasRoot());
        const listOfServersFreeRam = rootedServers.map(s => s.ramAvailable()).filter(ram => ram > 1.6); // Servers that can't run a script don't count
        const totalMaxRam = rootedServers.map(s => s.totalRam()).reduce((a, b) => a + b, 0);
        const totalFreeRam = Math.max(0, listOfServersFreeRam.reduce((a, b) => a + b, 0)); // Hack, free ram can be negative due to "pretending" reserved home ram doesn't exist. Clip to 0
        return {
            listOfServersFreeRam: listOfServersFreeRam,
            totalMaxRam: totalMaxRam,
            totalFreeRam: totalFreeRam,
            totalUsedRam: totalMaxRam - totalFreeRam,
            // The money we could make if we took 100% from every currently hackable server, to help us guage how relatively profitable each server is
            //totalMaxMoney: rootedServers.filter(s => s.canHack() && s.shouldHack()).map(s => s.getMaxMoney()).reduce((a, b) => a + b, 0)
        };
    }
    // Intended as a high-powered "figure this out for me" run command.
    // If it can't run all the threads at once, it runs as many as it can across the spectrum of daemons available.
    /** @param {NS} ns
     * @param {Tool} tool - An object representing the script being executed **/
    async function arbitraryExecution(ns: NS, tool: Tool, threads: number, args: ScriptArg[], preferredServerName: string | null = null, useSmallestServerPossible = false, allowThreadSplitting: boolean | null = null) {
        // We will be using the list of servers that is sorted by most available ram
        const igRes = tool.ignoreReservedRam; // Whether this tool ignores "reserved ram"
        const rootedServersByFreeRam = getAllServersByFreeRam().filter(server => server.hasRoot() && server.totalRam(igRes) > 1.6);
        // Sort servers by total ram, and try to fill these before utilizing another server.
        const preferredServerOrder = getAllServersByMaxRam().filter(server => server.hasRoot() && server.totalRam(igRes) > 1.6);
        if (useSmallestServerPossible) // If so-configured, fill up small servers before utilizing larger ones (can be laggy)
            preferredServerOrder.reverse();

        // IDEA: "home" is more effective at grow() and weaken() than other nodes (has multiple cores) (TODO: By how much?)
        //       so if this is one of those tools, put it at the front of the list of preferred candidates, otherwise keep home ram free if possible
        //       TODO: This effort is wasted unless we also scale down the number of threads "needed" when running on home. We will overshoot grow/weaken
        const homeIndex = preferredServerOrder.findIndex(i => i.name == "home");
        if (homeIndex > -1) { // Home server might not be in the server list at all if it has insufficient RAM
            const home = preferredServerOrder.splice(homeIndex, 1)[0];
            if (!home) return false;
            if (tool.shortName == "grow" || tool.shortName == "weak" || preferredServerName == "home")
                preferredServerOrder.unshift(home); // Send to front
            else
                preferredServerOrder.push(home); // Otherwise, send it to the back (reserve home for scripts that benefit from cores) and use only if there's no room on any other server.
        }
        // Push all "hacknet servers" to the end of the preferred list, since they will lose productivity if used
        // Array.indexOf compares by identity, so the original predicate callback never matches a server entry.
        const anyHacknetNodes: Server[] = [];
        preferredServerOrder.push(...anyHacknetNodes);

        // Allow for an overriding "preferred" server to be used in the arguments, and slot it to the front regardless of the above
        if (preferredServerName && preferredServerName != "home" /*home is handled above*/ && preferredServerOrder[0]?.name != preferredServerName) {
            const preferredServerIndex = preferredServerOrder.findIndex(i => i.name == preferredServerName);
            if (preferredServerIndex != -1) {
                const preferredServer = preferredServerOrder.splice(preferredServerIndex, 1)[0];
                if (preferredServer) preferredServerOrder.unshift(preferredServer);
            }
            else
                log(ns, `ERROR: Configured preferred server "${preferredServerName}" for ${tool.name} is not a valid server name`, true, 'error');
        }
        if (verbose) log(ns, `Preferred Server ${preferredServerName ?? "(any)"} for ${threads} threads of ${tool.name} (use small=` + `${useSmallestServerPossible})` +
            ` resulted in preferred order:${preferredServerOrder.map(s => ` ${s.name} (${formatRam(s.ramAvailable(igRes))})`)}`);

        // Helper function to compute the most threads a server can run
        const computeMaxThreads = (server: Server): number => {
            if (tool.cost == 0) return 1;
            let ramAvailable = server.ramAvailable(igRes);
            // Note: To be conservative, we allow double imprecision to cause this floor() to return one less than should be possible,
            //       because the game likely doesn't account for this imprecision (e.g. let 1.9999999999999998 return 1 rather than 2)
            return Math.floor((ramAvailable / tool.cost)/*.toPrecision(14)*/);
        };

        let remainingThreads = threads;
        let splitThreads = false;
        let lastTargetServer: Server | undefined;
        for (let i = 0; i < rootedServersByFreeRam.length && remainingThreads > 0; i++) {
            let targetServer = rootedServersByFreeRam[i];
            if (!targetServer) continue;
            lastTargetServer = targetServer;
            const maxThreadsHere = Math.min(remainingThreads, computeMaxThreads(targetServer));
            if (maxThreadsHere <= 0)
                continue; //break; HACK: We don't break here because there are cases when sort order can change (e.g. we've reserved home RAM)

            // If this server can handle all required threads, see if a server that is more preferred also has room.
            // If so, we prefer to pack that server with more jobs before utilizing another server.
            if (maxThreadsHere == remainingThreads) {
                for (let j = 0; j < preferredServerOrder.length; j++) {
                    const nextMostPreferredServer = preferredServerOrder[j];
                    if (!nextMostPreferredServer) continue;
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
                    missing_scripts.push(getFilePath('/Tasks/contractor.js.solver.js'), getFilePath('/Tasks/run-with-delay.js'))
                if (verbose)
                    log(ns, `Copying ${tool.name} and ${missing_scripts.length - 1} dependencies from ${daemonHost} to ${targetServer.name} so that it can be executed remotely.`);
                await getNsDataThroughFile(ns, `ns.scp(ns.args.slice(2), ns.args[0], ns.args[1])`, '/Temp/copy-scripts.txt', [targetServer.name, daemonHost, ...missing_scripts])
                missing_scripts.forEach(s => { if (targetServer?._files) Reflect.set(targetServer._files, s, true); }); // Make note that these files now exist on the target server
                //await ns.sleep(5); // Workaround for Bitburner bug https://github.com/danielyxie/bitburner/issues/1714 - newly created/copied files sometimes need a bit more time, even if awaited
            }
            // By default, tools executed in this way will be marked as "temporary" (not to be included in the save file or recent scripts history)
            const pid = await exec(ns, tool.name, targetServer.name, { threads: maxThreadsHere, temporary: (tool.runOptions.temporary ?? true) }, ...(args || []));
            if (pid == 0) {
                log(ns, `ERROR: Failed to exec ${tool.name} on server ${targetServer.name} with ${maxThreadsHere} threads`, false, 'error');
                return false;
            }
            // Decrement the threads that have been successfully scheduled
            remainingThreads -= maxThreadsHere;
            if (remainingThreads > 0) {
                if (!(allowThreadSplitting || tool.isThreadSpreadingAllowed)) break;
                if (verbose) log(ns, `INFO: Had to split ${threads} ${tool.name} threads across multiple servers. ${maxThreadsHere} on ${targetServer.name}`);
                splitThreads = true;
            }
        }
        // The run failed if there were threads left to schedule after we exhausted our pool of servers
        if (remainingThreads > 0 && threads < Number.MAX_SAFE_INTEGER) {
            const keepItQuiet = options['silent-misfires'] || homeServer!.ramAvailable(true) <= 16; // Don't confuse new users with transient errors when first getting going
            log(ns, `${keepItQuiet ? 'WARN' : 'ERROR'}: Ran out of RAM to run ${tool.name} on ${splitThreads ? 'all servers (split)' : `${lastTargetServer?.name ?? ''} `}- ` +
                `${threads - remainingThreads} of ${threads} threads were spawned.`, false, keepItQuiet ? undefined : 'error');
        }
        // if (splitThreads && !tool.isThreadSpreadingAllowed) return false; // TODO: Don't think this is needed anymore. We allow overriding with "allowThreadSplitting" in some cases, doesn't mean this is an error
        return remainingThreads == 0;
    }

    /** @param {NS} ns **/
    // Kills all scripts running the specified tool and targeting one of the specified servers if stock market manipulation is enabled
    /** Helper to kill a list of process ids
     * @param {NS} ns **/
    async function killProcessIds(ns: NS, processIds: number[]): Promise<number> {
        return await runCommand(ns, `ns.args.forEach(ns.kill)`, '/Temp/kill-pids.js', processIds);
    }

    /** @param {Server} server **/
    function addServer(ns: NS, server: Server, verbose: boolean): void {
        if (verbose) log(ns, `Adding a new server to all lists: ${server}`);
        _allServers.push(server);
        if (server.name == daemonHost)
            homeServer = server;
        resetServerSortCache(); // Reset the cached sorted lists of objects
    }

    function removeServerByName(ns: NS, deletedHostName: string): void {
        // Remove from the list of server names
        let findIndex = allHostNames.indexOf(deletedHostName)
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
    async function buildServerList(ns: NS, verbose = false) {
        // Get list of servers (i.e. all servers on first scan, or newly purchased servers on subsequent scans)
        let scanResult = decodeStringList(await getNsDataThroughFile(ns, 'scanAllServers(ns)'));
        // Daemon-managed helpers should not consume hacknet server RAM; it reduces hash production.
        scanResult = scanResult.filter(hostName => !hostName.startsWith('hacknet-server-') && !hostName.startsWith('hacknet-node-'))
        // Remove all servers we currently have added that are no longer being returned by the above query
        for (const hostName of allHostNames.filter(hostName => !scanResult.includes(hostName)))
            removeServerByName(ns, hostName);
        // Check if any of the servers are new to us
        const newServers = scanResult.filter(hostName => !allHostNames.includes(hostName))
        if (newServers.length == 0) return; // If not, we're done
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
    function getServerByName(hostname: string | null | undefined): Server | undefined {
        const findResult = getAllServers().find(s => s.name == hostname)
        // Below can be used for debugging, but generally we allow a failed attempt to find a server (at startup)
        // if (!findResult) throw new Error(`Failed to find server for "${hostname}" in list of servers: ${getAllServers().map(s => s.name)}`);
        return findResult;
    }

    // Note: We maintain copies of the list of servers, in different sort orders, to reduce re-sorting time on each iteration
    let _serverListByFreeRam: Server[] | undefined = undefined;
    let _serverListByMaxRam: Server[] | undefined = undefined;
    const resetServerSortCache = () => _serverListByFreeRam = _serverListByMaxRam = undefined;

    /** @param {Server[]} toSort
     * @param {(a: Server, b: Server) => number} compareFn
     * @returns {Server[]} List sorted by the specified compare function */
    function _sortServersAndReturn(toSort: Server[], compareFn: (a: Server, b: Server) => number): Server[] {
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
    function sortServerTieBreaker(a: Server, b: Server): number {
        // Sort servers by name, except daemon servers are sorted by their prefix
        return (a.name.startsWith(purchasedServersName) && b.name.startsWith(purchasedServersName)) ?
            (Number("1" + a.name.substring(purchasedServersName.length + 1)) - Number("1" + b.name.substring(purchasedServersName.length + 1))) :
            a.name.localeCompare(b.name); // Other servers, basic sort by name
    }

    async function runCommand(ns: NS, command: string, fileName: string | null = null, args: ScriptArg[] = [], verbose = false, maxRetries = 5, retryDelayMs = 50, silent = false): Promise<number> {
        return await runCommand_Custom(ns, getFnRunViaNsExec(ns, daemonHost ?? ns.getHostname()), command, fileName, args, verbose, maxRetries, retryDelayMs, silent);
    }
    /** A custom daemon.js wrapper around the helpers.js ram-dodging function which uses exec rather than run
     * @param {NS} ns The nestcript instance passed to your script's main entry point
     * @param {string} command The ns command that should be invoked to get the desired data (e.g. "ns.getServer('home')" )
     * @param {string?} fName (default "/Temp/{command-name}.txt") The name of the file to which data will be written to disk by a temporary process
     * @param {any[]?} args args to be passed in as arguments to command being run as a new script.
     * @param {boolean?} verbose (default false) If set to true, pid and result of command are logged. */
    async function getNsDataThroughFile(ns: NS, command: string, fName: string | null = null, args: unknown[] | null = [], verbose: boolean | null = false, maxRetries: number | null = 5, retryDelayMs: number | null = 50, silent: boolean | null = false): Promise<unknown> {
        return await getNsDataThroughFile_Custom(ns, getFnRunViaNsExec(ns, daemonHost ?? ns.getHostname()), command, fName, args, verbose, maxRetries, retryDelayMs, silent);
    }
    function getHomeProcIsAlive(ns: NS): (pid: number) => boolean {
        return (pid: number) => processList(ns, daemonHost ?? ns.getHostname(), false).some(p => p.pid === pid);
    }

    async function establishMultipliers(ns: NS) {
        if (verbose) log(ns, "establishMultipliers");
        bitNodeMults = await tryGetBitNodeMultipliers_Custom(ns, getNsDataThroughFile);
        if (verbose)
            log(ns, `Bitnode mults:\nÂ Â ${Object.entries(bitNodeMults)
                //.filter(([key, value]) => value != 1.0)
                .map(([key, value]) => `${key}: ${value}`).join('\nÂ Â ')}`);
    }

    class Tool {
        name: string; shortName: string | undefined; shouldTail: boolean; args: unknown; shouldRun: (() => unknown) | undefined;
        cost: number; ignoreReservedRam: boolean; isThreadSpreadingAllowed: boolean; runOptions: ToolRunOptions;
        restartOnArgsChange: boolean; relaunchIfExited: boolean; cooldownMs: number; lastLaunchAttempt: number; tailLayout: ToolConfig['tailLayout']; lastTailedPid: number;
        isLaunched: boolean | undefined; lastRun?: number; interval?: number;
        /** @param {({name: string; shortName: string; shouldRun: () => Promise<boolean>; args: string[]; shouldTail: boolean; threadSpreadingAllowed: boolean; ignoreReservedRam: boolean; minRamReq: number, runOptions: RunOptions; })} toolConfig
         * @param {Number} toolCost **/
        constructor(toolConfig: ToolConfig, toolCost: number) {
            this.name = toolConfig.name;
            this.shortName = toolConfig.shortName;
            this.shouldTail = toolConfig.shouldTail ?? false;
            this.args = toolConfig.args || [];
            this.shouldRun = toolConfig.shouldRun;
            // If tools use ram-dodging, they can specify their "real" minimum ram requirement to run without errors on some host
            this.cost = toolConfig.minRamReq ?? toolCost;
            // "Reserved ram" is reserved for helper scripts and ram-dodging. Tools can specify whether or not they ignore reserved ram during execution.
            this.ignoreReservedRam = toolConfig.ignoreReservedRam ?? false;
            // Whether, in general, it's save to spread threads for this tool around to different servers (overridden in some cases)
            this.isThreadSpreadingAllowed = toolConfig.threadSpreadingAllowed === true;
            // New option to control script RunOptions. By default, they are marked as temporary.
            this.runOptions = toolConfig.runOptions ?? { temporary: true };
            this.restartOnArgsChange = toolConfig.restartOnArgsChange === true;
            this.relaunchIfExited = toolConfig.relaunchIfExited === true;
            this.cooldownMs = toolConfig.cooldownMs ?? 0;
            this.lastLaunchAttempt = 0;
            this.tailLayout = toolConfig.tailLayout;
            this.lastTailedPid = 0;
            this.isLaunched = undefined;
        }
        /** @param {Server} server
         * @returns {Promise<boolean>} true if the server has a copy of this tool. */
        async existsOnHost(server: Server): Promise<boolean> {
            return await server.hasFile(this.name);
        }
        /** @param {Server} server
         * @returns {Promise<boolean>} true if the server has this tool and enough ram to run it. */
        async canRun(server: Server): Promise<boolean> {
            return await server.hasFile(this.name) && server.ramAvailable(this.ignoreReservedRam) >= this.cost;
        };
        /** @param {boolean} allowSplitting - Whether max threads is computed across the largest server, or all servers (defaults to this.isThreadSpreadingAllowed)
         * @returns {number} The maximum number of threads we can run this tool with given the ram present. */
        getMaxThreads(allowSplitting: boolean | undefined = undefined): number {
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
    async function buildToolkit(ns: NS, allTools: ToolConfig[]) {
        if (verbose) log(ns, "buildToolkit");
        // Fix the file path for each tool if this script was cloned to a sub-directory
        allTools.forEach(script => script.name = getFilePath(script.name));
        // Get the cost (RAM) of each tool from the API
        const toolCosts = decodeNumberRecord(await getNsDataThroughFile(ns, `Object.fromEntries(ns.args.map(s => [s, ns.getScriptRam(s, 'home')]))`,
            '/Temp/script-costs.txt', allTools.map(t => t.name)), 'Script cost query');
        // Construct a Tool class instance for each configured item
        const toolsTyped = allTools.map(toolConfig => {
            const toolCost = toolCosts[toolConfig.name];
            if (toolCost === undefined) throw new Error(`Missing RAM cost for ${toolConfig.name}.`);
            return new Tool(toolConfig, toolCost);
        });
        toolsByShortName = Object.fromEntries(toolsTyped.map(tool => [tool.shortName || hashToolDefinition(tool), tool]));
        return toolsTyped;
    }

    /** @returns {string} */
    const hashToolDefinition = (s: ToolConfig | Tool) => hashCode(s.name + (String(s.args ?? '')));

    /** @returns {Tool} */
    function getTool(s: string | ToolConfig): Tool | undefined {
        if (typeof s === 'string') return toolsByShortName[s];
        return toolsByShortName[s.shortName || hashToolDefinition(s)];
    }

    // script entry point
    /** @param {NS} ns **/
    async function startup_withRetries(ns: NS) {
        let startupAttempts = 0;
        while (startupAttempts++ <= 5) {
            try {
                await startup(ns);
                return;
            } catch (err) {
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

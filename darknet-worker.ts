import type { NS, ProcessInfo } from '@ns';
import {
    charsetForFormat, filterDictionary, romanTooHigh, solveBinarySearch, solveGuessNumber, solveKingOfTheHill,
    solveLabyrinth, solveMastermind, solveSortedEcho, solveTripleModulo, uniqueNumericPermutations,
    type Direction, type LabCell, type LabMoveResult, type Probe, type SolveOutcome,
} from './darknet-solver-policy.js';

type WorkerOptionValue = string | number | boolean;
type WorkerOptions = Record<string, WorkerOptionValue>;
type DarknetServerDetails = Record<string, unknown> & {
    blockedRam: number;
    depth: number;
    difficulty: number;
    hasSession: boolean;
    isConnectedToCurrentServer: boolean;
    isOnline: boolean;
    isStationary: boolean;
    logTrafficInterval: number;
    modelId: string;
    data: string;
    passwordFormat: string;
    passwordHint: string;
    passwordLength: number;
    requiredCharismaSkill: number;
};
type AuthFeedback = {
    [key: string]: unknown;
    passwordAttempted?: unknown;
    data?: unknown;
    message?: unknown;
    feedback?: string[];
    mismatchIndex?: number;
    pepperCount?: number;
    divisible?: boolean;
};
type AuthFeedbackParser = (log: string) => AuthFeedback | null;
type DarknetTopology = { parents: Record<string, string>; children: Record<string, string[]> };
type AuthResult = Awaited<ReturnType<NS['dnet']['authenticate']>>;
declare const require: (path: string) => { runTests: (buildCandidates: (details: DarknetServerDetails) => string[]) => { total: number; passed: number; failures: string[] } };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const SUCCESS = 200;
const AUTH_FAILURE = 401;
const SERVICE_UNAVAILABLE = 503;
const STATE_FILE = "/Temp/darknet-passwords.txt";
const TOPOLOGY_FILE = "/Temp/darknet-topology.txt";
const STASIS_FILE = "stasis.js";
/** Imported by this worker, so it must travel with it to every darknet host. */
const SOLVER_FILE = "darknet-solver-policy.js";
const STORM_FILE = "darknet-storm.js";
const PHISHING_FILE = "darknet-phishing.js";
const SHARE_FILE = "share-home-worker.js";
const REP_TARGET_FILE = "/Temp/work-for-factions-rep-target.txt";
const RESOURCE_VERSION = "--resource-v1";
const REFRESH_GENERATION = "--refresh-generation";
const generationOf = (p: Pick<ProcessInfo, 'args'>): number => {const i=p.args.indexOf(REFRESH_GENERATION);return i<0?0:Number(p.args[i+1])||0;};
const KARMA_VERSION = "--karma-v1";
// darkweb has 16 GB and this worker must fit it: the reset-info call (1 GB) pushed it to 16.5 GB and every launch
// failed from 2026-12-01 to 12-05. The root launcher passes "--reset-start nodeStart:augStart" instead.
const RESET_START = "--reset-start";
let resetStart: { lastNodeReset: number; lastAugReset: number } | null = null;
function parseResetStart(value: unknown): { lastNodeReset: number; lastAugReset: number } | null {
    const parts = String(value ?? "").split(":").map(Number), node = parts[0] ?? NaN, aug = parts[1] ?? NaN;
    return Number.isFinite(node) && Number.isFinite(aug) && node > 0 && aug > 0 ? { lastNodeReset: node, lastAugReset: aug } : null;
}
const KARMA_PREFIX = "/Temp/darknet-karma-worker-";
interface KarmaSample { host: string; pid: number; nodeStart: number; augStart: number; startedAt: number; opened: number; natural: number; phishing: number; naturalKarma: number; phishingKarma: number; unreportedKarmaCaches: number; }
type PromotionWorker = ProcessInfo & { ram: number; phish: boolean };
let karmaSample: KarmaSample | null = null, lastCacheSweep = 0, lastKarmaPublish = 0, reportedKarma = 0;
// BN15 hands out The Red Pill only through the labyrinth, so its progress rides along with the karma report.
interface LabyrinthStatus { host: string; attempts: number; solved: boolean; moves: number; reason: string | null; ts: number; }
let labyrinthStatus: LabyrinthStatus | null = null;
let lastResourceSignature = "";
let lastResourceCheck = 0;
function hasDirectRepDemand(value: unknown, now: number): boolean {
    if (!isRecord(value)) return false;
    const updated = value['updated'];
    const etaMs = value['etaMs'];
    const remainingRep = value['remainingRep'];
    return value['status'] === "active" && value['method'] === "direct-work" && typeof updated === 'number' && Number.isFinite(updated) &&
        now >= updated && now - updated <= 20000 && typeof etaMs === 'number' && Number.isFinite(etaMs) && etaMs >= 60000 &&
        typeof remainingRep === 'number' && remainingRep > 0;
}
function allocateDarknetRam({ available, reserve, phishingRam, shareRam, directRep }: {
    available: number; reserve: number; phishingRam: number; shareRam: number; directRep: boolean;
}): { budget: number; shareThreads: number; phishingThreads: number } {
    const budget=Math.max(0,available-reserve);
    const shareThreads=directRep&&shareRam>0?Math.floor(budget*0.5/shareRam):0;
    const phishingThreads=phishingRam>0?Math.floor(Math.max(0,budget-shareThreads*shareRam)/phishingRam):0;
    return {budget,shareThreads,phishingThreads};
}
const STORM_SEED_PROGRAM = "STORM_SEED.exe";
const skippedSpreadForRam = new Set();

const COMMON_PASSWORDS = [
    "123456", "password", "12345678", "qwerty", "123456789", "12345", "1234", "111111", "1234567",
    "dragon", "123123", "baseball", "abc123", "football", "monkey", "letmein", "696969", "shadow",
    "master", "666666", "qwertyuiop", "123321", "mustang", "1234567890", "michael", "654321",
    "superman", "1qaz2wsx", "7777777", "121212", "0", "qazwsx", "123qwe", "trustno1", "jordan",
    "jennifer", "zxcvbnm", "asdfgh", "hunter", "buster", "soccer", "harley", "batman", "andrew",
    "tigger", "sunshine", "iloveyou", "2000", "charlie", "robert", "thomas", "hockey", "ranger",
    "daniel", "starwars", "112233", "george", "computer", "michelle", "jessica", "pepper", "1111",
    "zxcvbn", "555555", "11111111", "131313", "freedom", "777777", "pass", "maggie", "159753",
    "aaaaaa", "ginger", "princess", "joshua", "cheese", "amanda", "summer", "love", "ashley",
    "6969", "nicole", "chelsea", "biteme", "matthew", "access", "yankees", "987654321", "dallas",
    "austin", "thunder", "taylor", "matrix",
];
const EU_COUNTRIES = [
    "Austria", "Belgium", "Bulgaria", "Croatia", "Republic of Cyprus", "Czech Republic", "Denmark",
    "Estonia", "Finland", "France", "Germany", "Greece", "Hungary", "Ireland", "Italy", "Latvia",
    "Lithuania", "Luxembourg", "Malta", "Netherlands", "Poland", "Portugal", "Romania", "Slovakia",
    "Slovenia", "Spain", "Sweden",
];
const LARGE_PRIMES = [
    1069, 1409, 1471, 1567, 1597, 1601, 1697, 1747, 1801, 1889, 1979, 1999, 2063, 2207, 2371, 2503,
    2539, 2693, 2741, 2753, 2801, 2819, 2837, 2909, 2939, 3169, 3389, 3571, 3761, 3881, 4217, 4289,
    4547, 4729, 4789, 4877, 4943, 4951, 4957, 5393, 5417, 5419, 5441, 5519, 5527, 5647, 5779, 5881,
    6007, 6089, 6133, 6389, 6451, 6469, 6547, 6661, 6719, 6841, 7103, 7549, 7559, 7573, 7691, 7753,
    7867, 8053, 8081, 8221, 8329, 8599, 8677, 8761, 8839, 8963, 9103, 9199, 9343, 9467, 9551, 9601,
    9739, 9749, 9859,
];
const SMALL_PRIMES = primesUpTo(100);
const FACTORI_OS_PRIMES = [...SMALL_PRIMES, ...LARGE_PRIMES];

export async function main(ns: NS): Promise<void> {
    const options = parseOptions(ns.args);
    if (options['help']) {
        ns.tprint([
            `Usage: run ${ns.getScriptName()} [--origin home] [--interval 15000] [--disable-phishing]`,
            `       [--verbose-terminal] [--self-test]`,
        ].join("\n"));
        return;
    }
    if (options["self-test"]) {
        const result = runSelfTest();
        ns.tprint(`Darknet worker self-test: ${result.passed}/${result.total} passed.`);
        for (const failure of result.failures) ns.tprint(`FAIL: ${failure}`);
        if (result.failures.length) ns.exit();
        return;
    }

    ns.disableLog("sleep");
    const script = ns.getScriptName();
    const interval = Math.max(1000, Number(options["interval"]) || 15000);
    const maxAttempts = Math.max(1, Number(options["max-attempts-per-host"]) || 160);
    // One cumulative counter per worker lifetime; the home collector differences snapshots.
    try {
        resetStart = parseResetStart(options["reset-start"]);
        const reset = resetStart ?? { lastNodeReset: 0, lastAugReset: 0 };
        karmaSample = {host:ns.getHostname(),pid:ns.pid,nodeStart:reset.lastNodeReset,
            augStart:reset.lastAugReset,startedAt:Date.now(),opened:0,natural:0,phishing:0,
            naturalKarma:0,phishingKarma:0,unreportedKarmaCaches:0};
    } catch {} // Telemetry must never prevent exploration.

    while (true) {
        try {
            await openLocalCaches(ns);
            await syncKnownPasswords(ns, String(options['origin']));
            await syncDarknetCacheFile(ns, TOPOLOGY_FILE, String(options['origin']));
            await freeLocalBlockedRam(ns);
            const dedicatedPhishing = !options["disable-phishing"] && await launchLocalPhishingWorker(ns, Boolean(options["resource-v1"]));
            if (!options["disable-phishing"] && !dedicatedPhishing) await tryPhishing(ns);
            await crawlNeighbors(ns, script, String(options["origin"]), interval, maxAttempts,
                Boolean(options["verbose-terminal"]), Boolean(options["resource-v1"]), Number(options["refresh-generation"])||0);
            if(options["promotion-relay-v1"]&&ns.getHostname()==="darkweb")await relayStockPromotion(ns,Number(options["refresh-generation"])||0);
        } catch (error: unknown) {
            ns.print(`WARN: Darknet worker cycle failed on ${ns.getHostname()}: ${formatError(error)}`);
        }
        await ns.sleep(interval);
    }
}


// Only the root crawler handles this request; other crawlers keep their RAM
// and do not compete for the single position-driven promotion worker.
// Reclaim only elastic, managed workers; never stop a crawler, stasis or user job.
// Resize after the promotion attempt, preserving as many threads as RAM allows.
function promotionRamPlan(ns: NS,host: string,required: number,reserve=0): { free: number; workers: (PromotionWorker & { keep: number })[] } | null {
    const free=Math.max(0,ns.getServerMaxRam(host)-ns.getServerUsedRam(host));
    const need=Math.max(0,required+reserve-free);
    if(!(required>0))return null;
    if(need<=1e-6)return {free,workers:[]};
    const elastic=ns.ps(host).flatMap((p): PromotionWorker[]=>{
        const name=p.filename.split("/").pop();
        const phish=name==="darknet-phishing.js"&&p.args.length===0;
        const share=name==="share-home-worker.js"&&p.args.includes("--darknet-lease");
        const ram=phish||share?ns.getScriptRam(p.filename,host):0;
        return ram>0?[{...p,ram,phish}]:[];
    }).sort((a,b)=>Number(b.phish)-Number(a.phish)||b.threads*b.ram-a.threads*a.ram);
    let missing=need;
    const workers: (PromotionWorker & { keep: number })[]=[];
    for(const p of elastic){
        if(missing<=1e-6)break;
        const drop=Math.min(p.threads,Math.ceil(missing/p.ram));
        workers.push({...p,keep:p.threads-drop});
        missing-=drop*p.ram;
    }
    return missing<=1e-6?{free,workers}:null;
}
function restorePromotionRam(ns: NS,host: string,workers: (PromotionWorker & { keep: number })[],reserve=0,success=false): void {
    for(const p of workers){
        const free=Math.max(0,ns.getServerMaxRam(host)-ns.getServerUsedRam(host)-reserve);
        const threads=Math.min(success?p.keep:p.threads,Math.floor((free+1e-6)/p.ram));
        if(threads>0)ns.exec(p.filename,host,{threads,preventDuplicates:true},...p.args);
    }
}


let lastPromotionRelay=0;
async function relayStockPromotion(ns: NS,generation=0): Promise<void> {
    const now=Date.now();
    if(now-lastPromotionRelay<30000)return;
    lastPromotionRelay=now;
    try{
        const requestFile="/Temp/darknet-promotion-relay.txt";
        const statusFile="/Temp/darknet-stock-status.txt";
        const request=JSON.parse(ns.read(requestFile)||"null");
        const reset=resetStart??{lastNodeReset:request?.nodeStart,lastAugReset:request?.augStart};
        if(!request||request.augStart!==reset.lastAugReset||request.nodeStart!==reset.lastNodeReset||
            now<request.ts||now-request.ts>90000||!request.enabled||Number(request.generation||0)!==generation)return;
        let current=null;
        try{
            if(await ns.scp(statusFile,ns.getHostname(),"home"))
                current=JSON.parse(ns.read(statusFile)||"null");
        }catch{}
        if(current?.pid>0&&Number(current.generation||0)===generation&&current.ts>=reset.lastAugReset&&now>=current.ts&&
            now-current.ts<=Math.max(180000,3*request.interval))return;
        const script=request.script,policy="stock-influence-policy.js";
        if(!ns.fileExists(script,ns.getHostname())||!ns.fileExists(policy,ns.getHostname()))return;
        const ram=ns.getScriptRam(script,ns.getHostname()),passwords=readKnownPasswords(ns);
        if(!(ram>0))return;
        for(const host of ns.dnet.probe(false)){
            if(typeof passwords[host]!=="string")continue;
            try{
                if(!ns.dnet.connectToSession(host,passwords[host]).success)continue;
                const old=ns.ps(host).filter(p=>p.filename===script);
                if(old.some(p=>generationOf(p)>=generation&&p.args.includes("--promotion-v2")))return;
                for(const p of old)if(generationOf(p)<generation)ns.kill(p.pid);
                const crawler=ns.getScriptName(),crawlerRam=ns.getScriptRam(crawler,ns.getHostname());
                const pending=!isScriptRunning(ns,host,crawler)&&ns.getServerMaxRam(host)>=crawlerRam?crawlerRam:0;
                if(!promotionRamPlan(ns,host,ram,pending))continue;
                if(!await ns.scp([script,policy],host,ns.getHostname()))continue;
                const args=["--origin","home","--promotion-v2",REFRESH_GENERATION,generation,"--interval",request.interval];
                if(request.explicit)args.push("--promote-stock",request.explicit);
                const plan=promotionRamPlan(ns,host,ns.getScriptRam(script,host),pending);
                if(!plan)continue;
                const stopped: (PromotionWorker & { keep: number })[]=[];let pid=0;
                try{
                    for(const p of plan.workers)if(ns.kill(p.pid))stopped.push(p);
                    if(ns.getServerMaxRam(host)-ns.getServerUsedRam(host)-pending+1e-6>=ram)
                        pid=ns.exec(script,host,{threads:1,preventDuplicates:true},...args);
                }finally{restorePromotionRam(ns,host,stopped,pending,pid>0);}
                if(pid>0){
                    // Publish the launch lease immediately, before the worker finishes its first promotion.
                    try{await ns.write(statusFile,JSON.stringify({ts:Date.now(),pid,host,generation,threads:1,reason:"relay-started"}),"w");
                        await ns.scp(statusFile,"home",ns.getHostname());}catch{}
                    ns.print("INFO: Relayed stock promotion to "+host+" (pid "+pid+").");return;
                }
            }catch{}
        }
    }catch{}
}

function parseOptions(args: readonly NS['args'][number][]): WorkerOptions {
    const options: WorkerOptions = {
        origin: "home",
        interval: 15000,
        "max-attempts-per-host": 160,
        "disable-phishing": false,
        "dedicated-phishing": false,
        "resource-v1": false,
        "promotion-relay-v1": false,
        "refresh-generation": 0,
        "reset-start": "",
        "karma-v1": false,
        "verbose-terminal": false,
        "self-test": false,
        help: false,
    };
    const valueOptions = new Set(["origin", "interval", "max-attempts-per-host", "refresh-generation", "reset-start"]);
    for (let i = 0; i < args.length; i++) {
        const rawArg = args[i];
        if (typeof rawArg !== "string" || !rawArg.startsWith("--")) continue;
        const name = rawArg.slice(2);
        if (!(name in options)) continue;
        if (!valueOptions.has(name)) {
            options[name] = true;
            continue;
        }
        const next = args[i + 1];
        if (next == null || typeof next === "string" && next.startsWith("--")) continue;
        options[name] = next;
        i++;
    }
    return options;
}

async function crawlNeighbors(ns: NS, script: string, origin: string, interval: number, maxAttempts: number,
    verboseTerminal: boolean, managedResources = false, generation = 0): Promise<void> {
    const host = ns.getHostname();
    const knownPasswords = readKnownPasswords(ns);
    const neighbors = ns.dnet.probe(false).filter(server => server !== origin && server !== host);
    if (recordDarknetTopology(ns, host, neighbors)) await syncDarknetCacheFile(ns, TOPOLOGY_FILE, origin);

    for (const target of neighbors) {
        // Long authentication passes must not indefinitely delay already available cache rewards.
        if (Date.now() - lastCacheSweep >= 15000) await openLocalCaches(ns);
        let details;
        try {
            details = getDarknetServerDetails(ns, target);
        } catch (error: unknown) {
            ns.print(`WARN: Cannot inspect ${target}: ${formatError(error)}`);
            continue;
        }
        if (!details.isOnline) continue;

        tryLinkStasisNearLabyrinth(ns, target, details);

        let password: string | null = knownPasswords[target] ?? null;
        if (password != null) {
            const session = ns.dnet.connectToSession(target, password);
            if (!session.success) password = null;
        }

        if (password == null) {
            password = await solveAndAuthenticate(ns, target, details, maxAttempts, verboseTerminal);
            if (password == null) continue;
            knownPasswords[target] = password;
            if (writeKnownPasswords(ns, knownPasswords)) await syncKnownPasswords(ns, origin);
        }

        await spreadToNeighbor(ns, script, target, password, interval, verboseTerminal, managedResources, generation);
    }
}

function getDarknetServerDetails(ns: NS, target: string): DarknetServerDetails {
    let details: unknown;
    const getServerDetails: unknown = Reflect.get(ns.dnet, 'getServerDetails');
    const getServer: unknown = Reflect.get(ns.dnet, 'getServer');
    const getServerAuthDetails: unknown = Reflect.get(ns.dnet, 'getServerAuthDetails');
    if (typeof getServerDetails === "function") details = Reflect.apply(getServerDetails, ns.dnet, [target]);
    else if (typeof getServer === "function") details = Reflect.apply(getServer, ns.dnet, [target]);
    else if (typeof getServerAuthDetails === "function") details = Reflect.apply(getServerAuthDetails, ns.dnet, [target]);
    else throw new Error("No compatible dnet server details API is available.");
    return normalizeDarknetServerDetails(details);
}

function normalizeDarknetServerDetails(details: unknown): DarknetServerDetails {
    if (!isRecord(details)) throw new Error(`Invalid dnet server details: ${details}`);
    return {
        ...details,
        blockedRam: typeof details['blockedRam'] === 'number' ? details['blockedRam'] : 0,
        depth: typeof details['depth'] === 'number' ? details['depth'] : -1,
        difficulty: typeof details['difficulty'] === 'number' ? details['difficulty'] : 0,
        hasSession: typeof details['hasSession'] === 'boolean' ? details['hasSession'] : false,
        isConnectedToCurrentServer: typeof details['isConnectedToCurrentServer'] === 'boolean' ? details['isConnectedToCurrentServer'] : false,
        isOnline: typeof details['isOnline'] === 'boolean' ? details['isOnline'] : true,
        isStationary: typeof details['isStationary'] === 'boolean' ? details['isStationary'] : false,
        logTrafficInterval: typeof details['logTrafficInterval'] === 'number' ? details['logTrafficInterval'] : 0,
        modelId: typeof details['modelId'] === 'string' ? details['modelId'] : "",
        data: typeof details['data'] === 'string' ? details['data'] : "",
        passwordFormat: typeof details['passwordFormat'] === 'string' ? details['passwordFormat'] : "ASCII",
        passwordHint: typeof details['passwordHint'] === 'string' ? details['passwordHint'] : "",
        passwordLength: typeof details['passwordLength'] === 'number' ? details['passwordLength'] : 0,
        requiredCharismaSkill: typeof details['requiredCharismaSkill'] === 'number' ? details['requiredCharismaSkill'] : 0,
    };
}

async function solveAndAuthenticate(ns: NS, target: string, details: DarknetServerDetails, maxAttempts: number, verboseTerminal: boolean): Promise<string | null> {
    if (details.modelId === "NIL") return await solveYesntAndAuthenticate(ns, target, details, verboseTerminal);
    if (details.modelId === "OpenWebAccessPoint")
        return await solvePacketSnifferAndAuthenticate(ns, target, details, verboseTerminal);
    if (details.modelId === "2G_cellular") return await solveTimingAndAuthenticate(ns, target, details, verboseTerminal);
    if (details.modelId === "RateMyPix.Auth") return await solvePepperAndAuthenticate(ns, target, details, verboseTerminal);
    if (details.modelId === "Factori-Os") return await solveFactoriOsAndAuthenticate(ns, target, details, verboseTerminal);
    const feedbackSolver = getFeedbackSolver(details);
    if (feedbackSolver) {
        const outcome = await feedbackSolver(makeProbe(ns, target, details.modelId));
        return reportOutcome(ns, target, details, outcome, verboseTerminal);
    }
    if (details.modelId === "(The Labyrinth)") return await solveLabyrinthAndAuthenticate(ns, target, verboseTerminal);

    const candidates = buildCandidates(details).slice(0, maxAttempts);
    if (candidates.length === 0) {
        ns.print(`INFO: No solver yet for ${target} model=${details.modelId}`);
        return null;
    }

    for (const candidate of unique(candidates)) {
        const result = await ns.dnet.authenticate(target, candidate, 0);
        if (result.code === SUCCESS) {
            terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (${details.modelId}).`);
            return candidate;
        }
        if (result.code === SERVICE_UNAVAILABLE) return null;
        if (result.code !== AUTH_FAILURE) ns.print(`INFO: Auth ${target} failed: ${result.message} (${result.code})`);
    }
    ns.print(`INFO: Solver failed for ${target} model=${details.modelId} after ${candidates.length} attempts.`);
    return null;
}

/** Solvers that need per-guess feedback from the server logs (see darknet-solver-policy.ts). */
function getFeedbackSolver(details: DarknetServerDetails): ((probe: Probe) => Promise<SolveOutcome>) | null {
    const model = details.modelId;
    const passwordLength = Math.max(1, Number(details.passwordLength) || 1);
    const data = String(details.data ?? "");
    if (model === "DeepGreen") {
        const charset = charsetForFormat(details.passwordFormat);
        return charset ? probe => solveMastermind(probe, passwordLength, charset) : null;
    }
    if (model === "AccountsManager_4.2") return probe => solveGuessNumber(probe, passwordLength);
    if (model === "BellaCuore" && data.includes(",")) {
        const [min, max] = data.split(",").map(part => romanToNumber(part.trim()));
        if (min == null || max == null || !Number.isFinite(min) || !Number.isFinite(max)) return null;
        return probe => solveBinarySearch(probe, min, max, romanTooHigh);
    }
    if (model === "PHP 5.4") return probe => solveSortedEcho(probe, data.replace(/\D/g, ""));
    if (model === "BigMo%od") return probe => solveTripleModulo(probe, passwordLength);
    if (model === "KingOfTheHill") return probe => solveKingOfTheHill(probe, passwordLength);
    return null;
}

/** Adapts ns.dnet.authenticate + heartbleed to the solver probe: each failure carries the server's feedback data. */
function makeProbe(ns: NS, target: string, label: string): Probe {
    return async (guess: string) => {
        const result = await ns.dnet.authenticate(target, guess, 0);
        if (result.code === SUCCESS) return { status: "success" };
        if (result.code === SERVICE_UNAVAILABLE) return { status: "unavailable" };
        if (result.code !== AUTH_FAILURE) return { status: "error", message: `${result.message} (${result.code})` };
        const feedback = await getLatestAuthFeedback(ns, target, guess, parseAttemptFeedback, label);
        const data = feedback?.data;
        return {
            status: "fail",
            data: typeof data === "string" || typeof data === "number" || typeof data === "boolean" ? String(data) : undefined,
            message: typeof feedback?.message === "string" ? feedback.message : undefined,
        };
    };
}

/** Any password-attempt log line; the attempt must match exactly so unrelated noise never counts as feedback. */
function parseAttemptFeedback(log: string): AuthFeedback | null {
    const parsed = parsePasswordResponseLog(log);
    if (parsed?.passwordAttempted == null || parsed.data == null) return null;
    return parsed;
}

function reportOutcome(ns: NS, target: string, details: DarknetServerDetails, outcome: SolveOutcome, verboseTerminal: boolean): string | null {
    if (outcome.password != null) {
        terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (${details.modelId}, ${outcome.attempts} attempts).`);
        return outcome.password;
    }
    ns.print(`INFO: ${details.modelId} solver failed for ${target} after ${outcome.attempts} attempts: ${outcome.reason ?? "unknown"}`);
    return null;
}

/** The Labyrinth: walk the maze with "go <direction>" attempts, reading position from labreport(). */
async function solveLabyrinthAndAuthenticate(ns: NS, target: string, verboseTerminal: boolean): Promise<string | null> {
    let last: LabCell | null = null;
    const look = async (): Promise<LabCell | null> => {
        let report;
        try {
            report = await ns.dnet.labreport();
        } catch (error) {
            ns.print(`WARN: labreport failed: ${formatError(error)}`);
            return null;
        }
        const coords = isRecord(report) ? report['coords'] : null;
        if (!isRecord(report) || report['success'] !== true || !Array.isArray(coords)) return null;
        last = {
            x: Number(coords[0]), y: Number(coords[1]),
            open: { north: report['north'] === true, east: report['east'] === true, south: report['south'] === true, west: report['west'] === true },
        };
        return last;
    };
    const move = async (direction: Direction): Promise<LabMoveResult> => {
        const before: LabCell | null = last;
        const result = await ns.dnet.authenticate(target, `go ${direction}`, 0);
        if (result.code === SUCCESS) return { status: "success", password: typeof result.data === "string" ? result.data : undefined };
        if (result.code === SERVICE_UNAVAILABLE) return { status: "unavailable" };
        if (result.code !== AUTH_FAILURE) {
            ns.print(`INFO: Labyrinth move ${direction} on ${target}: ${result.message} (${result.code})`);
            return { status: "error" };
        }
        const after = await look();
        if (!after || !before) return { status: "error" };
        return after.x !== before.x || after.y !== before.y ? { status: "moved" } : { status: "blocked" };
    };
    const outcome = await solveLabyrinth(look, move);
    labyrinthStatus = { host: target, attempts: (labyrinthStatus?.host === target ? labyrinthStatus.attempts : 0) + 1,
        solved: outcome.password != null, moves: outcome.moves, reason: outcome.reason ?? null, ts: Date.now() };
    if (outcome.password != null) {
        terminalLog(ns, verboseTerminal, `SUCCESS: Darknet solved the labyrinth ${target} in ${outcome.moves} moves.`);
        return outcome.password;
    }
    ns.print(`INFO: Labyrinth ${target} not solved after ${outcome.moves} moves: ${outcome.reason ?? "unknown"}`);
    return null;
}

async function solveFactoriOsAndAuthenticate(ns: NS, target: string, details: DarknetServerDetails, verboseTerminal: boolean): Promise<string | null> {
    const passwordLength = Math.max(0, Number(details.passwordLength) || 0);
    const maxValue = getMaxNumericPasswordValue(passwordLength);
    let factorProduct = 1n;

    for (const prime of FACTORI_OS_PRIMES) {
        const primeBigInt = BigInt(prime);
        if (primeBigInt > maxValue) break;
        let testedPower = primeBigInt;
        let matchedPower = 1n;
        while (testedPower <= maxValue && factorProduct * testedPower <= maxValue) {
            const candidate = testedPower.toString();
            const result = await testFactoriOsDivisor(ns, target, candidate);
            if (result.success) {
                terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (Factori-Os).`);
                return candidate;
            }
            if (result.unavailable) return null;
            if (!result.divisible) break;
            matchedPower = testedPower;
            testedPower *= primeBigInt;
        }
        factorProduct *= matchedPower;
    }

    const password = factorProduct.toString();
    const result = await ns.dnet.authenticate(target, password, 0);
    if (result.code === SUCCESS) {
        terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (Factori-Os).`);
        return password;
    }
    if (result.code === SERVICE_UNAVAILABLE) return null;
    ns.print(`INFO: Factori-Os solver produced ${password} for ${target}, but auth failed: ${result.message} (${result.code})`);
    return null;
}

async function testFactoriOsDivisor(ns: NS, target: string, candidate: string): Promise<{ success: boolean; divisible: boolean; unavailable: boolean }> {
    const result = await ns.dnet.authenticate(target, candidate, 0);
    if (result.code === SUCCESS) return { success: true, divisible: true, unavailable: false };
    if (result.code === SERVICE_UNAVAILABLE) return { success: false, divisible: false, unavailable: true };
    if (result.code !== AUTH_FAILURE) return { success: false, divisible: false, unavailable: false };

    const feedback = await getLatestAuthFeedback(ns, target, candidate, parseFactoriOsFeedback, "Factori-Os");
    return {
        success: false,
        divisible: feedback?.divisible === true,
        unavailable: false,
    };
}

function getMaxNumericPasswordValue(passwordLength: number): bigint {
    if (passwordLength > 0 && passwordLength <= 15) return BigInt(10 ** passwordLength - 1);
    return BigInt(Number.MAX_SAFE_INTEGER);
}

async function solvePacketSnifferAndAuthenticate(ns: NS, target: string, details: DarknetServerDetails, verboseTerminal: boolean): Promise<string | null> {
    const probe = getProbeCandidate(details);
    const probeResult = await ns.dnet.authenticate(target, probe, 0);
    if (probeResult.code === SUCCESS) {
        terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (OpenWebAccessPoint).`);
        return probe;
    }
    if (probeResult.code === SERVICE_UNAVAILABLE) return null;
    if (probeResult.code !== AUTH_FAILURE) {
        ns.print(`INFO: Auth ${target} failed: ${probeResult.message} (${probeResult.code})`);
        return null;
    }

    const candidates = parsePacketSnifferCandidates(target, details, probeResult)
        .filter(candidate => candidate !== probe);
    for (const candidate of await getPacketSnifferCandidatesFromLogs(ns, target, details, probe)) {
        candidates.push(candidate);
    }
    for (const candidate of candidates) {
        const result = await ns.dnet.authenticate(target, candidate, 0);
        if (result.code === SUCCESS) {
            terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (OpenWebAccessPoint).`);
            return candidate;
        }
        if (result.code === SERVICE_UNAVAILABLE) return null;
        if (result.code !== AUTH_FAILURE) ns.print(`INFO: Auth ${target} failed: ${result.message} (${result.code})`);
    }

    ns.print(`INFO: OpenWebAccessPoint solver failed for ${target}; packet dump gave ${candidates.length} candidate(s).`);
    return null;
}

async function getPacketSnifferCandidatesFromLogs(ns: NS, target: string, details: DarknetServerDetails, expectedAttempt: string): Promise<string[]> {
    let result;
    try {
        result = await ns.dnet.heartbleed(target, { peek: true, logsToCapture: 16 });
    } catch (error) {
        ns.print(`WARN: Could not heartbleed packet dump from ${target}: ${formatError(error)}`);
        return [];
    }
    if (!result.success) {
        ns.print(`INFO: Could not heartbleed packet dump from ${target}: ${result.message} (${result.code})`);
        return [];
    }
    const candidates: string[] = [];
    for (const log of result.logs ?? []) {
        const parsed = parsePasswordResponseLog(log);
        if (parsed?.passwordAttempted != null && parsed.passwordAttempted !== expectedAttempt) continue;
        candidates.push(...parsePacketSnifferCandidates(target, details, parsed ?? log));
    }
    return unique(candidates);
}

function getProbeCandidate(details: DarknetServerDetails): string {
    const passwordLength = Math.max(1, Number(details.passwordLength) || 1);
    if (details.passwordFormat === "numeric") return "0".repeat(passwordLength);
    if (details.passwordFormat === "alphabetic") return "a".repeat(passwordLength);
    if (details.passwordFormat === "alphanumeric") return "0".repeat(passwordLength);
    return "!".repeat(passwordLength);
}

async function solveTimingAndAuthenticate(ns: NS, target: string, details: DarknetServerDetails, verboseTerminal: boolean): Promise<string | null> {
    const passwordLength = Math.max(1, Number(details.passwordLength) || 0);
    const charset = getCharsetForPasswordFormat(details.passwordFormat);
    if (!charset) {
        ns.print(`INFO: No 2G_cellular charset solver for ${target} passwordFormat=${details.passwordFormat}`);
        return null;
    }

    const filler = getNeverInPasswordFiller();
    const solved = [];
    for (let pos = 0; pos < passwordLength; pos++) {
        let found = false;
        for (const char of charset) {
            const candidate = solved.join("") + char + filler.repeat(passwordLength - pos - 1);
            const result = await ns.dnet.authenticate(target, candidate, 0);
            if (result.code === SUCCESS) {
                terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (2G_cellular).`);
                return candidate;
            }
            if (result.code === SERVICE_UNAVAILABLE) return null;
            if (result.code !== AUTH_FAILURE) {
                ns.print(`INFO: Auth ${target} failed: ${result.message} (${result.code})`);
                continue;
            }

            const mismatchIndex = await getLatestTimingMismatchIndex(ns, target, candidate);
            if (mismatchIndex == null) continue;
            if (mismatchIndex > pos || mismatchIndex < 0) {
                solved.push(char);
                found = true;
                break;
            }
        }
        if (!found) {
            ns.print(`INFO: 2G_cellular solver could not identify position ${pos} for ${target}.`);
            return null;
        }
    }

    const password = solved.join("");
    const result = await ns.dnet.authenticate(target, password, 0);
    if (result.code === SUCCESS) {
        terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (2G_cellular).`);
        return password;
    }
    ns.print(`INFO: 2G_cellular solver produced ${password} for ${target}, but auth failed: ${result.message} (${result.code})`);
    return null;
}

async function solvePepperAndAuthenticate(ns: NS, target: string, details: DarknetServerDetails, verboseTerminal: boolean): Promise<string | null> {
    const passwordLength = Math.max(1, Number(details.passwordLength) || 0);
    const charset = getCharsetForPasswordFormat(details.passwordFormat);
    if (!charset) {
        ns.print(`INFO: No RateMyPix.Auth charset solver for ${target} passwordFormat=${details.passwordFormat}`);
        return null;
    }

    const filler = getNeverInPasswordFiller();
    const solved = [];
    for (let pos = 0; pos < passwordLength; pos++) {
        let found = false;
        for (const char of charset) {
            const candidate = solved.join("") + char + filler.repeat(passwordLength - pos - 1);
            const result = await ns.dnet.authenticate(target, candidate, 0);
            if (result.code === SUCCESS) {
                terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (RateMyPix.Auth).`);
                return candidate;
            }
            if (result.code === SERVICE_UNAVAILABLE) return null;
            if (result.code !== AUTH_FAILURE) {
                ns.print(`INFO: Auth ${target} failed: ${result.message} (${result.code})`);
                continue;
            }

            const pepperCount = await getLatestPepperCount(ns, target, candidate);
            if (pepperCount == null) continue;
            if (pepperCount > pos) {
                solved.push(char);
                found = true;
                break;
            }
        }
        if (!found) {
            ns.print(`INFO: RateMyPix.Auth solver could not identify position ${pos} for ${target}.`);
            return null;
        }
    }

    const password = solved.join("");
    const result = await ns.dnet.authenticate(target, password, 0);
    if (result.code === SUCCESS) {
        terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (RateMyPix.Auth).`);
        return password;
    }
    ns.print(`INFO: RateMyPix.Auth solver produced ${password} for ${target}, but auth failed: ${result.message} (${result.code})`);
    return null;
}

function getNeverInPasswordFiller() {
    return "_";
}

async function getLatestTimingMismatchIndex(ns: NS, target: string, expectedAttempt: string): Promise<number | null> {
    const parsed = await getLatestAuthFeedback(ns, target, expectedAttempt, parseTimingFeedback, "2G_cellular");
    return parsed?.mismatchIndex ?? null;
}

async function getLatestPepperCount(ns: NS, target: string, expectedAttempt: string): Promise<number | null> {
    const parsed = await getLatestAuthFeedback(ns, target, expectedAttempt, parsePepperFeedback, "RateMyPix.Auth");
    return parsed?.pepperCount ?? null;
}

async function solveYesntAndAuthenticate(ns: NS, target: string, details: DarknetServerDetails, verboseTerminal: boolean): Promise<string | null> {
    const passwordLength = Math.max(1, Number(details.passwordLength) || 0);
    const charset = getCharsetForPasswordFormat(details.passwordFormat);
    if (!charset) {
        ns.print(`INFO: No NIL charset solver for ${target} passwordFormat=${details.passwordFormat}`);
        return null;
    }

    const solved = Array(passwordLength).fill(null);
    for (const char of charset) {
        if (solved.every(value => value != null)) break;
        const candidate = char.repeat(passwordLength);
        const result = await ns.dnet.authenticate(target, candidate, 0);
        if (result.code === SUCCESS) {
            terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (NIL).`);
            return candidate;
        }
        if (result.code === SERVICE_UNAVAILABLE) return null;
        if (result.code !== AUTH_FAILURE) {
            ns.print(`INFO: Auth ${target} failed: ${result.message} (${result.code})`);
            continue;
        }

        const feedback = await getLatestYesntFeedback(ns, target, passwordLength, candidate);
        if (!feedback) continue;
        for (let i = 0; i < Math.min(passwordLength, feedback.length); i++) {
            if (feedback[i] === "yes") solved[i] = char;
        }
    }

    if (!solved.every(value => value != null)) {
        ns.print(`INFO: NIL solver did not get enough feedback for ${target}: ${solved.map(value => value ?? "?").join("")}`);
        return null;
    }

    const password = solved.join("");
    const result = await ns.dnet.authenticate(target, password, 0);
    if (result.code === SUCCESS) {
        terminalLog(ns, verboseTerminal, `SUCCESS: Darknet authenticated ${target} (NIL).`);
        return password;
    }
    ns.print(`INFO: NIL solver produced ${password} for ${target}, but auth failed: ${result.message} (${result.code})`);
    return null;
}

async function getLatestYesntFeedback(ns: NS, target: string, passwordLength: number, expectedAttempt: string): Promise<string[] | null> {
    const parsed = await getLatestAuthFeedback(ns, target, expectedAttempt, parseYesntFeedback, "NIL");
    if (parsed?.feedback?.length === passwordLength) return parsed.feedback;
    return null;
}

async function getLatestAuthFeedback(ns: NS, target: string, expectedAttempt: string, parser: AuthFeedbackParser, label: string): Promise<AuthFeedback | null> {
    let result;
    try {
        result = await ns.dnet.heartbleed(target, { peek: true, logsToCapture: 8 });
    } catch (error) {
        ns.print(`WARN: Could not heartbleed ${label} feedback from ${target}: ${formatError(error)}`);
        return null;
    }
    if (!result.success) {
        ns.print(`INFO: Could not heartbleed ${label} feedback from ${target}: ${result.message} (${result.code})`);
        return null;
    }

    for (const log of result.logs ?? []) {
        const parsed = parser(log);
        if (parsed && (parsed.passwordAttempted == null || parsed.passwordAttempted === expectedAttempt)) return parsed;
    }
    return null;
}

function getCharsetForPasswordFormat(format: string): string | null {
    if (format === "numeric") return "0123456789";
    if (format === "alphabetic") return "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (format === "alphanumeric") return "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    return null;
}

async function spreadToNeighbor(ns: NS, script: string, target: string, password: string, interval: number, verboseTerminal: boolean, managedResources = false, generation = 0): Promise<void> {
    try {
        const session = ns.dnet.connectToSession(target, password);
        if (!session.success) return;
        const processes=ns.ps(target);
        const existing=processes.filter(p=>p.filename===script||p.filename.endsWith("/"+script));
        // Never downgrade a crawler reached by an older branch of the network.
        if(existing.some(p=>generationOf(p)>generation))return;
        if(existing.some(p=>generationOf(p)===generation&&p.args.includes(KARMA_VERSION) &&
            (!managedResources||p.args.includes(RESOURCE_VERSION)||!p.args.includes("--dedicated-phishing"))))return;
        const helperNames=new Set([PHISHING_FILE,STASIS_FILE,STORM_FILE,SHARE_FILE,"darknet-stock.js","darknet-migration.js"]);
        const staleHelpers=generation>0?processes.filter(p=>helperNames.has(p.filename.split("/").pop() ?? "")&&
            !(p.filename.split("/").pop()==="darknet-stock.js"&&generationOf(p)>=generation)):[];
        const reclaim=[...existing,...staleHelpers];
        const requiredRam = ns.getScriptRam(script, ns.getHostname());
        const maxRam = ns.getServerMaxRam(target);
        const reclaimable=reclaim.reduce((sum,p)=>sum+p.threads*ns.getScriptRam(p.filename,target),0);
        let freeRam = maxRam - ns.getServerUsedRam(target)+reclaimable;
        // The owner's blocked RAM often leaves a 16 GB host just short of a crawler: free it first.
        for (let round = 0; round < 8 && requiredRam > 0 && maxRam >= requiredRam && freeRam < requiredRam; round++) {
            let blocked = 0;
            try { blocked = ns.dnet.getBlockedRam(target); } catch { break; }
            if (!(blocked > 0) || freeRam + blocked < requiredRam) break;
            const result = await ns.dnet.memoryReallocation(target);
            if (!result.success) break;
            const before = freeRam;
            freeRam = maxRam - ns.getServerUsedRam(target)+reclaimable;
            if (freeRam <= before) break;
        }
        if (requiredRam <= 0 || maxRam < requiredRam || freeRam < requiredRam) {
            const key = `${target}:${requiredRam}:${maxRam}`;
            if (!skippedSpreadForRam.has(key)) {
                skippedSpreadForRam.add(key);
                ns.print(`INFO: Not spreading ${script} to ${target}; needs ${formatRam(requiredRam)}, ` +
                    `target has ${formatRam(freeRam)} free / ${formatRam(maxRam)} max.`);
            }
            return;
        }
        const files=[script,SOLVER_FILE,PHISHING_FILE,STASIS_FILE,STORM_FILE,...(managedResources?[SHARE_FILE]:[])]
            .filter(f=>ns.fileExists(f,ns.getHostname()));
        if(!await ns.scp(files,target,ns.getHostname()))return;
        if (ns.fileExists(STATE_FILE, ns.getHostname())) await ns.scp(STATE_FILE, target, ns.getHostname());
        if (ns.fileExists(TOPOLOGY_FILE, ns.getHostname())) await ns.scp(TOPOLOGY_FILE, target, ns.getHostname());
        const args = ["--origin", ns.getHostname(), "--interval", interval, "--dedicated-phishing", KARMA_VERSION,REFRESH_GENERATION,generation];
        if (resetStart) args.push(RESET_START, `${resetStart.lastNodeReset}:${resetStart.lastAugReset}`);
        if(managedResources)args.push(RESOURCE_VERSION);
        if (verboseTerminal) args.push("--verbose-terminal");
        for(const process of reclaim)ns.kill(process.pid);
        const pid = ns.exec(script, target, { threads: 1, preventDuplicates: true }, ...args);
        if (pid > 0) {
            ns.print(`INFO: Spread ${script} to ${target} (pid ${pid}, generation ${generation}).`);
            await launchStormHelperIfPossible(ns,target,verboseTerminal);
        }
    } catch (error) {
        ns.print(`WARN: Could not spread to ${target}: ${formatError(error)}`);
    }
}

async function launchLocalPhishingWorker(ns: NS, managedResources = false): Promise<boolean> {
    if(managedResources)return await manageLocalResources(ns);
    const host = ns.getHostname();
    if (!ns.fileExists(PHISHING_FILE, host)) return false;
    if (isScriptRunning(ns, host, PHISHING_FILE)) return true;
    const workerRam = ns.getScriptRam(PHISHING_FILE, host);
    const freeRam = ns.getServerMaxRam(host) - ns.getServerUsedRam(host);
    const helperReserve = 16;
    const threads = workerRam > 0 ? Math.floor(Math.max(0, freeRam - helperReserve) / workerRam) : 0;
    if (threads < 1) return false;
    const pid = ns.exec(PHISHING_FILE, host, { threads, preventDuplicates: true });
    if (pid > 0) {
        ns.print(`INFO: Started ${PHISHING_FILE} on ${host} with ${threads} threads (pid ${pid}).`);
        return true;
    }
    return false;
}

async function manageLocalResources(ns: NS): Promise<boolean> {
    const host=ns.getHostname(),now=Date.now(),procs=ns.ps(host);
    const phishing=procs.filter(p=>p.filename===PHISHING_FILE && p.args.length===0);
    const sharing=procs.filter(p=>p.filename===SHARE_FILE&&p.args.includes("--darknet-lease"));
    if(now-lastResourceCheck<30000&&phishing.length&&!sharing.length)return true;
    lastResourceCheck=now;
    let target=null;
    if(ns.fileExists(REP_TARGET_FILE,"home")){
        try{if(await ns.scp(REP_TARGET_FILE,host,"home"))target=JSON.parse(ns.read(REP_TARGET_FILE));}catch{}
    }
    const phishingRam=ns.fileExists(PHISHING_FILE,host)?ns.getScriptRam(PHISHING_FILE,host):0;
    const shareRam=ns.fileExists(SHARE_FILE,host)?ns.getScriptRam(SHARE_FILE,host):0;
    const reserve=Math.max(16,...[STASIS_FILE,STORM_FILE,"darknet-migration.js","darknet-stock.js"]
        .filter(f=>ns.fileExists(f,host)&&!procs.some(p=>p.filename===f))
        .map(f=>ns.getScriptRam(f,host)).filter(Number.isFinite));
    const oldPhish=phishing.reduce((n,p)=>n+p.threads,0),oldShare=sharing.reduce((n,p)=>n+p.threads,0);
    const available=Math.max(0,ns.getServerMaxRam(host)-ns.getServerUsedRam(host)+oldPhish*phishingRam+oldShare*shareRam);
    const directRep=hasDirectRepDemand(target,now);
    const a=allocateDarknetRam({available,reserve,phishingRam,shareRam,directRep});
    const significant=(old: number,next: number): boolean=>Math.abs(old-next)>=Math.max(1,Math.ceil(old*0.15));
    if(phishing.length>1||sharing.length>1||significant(oldPhish,a.phishingThreads)||significant(oldShare,a.shareThreads)){
        for(const p of [...phishing,...sharing])ns.kill(p.pid);
        if(a.shareThreads>0)ns.exec(SHARE_FILE,host,{threads:a.shareThreads,preventDuplicates:true},"--darknet-lease");
        if(a.phishingThreads>0)ns.exec(PHISHING_FILE,host,{threads:a.phishingThreads,preventDuplicates:true});
    }
    const live=ns.ps(host),actualPhishing=live.filter(p=>p.filename===PHISHING_FILE).reduce((n,p)=>n+p.threads,0),
        actualSharing=live.filter(p=>p.filename===SHARE_FILE&&p.args.includes("--darknet-lease")).reduce((n,p)=>n+p.threads,0);
    const signature=[directRep,actualPhishing,actualSharing,reserve].join("|");
    if(signature!==lastResourceSignature){
        lastResourceSignature=signature;
        ns.print("INFO: Darknet resource allocation "+JSON.stringify({host,directRep,available,reserve,actualPhishing,actualSharing}));
    }
    return actualPhishing>0||actualSharing>0;
}

async function launchStormHelperIfPossible(ns: NS, target: string, verboseTerminal: boolean): Promise<void> {
    if (!ns.fileExists(STORM_FILE, target) || isScriptRunning(ns, target, STORM_FILE)) return;
    if (!ns.fileExists(STORM_SEED_PROGRAM, target)) return;
    const requiredRam = ns.getScriptRam(STORM_FILE, target);
    const freeRam = ns.getServerMaxRam(target) - ns.getServerUsedRam(target);
    if (requiredRam <= 0 || freeRam < requiredRam) return;
    const args = [];
    if (verboseTerminal) args.push("--verbose-terminal");
    ns.exec(STORM_FILE, target, { threads: 1, preventDuplicates: true }, ...args);
}

function isScriptRunning(ns: NS, host: string, script: string): boolean {
    return ns.ps(host).some(process => process.filename === script || process.filename.endsWith(`/${script}`));
}

function buildCandidates(details: DarknetServerDetails): string[] {
    const model = details.modelId;
    const data = String(details.data ?? "");
    const hint = String(details.passwordHint ?? "");
    const passwordLength = Number(details.passwordLength ?? 0);
    if (model === "ZeroLogon") return [""];
    if (model === "DeskMemo_3.1") return [lastHintToken(hint)];
    const format = String(details.passwordFormat ?? "");
    if (model === "FreshInstall_1.0") return filterDictionary(["admin", "password", "0000", "12345"], passwordLength, format);
    if (model === "CloudBlare(tm)") return [data.replace(/\D/g, "")];
    if (model === "Laika4") return filterDictionary(["fido", "spot", "rover", "max"], passwordLength, format);
    if (model === "TopPass") return filterDictionary(COMMON_PASSWORDS, passwordLength, format);
    if (model === "EuroZone Free") return filterDictionary(EU_COUNTRIES, passwordLength, "");
    if (model === "BellaCuore") return solveRoman(data);
    if (model === "PrimeTime 2") return [String(largestKnownPrimeFactor(Number(data)))];
    if (model === "110100100") return [data.split(/\s+/).map(bits => String.fromCharCode(parseInt(bits, 2))).join("")];
    if (model === "OrdoXenos") return [xorDecode(data)];
    if (model === "OctantVoxel") return [String(Math.round(parseBaseN(data)))];
    if (model === "MathML") return [String(parseArithmeticExpression(data))];
    if (model === "Pr0verFl0") return ["A".repeat(Math.max(1, details.passwordLength * 2))];
    if (model === "PHP 5.4") return uniqueNumericPermutations(data.replace(/\D/g, ""), 200);
    if (model === "Factori-Os") return solveFactoriOs(hint, passwordLength);
    return [];
}

export function __testBuildCandidates(details: DarknetServerDetails): string[] {
    return buildCandidates(details);
}

export function __testRunSelfTest(): { total: number; passed: number; failures: string[] } {
    return runSelfTest();
}

export function __testParseYesntFeedback(log: string): AuthFeedback | null {
    return parseYesntFeedback(log);
}

export function __testParsePacketSnifferCandidates(target: string, details: DarknetServerDetails, authResult: AuthResult): string[] {
    return parsePacketSnifferCandidates(target, details, authResult);
}

export function __testParseLeakedPasswordCandidates(target: string, details: DarknetServerDetails, log: string): string[] {
    return parseLeakedPasswordCandidates(target, details, log);
}

export function __testParseTimingFeedback(log: string): AuthFeedback | null {
    return parseTimingFeedback(log);
}

export function __testParsePepperFeedback(log: string): AuthFeedback | null {
    return parsePepperFeedback(log);
}

export function __testParseFactoriOsFeedback(log: string): AuthFeedback | null {
    return parseFactoriOsFeedback(log);
}

function runSelfTest() {
    // Delegate test execution to an external file to keep the main code clean.
    const { runTests } = require("./tests/darknet-worker.tests.js");
    return runTests(buildCandidates);
}

// Export runSelfTest for external callers (e.g., CI or manual checks).
export { runSelfTest };

function lastHintToken(hint: string): string {
    return hint.trim().split(/\s+/).at(-1) ?? "";
}

function primesUpTo(limit: number): number[] {
    return Array.from({ length: Math.max(0, Math.floor(limit) - 1) }, (_, index) => index + 2).filter(isPrime);
}

function isPrime(value: number): boolean {
    if (value < 2 || !Number.isInteger(value)) return false;
    for (let divisor = 2; divisor * divisor <= value; divisor++) {
        if (value % divisor === 0) return false;
    }
    return true;
}

function sequentialNumericPasswords(passwordLength: number): string[] {
    if (passwordLength >= 1 && passwordLength <= 4)
        return Array.from({ length: 10 ** passwordLength }, (_, value) => String(value).padStart(passwordLength, "0"));
    return [];
}

function solveFactoriOs(hint: string, passwordLength: number): string[] {
    const divisor = Number(String(hint).match(/divisible by\s+(\d+)/i)?.[1] ?? 1);
    const candidates = sequentialNumericPasswords(passwordLength);
    if (!Number.isFinite(divisor) || divisor <= 1) return candidates;
    return candidates.filter(candidate => Number(candidate) % divisor === 0);
}

function parseYesntFeedback(log: string): AuthFeedback | null {
    const parsed = parsePasswordResponseLog(log);
    const nestedMessage = isRecord(parsed?.message) ? parsed.message : null;
    const data = parsed?.data ?? nestedMessage?.['data'];
    if (typeof data !== "string") return null;
    const feedback = data.split(",");
    if (!feedback.every(value => value === "yes" || value === "yesn't")) return null;
    return {
        feedback,
        passwordAttempted: parsed?.passwordAttempted ?? nestedMessage?.['passwordAttempted'],
    };
}

function parseTimingFeedback(log: string): AuthFeedback | null {
    const parsed = parsePasswordResponseLog(log);
    const message = String(parsed?.message ?? "");
    const match = message.match(/mismatch while checking each character \((-?\d+)\)/i);
    if (!match) return null;
    return {
        mismatchIndex: Number(match[1] ?? ""),
        passwordAttempted: parsed?.passwordAttempted,
    };
}

function parsePepperFeedback(log: string): AuthFeedback | null {
    const parsed = parsePasswordResponseLog(log);
    const data = String(parsed?.data ?? "");
    const match = data.match(/^(0|(?:🌶️)+)\/(\d+)$/u);
    if (!match) return null;
    return {
        pepperCount: match[1] === "0" ? 0 : [...(match[1] ?? "").matchAll(/🌶️/gu)].length,
        passwordAttempted: parsed?.passwordAttempted,
    };
}

function parseFactoriOsFeedback(log: string): AuthFeedback | null {
    const parsed = parsePasswordResponseLog(log);
    const data = parsed?.data;
    if (data !== true && data !== false && data !== "true" && data !== "false") return null;
    return {
        divisible: data === true || data === "true",
        passwordAttempted: parsed?.passwordAttempted,
    };
}

function parsePacketSnifferCandidates(target: string, details: DarknetServerDetails, authResult: unknown): string[] {
    const passwordLength = Math.max(0, Number(details.passwordLength) || 0);
    const pattern = getPasswordPattern(details.passwordFormat, passwordLength);
    if (!pattern) return [];

    const candidates: string[] = [];
    const targetPattern = escapeRegExp(target);
    const targetPasswordRegex = new RegExp(`${targetPattern}\\s*:\\s*(${pattern})`, "g");
    const passcodeRegex = new RegExp(`passcode\\s*[:=]\\s*(${pattern})`, "gi");
    const tokenRegex = new RegExp(`(?:^|[^0-9A-Za-z])(${pattern})(?=$|[^0-9A-Za-z])`, "g");
    for (const text of collectPacketSnifferTexts(details, authResult)) {
        collectRegexMatches(candidates, text, targetPasswordRegex);
        collectRegexMatches(candidates, text, passcodeRegex);

        const fallbackText = text
            .split(/\r?\n/)
            .filter(line => !/passwordAttempted/i.test(line))
            .join("\n");
        collectRegexMatches(candidates, fallbackText, tokenRegex);
    }
    return unique(candidates).filter(candidate => isPasswordFormatMatch(candidate, details.passwordFormat, passwordLength)).slice(0, 64);
}

function parseLeakedPasswordCandidates(target: string, details: DarknetServerDetails, log: unknown): string[] {
    const passwordLength = Math.max(0, Number(details.passwordLength) || 0);
    const pattern = getPasswordPattern(details.passwordFormat, passwordLength);
    if (!pattern) return [];

    const candidates: string[] = [];
    const targetPattern = escapeRegExp(target);
    const targetPasswordRegex = new RegExp(`${targetPattern}\\s*:\\s*(${pattern})`, "g");
    const passcodeRegex = new RegExp(`passcode\\s*[:=]\\s*(${pattern})`, "gi");
    const doubleDashRegex = new RegExp(`--(${pattern})--`, "g");
    for (const text of collectPacketSnifferTexts(null, log)) {
        collectRegexMatches(candidates, text, targetPasswordRegex);
        collectRegexMatches(candidates, text, passcodeRegex);
        collectRegexMatches(candidates, text, doubleDashRegex);
    }
    return unique(candidates).filter(candidate => isPasswordFormatMatch(candidate, details.passwordFormat, passwordLength)).slice(0, 32);
}

function collectPacketSnifferTexts(details: DarknetServerDetails | null, authResult: unknown): string[] {
    const texts: string[] = [];
    collectStringValues(details?.data, texts);
    if (isRecord(authResult)) {
        collectStringValues(authResult['data'], texts);
        collectStringValues(authResult['message'], texts);
        const message = authResult['message'];
        if (isRecord(message)) collectStringValues(message['data'], texts);
    }
    return texts;
}

function collectStringValues(value: unknown, texts: string[]): void {
    if (typeof value === "string") {
        if (value) texts.push(value);
        return;
    }
    if (value == null || typeof value !== "object") return;
    for (const child of Object.values(value)) collectStringValues(child, texts);
}

function collectRegexMatches(results: string[], text: string, regex: RegExp): void {
    regex.lastIndex = 0;
    for (const match of String(text).matchAll(regex)) {
        if (match[1]) results.push(match[1]);
    }
}

function getPasswordPattern(format: string, passwordLength: number): string {
    const length = passwordLength > 0 ? `{${passwordLength}}` : "+";
    if (format === "numeric") return `\\d${length}`;
    if (format === "alphabetic") return `[A-Za-z]${length}`;
    if (format === "alphanumeric") return `[0-9A-Za-z]${length}`;
    return `\\S${length}`;
}

function isPasswordFormatMatch(candidate: string, format: string, passwordLength: number): boolean {
    if (passwordLength > 0 && candidate.length !== passwordLength) return false;
    if (format === "numeric") return /^\d+$/.test(candidate);
    if (format === "alphabetic") return /^[A-Za-z]+$/.test(candidate);
    if (format === "alphanumeric") return /^[0-9A-Za-z]+$/.test(candidate);
    return candidate.length > 0;
}

function escapeRegExp(value: string): string {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePasswordResponseLog(log: string): AuthFeedback | null {
    let parsed: unknown;
    try {
        parsed = typeof log === "string" ? JSON.parse(log) : log;
    } catch {
        parsed = parseKeyValueLog(log);
    }
    if (isRecord(parsed) && isRecord(parsed['message'])) return parsed['message'];
    if (isRecord(parsed) && (parsed['data'] != null || parsed['passwordAttempted'] != null)) return parsed;
    if (isRecord(parsed) && typeof parsed['message'] === "string") return parsed;
    return parseKeyValueLog(log);
}

function parseKeyValueLog(log: string): AuthFeedback | null {
    const result: AuthFeedback = {};
    for (const line of String(log).split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z]+):\s*(.*)\s*$/);
        if (match) result[match[1] ?? ""] = match[2] ?? "";
    }
    return result;
}

function tryLinkStasisNearLabyrinth(ns: NS, target: string, details: DarknetServerDetails): void {
    if (details.modelId !== "(The Labyrinth)") return;
    const host = ns.getHostname();
    if (!ns.fileExists(STASIS_FILE, host)) return;
    try {
        const freeRam = ns.getServerMaxRam(host) - ns.getServerUsedRam(host);
        const neededRam = ns.getScriptRam(STASIS_FILE, host);
        if (neededRam <= 0 || freeRam < neededRam) return;
        const pid = ns.exec(STASIS_FILE, host, { threads: 1, preventDuplicates: true }, true);
        if (pid > 0) ns.print(`INFO: Started stasis link helper near ${target} (pid ${pid}).`);
    } catch (error) {
        ns.print(`WARN: Cannot start stasis link helper near ${target}: ${formatError(error)}`);
    }
}

function solveRoman(data: string): string[] {
    const parts = data.split(",");
    if (parts.length === 1) return [String(romanToNumber(parts[0] ?? ""))];
    const min = romanToNumber(parts[0] ?? "");
    const max = romanToNumber(parts[1] ?? "");
    if (!Number.isFinite(min) || !Number.isFinite(max) || max < min || max - min > 120) return [];
    return Array.from({ length: max - min + 1 }, (_, offset) => String(min + offset));
}

function romanToNumber(input: string): number {
    if (input.toLowerCase() === "nulla") return 0;
    const values: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    let total = 0;
    let previous = 0;
    for (let i = input.length - 1; i >= 0; i--) {
        const value = values[input[i] ?? ""] ?? NaN;
        if (!Number.isFinite(value)) return NaN;
        total += value < previous ? -value : value;
        previous = value;
    }
    return total;
}

function largestKnownPrimeFactor(value: number): number {
    for (const prime of [...LARGE_PRIMES].reverse()) {
        if (value % prime === 0) return prime;
    }
    return NaN;
}

function xorDecode(data: string): string {
    const [masked, maskText] = data.split(";");
    if (!masked || !maskText) return "";
    return masked.split("").map((char, index) => {
        const mask = parseInt(maskText.split(/\s+/)[index] ?? "", 2);
        return String.fromCharCode(char.charCodeAt(0) ^ mask);
    }).join("");
}

function parseBaseN(data: string): number {
    const [baseText, encoded] = data.split(",");
    if (baseText == null || encoded == null) throw new Error("Invalid base-N password data.");
    const base = Number(baseText);
    const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let result = 0;
    let digit = (encoded.split(".")[0] ?? "").length - 1;
    for (const char of encoded) {
        if (char === ".") continue;
        result += chars.indexOf(char) * base ** digit;
        digit -= 1;
    }
    return result;
}

function parseArithmeticExpression(expression: string): number {
    const cleaned = expression
        .replaceAll("ҳ", "*")
        .replaceAll("÷", "/")
        .replaceAll("➕", "+")
        .replaceAll("➖", "-")
        .replaceAll("ns.exit(),", "")
        .split(",")[0] ?? "";
    return parseExpression(cleaned.replace(/[^0-9+\-*/().\s]/g, "").replace(/\s+/g, ""));
}

function parseExpression(input: string): number {
    let index = 0;
    const parseNumber = (): number => {
        if (input[index] === "(") {
            index += 1;
            const value = parseAddSub();
            if (input[index] === ")") index += 1;
            return value;
        }
        const match = input.slice(index).match(/^-?\d+(?:\.\d+)?/);
        if (!match) return 0;
        index += match[0].length;
        return Number(match[0]);
    };
    const parseMulDiv = (): number => {
        let value = parseNumber();
        while (input[index] === "*" || input[index] === "/") {
            const op = input[index++];
            const right = parseNumber();
            value = op === "*" ? value * right : value / right;
        }
        return value;
    };
    const parseAddSub = (): number => {
        let value = parseMulDiv();
        while (input[index] === "+" || input[index] === "-") {
            const op = input[index++];
            const right = parseMulDiv();
            value = op === "+" ? value + right : value - right;
        }
        return value;
    };
    return parseAddSub();
}

function recordCacheKarma(sample: KarmaSample | null, file: string, result: { success?: boolean; karmaLoss?: number } | null | undefined): void {
    if (!sample || !result?.success) return;
    const phishing = file.endsWith(".d.cache");
    sample.opened++;
    sample[phishing ? "phishing" : "natural"]++;
    const karmaLoss = result.karmaLoss;
    if (karmaLoss === undefined || !Number.isFinite(karmaLoss) || karmaLoss > 0) {
        sample.unreportedKarmaCaches++;
        return;
    }
    sample[phishing ? "phishingKarma" : "naturalKarma"] += -karmaLoss;
}

async function publishKarmaSample(ns: NS): Promise<void> {
    if (!karmaSample) return;
    const now = Date.now(), loss = karmaSample.phishingKarma + karmaSample.naturalKarma;
    const firstReward = reportedKarma === 0 && loss > 0;
    if (lastKarmaPublish && now-lastKarmaPublish < (firstReward ? 15000 : 120000)) return;
    lastKarmaPublish = now; // Also throttle retries if a remote transfer is blocked.
    try {
        const host = karmaSample.host, procs = ns.ps(host);
        const threads = (name: string): number => procs.filter(p=>p.filename===name).reduce((sum,p)=>sum+p.threads,0);
        let depth: number | null = null, difficulty: number | null = null;
        try {
            const details = ns.dnet.getServerDetails(host);
            if (details.isOnline && Number.isFinite(details.depth)) depth = details.depth;
            if (details.isOnline && Number.isFinite(details.difficulty)) difficulty = details.difficulty;
        } catch {}
        const report = {...karmaSample,ts:now,depth,difficulty,phishingThreads:threads(PHISHING_FILE),
            sharingThreads:threads(SHARE_FILE),karmaLoss:loss,elapsedMs:Math.max(1,now-karmaSample.startedAt),
            labyrinth:labyrinthStatus};
        const file = KARMA_PREFIX + karmaSample.augStart + "-" + karmaSample.pid + "-" + karmaSample.startedAt + ".txt";
        await ns.write(file,JSON.stringify(report),"w");
        if (host==="home" || await ns.scp(file,"home",host)) reportedKarma=loss;
    } catch {} // Keep cumulative counters and retry later; no effect on exploration.
}

async function openLocalCaches(ns: NS): Promise<void> {
    lastCacheSweep = Date.now();
    const host = ns.getHostname();
    for (const file of ns.ls(host, ".cache")) {
        if (!file.endsWith(".cache")) continue;
        try {
            const result = ns.dnet.openCache(file, true);
            if (result.success) {
                recordCacheKarma(karmaSample,file,result);
                ns.print(`SUCCESS: Opened darknet cache ${file} on ${host}: ${result.message}`);
            }
        } catch (error) {
            ns.print(`WARN: Could not open cache ${file}: ${formatError(error)}`);
        }
    }
    await publishKarmaSample(ns);
}

async function freeLocalBlockedRam(ns: NS): Promise<void> {
    for (let i = 0; i < 3; i++) {
        let blocked = 0;
        try {
            blocked = ns.dnet.getBlockedRam();
        } catch {
            return;
        }
        if (blocked <= 0) return;
        const result = await ns.dnet.memoryReallocation();
        if (!result.success) return;
    }
}

async function tryPhishing(ns: NS): Promise<void> {
    const host = ns.getHostname();
    const freeRam = ns.getServerMaxRam(host) - ns.getServerUsedRam(host);
    if (freeRam < 2.5) return;
    try {
        const result = await ns.dnet.phishingAttack();
        if (result.success) ns.print(`SUCCESS: ${result.message}`);
    } catch (error) {
        ns.print(`WARN: Phishing failed: ${formatError(error)}`);
    }
}

function readKnownPasswords(ns: NS): Record<string, string> {
    try {
        const text = ns.read(STATE_FILE);
        if (!text) return {};
        return JSON.parse(text);
    } catch {
        return {};
    }
}

function writeKnownPasswords(ns: NS, passwords: Record<string, string>): boolean {
    try {
        ns.write(STATE_FILE, JSON.stringify(passwords), "w");
        return true;
    } catch {
        // State persistence is best-effort. The crawler can still rediscover passwords.
        return false;
    }
}

async function syncKnownPasswords(ns: NS, origin: string): Promise<void> {
    await syncDarknetCacheFile(ns, STATE_FILE, origin);
}

async function syncDarknetCacheFile(ns: NS, file: string, origin: string): Promise<void> {
    const host = ns.getHostname();
    for (const destination of unique(["home", origin]).filter(server => server && server !== host)) {
        try {
            await ns.scp(file, destination, host);
        } catch {
            // Best-effort visibility cache for scan.js; exploration should not depend on it.
        }
    }
}

function readDarknetTopology(ns: NS): DarknetTopology {
    try {
        const text = ns.read(TOPOLOGY_FILE);
        if (!text) return { parents: {}, children: {} };
        const parsed = JSON.parse(text);
        return {
            parents: parsed?.parents && typeof parsed.parents === "object" ? parsed.parents : {},
            children: parsed?.children && typeof parsed.children === "object" ? parsed.children : {},
        };
    } catch {
        return { parents: {}, children: {} };
    }
}

function recordDarknetTopology(ns: NS, host: string, neighbors: string[]): boolean {
    const topology = readDarknetTopology(ns);
    const children = new Set(topology.children[host] ?? []);
    let changed = false;
    for (const neighbor of neighbors) {
        if (!neighbor || neighbor === host) continue;
        if (!children.has(neighbor)) {
            children.add(neighbor);
            changed = true;
        }
        if (topology.parents[neighbor] == null) {
            topology.parents[neighbor] = host;
            changed = true;
        }
    }
    const nextChildren = [...children].sort();
    if (JSON.stringify(topology.children[host] ?? []) !== JSON.stringify(nextChildren)) {
        topology.children[host] = nextChildren;
        changed = true;
    }
    if (!changed) return false;
    try {
        ns.write(TOPOLOGY_FILE, JSON.stringify(topology), "w");
        return true;
    } catch {
        return false;
    }
}

function unique(values: string[]): string[] {
    return [...new Set(values.filter(value => value != null).map(value => String(value)))];
}

function terminalLog(ns: NS, verboseTerminal: boolean, message: string): void {
    if (verboseTerminal) ns.tprint(message);
    else ns.print(message);
}

function formatError(error: unknown): string {
    if (typeof error === "string") return error;
    return isRecord(error) && typeof error['message'] === 'string' ? error['message'] : JSON.stringify(error);
}

function formatRam(gb: number): string {
    if (!Number.isFinite(gb)) return `${gb}`;
    if (gb >= 1024) return `${(gb / 1024).toFixed(2)}TB`;
    return `${gb.toFixed(2)}GB`;
}

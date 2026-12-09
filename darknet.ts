import type { NS } from '@ns';
import {darknetStockStatusFile,darknetStockLauncherFile,freshPromotionStatus,stockPositionFile,inspectPromotionInputs,choosePromotion} from './stock-influence-policy.js';
import type { PromotionStatus } from './stock-influence-policy.js';
import {writeBenchmark} from './benchmark-policy.js';

type ScriptArgument = string | number | boolean;
type FlagValues = { [key: string]: ScriptArgument | string[] };
type DarknetOptions = {
    worker: string;
    'phishing-worker': string;
    'migration-worker': string;
    'stock-worker': string;
    'storm-worker': string;
    stasis: string;
    interval: number;
    'migration-interval': number;
    'stock-promotion-interval': number;
    'promote-stock': string;
    'disable-migration': boolean;
    'disable-stock-promotion': boolean;
    'legacy-resource-allocation': boolean;
    'no-tail-windows': boolean;
    'verbose-terminal': boolean;
    help: boolean;
    refreshGeneration?: number;
};
type PromotionLaunch = {
    reason: string;
    pid: number;
    detail?: string | null;
    threads?: number;
    requiredRam?: number;
    freeRam?: number;
    host?: string;
    reclaimedThreads?: number;
    candidateCount?: number;
};
type PromotionWorker = RunningProcess & { ram: number; phish: boolean; keep: number };
type HelperLaunchResult = PromotionLaunch;
type RunningProcess = ReturnType<NS['ps']>[number];

const KARMA_PREFIX = "/Temp/darknet-karma-worker-";
const KARMA_COLLECTOR = "/Temp/darknet-karma-collector.txt";
const KARMA_INTERVAL = 120000;
const REFRESH_GENERATION="--refresh-generation";
const workerGeneration=(p: Pick<RunningProcess, 'args'> | null | undefined): number=>{const i=p?.args.indexOf(REFRESH_GENERATION)??-1;return i<0||!p?0:Number(p.args[i+1])||0;};
const KARMA_FIELDS = ["opened","natural","phishing","naturalKarma","phishingKarma","unreportedKarmaCaches"] as const;
type KarmaField = typeof KARMA_FIELDS[number];
type KarmaCounts = Record<KarmaField, number>;
type KarmaWorkerState = Partial<KarmaCounts> & { ts: number };
type KarmaReset = { lastNodeReset: number; lastAugReset: number };
type KarmaCollectorState = { nodeStart: number; augStart: number; ts: number; workers: Record<string, KarmaWorkerState>; playerKarma?: number | null };
type KarmaSnapshot = KarmaCounts & { host: string; pid: number; startedAt: number; ts: number; depth?: unknown; difficulty?: unknown; phishingThreads?: unknown; sharingThreads?: unknown };
type KarmaHostSummary = KarmaCounts & { host: string; depth: unknown; difficulty: unknown; phishingThreads: number; sharingThreads: number; observedMs: number };
type KarmaBand = { hosts: number; karmaLoss: number; phishingKarma: number; naturalKarma: number; observedMs: number };
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function isFiniteNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }
function karmaCounts(read: (k: KarmaField) => number): KarmaCounts {
    return {opened:read("opened"),natural:read("natural"),phishing:read("phishing"),naturalKarma:read("naturalKarma"),
        phishingKarma:read("phishingKarma"),unreportedKarmaCaches:read("unreportedKarmaCaches")};
}
function parseKarmaSnapshot(sample: unknown, reset: KarmaReset, now: number): KarmaSnapshot | null {
    if (!isRecord(sample) || sample['nodeStart']!==reset.lastNodeReset || sample['augStart']!==reset.lastAugReset) return null;
    const host=sample['host'], pid=sample['pid'], startedAt=sample['startedAt'], ts=sample['ts'];
    if (typeof host!=="string" || !isFiniteNumber(pid) || !isFiniteNumber(startedAt) ||
        !isFiniteNumber(ts) || ts<startedAt || ts>now) return null;
    const counts: Partial<KarmaCounts>={};
    for (const k of KARMA_FIELDS) { const v=sample[k]; if (!isFiniteNumber(v) || v<0) return null; counts[k]=v; }
    return {host,pid,startedAt,ts,depth:sample['depth'],difficulty:sample['difficulty'],phishingThreads:sample['phishingThreads'],
        sharingThreads:sample['sharingThreads'],...karmaCounts(k=>counts[k] ?? 0)};
}
function parseKarmaCollectorState(value: unknown): KarmaCollectorState | null {
    if (!isRecord(value) || !isFiniteNumber(value['nodeStart']) || !isFiniteNumber(value['augStart']) || !isFiniteNumber(value['ts'])) return null;
    const workers: Record<string, KarmaWorkerState>={}, raw=value['workers'];
    if (isRecord(raw)) for (const [id,w] of Object.entries(raw)) {
        if (!isRecord(w) || !isFiniteNumber(w['ts'])) continue;
        const state: KarmaWorkerState={ts:w['ts']};
        for (const k of KARMA_FIELDS) { const v=w[k]; if (typeof v==='number') state[k]=v; }
        workers[id]=state;
    }
    const playerKarma=value['playerKarma'];
    return {nodeStart:value['nodeStart'],augStart:value['augStart'],ts:value['ts'],workers,
        ...(isFiniteNumber(playerKarma)||playerKarma===null?{playerKarma}:{})};
}

// Cumulative worker snapshots may arrive late or be copied repeatedly. Count only
// monotonically advancing counters from this node and augmentation cycle.
export function summarizeKarmaSnapshots(samples: readonly unknown[], previous: KarmaCollectorState | null, reset: KarmaReset, now: number) {
    const sameCycle = previous?.nodeStart === reset.lastNodeReset &&
        previous?.augStart === reset.lastAugReset;
    const workers: Record<string, KarmaWorkerState> = sameCycle && previous ? {...previous.workers} : {};
    const totals: KarmaCounts = karmaCounts(()=>0);
    const byHost = new Map<string, KarmaHostSummary>();
    let activeWorkers=0, accepted=0;
    let labyrinth: Record<string, unknown> | null = null; // Latest labyrinth attempt any worker reported this cycle.
    for (const raw of samples) {
        const sample = parseKarmaSnapshot(raw, reset, now);
        if (!sample) continue;
        const lab = isRecord(raw) ? raw['labyrinth'] : null;
        if (isRecord(lab) && isFiniteNumber(lab['ts']) && (!labyrinth || lab['ts'] > Number(labyrinth['ts'])))
            labyrinth = {...lab, worker: sample.host};
        const id = sample.pid + ":" + sample.startedAt;
        const prior = workers[id];
        if (now-sample.ts<=300000) activeWorkers++;
        if (prior && (sample.ts<=prior.ts || KARMA_FIELDS.some(k=>sample[k]<(prior[k]??Number.NaN)))) continue;
        const delta = karmaCounts(k=>sample[k]-(prior?.[k]??0));
        workers[id]={ts:sample.ts,...karmaCounts(k=>sample[k])};
        for (const k of KARMA_FIELDS) totals[k]+=delta[k];
        const host: KarmaHostSummary = byHost.get(sample.host) || {host:sample.host,depth:sample.depth??null,
            difficulty:sample.difficulty??null,phishingThreads:0,sharingThreads:0,observedMs:0,
            ...karmaCounts(()=>0)};
        for(const k of KARMA_FIELDS)host[k]+=delta[k];
        host.observedMs+=Math.max(0,sample.ts-(prior?.ts??sample.startedAt));
        if (now-sample.ts<=300000) {
            host.phishingThreads=Math.max(host.phishingThreads,Number(sample.phishingThreads||0));
            host.sharingThreads=Math.max(host.sharingThreads,Number(sample.sharingThreads||0));
        }
        byHost.set(sample.host,host);
        accepted++;
    }
    const loss=totals.naturalKarma+totals.phishingKarma;
    const elapsedMs=sameCycle&&previous?now-previous.ts:null;
    const hosts=[...byHost.values()].map(h=>({...h,karmaLoss:h.naturalKarma+h.phishingKarma,
        karmaPerHour:h.observedMs>0?(h.naturalKarma+h.phishingKarma)*3600000/h.observedMs:null}));
    hosts.sort((a,b)=>b.karmaLoss-a.karmaLoss);
    const difficultyBands: Record<string, KarmaBand>={};
    for (const h of hosts) {
        const key=isFiniteNumber(h.difficulty)?String(Math.floor(h.difficulty/5)*5):"unknown";
        const b=difficultyBands[key]||{hosts:0,karmaLoss:0,phishingKarma:0,naturalKarma:0,observedMs:0};
        b.hosts++;b.karmaLoss+=h.karmaLoss;b.phishingKarma+=h.phishingKarma;
        b.naturalKarma+=h.naturalKarma;b.observedMs+=h.observedMs;
        difficultyBands[key]=b;
    }
    const state: KarmaCollectorState = {nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,ts:now,workers};
    return {state,
        record:{phase:sameCycle?"interval":"baseline",elapsedMs,activeWorkers,acceptedSnapshots:accepted,
            ...totals,karmaLoss:loss,karmaPerHour:elapsedMs!==null&&elapsedMs>0?loss*3600000/elapsedMs:null,
            phishingKarmaPerHour:elapsedMs!==null&&elapsedMs>0?totals.phishingKarma*3600000/elapsedMs:null,
            naturalKarmaPerHour:elapsedMs!==null&&elapsedMs>0?totals.naturalKarma*3600000/elapsedMs:null,
            topHosts:hosts.slice(0,12),difficultyBands,labyrinth}};
}

async function collectKarma(ns: NS): Promise<void> {
    try {
        const reset=ns.getResetInfo(), now=Date.now(), player=ns.getPlayer();
        let previous: KarmaCollectorState | null=null;
        try {previous=parseKarmaCollectorState(JSON.parse(ns.read(KARMA_COLLECTOR)||"null"));}catch{}
        if(previous?.nodeStart===reset.lastNodeReset&&previous?.augStart===reset.lastAugReset&&
            now-previous.ts<KARMA_INTERVAL)return;
        const prefix=KARMA_PREFIX+reset.lastAugReset+"-";
        const samples: unknown[]=[];
        for(const file of ns.ls("home",prefix)){
            try{samples.push(JSON.parse(ns.read(file)));}catch{}
        }
        const {state,record}=summarizeKarmaSnapshots(samples,previous,reset,now);
        const sameCycle=record.phase==="interval";
        const playerKarma=Number.isFinite(player.karma)?player.karma:null;
        const previousKarma=previous?.playerKarma;
        const totalLoss=sameCycle&&isFiniteNumber(previousKarma)&&playerKarma!==null?
            previousKarma-playerKarma:null;
        state.playerKarma=playerKarma;
        // Differences are not exact attribution: worker transfers and player samples are asynchronous.
        const fields={event:"darknet_karma_throughput",...record,playerKarma,
            observedTotalKarmaLoss:totalLoss,otherOrUnreportedKarmaLoss:totalLoss===null?null:totalLoss-record.karmaLoss,
            gangKarmaRemaining:playerKarma===null?null:Math.max(0,54000+playerKarma),
            attribution:"cache rewards exact; interval rates and residual subject to report lag",
            phishingCacheGlobalCooldownMs:180000};
        if(writeBenchmark(ns,fields,"darknet",reset)){
            await ns.write(KARMA_COLLECTOR,JSON.stringify(state),"w");
            ns.print("INFO: Darknet karma "+JSON.stringify({phase:record.phase,karmaLoss:record.karmaLoss,
                karmaPerHour:record.karmaPerHour,phishingKarma:record.phishingKarma,
                naturalKarma:record.naturalKarma,playerKarma,activeWorkers:record.activeWorkers}));
        }
    }catch(error){ns.print("WARN: Darknet karma telemetry unavailable: "+formatError(error));}
}

/** @param {NS} ns */
export async function main(ns: NS): Promise<void> {
    const options = parseOptions(ns.flags([
        ["worker", "darknet-worker.js"],
        ["phishing-worker", "darknet-phishing.js"],
        ["migration-worker", "darknet-migration.js"],
        ["stock-worker", "darknet-stock.js"],
        ["storm-worker", "darknet-storm.js"],
        ["stasis", "stasis.js"],
        ["interval", 30000],
        ["migration-interval", 60000],
        ["stock-promotion-interval", 60000],
        ["promote-stock", ""],
        ["disable-migration", false],
        ["disable-stock-promotion", false],
        ["legacy-resource-allocation", false],
        ["no-tail-windows", false],
        ["verbose-terminal", false],
        ["help", false],
    ]));

    if (options.help) {
        ns.tprint([
            "Automates initial Bitburner 3.0 darknet exploration.",
            `Usage: run ${ns.getScriptName()} [--worker darknet-worker.js] [--stasis stasis.js] [--interval 30000]`,
            `       [--disable-migration] [--disable-stock-promotion] [--promote-stock SYM[,SYM...]] [--verbose-terminal]`,
            `       [--storm-worker darknet-storm.js]`,
            "Requires DarkscapeNavigator.exe / ns.dnet access.",
        ].join("\n"));
        return;
    }

    if (options["no-tail-windows"]) ns.disableLog("ALL");
    if (!ns.dnet) {
        terminalLog(ns, options, "INFO: ns.dnet is unavailable. Buy TOR + DarkscapeNavigator.exe before running darknet automation.");
        return;
    }
    if (!ns.fileExists("DarkscapeNavigator.exe", "home")) {
        terminalLog(ns, options, "INFO: Darknet is not unlocked yet. Buy TOR + DarkscapeNavigator.exe before running darknet automation.");
        return;
    }

    const worker = String(options.worker);
    const phishingWorker = String(options["phishing-worker"]);
    const migrationWorker = String(options["migration-worker"]);
    const stockWorker = String(options["stock-worker"]);
    const stormWorker = String(options["storm-worker"]);
    const stasis = String(options.stasis);
    const interval = Math.max(1000, Number(options.interval) || 30000);
    const darkweb = "darkweb";
    let generation=Math.max(1,Number(ns.read("refresh-generation.txt"))||0);
    options.refreshGeneration=generation;
    const ownSource=ns.read(ns.getScriptName());
    const codeFiles=[worker,"darknet-solver-policy.js",phishingWorker,migrationWorker,stockWorker,"stock-influence-policy.js",
        stormWorker,stasis,"share-home-worker.js"];
    let loggedWorkerAlreadyRunning = false;
    let loggedWorkerLaunchFailed = false;
    const loggedHelperStatus: Record<string, string> = {};
    let lastPromotionSignature="",lastPromotionLog=0;
    async function reportPromotion(launch: PromotionLaunch): Promise<void> {
        const now=Date.now();
        let worker: PromotionStatus | null = null;
        let transfer: boolean | string | null = null;
        try{
            if(launch.pid>0){
                // Pull as well as relying on the worker's push. Reject stale or previous-worker status.
                try{transfer=await ns.scp(darknetStockStatusFile,"home",launch.host??darkweb);}catch(e){transfer="push-only: "+formatError(e);}
                worker=freshPromotionStatus(ns.read(darknetStockStatusFile),launch.pid,Date.now(),
                    Math.max(180000,3*Number(options["stock-promotion-interval"]||60000)));
            }
        }catch(e){transfer="error: "+formatError(e);}
        const record={ts:now,...launch,transfer,workerStatus:launch.pid>0?(worker?"fresh":"missing-or-stale"):"not-running",worker};
        try{await ns.write(darknetStockLauncherFile,JSON.stringify(record),"w");}catch{}
        const signature=JSON.stringify([launch.reason,launch.pid,worker?.['reason'],worker?.['attempts'],worker?.['successes'],transfer]);
        if(signature!==lastPromotionSignature||now-lastPromotionLog>=60000){
            lastPromotionSignature=signature;lastPromotionLog=now;
            writeBenchmark(ns,{event:"darknet_stock_promotion",...record},"darknet",ns.getResetInfo());
        }
    }

    while (true) {
        try {
            // An update (git-pull) replaced this script: restart so the new version runs.
            if(ns.read(ns.getScriptName())!==ownSource){
                terminalLog(ns, options, `INFO: ${ns.getScriptName()} was updated; restarting.`);
                ns.spawn(ns.getScriptName(), { threads: 1, spawnDelay: 100 }, ...ns.args);
                return;
            }
            // Darknet scripts changed on home: raise the refresh generation so running workers are replaced.
            const nextGeneration=refreshGenerationForCode(ns,codeFiles,generation);
            if(nextGeneration!==generation){
                terminalLog(ns, options, `INFO: Darknet scripts changed; refresh generation ${generation} -> ${nextGeneration}.`);
                generation=nextGeneration;
                options.refreshGeneration=generation;
            }
            await collectKarma(ns);
            if (!ns.dnet.isDarknetServer(darkweb)) {
                terminalLog(ns, options, "INFO: Darknet is not unlocked yet. Buy DarkscapeNavigator.exe and rerun.");
                return;
            }

            const auth = await ns.dnet.authenticate(darkweb, "", 0);
            if (!auth.success) {
                ns.print(`WARN: Could not authenticate to darkweb: ${auth.message} (${auth.code})`);
                await reportPromotion({reason:"authentication-failed",pid:0,detail:auth.message??null});
                await ns.sleep(interval);
                continue;
            }

            const rootCrawler=findRunningProcess(ns,darkweb,worker);
            if(rootCrawler&&workerGeneration(rootCrawler)>generation){await ns.sleep(interval);continue;}
            if(!await ns.scp([worker, "darknet-solver-policy.js"], darkweb, "home"))throw Error("Could not copy crawler to darkweb");
            if (phishingWorker && ns.fileExists(phishingWorker, "home")) await ns.scp(phishingWorker, darkweb, "home");
            if (!options["disable-migration"] && ns.fileExists(migrationWorker, "home")) await ns.scp(migrationWorker, darkweb, "home");
            let stockCopy=null;
            if (!options["disable-stock-promotion"] && ns.fileExists(stockWorker, "home"))
                stockCopy=await ns.scp([stockWorker,"stock-influence-policy.js"], darkweb, "home");
            if (stormWorker && ns.fileExists(stormWorker, "home")) await ns.scp(stormWorker, darkweb, "home");
            if (stasis && ns.fileExists(stasis, "home")) await ns.scp(stasis, darkweb, "home");
            if(!options["legacy-resource-allocation"]&&ns.fileExists("share-home-worker.js","home"))await ns.scp("share-home-worker.js",darkweb,"home");
            if (ns.fileExists("/Temp/stock-symbols.txt", "home")) await ns.scp("/Temp/stock-symbols.txt", darkweb, "home");
            const workerArgs = [
                "--origin", "home",
                "--dedicated-phishing",
                "--karma-v1",
                "--promotion-relay-v1", REFRESH_GENERATION,generation,
                "--reset-start", `${ns.getResetInfo().lastNodeReset}:${ns.getResetInfo().lastAugReset}`,
            ];
            if(!options["legacy-resource-allocation"])workerArgs.push("--resource-v1");
            if (options["verbose-terminal"]) workerArgs.push("--verbose-terminal");
            // Stop old-generation workers only after copying the updated root files.

            if(rootCrawler&&workerGeneration(rootCrawler)<generation){
                const names=new Set([worker,phishingWorker,migrationWorker,stockWorker,stormWorker,stasis,"share-home-worker.js"]);
                for(const p of ns.ps(darkweb))if(names.has(p.filename.split("/").pop() ?? ""))ns.kill(p.pid);
            }
            // Launch stock helper before the crawler/phishing can occupy the available RAM.
            const crawlerReserve=findRunningProcess(ns,darkweb,worker)?0:ns.getScriptRam(worker,darkweb);
            const stockLaunch=await launchReachableStockHelper(ns,options,darkweb,stockWorker,stockCopy,loggedHelperStatus,crawlerReserve);
            const relayFile="/Temp/darknet-promotion-relay.txt";
            const reset=ns.getResetInfo();
            ns.write(relayFile,JSON.stringify({ts:Date.now(),nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,
                enabled:stockLaunch.reason==="no-reachable-promotion-capacity",script:stockWorker,generation,
                explicit:String(options["promote-stock"]||""),interval:Math.max(1000,Number(options["stock-promotion-interval"])||60000)}),"w");
            await ns.scp(relayFile,darkweb,"home");
            await reportPromotion(stockLaunch);
            const runningWorker = findRunningProcess(ns, darkweb, worker);
            if (runningWorker && phishingWorker && ns.fileExists(phishingWorker, darkweb) &&
                (!runningWorker.args.includes("--dedicated-phishing") ||
                    !runningWorker.args.includes("--karma-v1") ||
                    !runningWorker.args.includes("--promotion-relay-v1") ||
                    (!options["legacy-resource-allocation"] && !runningWorker.args.includes("--resource-v1")))) {
                ns.kill(runningWorker.pid);
                terminalLog(ns, options, `INFO: Restarting ${worker} on ${darkweb} to enable current Darknet karma/resource policy.`);
                await ns.sleep(100);
            } else if (runningWorker) {
                if (!loggedWorkerAlreadyRunning)
                    terminalLog(ns, options, `INFO: ${worker} is already running on ${darkweb}.`);
                loggedWorkerAlreadyRunning = true;
                loggedWorkerLaunchFailed = false;
                await launchOptionalHelpers(ns, options, darkweb, migrationWorker, stockWorker, stormWorker, loggedHelperStatus);
                await ns.sleep(interval);
                continue;
            }
            const pid = ns.exec(worker, darkweb, { threads: 1, preventDuplicates: true }, ...workerArgs);
            if (pid > 0) {
                loggedWorkerAlreadyRunning = true;
                loggedWorkerLaunchFailed = false;
                terminalLog(ns, options, `INFO: Started ${worker} on ${darkweb} (pid ${pid}).`);
                await launchOptionalHelpers(ns, options, darkweb, migrationWorker, stockWorker, stormWorker, loggedHelperStatus);
            } else {
                if (!loggedWorkerLaunchFailed)
                    ns.print(`WARN: Failed to start ${worker} on ${darkweb}; not enough RAM or exec was rejected.`);
                loggedWorkerLaunchFailed = true;
            }
        } catch (error) {
            ns.print(`WARN: Darknet launcher failed: ${formatError(error)}`);
            try{await reportPromotion({reason:"launcher-error",pid:0,detail:formatError(error)});}catch{}
        }
        await ns.sleep(interval);
    }
}

function terminalLog(ns: NS, options: DarknetOptions, message: string): void {
    if (options["verbose-terminal"]) ns.tprint(message);
    else ns.print(message);
}

async function launchOptionalHelpers(
    ns: NS,
    options: DarknetOptions,
    host: string,
    migrationWorker: string,
    stockWorker: string,
    stormWorker: string,
    loggedStatus: Record<string, string>,
): Promise<void> {
    await launchHelperIfPossible(ns, options, host, stormWorker, [
        ...(options["verbose-terminal"] ? ["--verbose-terminal"] : []),
    ], loggedStatus);
    if (!options["disable-migration"])
        await launchHelperIfPossible(ns, options, host, migrationWorker, [
            "--origin", "home",
            "--interval", options["migration-interval"],
            ...(options["verbose-terminal"] ? ["--verbose-terminal"] : []),
        ], loggedStatus);

}

// A small darkweb cannot host both the crawler and promotion worker. Preserve
// exploration and use an already reachable/authenticated Darknet server instead.
async function launchReachableStockHelper(ns: NS,options: DarknetOptions,root: string,script: string,copied: boolean | null,loggedStatus: Record<string, string>,reserve: number): Promise<PromotionLaunch> {
    if(options["disable-stock-promotion"])return {reason:"disabled",pid:0};
    const inputs=inspectPromotionInputs(ns.read(stockPositionFile));
    const activeDemand=!!options["promote-stock"]||!!choosePromotion(inputs.positions);
    // A relayed worker may be reachable only from the crawler. Its own pushed
    // heartbeat is the lease; never spawn a second worker while it is fresh.
    try{
        const prior=JSON.parse(ns.read(darknetStockStatusFile)||"null"),reset=ns.getResetInfo();
        if(prior?.host&&prior.host!==root&&prior.ts>=reset.lastAugReset&&prior.pid>0&&Number(prior.generation||0)===(options.refreshGeneration||0)&&
            freshPromotionStatus(prior,prior.pid,Date.now(),Math.max(180000,3*Number(options["stock-promotion-interval"]||60000))))
            return {reason:"running-relayed",host:prior.host,pid:prior.pid,threads:prior.threads};
    }catch{}
    let candidates: string[]=[];
    try{candidates=[...new Set([...ns.dnet.getStasisLinkedServers(false),...ns.dnet.probe(false)])].filter(h=>h!==root);}catch{}
    let passwords: Record<string, unknown>={};
    try{passwords=JSON.parse(ns.read("/Temp/darknet-passwords.txt")||"{}");}catch{}
    // Reuse an existing worker before admitting another. Session attachment is
    // immediate and only uses credentials discovered by the in-game crawler.
    const accessible: string[]=[];
    for(const host of candidates){
        try{
            const password=passwords[host];
            if(typeof password==="string"&&!ns.dnet.connectToSession(host,password).success)continue;
            const existing=findRunningProcess(ns,host,script);
            if(existing?.args.includes("--promotion-v2")&&workerGeneration(existing)===(options.refreshGeneration||0))return {reason:"running",host,pid:existing.pid,threads:existing.threads};
            if(existing&&workerGeneration(existing)<(options.refreshGeneration||0))ns.kill(existing.pid);
            accessible.push(host);
        }catch{}
    }
    const existing=findRunningProcess(ns,root,script);
    if(existing?.args.includes("--promotion-v2")&&workerGeneration(existing)===(options.refreshGeneration||0))return {reason:"running",host:root,pid:existing.pid,threads:existing.threads};
    if(!activeDemand)return {reason:inputs.positions.length?"no-aligned-holdings":inputs.reason,pid:0,host:root};
    const primary=await launchStockHelper(ns,options,root,script,copied,loggedStatus,reserve);
    if(primary.pid>0||primary.reason!=="insufficient-ram")return {...primary,host:root};
    for(const host of accessible){
        try{
            const ram=ns.getScriptRam(script,"home");
            const crawler=String(options.worker||"darknet-worker.js");
            const crawlerRam=ns.getScriptRam(crawler,"home");
            const pending=!findRunningProcess(ns,host,crawler)&&ns.getServerMaxRam(host)>=crawlerRam?crawlerRam:0;
            if(!promotionRamPlan(ns,host,ram,pending))continue;
            const ok=await ns.scp([script,"stock-influence-policy.js"],host,"home");
            const result=await launchStockHelper(ns,options,host,script,ok,loggedStatus,pending);
            if(result.pid>0)return {...result,host};
        }catch{}
    }
    return {...primary,host:root,reason:"no-reachable-promotion-capacity",candidateCount:accessible.length};
}

export async function launchStockHelper(
    ns: NS,
    options: DarknetOptions,
    host: string,
    script: string,
    copied: boolean | null,
    loggedStatus: Record<string, string>,
    reserve = 0,
): Promise<HelperLaunchResult> {
    if(options["disable-stock-promotion"])return {reason:"disabled",pid:0};
    if(!ns.fileExists(script,"home")||!ns.fileExists("stock-influence-policy.js","home"))
        return {reason:"missing-home-file",pid:0};
    if(!copied||!ns.fileExists(script,host)||!ns.fileExists("stock-influence-policy.js",host))
        return {reason:"copy-failed",pid:0};
    const old=findRunningProcess(ns,host,script);
    if(old?.args.includes("--promotion-v2")&&workerGeneration(old)===(options.refreshGeneration||0))return {reason:"running",pid:old.pid,threads:old.threads};
    if(old&&workerGeneration(old)>(options.refreshGeneration||0))return {reason:"running-newer",pid:old.pid,threads:old.threads};
    if(old)ns.kill(old.pid); // Refresh old remote code after sync/restart.
    const args=["--origin","home","--promotion-v2",REFRESH_GENERATION,options.refreshGeneration||0,"--interval",options["stock-promotion-interval"],
        ...(options["promote-stock"]?["--promote-stock",String(options["promote-stock"])]:[]),
        ...(options["verbose-terminal"]?["--verbose-terminal"]:[])];
    const ram=ns.getScriptRam(script,host);
    if(!(ram>0))return {reason:"invalid-script-ram",pid:0,requiredRam:ram};
    const plan=promotionRamPlan(ns,host,ram,reserve);
    if(!plan)return {reason:"insufficient-ram",pid:0,requiredRam:ram,freeRam:Math.max(0,ns.getServerMaxRam(host)-ns.getServerUsedRam(host)-reserve)};
    const stopped: PromotionWorker[]=[];
    let pid=0;
    try{
        for(const p of plan.workers)if(ns.kill(p.pid))stopped.push(p);
        const free=ns.getServerMaxRam(host)-ns.getServerUsedRam(host)-reserve;
        if(free+1e-6>=ram)pid=ns.exec(script,host,{threads:1,preventDuplicates:true},...args);
        if(pid>0)terminalLog(ns,options,"INFO: Started stock promotion on "+host+" (pid "+pid+").");
        return {reason:pid>0?"started":"exec-rejected",pid:pid||0,threads:pid>0?1:0,requiredRam:ram,freeRam:plan.free,reclaimedThreads:stopped.reduce((n,p)=>n+p.threads-p.keep,0)};
    }finally{restorePromotionRam(ns,host,stopped,reserve,pid>0);}
}

// Reclaim only elastic, managed workers; never stop a crawler, stasis or user job.
// Resize after the promotion attempt, preserving as many threads as RAM allows.
function promotionRamPlan(ns: NS,host: string,required: number,reserve=0): { free: number; workers: PromotionWorker[] } | null {
    const free=Math.max(0,ns.getServerMaxRam(host)-ns.getServerUsedRam(host));
    const need=Math.max(0,required+reserve-free);
    if(!(required>0))return null;
    if(need<=1e-6)return {free,workers:[]};
    const elastic=ns.ps(host).flatMap((p): Omit<PromotionWorker, 'keep'>[]=>{
        const name=p.filename.split("/").pop();
        const phish=name==="darknet-phishing.js"&&p.args.length===0;
        const share=name==="share-home-worker.js"&&p.args.includes("--darknet-lease");
        const ram=phish||share?ns.getScriptRam(p.filename,host):0;
        return ram>0?[{...p,ram,phish}]:[];
    }).sort((a,b)=>Number(b.phish)-Number(a.phish)||b.threads*b.ram-a.threads*a.ram);
    let missing=need;
    const workers: PromotionWorker[]=[];
    for(const p of elastic){
        if(missing<=1e-6)break;
        const drop=Math.min(p.threads,Math.ceil(missing/p.ram));
        workers.push({...p,keep:p.threads-drop});
        missing-=drop*p.ram;
    }
    return missing<=1e-6?{free,workers}:null;
}
function restorePromotionRam(ns: NS,host: string,workers: PromotionWorker[],reserve=0,success=false): void {
    for(const p of workers){
        const free=Math.max(0,ns.getServerMaxRam(host)-ns.getServerUsedRam(host)-reserve);
        const threads=Math.min(success?p.keep:p.threads,Math.floor((free+1e-6)/p.ram));
        if(threads>0)ns.exec(p.filename,host,{threads,preventDuplicates:true},...p.args);
    }
}

async function launchHelperIfPossible(
    ns: NS,
    options: DarknetOptions,
    host: string,
    script: string,
    args: ScriptArgument[],
    loggedStatus: Record<string, string>,
    stockPromotion = false,
    reserve = 0,
): Promise<HelperLaunchResult> {
    if (!script || !ns.fileExists(script, host)) return {reason:"missing-remote-file",pid:0};
    const existing=findRunningProcess(ns,host,script);
    if(existing)return {reason:"running",pid:existing.pid,threads:existing.threads};
    const requiredRam = ns.getScriptRam(script, host);
    const freeRam = Math.max(0,ns.getServerMaxRam(host) - ns.getServerUsedRam(host)-Math.max(0,Number(reserve)||0));
    const key = `${host}:${script}`;
    if (requiredRam <= 0 || freeRam < requiredRam) {
        if (!loggedStatus[key]) {
            ns.print(`INFO: Skipping ${script} on ${host}; needs ${formatRam(requiredRam)}, free ${formatRam(freeRam)}.`);
            loggedStatus[key] = "skipped";
        }
        return {reason:requiredRam>0?"insufficient-ram":"invalid-script-ram",pid:0,requiredRam,freeRam};
    }
    // Stock promotion is optional and launched after other helpers. Use only a bounded
    // fraction of currently free RAM, leaving most capacity for phishing and other tasks.
    const threads=stockPromotion?Math.max(1,Math.min(8,Math.floor(freeRam*.15/requiredRam))):1;
    const pid = ns.exec(script, host, { threads, preventDuplicates: true }, ...args);
    if (pid > 0) {
        loggedStatus[key] = "started";
        terminalLog(ns, options, `INFO: Started ${script} on ${host} (pid ${pid}).`);
    }
    return {reason:pid>0?"started":"exec-rejected",pid:pid||0,threads,requiredRam,freeRam};
}

function isRunning(ns: NS, host: string, script: string): boolean {
    return findRunningProcess(ns, host, script) != null;
}

function findRunningProcess(ns: NS, host: string, script: string): RunningProcess | undefined {
    return ns.ps(host).find(process => process.filename === script || process.filename.endsWith(`/${script}`));
}

function formatError(error: unknown): string {
    if (typeof error === "string") return error;
    if (typeof error === 'object' && error !== null && 'message' in error && error.message) return String(error.message);
    return JSON.stringify(error);
}

function formatRam(gb: number): string {
    if (!Number.isFinite(gb)) return `${gb}`;
    if (gb >= 1024) return `${(gb / 1024).toFixed(2)}TB`;
    return `${gb.toFixed(2)}GB`;
}

function parseOptions(flags: FlagValues): DarknetOptions {
    return {
        worker: stringFlag(flags, 'worker'),
        'phishing-worker': stringFlag(flags, 'phishing-worker'),
        'migration-worker': stringFlag(flags, 'migration-worker'),
        'stock-worker': stringFlag(flags, 'stock-worker'),
        'storm-worker': stringFlag(flags, 'storm-worker'),
        stasis: stringFlag(flags, 'stasis'),
        interval: numberFlag(flags, 'interval'),
        'migration-interval': numberFlag(flags, 'migration-interval'),
        'stock-promotion-interval': numberFlag(flags, 'stock-promotion-interval'),
        'promote-stock': stringFlag(flags, 'promote-stock'),
        'disable-migration': booleanFlag(flags, 'disable-migration'),
        'disable-stock-promotion': booleanFlag(flags, 'disable-stock-promotion'),
        'legacy-resource-allocation': booleanFlag(flags, 'legacy-resource-allocation'),
        'no-tail-windows': booleanFlag(flags, 'no-tail-windows'),
        'verbose-terminal': booleanFlag(flags, 'verbose-terminal'),
        help: booleanFlag(flags, 'help'),
    };
}

function stringFlag(flags: FlagValues, name: string): string {
    const value = flags[name];
    if (typeof value !== 'string') throw new TypeError(`Expected --${name} to be a string`);
    return value;
}

function numberFlag(flags: FlagValues, name: string): number {
    const value = flags[name];
    if (typeof value !== 'number') throw new TypeError(`Expected --${name} to be a number`);
    return value;
}

function booleanFlag(flags: FlagValues, name: string): boolean {
    const value = flags[name];
    if (typeof value !== 'boolean') throw new TypeError(`Expected --${name} to be a boolean`);
    return value;
}

const CODE_SIGNATURE_FILE="/Temp/darknet-code-signature.txt";
/** Returns the refresh generation to use: bumped (and saved) when any darknet script on home changed. */
export function refreshGenerationForCode(ns: NS, files: readonly string[], generation: number): number {
    const signature=codeSignature(files.filter(Boolean).map(file=>file+":"+ns.read(file)).join("|"));
    if(ns.read(CODE_SIGNATURE_FILE)===signature)return generation;
    const next=Math.max(generation,Number(ns.read("refresh-generation.txt"))||0)+1;
    ns.write("refresh-generation.txt",String(next),"w");
    ns.write(CODE_SIGNATURE_FILE,signature,"w");
    return next;
}

function codeSignature(text: string): string {
    let hash=2166136261;
    for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}
    return `${text.length}:${(hash>>>0).toString(16)}`;
}

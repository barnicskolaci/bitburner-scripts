import type { NS } from './types/NetscriptDefinitions.js';

type CasinoElement = HTMLElement;
type CasinoClick = (element: CasinoElement) => Promise<unknown>;
type CasinoFinder = (xpath: string, retries?: number, error?: string | null, required?: boolean) => Promise<CasinoElement | null>;

export async function checkForKickedOut(
    tryfindElement: (xpath: string, retries: number) => Promise<CasinoElement | null>,
    click: CasinoClick,
    ns: Pick<NS, 'print'> | null = null,
    retries = 10,
): Promise<boolean> {
    let closeModal: CasinoElement | null;
    do {
        const kickedOut = await tryfindElement(
            "//*[contains(normalize-space(.), 'Alright cheater get out of here') and contains(normalize-space(.), 'not allowed here anymore')]",
            retries);
        if (kickedOut !== null) return true;
        closeModal = await tryfindElement("//button[normalize-space(.)='Decide later']", retries);
        if (closeModal) {
            if (ns) ns.print("Found a faction invitation modal that needs to be closed.");
            await click(closeModal);
            continue;
        }
        closeModal = await tryfindElement("//button[contains(@class,'closeButton')]", retries);
        if (!closeModal) break;
        if (ns) ns.print("Found a modal that needs to be closed.");
        await click(closeModal);
    } while (closeModal !== null);
    return false;
}

export async function findCasinoSaveButton(findRequiredElement: CasinoFinder): Promise<CasinoElement | null> {
    return await findRequiredElement("//button[@aria-label = 'save game']", 100,
        `Sorry, couldn't find the Overview Save (💾) button. Is your "Overview" panel collapsed or modded?`, true);
}

export async function saveCasinoGame(
    ns: Pick<NS, 'sleep'>,
    click: CasinoClick,
    btnSaveGame: CasinoElement,
    saveSleepTime = 0,
): Promise<void> {
    if (saveSleepTime) await ns.sleep(saveSleepTime);
    await click(btnSaveGame);
    if (saveSleepTime) await ns.sleep(saveSleepTime);
}

export async function ensureInAevum(
    ns: Pick<NS, 'getPlayer'>,
    click: CasinoClick,
    findRequiredElement: CasinoFinder,
    travelToAevum: (() => Promise<boolean>) | null = null,
): Promise<void> {
    if (ns.getPlayer().city === "Aevum")
        return;
    if (ns.getPlayer().money < 200000)
        throw new Error("Sorry, you need at least 200k to travel to the casino.");

    let travelled = false;
    if (travelToAevum) {
        try { travelled = await travelToAevum(); } catch { }
    }

    if (!travelled) {
        await click((await findRequiredElement("//div[@role='button' and ./div/p/text()='Travel']"))!);
        await click((await findRequiredElement("//span[contains(@class,'travel') and ./text()='A']"))!);
        const confirm = await findRequiredElement("//button[p/text()='Travel']", 5);
        if (confirm)
            await click(confirm);
    }

    if (ns.getPlayer().city !== "Aevum")
        throw new Error(`We thought we travelled to Aevum, but we're apparently still in ${ns.getPlayer().city}...`);
}

export async function navigateToCasino(
    ns: unknown,
    click: CasinoClick,
    findRequiredElement: CasinoFinder,
    goToCasino: (() => Promise<boolean>) | null = null,
): Promise<void> {
    let success = false;
    if (goToCasino) {
        try { success = await goToCasino(); } catch { }
    }
    if (!success) {
        await click((await findRequiredElement("//div[(@role = 'button') and (contains(., 'City'))]", 15,
            `Couldn't find the "🏙 City" menu button. Is your "World" nav menu collapsed?`))!);
        await click((await findRequiredElement("//span[@aria-label = 'Iker Molina Casino']"))!);
    }
}

// Singularity travel/goToLocation through a short-lived worker, so a casino script does not depend on the
// sidebar (the user may collapse it or browse any page) and does not pay Singularity RAM statically.
const casinoNavWorkerFile = "/Temp/casino-nav-worker.js";
const casinoNavWorkerSource = `export async function main(ns) {
    const [resultFile, kind, target] = ns.args;
    let ok = false;
    try { ok = kind === "travel" ? ns.singularity.travelToCity(target) : ns.singularity.goToLocation(target); } catch {}
    ns.write(resultFile, JSON.stringify(!!ok), "w");
}`;
export async function casinoSingularityNavigate(
    ns: Pick<NS, 'read' | 'write' | 'run' | 'ps' | 'sleep' | 'kill' | 'pid'>,
    kind: "travel" | "location",
    target: string,
): Promise<boolean> {
    try {
        const resultFile = "/Temp/casino-nav-result-" + ns.pid + ".txt";
        if (ns.read(casinoNavWorkerFile) !== casinoNavWorkerSource) ns.write(casinoNavWorkerFile, casinoNavWorkerSource, "w");
        ns.write(resultFile, "", "w");
        const pid = ns.run(casinoNavWorkerFile, {threads: 1, temporary: true}, resultFile, kind, target);
        if (!pid) return false;
        for (let i = 0; i < 80; i++) {
            if (!ns.ps().some(p => p.pid === pid)) {
                try { return JSON.parse(ns.read(resultFile)) === true; } catch { return false; }
            }
            await ns.sleep(25);
        }
        ns.kill(pid);
    } catch { }
    return false;
}

export async function openCasinoGame(
    click: CasinoClick,
    findRequiredElement: CasinoFinder,
    gameButtonText: string,
    retries = 15,
): Promise<void> {
    await click((await findRequiredElement(`//button[contains(text(), '${gameButtonText}')]`, retries))!);
}

 
// Optional unfocused gym training. The short-lived worker isolates Singularity RAM.
export type CasinoGymStat = "str" | "def" | "dex" | "agi";
export interface CasinoGymRotation { sync(): Promise<void>; onWin(): Promise<void>; stop(): Promise<void>; }
export interface CasinoXpBootstrap { sync(): void; stop(): void; }
export const casinoGymStats: CasinoGymStat[] = ["str", "def", "dex", "agi"];
const casinoGymLabels: Record<CasinoGymStat, string> = {str:"Strength", def:"Defence", dex:"Dexterity", agi:"Agility"};
const casinoGymLegacyStats: Record<string, CasinoGymStat | undefined> = {strength:"str", defense:"def", dexterity:"dex", agility:"agi"};
export const casinoGymWinInterval = 3;
const casinoGymStateFile = "casino-gym-state.txt";
const casinoGymWorkerFile = "/Temp/casino-gym-worker.js";
const casinoGymMinimumCash = 1e6;
// Split start and stop so neither worker pays for the other's Singularity API.
const casinoGymWorkerSource = `export async function main(ns) {
    const [resultFile, stat] = ns.args;
    let ok = false, reason = "";
    try {
        const work = ns.singularity.getCurrentWork();
        const atGym = work?.type === "CLASS" && work.location === "Snap Fitness Gym";
        if (work?.type === "GRAFTING") reason = "grafting active";
        else {
            ok = atGym && work.classType === stat ||
                ns.singularity.gymWorkout("Snap Fitness Gym", stat, false);
            if (!ok) reason = "gymWorkout returned false";
        }
    } catch (error) { reason = String(error); }
    ns.write(resultFile, JSON.stringify({ok: !!ok, reason}), "w");
}`;
const casinoGymStopWorkerSource = `export async function main(ns) {
    const [resultFile, stat, previous] = ns.args;
    let ok = false, reason = "";
    try {
        const work = ns.singularity.getCurrentWork();
        const atGym = work?.type === "CLASS" && work.location === "Snap Fitness Gym";
        ok = !atGym || work.classType !== previous || ns.singularity.stopAction();
        if (!ok) reason = "stopAction returned false";
    } catch (error) { reason = String(error); }
    ns.write(resultFile, JSON.stringify({ok: !!ok, reason}), "w");
}`;

export function casinoGymStatForWins(wins: unknown): CasinoGymStat {
    return casinoGymStats[Math.floor(Math.max(0, Number(wins) || 0) / casinoGymWinInterval) % casinoGymStats.length] ?? "str";
}

export function createCasinoGymRotation(ns: NS, enabled = true): CasinoGymRotation {
    const noop: CasinoGymRotation = { sync: async () => {}, onWin: async () => {}, stop: async () => {} };
    if (!enabled) return noop;
    try {
        const reset = ns.getResetInfo();
        if (reset.currentNode !== 4 && !((reset.ownedSF?.get(4) ?? 0) > 0)) return noop;
        let old: { nodeStart?: unknown; augStart?: unknown; wins?: unknown; active?: unknown } | null = null;
        try { old = JSON.parse(ns.read(casinoGymStateFile)); } catch {}
        const sameCycle = old?.nodeStart === reset.lastNodeReset && old?.augStart === reset.lastAugReset;
        const oldWins = old?.wins, oldActive = old?.active;
        const state: { nodeStart: number; augStart: number; wins: number; active: CasinoGymStat | null } = {
            nodeStart: reset.lastNodeReset, augStart: reset.lastAugReset,
            wins: sameCycle && typeof oldWins === "number" && Number.isSafeInteger(oldWins) && oldWins >= 0 ? oldWins : 0,
            active: sameCycle && typeof oldActive === "string" ? (casinoGymStats.find(stat => stat === oldActive) ?? casinoGymLegacyStats[oldActive] ?? null) : null
        };
        let applied: CasinoGymStat | null = null, attempted = "", attemptedAt = 0, lastWarning = "", lastWarningAt = 0, workerReason = "";
        const persist = () => ns.write(casinoGymStateFile, JSON.stringify(state), "w");
        const warn = (reason = workerReason || "unknown error") => {
            if (reason !== lastWarning || Date.now() - lastWarningAt >= 60000) {
                ns.print("WARN: Casino gym skipped: " + reason + ". Casino continues normally.");
                lastWarning = reason; lastWarningAt = Date.now();
            }
        };
        async function runWorker(stat: CasinoGymStat | "stop"): Promise<boolean> {
            const resultFile = "/Temp/casino-gym-result-" + ns.pid + ".txt";
            const source = stat === "stop" ? casinoGymStopWorkerSource : casinoGymWorkerSource;
            const file = stat === "stop" ? "/Temp/casino-gym-stop-worker.js" : casinoGymWorkerFile;
            if (ns.read(file) !== source) ns.write(file, source, "w");
            ns.write(resultFile, "", "w");
            workerReason = "";
            const pid = ns.run(file, {threads:1, temporary:true}, resultFile, stat, state.active || "");
            if (!pid) { workerReason = "worker launch failed (check free RAM)"; return false; }
            for (let i = 0; i < 80; i++) {
                if (!ns.ps().some(p => p.pid === pid)) {
                    try {
                        const result = JSON.parse(ns.read(resultFile));
                        workerReason = result?.reason || (result?.ok ? "" : "worker returned no success");
                        return result?.ok === true;
                    } catch { workerReason = "worker exited without a result"; return false; }
                }
                await ns.sleep(25);
            }
            ns.kill(pid);
            workerReason = "worker timed out";
            return false;
        }
        async function sync() {
            try {
                const player = ns.getPlayer();
                const desired = player.city === "Aevum" && player.money >= casinoGymMinimumCash ?
                    casinoGymStatForWins(state.wins) : null;
                if (!desired && !state.active) return;
                const key = desired || "stop";
                // Verify actual work periodically; a cached success is not proof training survived.
                if (attempted === key && Date.now() - attemptedAt < (applied===desired?15000:5000)) return;
                attempted = key; attemptedAt = Date.now();
                if (!await runWorker(key)) { warn(); return; }
                state.active = desired; applied = desired;
                persist();
                if (desired) ns.print("INFO: Casino gym training " + casinoGymLabels[desired] + " (" + state.wins + " confirmed wins).");
            } catch (error) { warn(String(error)); }
        }
        return {
            sync,
            async onWin() {
                try { state.wins++; persist(); await sync(); }
                catch { warn(); }
            },
            async stop() {
                try {
                    if (!state.active) return;
                    if (await runWorker("stop")) { state.active = applied = null; persist(); }
                    else warn();
                } catch { warn(); }
            }
        };
    } catch { return noop; }
}

 
const casinoDarknetBootstrapSource=`export async function main(ns){
    const out=String(ns.args[0]);
    try{
        const reserve=10e6;
        if(!ns.fileExists("DarkscapeNavigator.exe","home")){
            if(!ns.hasTorRouter()&&ns.getPlayer().money>=reserve+200000)ns.singularity.purchaseTor();
            if(ns.hasTorRouter()){
                const cost=ns.singularity.getDarkwebProgramCost("DarkscapeNavigator.exe");
                if(Number.isFinite(cost)&&cost>0&&ns.getPlayer().money>=reserve+cost)ns.singularity.purchaseProgram("DarkscapeNavigator.exe");
            }
        }
        const file="darknet.js",ram=ns.getScriptRam(file,"home");
        const free=ns.getServerMaxRam("home")-ns.getServerUsedRam("home");
        const gymReserve=Math.max(4,ns.getScriptRam("/Temp/casino-gym-worker.js","home")||0);
        if(!ns.fileExists("DarkscapeNavigator.exe","home")){
            ns.write(out,JSON.stringify({reason:"navigator-not-purchased",cash:ns.getPlayer().money}),"w");return;
        }
        if(!(ram>0)){ns.write(out,JSON.stringify({reason:"missing-darknet-script"}),"w");return;}
        if(ns.ps("home").some(p=>p.filename===file))return;
        // Only casino-owned XP is elastic. Do not kill it unless enough RAM
        // can be recovered to actually launch the manager.
        const xp=ns.ps("home").filter(p=>p.args.includes("casino-bootstrap"));
        const reclaim=xp.reduce((n,p)=>n+p.threads*ns.getScriptRam(p.filename,"home"),0);
        const required=ram+gymReserve;
        if(free+reclaim+1e-6<required){
            ns.write(out,JSON.stringify({reason:"insufficient-home-ram",free,reclaim,required}),"w");return;
        }
        let available=free;
        for(const p of xp){
            if(available+1e-6>=required)break;
            if(ns.kill(p.pid))available+=p.threads*ns.getScriptRam(p.filename,"home");
        }
        const pid=ns.run(file,1,"--no-tail-windows");
        ns.write(out,JSON.stringify({pid,reason:pid?"started":"exec-rejected",free,required}),"w");
    }catch(error){ns.write(out,JSON.stringify({error:String(error)}),"w");}
}`;
export function createCasinoDarknetBootstrap(ns: NS,enabled=true): () => Promise<void> {
    let next=0,lastReason="";
    return async function sync(){
        if(!enabled||Date.now()<next)return;
        next=Date.now()+15000;
        try{
            if(ns.getPlayer().money<10e6||ns.ps().some(p=>p.filename==="darknet.js"))return;
            const file="/Temp/casino-darknet-bootstrap.js",out="/Temp/casino-darknet-result.txt";
            if(ns.read(file)!==casinoDarknetBootstrapSource)ns.write(file,casinoDarknetBootstrapSource,"w");
            if(ns.ps().some(p=>p.filename===file))return;
            ns.write(out,"","w");
            const helperRam=ns.getScriptRam(file,"home"),free=ns.getServerMaxRam("home")-ns.getServerUsedRam("home");
            if(helperRam>free){
                const xp=ns.ps("home").filter(p=>p.args.includes("casino-bootstrap"));
                if(free+xp.reduce((n,p)=>n+p.threads*ns.getScriptRam(p.filename,"home"),0)>=helperRam)
                    for(const p of xp)ns.kill(p.pid);
            }
            const pid=ns.run(file,{threads:1,temporary:true},out);
            if(!pid){if(lastReason!=="bootstrap-ram"){lastReason="bootstrap-ram";ns.print("INFO: Casino Darknet bootstrap waiting for RAM.");}return;}
            // Finish the optional program purchase before quoting the next wager.
            for(let i=0;i<20&&ns.ps().some(p=>p.pid===pid);i++)await ns.sleep(25);
            if(ns.ps().some(p=>p.pid===pid))ns.kill(pid);
            try{const result=JSON.parse(ns.read(out)||"null");if(result?.pid)ns.print("SUCCESS: Casino background Darknet started (pid "+result.pid+").");
                else if(result&&(result.reason||result.error)!==lastReason){
                    lastReason=result.reason||result.error;
                    ns.print("INFO: Casino Darknet deferred: "+JSON.stringify(result));
                }}catch{}
        }catch(error){ns.print("INFO: Optional casino Darknet deferred: "+String(error));}
    };
}


/** A bounded XP worker during high-RAM casino handoffs. No UI actions or spending.
 * Keep the low-RAM casino script's API footprint unchanged via a temporary helper. */
const casinoXpBootstrapSource=`export async function main(ns){
    try{
        const script="/Remote/weak-target.js",target="n00dles";
        if(ns.getServerMaxRam("home")<64||!ns.fileExists(script,"home"))return;
        if(ns.ps("home").some(p=>p.filename===script&&p.args.includes("casino-bootstrap")))return;
        if(!ns.hasRootAccess(target))ns.nuke(target);
        if(!ns.hasRootAccess(target))return;
        const free=ns.getServerMaxRam("home")-ns.getServerUsedRam("home"),ram=ns.getScriptRam(script,"home");
        const darknetEnabled=ns.args[0]!==false;
        const pending=darknetEnabled&&!ns.ps("home").some(p=>p.filename==="darknet.js");
        const managerRam=pending?ns.getScriptRam("darknet.js","home"):0;
        const bootstrapRam=pending?ns.getScriptRam("/Temp/casino-darknet-bootstrap.js","home"):0;
        const reserve=Math.max(32,managerRam+bootstrapRam+Math.max(4,ns.getScriptRam("/Temp/casino-gym-worker.js","home")||0));
        const threads=ram>0?Math.floor(Math.min(free*.8,Math.max(0,free-reserve))/ram):0;
        if(threads>0)ns.run(script,{threads,preventDuplicates:true},target,Date.now(),0,"weakenForXp",true,true,"casino-bootstrap");
    }catch(e){ns.print("INFO: Casino XP deferred: "+String(e));}
}`;
export function createCasinoXpBootstrap(ns: NS,darknetEnabled=true): CasinoXpBootstrap {
    let next=0;
    const file="/Temp/casino-xp-bootstrap.js";
    return {
        sync(){
            if(Date.now()<next)return;
            next=Date.now()+15000;
            try{
                if(ns.getServerMaxRam("home")<64||ns.ps("home").some(p=>p.args.includes("casino-bootstrap")||p.filename===file))return;
                if(ns.read(file)!==casinoXpBootstrapSource)ns.write(file,casinoXpBootstrapSource,"w");
                ns.run(file,{threads:1,temporary:true},darknetEnabled);
            }catch(e){ns.print("INFO: Casino XP helper deferred: "+String(e));}
        },
        stop(){
            for(const p of ns.ps("home"))
                if(p.filename===file||p.args.includes("casino-bootstrap"))ns.kill(p.pid);
        }
    };
}

// One command: stop, pull, restart. Run on home.
// No augmentation install, stock liquidation or deletion of local runtime state.
const savedArgsFile="refresh-autopilot-args.txt";
const pullStatus="/Temp/refresh-pull-status.txt";
const pullUrl="https://raw.githubusercontent.com/barnicskolaci/bitburner-scripts/main/git-pull.js";
const basename=f=>String(f).split("/").pop();
const normalize=p=>p.startsWith("/")?p.slice(1):p;
const readJson=(ns,f)=>{try{return JSON.parse(ns.read(f)||"null");}catch{return null;}};

export function refreshArgs(explicit,running,saved){
    return explicit.length?[...explicit]:Array.isArray(running)?[...running]:Array.isArray(saved)?[...saved]:[];
}
function network(ns){
    const seen=new Set(["home"]),queue=["home"];
    for(let i=0;i<queue.length;i++)for(const host of ns.scan(queue[i]))
        if(!seen.has(host)){seen.add(host);queue.push(host);}
    const passwords=readJson(ns,"/Temp/darknet-passwords.txt");
    try{
        for(const host of [...ns.dnet.probe(false),...ns.dnet.getStasisLinkedServers(false),...Object.keys(passwords||{})]){
            if(typeof host!=="string"||seen.has(host))continue;
            seen.add(host);
        }
    }catch{}
    return [...seen];
}

export async function main(ns){
    if(ns.getHostname()!=="home"){ns.tprint("ERROR: Run refresh.js on home.");return;}
    if(ns.ps("home").some(p=>p.pid!==ns.pid&&["refresh.js","restart.js"].includes(basename(p.filename)))){
        ns.tprint("ERROR: Refresh already running.");return;
    }
    if(ns.ps("home").some(p=>basename(p.filename)==="ascend.js")){
        ns.tprint("ERROR: Augmentation installation already in progress; retry after it finishes.");return;
    }
    const processes=ns.ps("home");
    const active=processes.find(p=>basename(p.filename)==="autopilot.js");
    const args=refreshArgs(ns.args,active?.args,readJson(ns,savedArgsFile));
    await ns.write(savedArgsFile,JSON.stringify(args),"w");
    ns.tprint("INFO: Refresh 1/3: stopping automation.");
    const controllers=new Set(["autopilot.js","daemon.js","work-for-factions.js","faction-manager.js","casino.js","casino-roulette.js"]);
    for(const p of processes)if(controllers.has(basename(p.filename)))ns.kill(p.pid);
    const deadline=Date.now()+180000;
    if(ns.ps("home").some(p=>basename(p.filename)==="infiltration-runner.js")){
        ns.tprint("INFO: Allowing active infiltration to finish before restart.");
        while(ns.ps("home").some(p=>basename(p.filename)==="infiltration-runner.js")){
            if(Date.now()>=deadline){
                ns.tprint("ERROR: Infiltration did not finish within three minutes. Restart aborted; rerun refresh when it is idle.");
                return;
            }
            await ns.sleep(250);
        }
    }
    ns.killall("home",true);
    const hosts=network(ns);
    let inaccessible=0;
    for(const host of hosts){
        if(host==="home")continue;
        try{ns.killall(host,true);}catch{inaccessible++;}
    }
    const solver=ns.fileExists("infiltrate.js","home")?ns.run("infiltrate.js",1,"--stop","--quiet","--internal-stop"):0;
    if(solver)while(ns.isRunning(solver))await ns.sleep(50);
    ns.tprint("INFO: Refresh 2/3: updating from GitHub.");
    if(!await ns.wget(pullUrl+"?ts="+Date.now(),"git-pull.js")){
        ns.tprint("ERROR: Could not refresh git-pull.js. Automation remains stopped; retry refresh.");return;
    }
    ns.rm(pullStatus);
    const pid=ns.run("git-pull.js",1,"--strict-listing","--skip-cleanup","--preserve-config","--status-file",pullStatus);
    if(!pid){ns.tprint("ERROR: Could not launch updater. Automation remains stopped.");return;}
    while(ns.isRunning(pid))await ns.sleep(100);
    const result=readJson(ns,pullStatus);
    if(!result?.ok||result.pid!==pid||!Array.isArray(result.updated)||!result.updated.includes("autopilot.js")){
        ns.tprint("ERROR: Pull did not fully succeed. Automation remains stopped; retry refresh.");return;
    }
    const scripts=new Set(result.updated.filter(p=>p.endsWith(".js")).map(normalize));
    for(const host of hosts){
        if(host==="home")continue;
        try{
            const copies=ns.ls(host,".js").filter(p=>scripts.has(normalize(p)));
            if(copies.length&&!await ns.scp(copies,host,"home"))inaccessible++;
        }catch{inaccessible++;}
    }
    if(inaccessible)ns.tprint("WARNING: "+inaccessible+" remote stop/copy operations were inaccessible; reachable workers will be relaunched normally.");
    ns.tprint("INFO: Refresh 3/3: starting updated autopilot.");
    ns.spawn("autopilot.js",{threads:1,spawnDelay:100},...args);
}

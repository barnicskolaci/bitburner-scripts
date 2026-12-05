// One command: stop, pull, restart. Run on home.
// No augmentation install, stock liquidation or deletion of local runtime state.
const savedArgsFile="refresh-autopilot-args.txt";
const pullStatus="/Temp/refresh-pull-status.txt";
const basename=f=>String(f).split("/").pop();
const normalize=p=>p.startsWith("/")?p.slice(1):p;
const readJson=(ns,f)=>{try{return JSON.parse(ns.read(f)||"null");}catch{return null;}};

export function refreshArgs(explicit,running,saved){
    return explicit.length?[...explicit]:Array.isArray(running)?[...running]:Array.isArray(saved)?[...saved]:[];
}
// Do not treat stale discovered hostnames as failed downloads.
function network(ns){
    const seen=new Set(["home"]),queue=["home"],darknet=new Set();
    for(let i=0;i<queue.length;i++)for(const host of ns.scan(queue[i]))
        if(!seen.has(host)){seen.add(host);queue.push(host);}
    const passwords=readJson(ns,"/Temp/darknet-passwords.txt")||{};
    if(ns.fileExists("DarkscapeNavigator.exe","home")){
        for(const discover of [()=>ns.dnet.probe(false),()=>ns.dnet.getStasisLinkedServers(false)]){
            try{for(const host of discover())darknet.add(host);}catch{}
        }
        for(const host of Object.keys(passwords))darknet.add(host);
    }
    return {hosts:[...new Set([...seen,...darknet])],darknet,passwords};
}
function remoteAccess(ns,host,net){
    if(!ns.serverExists(host))return "offline-or-retired";
    if(!net.darknet.has(host))return "ready";
    try{
        const detail=ns.dnet.getServerDetails(host);
        if(!detail.isOnline)return "offline-or-not-reachable";
        if(detail.hasSession)return "ready";
        const password=host==="darkweb"?"":net.passwords[host];
        if(typeof password==="string"&&ns.dnet.connectToSession(host,password).success)return "ready";
        return "authentication-deferred";
    }catch{return "not-reachable";}
}

export async function main(ns){
    if(ns.getHostname()!=="home"){ns.tprint("ERROR: Run refresh.js on home.");return;}
    const branchFlag=ns.args[0]==="--branch";
    const branch=branchFlag?ns.args[1]:"main";
    if(typeof branch!=="string"||!branch.trim()){
        ns.tprint("ERROR: Supply a branch name after --branch.");return;
    }
    const explicitArgs=branchFlag?ns.args.slice(2):ns.args;
    if(ns.ps("home").some(p=>p.pid!==ns.pid&&["refresh.js","restart.js"].includes(basename(p.filename)))){
        ns.tprint("ERROR: Refresh already running.");return;
    }
    if(ns.ps("home").some(p=>basename(p.filename)==="ascend.js")){
        ns.tprint("ERROR: Augmentation installation already in progress; retry after it finishes.");return;
    }
    const processes=ns.ps("home");
    const active=processes.find(p=>basename(p.filename)==="autopilot.js");
    const args=refreshArgs(explicitArgs,active?.args,readJson(ns,savedArgsFile));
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
    const net=network(ns),deferred=new Map(),failures=new Map();
    const record=(map,host,reason)=>map.set(host,[...(map.get(host)||[]),reason]);
    for(const host of net.hosts){
        if(host==="home")continue;
        try{
            const access=remoteAccess(ns,host,net);
            if(access!=="ready"){record(deferred,host,access);continue;}
            if(ns.ps(host).length)ns.killall(host,true);
            if(ns.ps(host).length)record(failures,host,"stop: processes remain");
        }catch{record(net.darknet.has(host)?deferred:failures,host,"stop: access rejected");}
    }
    const solver=ns.fileExists("infiltrate.js","home")?ns.run("infiltrate.js",1,"--stop","--quiet","--internal-stop"):0;
    if(solver)while(ns.isRunning(solver))await ns.sleep(50);
    ns.tprint("INFO: Refresh 2/3: updating from GitHub.");
    const pullUrl="https://raw.githubusercontent.com/barnicskolaci/bitburner-scripts/"+encodeURIComponent(branch)+"/git-pull.js";
    if(!await ns.wget(pullUrl+"?ts="+Date.now(),"git-pull.js")){
        ns.tprint("ERROR: Could not refresh git-pull.js. Automation remains stopped; retry refresh.");return;
    }
    ns.rm(pullStatus);
    const pid=ns.run("git-pull.js",1,"--branch",branch,"--strict-listing","--skip-cleanup","--preserve-config","--status-file",pullStatus);
    if(!pid){ns.tprint("ERROR: Could not launch updater. Automation remains stopped.");return;}
    while(ns.isRunning(pid))await ns.sleep(100);
    const result=readJson(ns,pullStatus);
    if(!result?.ok||result.pid!==pid||!Array.isArray(result.updated)||!result.updated.includes("autopilot.js")){
        ns.tprint("ERROR: Pull did not fully succeed. Automation remains stopped; retry refresh.");return;
    }
    const scripts=new Set(result.updated.filter(p=>p.endsWith(".js")).map(normalize));
    for(const host of net.hosts){
        if(host==="home"||deferred.has(host))continue;
        try{
            const access=remoteAccess(ns,host,net);
            if(access!=="ready"){record(deferred,host,access);continue;}
            const copies=ns.ls(host,".js").filter(p=>scripts.has(normalize(p)));
            if(copies.length&&!await ns.scp(copies,host,"home"))record(failures,host,"copy: rejected");
        }catch{record(net.darknet.has(host)?deferred:failures,host,"copy: access rejected");}
    }
    // Persist only a successful source generation. The Darknet crawler propagates it
    // along authenticated connections and replaces older managed workers on contact.
    const generation=Math.max(Date.now(),(Number(ns.read("refresh-generation.txt"))||0)+1);
    await ns.write("refresh-generation.txt",String(generation),"w");
    if(deferred.size)ns.tprint("INFO: "+deferred.size+" unavailable remote hosts deferred: "+
        [...deferred].map(([h,why])=>h+" ("+why.join("; ")+")").join(", ")+". Darknet workers will roll forward on reconnect.");
    if(failures.size)ns.tprint("WARNING: "+failures.size+" remote hosts had actual stop/copy failures: "+
        [...failures].map(([h,why])=>h+" ("+why.join("; ")+")").join(", "));
    await ns.write("/Temp/refresh-remote-status.txt",JSON.stringify({generation,deferred:Object.fromEntries(deferred),failures:Object.fromEntries(failures)}),"w");
    ns.tprint("INFO: Refresh 3/3: starting updated autopilot.");
    ns.spawn("autopilot.js",{threads:1,spawnDelay:100},...args);
}

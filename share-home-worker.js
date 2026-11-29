// Ordinary home sharing unchanged; Darknet sharing uses a renewable lease.
export async function main(ns) {
    ns.disableLog("ALL");
    const leased=ns.args.includes("--darknet-lease");
    const file="/Temp/work-for-factions-rep-target.txt";
    while(true){
        if(leased){
            try{
                if(!ns.fileExists(file,"home")||!await ns.scp(file,ns.getHostname(),"home"))return;
                const t=JSON.parse(ns.read(file)),now=Date.now();
                if(t.status!=="active"||t.method!=="direct-work"||!Number.isFinite(t.updated)||
                    now<t.updated||now-t.updated>20000||!(t.etaMs>=60000)||!(t.remainingRep>0))return;
            }catch{return;}
        }
        await ns.share();
    }
}

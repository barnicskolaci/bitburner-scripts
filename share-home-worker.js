// Manual sharing unchanged; managed home and Darknet sharing use renewable leases.
export async function main(ns) {
    ns.disableLog("ALL");
    const leased=ns.args.includes("--darknet-lease");
    const homeLeased=ns.args.includes("--home-faction-lease");
    const homeLeaseFile="/Temp/home-faction-share-lease.txt";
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
        if(homeLeased){
            try{
                const lease=JSON.parse(ns.read(homeLeaseFile)||"null");
                const t=JSON.parse(ns.read(file)||"null"),now=Date.now();
                if(!lease||!t||lease.faction!==t.factionName||
                    !Number.isFinite(lease.updated)||now<lease.updated||now-lease.updated>30000||
                    t.status!=="active"||t.method!=="direct-work"||!Number.isFinite(t.updated)||
                    now<t.updated||now-t.updated>20000||!(t.remainingRep>0))return;
            }catch{return;}
        }
        await ns.share();
    }
}

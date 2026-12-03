import type { NS } from './types/NetscriptDefinitions.js';

// Ordinary home sharing unchanged; Darknet sharing uses a renewable lease.
export async function main(ns: NS): Promise<void> {
    ns.disableLog("ALL");
    const leased=ns.args.includes("--darknet-lease");
    const file="/Temp/work-for-factions-rep-target.txt";
    while(true){
        if(leased){
            try{
                if(!ns.fileExists(file,"home")||!await ns.scp(file,ns.getHostname(),"home"))return;
                const value: unknown = JSON.parse(ns.read(file));
                if (!isRecord(value)) return;
                const now = Date.now();
                const updated = value["updated"];
                if (value["status"] !== "active" || value["method"] !== "direct-work" ||
                    typeof updated !== "number" || !Number.isFinite(updated) ||
                    now < updated || now - updated > 20000 ||
                    !(Number(value["etaMs"]) >= 60000) || !(Number(value["remainingRep"]) > 0)) return;
            }catch{return;}
        }
        await ns.share();
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

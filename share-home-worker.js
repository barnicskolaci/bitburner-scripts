// Manual sharing unchanged; managed home and Darknet sharing use renewable leases.
export async function main(ns) {
    ns.disableLog("ALL");
    const leased = ns.args.includes("--darknet-lease");
    const homeLeased = ns.args.includes("--home-faction-lease");
    const homeLeaseFile = "/Temp/home-faction-share-lease.txt";
    const file = "/Temp/work-for-factions-rep-target.txt";
    while (true) {
        if (leased) {
            try {
                if (!ns.fileExists(file, "home") || !await ns.scp(file, ns.getHostname(), "home"))
                    return;
                const value = JSON.parse(ns.read(file));
                if (!isRecord(value))
                    return;
                const now = Date.now();
                const updated = value["updated"];
                if (value["status"] !== "active" || value["method"] !== "direct-work" ||
                    typeof updated !== "number" || !Number.isFinite(updated) ||
                    now < updated || now - updated > 20000 ||
                    !(Number(value["etaMs"]) >= 60000) || !(Number(value["remainingRep"]) > 0))
                    return;
            }
            catch {
                return;
            }
        }
        if (homeLeased) {
            try {
                const lease = JSON.parse(ns.read(homeLeaseFile) || "null");
                const target = JSON.parse(ns.read(file) || "null");
                const now = Date.now();
                if (!isRecord(lease) || !isRecord(target) || lease["faction"] !== target["factionName"] ||
                    typeof lease["updated"] !== "number" || !Number.isFinite(lease["updated"]) ||
                    now < lease["updated"] || now - lease["updated"] > 30000 ||
                    target["status"] !== "active" || target["method"] !== "direct-work" ||
                    typeof target["updated"] !== "number" || !Number.isFinite(target["updated"]) ||
                    now < target["updated"] || now - target["updated"] > 20000 ||
                    !(Number(target["remainingRep"]) > 0))
                    return;
            }
            catch {
                return;
            }
        }
        await ns.share();
    }
}
function isRecord(value) {
    return typeof value === "object" && value !== null;
}

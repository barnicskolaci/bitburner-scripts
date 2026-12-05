import { writeBenchmark } from './benchmark-policy.js';
import { usesDaedalusVictoryPriority, bn3ProgressionGain } from './victory-policy.js';
import { chooseHarvestCandidate, nearHarvestEta, usefulHarvestNames } from './progression-investment-policy.js';
function isHarvestPhase(value) {
    return value === 'pre-pill' || value === 'pre-reset' || value === 'final';
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function exclusionEntries(value) {
    if (typeof value === 'string' || Array.isArray(value))
        return value;
    throw new TypeError('Value is not iterable');
}
const NF = "NeuroFlux Governor";
const maxPurchases = 100;
// Only after securing the Red Pill purchase or actual hacking victory. Never install, soft reset, or start a new grind.
export async function main(ns) {
    const phaseValue = String(ns.args[2] || "final");
    if (!isHarvestPhase(phaseValue))
        return;
    const phase = phaseValue;
    const deadline = Math.min(Number(ns.args[0]), Date.now() + (phase === "final" ? 120000 : 45000));
    const nodeStart = Number(ns.args[1]);
    const reset = ns.getResetInfo();
    const reject = async (reason) => {
        const result = { event: "intelligence_harvest", phase, reason, completed: false, nodeStart: reset.lastNodeReset, augStart: reset.lastAugReset, bought: [], estimatedIntelligenceXp: 0 };
        await ns.write("/Temp/intelligence-harvest-result.txt", JSON.stringify(result), "w");
        writeBenchmark(ns, result, "intelligence-harvest", reset);
    };
    if (!Number.isFinite(deadline) || deadline <= Date.now())
        return reject("expired-deadline");
    if (reset.lastNodeReset !== nodeStart)
        return reject("node-mismatch");
    try {
        if (phase === "pre-pill") {
            if (reset.lastAugReset !== Number(ns.args[3]))
                return reject("augmentation-cycle-mismatch");
            if (!ns.singularity.getOwnedAugmentations(true).includes("The Red Pill"))
                return reject("pill-not-purchased");
            if (ns.singularity.getOwnedAugmentations(false).includes("The Red Pill"))
                return reject("pill-already-installed");
        }
        else if (phase === "pre-reset") {
            if (!usesDaedalusVictoryPriority(reset.currentNode))
                return reject("specialized-route");
            if (reset.lastAugReset !== Number(ns.args[3]))
                return reject("augmentation-cycle-mismatch");
        }
        else if (!ns.serverExists("w0r1d_d43m0n") || !ns.hasRootAccess("w0r1d_d43m0n") ||
            ns.getPlayer().skills.hacking < ns.getServerRequiredHackingLevel("w0r1d_d43m0n"))
            return reject("victory-not-confirmed");
    }
    catch (e) {
        return reject("eligibility-error: " + String(e));
    }
    let parsedExclusions;
    try {
        parsedExclusions = JSON.parse(String(ns.args[4] || "{}"));
    }
    catch {
        return reject("invalid-exclusions");
    }
    if (parsedExclusions === null)
        throw new TypeError("Cannot read properties of null (reading 'augs')");
    const exclusions = isRecord(parsedExclusions) ? parsedExclusions : {};
    const augExclusions = exclusions['augs'] ?? [];
    const factionExclusions = exclusions['factions'] ?? [];
    const excludedAugs = new Set(exclusionEntries(augExclusions));
    const excludedFactions = new Set(exclusionEntries(factionExclusions));
    const started = Date.now();
    const cashBefore = ns.getPlayer().money;
    const intelligenceActive = reset.currentNode === 5 || ns.getPlayer().skills.intelligence > 0;
    const joined = [];
    const bought = [];
    const failures = [];
    let nearWaitMs = 0;
    let reason = "exhausted-ready-offers";
    const prereqs = new Map(), blocked = new Set(), goalValue = new Map();
    const daedalusCountMet = () => {
        let required = 30;
        try {
            required = Number(ns.getBitNodeMultipliers().DaedalusAugsRequirement) || 30;
        }
        catch { }
        const installed = new Set(ns.singularity.getOwnedAugmentations(false).filter(n => n !== NF)).size;
        return installed >= required;
    };
    const isGoalAug = (name) => {
        let value = goalValue.get(name);
        if (value === undefined) {
            try {
                value = name === "Neuroreceptor Management Implant" ||
                    bn3ProgressionGain(ns.singularity.getAugmentationStats(name)) > 1.0001;
            }
            catch {
                value = false;
            }
            goalValue.set(name, value);
        }
        return value;
    };
    const offers = () => {
        const rows = [];
        for (const faction of ns.getPlayer().factions) {
            if (Date.now() >= deadline)
                break;
            if (excludedFactions.has(faction))
                continue;
            try {
                const rep = ns.singularity.getFactionRep(faction);
                for (const name of ns.singularity.getAugmentationsFromFaction(faction)) {
                    if (Date.now() >= deadline)
                        break;
                    if (excludedAugs.has(name))
                        continue;
                    let requirements = prereqs.get(name);
                    if (!requirements) {
                        requirements = ns.singularity.getAugmentationPrereq(name);
                        prereqs.set(name, requirements);
                    }
                    rows.push({ faction, name, rep, requiredRep: ns.singularity.getAugmentationRepReq(name),
                        price: ns.singularity.getAugmentationPrice(name), prereqs: requirements });
                }
            }
            catch { }
        }
        return rows;
    };
    try {
        for (const faction of ns.singularity.checkFactionInvitations().slice(0, 40)) {
            if (Date.now() >= deadline)
                break;
            if (excludedFactions.has(faction))
                continue;
            try {
                if (ns.singularity.joinFaction(faction))
                    joined.push(faction);
            }
            catch { }
        }
        let triedWait = false;
        while (Date.now() < deadline && bought.length < maxPurchases) {
            const owned = ns.singularity.getOwnedAugmentations(true), cash = ns.getPlayer().money;
            const rows = offers();
            // Before the victory install, only buy what speeds up reaching w0r1d_d43m0n's hacking level: each extra aug
            // multiplies every later price (NeuroFlux included) by 1.9, so off-goal augs (combat, Hacknet, SoA) cost real progress.
            // Until Daedalus' installed-aug count is met, every cheap aug still counts toward the invitation: buy them all.
            const useful = phase === "pre-reset" && daedalusCountMet() ? usefulHarvestNames(rows, isGoalAug) : null;
            const candidate = chooseHarvestCandidate({ offers: rows, owned, cash, blocked: [...blocked], useful });
            if (candidate && Date.now() < deadline) {
                let ok = false;
                try {
                    ok = ns.singularity.purchaseAugmentation(candidate.faction, candidate.name);
                }
                catch { }
                if (ok)
                    bought.push({ name: candidate.name, faction: candidate.faction, price: candidate.price });
                else {
                    const key = candidate.faction + "|" + candidate.name;
                    blocked.add(key);
                    failures.push(key);
                }
                await ns.sleep(0);
                continue;
            }
            if (phase === "pre-reset" || triedWait || deadline - Date.now() < 8000)
                break;
            triedWait = true;
            const work = ns.singularity.getCurrentWork();
            if (work?.type !== "FACTION")
                break;
            const ownedSet = new Set(owned);
            const target = rows.filter(o => o.faction === work.factionName && o.name !== NF &&
                !ownedSet.has(o.name) && !blocked.has(o.faction + "|" + o.name) && o.price <= cash &&
                o.prereqs.every(p => ownedSet.has(p)) && o.requiredRep > o.rep)
                .sort((a, b) => a.requiredRep - b.requiredRep || a.price - b.price)[0];
            if (!target)
                break;
            const sampleStart = Date.now(), sampleRep = ns.singularity.getFactionRep(target.faction);
            await ns.sleep(3000);
            nearWaitMs = Date.now() - sampleStart;
            if (Date.now() >= deadline)
                break;
            const current = ns.singularity.getCurrentWork(), currentRep = ns.singularity.getFactionRep(target.faction);
            if (current?.type !== "FACTION" || current.factionName !== target.faction)
                break;
            if (currentRep >= target.requiredRep)
                continue;
            const eta = nearHarvestEta({ gap: target.requiredRep - currentRep, repGain: currentRep - sampleRep,
                elapsedMs: Date.now() - sampleStart, remainingMs: deadline - Date.now() });
            if (eta === null)
                break;
            const waitEnd = Math.min(deadline, Date.now() + eta + 1000);
            while (Date.now() < waitEnd && ns.singularity.getFactionRep(target.faction) < target.requiredRep) {
                const w = ns.singularity.getCurrentWork();
                if (w?.type !== "FACTION" || w.factionName !== target.faction)
                    break;
                await ns.sleep(Math.min(1000, Math.max(1, waitEnd - Date.now())));
            }
            nearWaitMs = Date.now() - sampleStart;
        }
        if (Date.now() >= deadline)
            reason = "deadline";
        else if (bought.length >= maxPurchases)
            reason = "purchase-cap";
    }
    catch (e) {
        reason = "error: " + String(e);
    }
    const result = { event: "intelligence_harvest", phase, reason, completed: !reason.startsWith("error:"), durationMs: Date.now() - started, cashBefore, cashAfter: ns.getPlayer().money, joined, bought, failures,
        nearWaitMs, purchasedUnique: bought.filter(a => a.name !== NF).length,
        purchasedNeuroFlux: bought.filter(a => a.name === NF).length,
        estimatedIntelligenceXp: intelligenceActive ? 15 * bought.length + 7.5 * joined.length : 0 };
    await ns.write("/Temp/intelligence-harvest-result.txt", JSON.stringify({ ...result, nodeStart, augStart: reset.lastAugReset }), "w");
    writeBenchmark(ns, result, "intelligence-harvest", reset);
    ns.print("Intelligence harvest: " + bought.length + " augmentations, " + joined.length + " factions, estimated " + result.estimatedIntelligenceXp + " permanent XP.");
}

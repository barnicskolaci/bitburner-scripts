<<<<<<< HEAD
import { formatDuration, formatMoney, getActiveSourceFiles, getConfiguration, getNsDataThroughFile, optionalNumberOption, getStocksValue, instanceCount, log, parseShortNumber, tryGetBitNodeMultipliers } from './helpers.js';
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function parseNumber(value) {
    if (typeof value !== 'number')
        throw new TypeError('Expected a numeric result from the game API.');
    return value;
}
function parseBoolean(value) {
    if (typeof value !== 'boolean')
        throw new TypeError('Expected a boolean result from the game API.');
    return value;
}
function parseStringArray(value) {
    if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string'))
        throw new TypeError('Expected a string array from the game API.');
    return value;
}
function parseGraftReset(value) {
    if (!isRecord(value) || typeof value['currentNode'] !== 'number')
        throw new TypeError('Invalid reset information.');
    return { currentNode: value['currentNode'] };
}
function parseGraftPlayer(value) {
    if (!isRecord(value) || typeof value['money'] !== 'number' || typeof value['entropy'] !== 'number' || typeof value['city'] !== 'string')
        throw new TypeError('Invalid player information.');
    return { money: value['money'], entropy: value['entropy'], city: value['city'] };
}
function parseGraftWork(value) {
    if (value === null)
        return null;
    if (!isRecord(value) || typeof value['type'] !== 'string' ||
        (value['augmentation'] !== undefined && typeof value['augmentation'] !== 'string'))
        throw new TypeError('Invalid current work information.');
    return value['augmentation'] === undefined ? { type: value['type'] } : { type: value['type'], augmentation: value['augmentation'] };
}
function parseGraftInfo(value) {
    if (!Array.isArray(value) || value.length !== 4 || typeof value[0] !== 'number' || typeof value[1] !== 'number' || !isRecord(value[2]) || !Array.isArray(value[3]))
        throw new TypeError('Invalid graft information.');
    const stats = {};
    for (const [key, entry] of Object.entries(value[2])) {
        if (typeof entry !== 'number')
            throw new TypeError('Graft stat values must be numeric.');
        stats[key] = entry;
    }
    if (!value[3].every((entry) => typeof entry === 'string'))
        throw new TypeError('Graft prerequisites must be strings.');
    return [value[0], value[1], stats, value[3]];
}
=======
import {
    formatDuration, formatMoney, getActiveSourceFiles, getConfiguration, getNsDataThroughFile,
    getStocksValue, instanceCount, log, parseShortNumber, tryGetBitNodeMultipliers
} from './helpers.js'
import { graftVictoryBlocked } from './victory-policy.js';

>>>>>>> origin/main
const statusFile = "/Temp/graft-manager-status.txt";
const strCongruity = "violet Congruity Implant";
const strLegacyCongruity = "Congruity Implant";
const strNF = "NeuroFlux Governor";
const defaultDesiredStats = ["hacking", "hacking_exp", "hacking_money", "hacking_speed", "hacking_grow", "hacking_chance", "faction_rep", "company_rep", "charisma", "charisma_exp"];
const bn8DesiredStats = ["hacking", "hacking_speed", "hacking_grow", "hacking_chance"];
const priorityAugs = {
    "The Red Pill": 100000,
    [strCongruity]: 10000,
    [strLegacyCongruity]: 10000,
    "Neuroreceptor Management Implant": 200,
    "CashRoot Starter Kit": 100,
};
const argsSchema = [
    ["interval", 60000],
    ["reserve", 0],
    optionalNumberOption("min-net-worth"),
    ["max-spend-frac", 0.20],
    ["max-time", 90 * 60 * 1000],
    ["max-entropy", 1],
    ["bn8-stock-mode", false],
    ["allow-interrupt", false],
    ["no-focus", false],
    ["dry-run", false],
    ["help", false],
];
export function autocomplete(data) {
    Reflect.apply(data.flags, data, [argsSchema]);
    return [];
}
export async function main(ns) {
    const options = getConfiguration(ns, argsSchema);
    if (!options || await instanceCount(ns) > 1)
        return;
    if (options.help) {
        ns.tprint([
            "Conservative automation for augmentation grafting.",
            `Usage: run ${ns.getScriptName()} [--bn8-stock-mode] [--min-net-worth 250b] [--max-spend-frac 0.15]`,
            "--min-net-worth null uses the conservative automatic threshold; 0 disables the net-worth gate.",
            "Only grafts strategic augmentations and respects reserve.txt. BN8 mode prioritizes stock/cash acceleration.",
        ].join("\n"));
        return;
    }
    let lastStatus = "";
    const setStatus = (message, terminal = false) => {
        if (message == lastStatus)
            return;
        lastStatus = message;
        ns.write(statusFile, message, "w");
        log(ns, message, terminal);
    };
    while (true) {
        try {
            const result = await maybeStartGrafting(ns, options);
            if ('started' in result && result.started)
                return;
            if ('status' in result && result.status)
                setStatus(result.status);
        }
        catch (error) {
            setStatus(`WARN: graft-manager failed: ${formatError(error)}`, false);
        }
        await ns.sleep(Math.max(5000, Number(options.interval) || 60000));
    }
}
async function maybeStartGrafting(ns, options) {
    const resetInfo = await getNsDataThroughFile(ns, `ns.getResetInfo()`, null, [], false, 5, 50, false, parseGraftReset);
    const ownedSourceFiles = await getActiveSourceFiles(ns, false);
    const canAccessGrafting = resetInfo.currentNode == 10 || (ownedSourceFiles[10] || 0) > 0;
    if (!canAccessGrafting)
        return { status: "INFO: Grafting unavailable. Waiting for BN10 or SF10." };
    const player = await getNsDataThroughFile(ns, `ns.getPlayer()`, null, [], false, 5, 50, false, parseGraftPlayer);
    const currentWork = await getNsDataThroughFile(ns, `ns.singularity.getCurrentWork()`, null, [], false, 5, 50, false, parseGraftWork);
    if (currentWork?.type == "GRAFTING")
        return { status: `INFO: Already grafting ${currentWork.augmentation}. Waiting for completion.` };
    const owned = await getNsDataThroughFile(ns, "ns.singularity.getOwnedAugmentations(true)", "/Temp/graft-owned-augs.txt");
    if (!Array.isArray(owned)) return { status: "INFO: Cannot confirm victory priority. Deferring graft." };
    if (graftVictoryBlocked(resetInfo.currentNode,player.factions,owned.includes("The Red Pill")))
        return { status: "INFO: Red Pill / Covenant sleeve priority. No new grafts." };
    if (currentWork && !options["allow-interrupt"])
        return { status: `INFO: Not grafting because current work is ${currentWork.type}.` };
    const stocksValue = await safeGetStocksValue(ns);
    const netWorth = player.money + stocksValue;
    const minNetWorth = getMinNetWorth(options);
    if (netWorth < minNetWorth)
        return { status: `INFO: Waiting to graft until net worth reaches ${formatMoney(minNetWorth)} (now ${formatMoney(netWorth)}).` };
    const reserve = Math.max(Number(options.reserve) || 0, Number(ns.read("reserve.txt") || 0));
    const candidates = await getGraftingCandidates(ns, options, player, resetInfo, reserve, netWorth);
    if (candidates.length == 0)
        return { status: `INFO: No safe grafting target right now. Cash ${formatMoney(player.money)}, reserve ${formatMoney(reserve)}, net ${formatMoney(netWorth)}.` };
    const target = candidates[0];
    if (!target)
        return { status: `INFO: No safe grafting target right now.` };
    if (options["dry-run"])
        return { status: `INFO: Would graft ${target.name}: ${target.reason}, cost ${formatMoney(target.price)}, time ${formatDuration(target.time)}, score ${target.score.toFixed(3)}.` };
<<<<<<< HEAD
    if (player.city != "New Tokyo") {
        const travelled = await getNsDataThroughFile(ns, `ns.singularity.travelToCity(ns.args[0])`, null, ["New Tokyo"], false, 5, 50, false, parseBoolean);
        if (!travelled)
            return { status: `WARN: Cannot travel to New Tokyo to graft ${target.name}.` };
    }
    const started = await getNsDataThroughFile(ns, `ns.grafting.graftAugmentation(ns.args[0], ns.args[1])`, "/Temp/graft-augmentation.txt", [target.name, !options["no-focus"]], false, 5, 50, false, parseBoolean);
    if (!started)
        return { status: `WARN: Failed to start grafting ${target.name}; prerequisites or cash may have changed.` };
=======

    // Recheck inside a single helper. A delayed scan must not navigate over an active
    // infiltration, start another graft, or replace newly selected focus work.
    const started = await getNsDataThroughFile(ns, `(() => {
        const player=ns.getPlayer(), work=ns.singularity.getCurrentWork();
        const owned=ns.singularity.getOwnedAugmentations(true);
        const node=ns.getResetInfo().currentNode;
        if (node===10&&(player.factions.includes("Daedalus")||owned.includes("The Red Pill")))return false;
        if (ns.args[3]&&player.factions.includes("Daedalus")&&!owned.includes("The Red Pill"))return false;
        if (work?.type==="GRAFTING"||(work&&!ns.args[2]))return false;
        if (ns.ps("home").some(p=>["infiltration-runner.js","ascend.js","money-infiltration.js","infiltrate.js"].includes(p.filename.split("/").pop())))return false;
        if (player.money-ns.args[4]<ns.grafting.getAugmentationGraftPrice(ns.args[0]))return false;
        if (player.city!=="New Tokyo"&&!ns.singularity.travelToCity("New Tokyo"))return false;
        return ns.grafting.graftAugmentation(ns.args[0],ns.args[1]);
    })()`, "/Temp/graft-augmentation.txt", [target.name,!options["no-focus"],!!options["allow-interrupt"],
        ![6,7,8].includes(resetInfo.currentNode),Math.max(reserve,Number(ns.read("reserve.txt"))||0)]);
    if (!started)
        return { status: `INFO: Deferred grafting ${target.name}; work, victory priority, infiltration or affordability changed.` };

>>>>>>> origin/main
    log(ns, `SUCCESS: Started grafting ${target.name}: ${target.reason}. Cost ${formatMoney(target.price)}, time ${formatDuration(target.time)}.`, true, "success");
    return { started: true };
}
function getMinNetWorth(options) {
    const configured = options["min-net-worth"];
    if (configured == null || configured === "")
        return options["bn8-stock-mode"] ? 250e9 : 1e12;
    const parsed = parseShortNumber(String(configured));
    if (!Number.isFinite(parsed))
        return options["bn8-stock-mode"] ? 250e9 : 1e12;
    return Math.max(0, parsed);
}
async function getGraftingCandidates(ns, options, player, resetInfo, reserve, netWorth) {
    const graftable = await getNsDataThroughFile(ns, `ns.grafting.getGraftableAugmentations()`, "/Temp/graftable-augs.txt", [], false, 5, 50, false, parseStringArray);
    const owned = await getNsDataThroughFile(ns, `ns.singularity.getOwnedAugmentations(true)`, "/Temp/graft-owned-augs.txt", [], false, 5, 50, false, parseStringArray);
    const installed = await getNsDataThroughFile(ns, `ns.singularity.getOwnedAugmentations()`, "/Temp/graft-installed-augs.txt", [], false, 5, 50, false, parseStringArray);
    const bitNodeMults = await tryGetBitNodeMultipliers(ns);
    const daedalusNeed = bitNodeMults?.DaedalusAugsRequirement || Number.POSITIVE_INFINITY;
    const needDaedalusCount = installed.filter(aug => aug != strNF).length < daedalusNeed;
    const desiredStats = options["bn8-stock-mode"] || resetInfo.currentNode == 8 ? bn8DesiredStats : defaultDesiredStats;
    const availableCash = player.money - reserve;
    const maxSpend = Math.max(0, netWorth * (Number(options["max-spend-frac"]) || 0.20));
    const configuredMaxTime = Number(options["max-time"]) || 90 * 60 * 1000;
    const maxTime = resetInfo.currentNode===10?Math.min(configuredMaxTime,20*60000):configuredMaxTime;
    const maxEntropy = Number(options["max-entropy"]) || 1;
    const rows = [];
    for (const name of graftable) {
        if (name == strNF)
            continue;
        const graftInfo = await getNsDataThroughFile(ns, `[ns.grafting.getAugmentationGraftPrice(ns.args[0]), ns.grafting.getAugmentationGraftTime(ns.args[0]), ns.singularity.getAugmentationStats(ns.args[0]), ns.singularity.getAugmentationPrereq(ns.args[0])]`, `/Temp/graft-info-${sanitizeFileName(name)}.txt`, [name], false, 5, 50, false, parseGraftInfo);
        const [price, time, stats, prereqs] = graftInfo;
        if (!prereqs.every(prereq => owned.includes(prereq)))
            continue;
        if (price > availableCash || price > maxSpend || time > maxTime)
            continue;
        const reasonParts = [];
        let score = priorityAugs[name] || 0;
        if (isCongruityImplant(name) && player.entropy > 0) {
            score += 50000;
            reasonParts.push(`clears ${player.entropy} entropy`);
        }
        if (!isCongruityImplant(name) && player.entropy >= maxEntropy)
            continue;
        const statScore = scoreStats(stats, desiredStats, resetInfo.currentNode == 8 || options["bn8-stock-mode"]);
        score += statScore;
        if (statScore > 0)
            reasonParts.push(`desired stats +${statScore.toFixed(2)}`);
        if (needDaedalusCount && statScore > 0) {
            score += 25;
            reasonParts.push("Daedalus installed-aug count");
        }
<<<<<<< HEAD
        if (score <= 0)
            continue;
=======
        // Avoid spending an entire focus window on tiny gains in BN10.
        // A count-gate graft is only exempt when it closes the actual invite count.
        const closesCount=needDaedalusCount&&installed.length+1>=daedalusNeed;
        if(resetInfo.currentNode===10&&!isCongruityImplant(name)&&!priorityAugs[name]&&!closesCount&&statScore<8)continue;
        if (score <= 0) continue;
>>>>>>> origin/main
        rows.push({
            name,
            price,
            time,
            score: score / Math.max(0.25, time / 3600000) / Math.max(1, price / 1e12),
            reason: reasonParts.join(", ") || "priority augmentation",
        });
    }
    return rows.sort((a, b) => b.score - a.score);
}
function isCongruityImplant(name) {
    return name == strCongruity || name == strLegacyCongruity;
}
function scoreStats(stats, desiredStats, bn8StockMode = false) {
    let score = 0;
    for (const [stat, value] of Object.entries(stats || {})) {
        if (!desiredStats.some(desired => stat.includes(desired)))
            continue;
        if (typeof value != "number" || value <= 1)
            continue;
        const weight = bn8StockMode ? bn8StockWeight(stat) :
            stat.includes("hacking") ? 80 :
                stat.includes("faction_rep") || stat.includes("company_rep") ? 45 :
                    stat.includes("charisma") ? 20 : 10;
        score += (value - 1) * weight;
    }
    return score;
}
function bn8StockWeight(stat) {
    if (stat.includes("hacking_speed"))
        return 140; // More manipulation cycles per wall-clock time.
    if (stat.includes("hacking_grow"))
        return 120; // Grow manipulation pushes long positions faster.
    if (stat.includes("hacking_chance"))
        return 80; // Keeps manipulation reliable as targets get harder.
    if (stat == "hacking" || stat.includes("hacking"))
        return 45; // Unlocks better stock-linked targets, but is not direct cash.
    return 0;
}
async function safeGetStocksValue(ns) {
    try {
        return await getStocksValue(ns);
    }
    catch {
        return 0;
    }
}
function sanitizeFileName(name) {
    return name.replace(/[^a-z0-9._-]/gi, "_");
}
function formatError(error) {
    if (typeof error == "string")
        return error;
    return error instanceof Error ? error.message : JSON.stringify(error);
}

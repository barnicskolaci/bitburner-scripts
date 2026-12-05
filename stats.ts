import {
    log, disableLogs, instanceCount, getConfiguration, getNsDataThroughFile, getActiveSourceFiles,
    getStocksValue, formatNumberShort, formatMoney, formatRam, getFilePath
} from './helpers.js'

import type { NS } from '@ns';
import type { CurrentWorkSnapshot, DarknetData, DarknetSample, FocusStopNote, ManagerProcessSnapshot, ProgressionSample, ProgressionTarget } from './types/Telemetry.js';

type StatsOptions = {
    'show-peoplekilled': boolean;
    'hide-stocks': boolean;
    'hide-RAM-utilization': boolean;
};

type HudRowConfig = [header: string, show?: boolean, formattedValue?: string | null | undefined, toolTip?: string];
type HudNode = [text: HTMLSpanElement, tooltip: HTMLSpanElement, row: HTMLParagraphElement];
type HudServerInfo = { hostname: string; hasAdminRights: boolean; purchasedByPlayer: boolean; maxRam: number; ramUsed: number; cpuCores: number };
type GangHudInfo = { moneyGainRate: number; faction: string; respect: number; respectGainRate: number; territory: number; isHacking: boolean; power: number; territoryWarfareEngaged: boolean; territoryClashChance: number };
type HudProcessInfo = ManagerProcessSnapshot;
type HudWindowStyle = Pick<CSSStyleDeclaration, 'border' | 'backgroundColor'>;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseNumber(value: unknown): number {
    if (typeof value !== 'number') throw new TypeError('Expected a number from the game API.');
    return value;
}

function parseBoolean(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new TypeError('Expected a boolean from the game API.');
    return value;
}

function parseStringArray(value: unknown): string[] {
    if (!Array.isArray(value) || !value.every((entry: unknown) => typeof entry === 'string')) throw new TypeError('Expected a string array.');
    return value;
}

function parseNumberPair(value: unknown): [number, number] {
    if (!Array.isArray(value) || value.length !== 2 || typeof value[0] !== 'number' || typeof value[1] !== 'number')
        throw new TypeError('Expected a pair of numeric values.');
    return [value[0], value[1]];
}

function parseResetNode(value: unknown): number {
    if (!isRecord(value)) throw new TypeError('Invalid reset information.');
    return parseNumber(value['currentNode']);
}

function parseProcessSnapshots(value: unknown): ManagerProcessSnapshot[] {
    if (!Array.isArray(value)) throw new TypeError('Expected a process list.');
    return value.map((entry: unknown) => {
        if (!isRecord(entry) || typeof entry['filename'] !== 'string' || typeof entry['pid'] !== 'number' || !Array.isArray(entry['args']) ||
            !entry['args'].every((arg: unknown) => typeof arg === 'string' || typeof arg === 'number' || typeof arg === 'boolean'))
            throw new TypeError('Invalid process information.');
        return { filename: entry['filename'], pid: entry['pid'], args: entry['args'] };
    });
}

function parseProgressionSample(value: unknown): ProgressionSample {
    if (!isRecord(value)) throw new TypeError('Invalid progression sample.');
    const rep = value['rep'];
    if (rep !== undefined && rep !== null && typeof rep !== 'number') throw new TypeError('Invalid faction reputation value.');
    const workValue = value['work'];
    const sample: ProgressionSample = {};
    if (rep !== undefined) sample.rep = rep;
    if (workValue === null) sample.work = null;
    else if (workValue !== undefined) {
        if (!isRecord(workValue)) throw new TypeError('Invalid work snapshot.');
        const work: CurrentWorkSnapshot = {};
        for (const key of ['type', 'classType', 'crimeType', 'companyName', 'factionName'] as const) {
            const field = workValue[key];
            if (field !== undefined) {
                if (typeof field !== 'string') throw new TypeError('Work snapshot fields must be text.');
                work[key] = field;
            }
        }
        sample.work = work;
    }
    return sample;
}

function parseGangInfo(value: unknown): GangHudInfo | false {
    if (value === false) return false;
    if (!isRecord(value)) throw new TypeError('Invalid gang information.');
    const faction = value['faction'];
    if (typeof faction !== 'string') throw new TypeError('Invalid gang faction.');
    const fields = ['moneyGainRate', 'respect', 'respectGainRate', 'territory', 'power', 'territoryClashChance'] as const;
    const values = fields.map(key => parseNumber(value[key]));
    if (typeof value['isHacking'] !== 'boolean' || typeof value['territoryWarfareEngaged'] !== 'boolean')
        throw new TypeError('Invalid gang status flags.');
    const [moneyGainRate, respect, respectGainRate, territory, power, territoryClashChance] = values;
    if (moneyGainRate === undefined || respect === undefined || respectGainRate === undefined || territory === undefined || power === undefined || territoryClashChance === undefined)
        throw new TypeError('Incomplete gang information.');
    return { moneyGainRate, faction, respect, respectGainRate, territory, isHacking: value['isHacking'], power,
        territoryWarfareEngaged: value['territoryWarfareEngaged'], territoryClashChance };
}

function parseHudServers(value: unknown): HudServerInfo[] {
    if (!Array.isArray(value)) throw new TypeError('Expected a server list.');
    return value.map((entry: unknown) => {
        if (!isRecord(entry) || typeof entry['hostname'] !== 'string' || typeof entry['hasAdminRights'] !== 'boolean' ||
            typeof entry['purchasedByPlayer'] !== 'boolean' || typeof entry['maxRam'] !== 'number' ||
            typeof entry['ramUsed'] !== 'number' || typeof entry['cpuCores'] !== 'number')
            throw new TypeError('Invalid server information.');
        return { hostname: entry['hostname'], hasAdminRights: entry['hasAdminRights'], purchasedByPlayer: entry['purchasedByPlayer'],
            maxRam: entry['maxRam'], ramUsed: entry['ramUsed'], cpuCores: entry['cpuCores'] };
    });
}

function parseDarknetData(value: unknown): DarknetData {
    if (!isRecord(value) || !Array.isArray(value['logs'])) throw new TypeError('Invalid Darknet HUD data.');
    const money = parseNumber(value['money']), max = parseNumber(value['max']), used = parseNumber(value['used']), active = parseNumber(value['active']);
    const logs: [number, string[]][] = value['logs'].map((entry: unknown) => {
        if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'number') throw new TypeError('Invalid Darknet log entry.');
        return [entry[0], parseStringArray(entry[1])];
    });
    return { money, max, used, active, logs };
}

const argsSchema = [
    ['show-peoplekilled', false],
    ['hide-stocks', false],
    ['hide-RAM-utilization', false],
] as const;

export function autocomplete(data: { flags(schema: [string, string | number | boolean | string[]][]): unknown }, args: string[]): string[] {
    Reflect.apply(data.flags, data, [argsSchema]);
    return [];
}

let doc: Document | null = null;
let hook0: Element | null = null;
let hook1: Element | null = null;
let playerInBladeburner = false;
let nodeMap: Record<string, HudNode> = {};

/** @param {NS} ns **/
export async function main(ns: NS): Promise<void> {
    const options: StatsOptions | null = getConfiguration(ns, argsSchema);
    if (!options || (await instanceCount(ns)) > 1) return; // Prevent multiple instances of this script from being started, even with different args.

    const dictSourceFiles = await getActiveSourceFiles(ns, false); // Find out what source files the user has unlocked
    const bitNode = await getNsDataThroughFile(ns, 'ns.getResetInfo()', null, [], false, 5, 50, false, parseResetNode);
    disableLogs(ns, ['sleep']);

    // Globals need to reset at startup. Otherwise, they can survive e.g. flumes and new BNs and return stale results
    playerInBladeburner = false;
    nodeMap = {};
    progressionSample = null;
    progressionAt = 0;
    progressionFaction = "";
    const currentDocument: Document = eval('document');
    doc = currentDocument;
    // Remove any leftover popup from a previously installed HUD version.
    currentDocument.getElementById('progression-task-popup')?.remove();
    hook0 = currentDocument.getElementById('overview-extra-hook-0');
    hook1 = currentDocument.getElementById('overview-extra-hook-1');

    // Hook script exit to clean up after ourselves.
    ns.atExit(() => { if (hook0) hook0.innerHTML = ""; if (hook1) hook1.innerHTML = ""; });

    addCSS(currentDocument);

    // Main stats update loop
    while (true) {
        try {
            const hudData = await getHudData(ns, bitNode, dictSourceFiles, options)

            // React can recreate the overview hooks when changing game pages.
            const h0=doc.getElementById("overview-extra-hook-0"), h1=doc.getElementById("overview-extra-hook-1");
            if (h0 && h1 && (h0!==hook0 || h1!==hook1 || !nodeMap[makeID(hudData[0]?.[0] ?? "")+"-title"]?.[2]?.isConnected)) {
                hook0=h0; hook1=h1; hook0.innerHTML=""; hook1.innerHTML=""; nodeMap={};
                prepareHudElements(hudData);
            }
            // update HUD elements with info collected above.
            for (const [header, show, formattedValue, toolTip] of (h0&&h1?hudData:[])) {
                // Ensure values are never shown glued to the header by adding a non-breaking space to the left of each. 
                const paddedValue = formattedValue == null ? null : ' ' + formattedValue?.trim();
                updateHudElement(header, show === true, paddedValue, toolTip ?? "")
            }
        } catch (err) {
            // Might run out of ram from time to time, since we use it dynamically
            log(ns, `WARNING: stats.js Caught (and suppressed) an unexpected error in the main loop. Update Skipped:\n` +
                (typeof err === 'string' ? err : errorMessage(err)), false, 'warning');
        }
        await ns.sleep(1000);
    }
}

function errorMessage(err: unknown): string {
    if (typeof err === "string") return err;
    if (isRecord(err) && typeof err["message"] === "string" && err["message"])
        return err["message"];
    return JSON.stringify(err);
}

/** Creates the new UI elements which we will be adding custom HUD data to. 
 * @param {HudRowConfig[]} hudData */
function prepareHudElements(hudData: HudRowConfig[]): void {
    if (!doc || !hook0 || !hook1) return;
    const currentDocument = doc;
    const currentHook0 = hook0;
    const currentHook1 = hook1;
    const newline = (id: string, txt: string | null | undefined, toolTip = ""): HTMLParagraphElement => {
        const p = currentDocument.createElement("p");
        p.className = "tooltip hidden";
        const text = currentDocument.createElement("span");
        text.textContent = txt === null ? null : String(txt);
        p.appendChild(text);
        const tooltip = currentDocument.createElement("span");
        p.appendChild(tooltip);
        tooltip.textContent = toolTip;
        tooltip.className = "tooltiptext";
        nodeMap[id] = [text, tooltip, p]
        return p;
    }

    for (const [header, _, value, toolTip] of hudData) {
        const id = makeID(header)
        currentHook0.appendChild(newline(id + "-title", header.padEnd(9, " "), toolTip))
        currentHook1.appendChild(newline(id + "-value", value, toolTip))
    }
}

function makeID(header: string): string {
    return header.replace(" ", "") ?? "empty-header"
}

/** Creates the new UI elements which we will be adding custom HUD data to.
 * @param {string} header - The stat name which appears in the first column of the custom HUD row
 * @param {boolean} visible - Indicates whether the current HUD row should be displayed (true) or hidden (false)
 * @param {string} value - The value to display in the second column of the custom HUD row
 * @param {string} toolTip - The tooltip to display if the user hovers over this HUD row with their cursor. */
function updateHudElement(header: string, visible: boolean, value: string | null, toolTip: string): void {
    const id = makeID(header),
        valId = id + "-value",
        titleId = id + "-title",
        maybeUpdate = (id: string, index: 0 | 1, value: string | null) => {
            const node = nodeMap[id];
            if (node && node[index].textContent != value)
                node[index].textContent = value
        }

    if (visible) {
        maybeUpdate(valId, 0, value)
        maybeUpdate(valId, 1, toolTip)
        maybeUpdate(titleId, 1, toolTip)
        nodeMap[titleId]?.[2].classList.remove("hidden")
        nodeMap[valId]?.[2].classList.remove("hidden")
    } else {
        nodeMap[titleId]?.[2].classList.add("hidden")
        nodeMap[valId]?.[2].classList.add("hidden")
    }
}

/** @param {NS} ns
 * @param {number} bitNode the current bitnode the user is in
 * @param {{[k: number]: number}} dictSourceFiles The source files the user has unlocked so far
 * @param {(string | boolean)[][]} options The run configuration of this script.
 * @typedef {string} header - The stat name which appears in the first column of the custom HUD row
 * @typedef {boolean} show - Indicates whether the current HUD row should be displayed (true) or hidden (false)
 * @typedef {string} formattedValue - The value to display in the second column of the custom HUD row
 * @typedef {string} toolTip - The tooltip to display if the user hovers over this HUD row with their cursor.
 * @typedef {[header, show, formattedValue, toolTip]} HudRowConfig The configuration for a custom row displayed in the HUD
 * @returns {Promise<HudRowConfig[]>} **/
async function getHudData(ns: NS, bitNode: number, dictSourceFiles: Record<number, number>, options: StatsOptions): Promise<HudRowConfig[]> {
    const hudData: HudRowConfig[] = [];

    // Show what bitNode we're currently playing in
    {
        const val: HudRowConfig = ["BitNode", true, `${bitNode}.${1 + (dictSourceFiles[bitNode] || 0)}`,
            `Detected as being one more than your current owned SF level (${dictSourceFiles[bitNode] || 0}) in the current bitnode (${bitNode}).`]
        hudData.push(val)
    }

    // Show Hashes
    {
        const val1: HudRowConfig = ["Hashes"];
        const val2: HudRowConfig = [" "]; // Blank line placeholder for when hashes are being liquidated
        if (9 in dictSourceFiles || 9 == bitNode) { // Section not relevant if you don't have access to hacknet servers
            const hashes = await getNsDataThroughFile(ns, '[ns.hacknet.numHashes(), ns.hacknet.hashCapacity()]', '/Temp/hash-stats.txt', [], false, 5, 50, false, parseNumberPair)
            if (hashes[1] > 0) {
                val1.push(true, `${formatNumberShort(hashes[0], 3, 1)}/${formatNumberShort(hashes[1], 3, 1)}`,
                    `Current Hashes ${hashes[0].toLocaleString('en')} / Current Hash Capacity ${hashes[1].toLocaleString('en')}`)
                // Detect and notify the HUD if any scripts are liquidating hashes (selling them as quickly as possible)
                const spendHashesScript = getFilePath('spend-hacknet-hashes.js');
                const liquidatingHashes: HudProcessInfo[] = await (async () =>
                    await getNsDataThroughFile(ns,
                        `ns.ps('home').filter(p => p.filename == ns.args[0] && p.args.includes('--liquidate'))`,
                        '/Temp/hash-liquidation-scripts.txt', [spendHashesScript], false, 5, 50, false, parseProcessSnapshots)
                )();
                if (liquidatingHashes.length > 0)
                    val2.push(true, "Liquidating", `You have ${liquidatingHashes.length} script` +
                        (liquidatingHashes.length > 1 ? 's running that are' : ' running that is') +
                        ' selling hashes as quickly as possible:\n' +
                        liquidatingHashes.map(s => `${s.filename} ${s.args.join(' ')} (PID: ${s.pid})`).join('\n',));
            }
        }
        if (val1.length < 2) val1.push(false);
        if (val2.length < 2) val2.push(false);
        hudData.push(val1, val2)
    }

    {
        const val: HudRowConfig = ["Stock"]
        // Show Stocks (only if stockmaster.js isn't already doing the same)
        if (!options['hide-stocks'] && !doc?.getElementById("stock-display-1")) {
            const stkPortfolio = await getStocksValue(ns);
            // Also, don't bother showing a section for stock if we aren't holding anything
            if (stkPortfolio > 0) val.push(true, formatMoney(stkPortfolio))
            else val.push(false)
        } else val.push(false)
        hudData.push(val)
    }

    // Show total instantaneous script income and experience per second (values provided directly by the game)
    const totalScriptInc = await getNsDataThroughFile(ns, 'ns.getTotalScriptIncome()', null, [], false, 5, 50, false, parseNumberPair);
    const totalScriptExp = await getNsDataThroughFile(ns, 'ns.getTotalScriptExpGain()', null, [], false, 5, 50, false, parseNumber);
    hudData.push(["Scr Inc", true, formatMoney(totalScriptInc[0], 3, 2) + '/sec', "Total 'instantaneous' income per second being earned across all scripts running on all servers."]);
    hudData.push(["Scr Exp", true, formatNumberShort(totalScriptExp, 3, 2) + '/sec', "Total 'instantaneous' hack experience per second being earned across all scripts running on all servers."]);

    // Show reserved money
    {
        const val: HudRowConfig = ["Reserve"]
        const reserve = Number(ns.read("reserve.txt") || 0);
        if (reserve > 0) {
            val.push(true, formatNumberShort(reserve, 3, 2), "Most scripts will leave this much money unspent. Remove with `run reserve.js 0`");
        } else val.push(false)
        hudData.push(val)
    }

    // needed for gang and karma
    const gangInfo = await getGangInfo(ns);

    // Show gang income and territory
    {
        const val1: HudRowConfig = ["Gang Inc"]
        const val2: HudRowConfig = ["Territory"]
        // Gang income is only relevant once gangs are unlocked
        if ((2 in dictSourceFiles || 2 == bitNode) && gangInfo) {
            // Add Gang Income
            val1.push(true, formatMoney(gangInfo.moneyGainRate * 5, 3, 2) + '/sec',
                `Gang (${gangInfo.faction}) income per second while doing tasks.` +
                `\nIncome: ${formatMoney(gangInfo.moneyGainRate * 5)}/sec (${formatMoney(gangInfo.moneyGainRate)}/tick)` +
                `  Respect: ${formatNumberShort(gangInfo.respect)} (${formatNumberShort(gangInfo.respectGainRate)}/tick)` +
                `\nNote: If you see 0, your gang may all be temporarily set to training or territory warfare.`);
            // Add Gang Territory
            val2.push(true, formatNumberShort(gangInfo.territory * 100, 4, 2) + "%",
                `How your gang is currently doing in territory warfare. Starts at 14.29%\n` +
                `Gang: ${gangInfo.faction} ${gangInfo.isHacking ? "(Hacking)" : "(Combat)"}  ` +
                `Power: ${gangInfo.power.toLocaleString('en')}  Clash ${gangInfo.territoryWarfareEngaged ? "enabled" : "disabled"} ` +
                `(${(gangInfo.territoryClashChance * 100).toFixed(0)}% chance)`);
        } else {
            val1.push(false)
            val2.push(false)
        }
        hudData.push(val1, val2)
    }

    // Show Karma if we're not in a gang yet
    {
        const val: HudRowConfig = ["Karma"]
        const karma = ns.heart.break();
        // Don't spoiler Karma if they haven't started doing crime yet
        if (karma <= -9
            // If in a gang, you know you have oodles of bad Karma. Save some space
            && !gangInfo) {
            let karmaShown = formatNumberShort(karma, 3, 2);
            if (2 in dictSourceFiles && 2 != bitNode && !gangInfo) karmaShown += '/54k'; // Display karma needed to unlock gangs ouside of BN2
            val.push(true, karmaShown, "After Completing BN2, you need -54,000 Karma in other BNs to start a gang. You also need a tiny amount to join some factions. The most is -90 for 'The Syndicate'");
        } else val.push(false)
        hudData.push(val)
    }

    // Show number of kills if explicitly enabled
    {
        const val: HudRowConfig = ["Kills"]
        if (options['show-peoplekilled']) {
            const numPeopleKilled = await getNsDataThroughFile(ns, 'ns.getPlayer().numPeopleKilled', null, [], false, 5, 50, false, parseNumber);
            val.push(true, formatSixSigFigs(numPeopleKilled), "Count of successful Homicides. Note: The most kills you need is 30 for 'Speakers for the Dead'");
        } else val.push(false)
        hudData.push(val)
    }

    // Show Bladeburner Rank and Skill Points
    {
        const val1: HudRowConfig = ["BB Rank"]
        const val2: HudRowConfig = ["BB SP"]
        // Bladeburner API unlocked
        if ((7 in dictSourceFiles || 7 == bitNode)
            // Check if we're in bladeburner. Once we find we are, we don't have to check again.
            && (playerInBladeburner = playerInBladeburner || await getNsDataThroughFile(ns, 'ns.bladeburner.inBladeburner()', null, [], false, 5, 50, false, parseBoolean))) {
            const bbRank = await getNsDataThroughFile(ns, 'ns.bladeburner.getRank()', null, [], false, 5, 50, false, parseNumber);
            const bbSP = await getNsDataThroughFile(ns, 'ns.bladeburner.getSkillPoints()', null, [], false, 5, 50, false, parseNumber);
            val1.push(true, formatSixSigFigs(bbRank), "Your current bladeburner rank");
            val2.push(true, formatSixSigFigs(bbSP), "Your current unspent bladeburner skill points");
        } else {
            val1.push(false)
            val2.push(false)
        }
        hudData.push(val1, val2)
    }

    // Show various server / RAM utilization stats
    {
        const val1: HudRowConfig = ["Servers"]
        const val2: HudRowConfig = ["Home RAM"]
        const val3: HudRowConfig = ["All RAM"]
        if (!options['hide-RAM-utilization']) {
            const servers: HudServerInfo[] = await getAllServersInfo(ns);
            const hnServers = servers.filter(s => s.hostname.startsWith("hacknet-server-") || s.hostname.startsWith("hacknet-node-"));
            const nRooted = servers.filter(s => s.hasAdminRights).length;
            const nPurchased = servers.filter(s => s.hostname != "home" && s.purchasedByPlayer).length; // "home" counts as purchased by the game
            // Add Server count.
            val1.push(true, `${servers.length}/${nRooted}/${nPurchased}`, `The number of servers on the network (${servers.length}) / ` +
                `number rooted (${nRooted}) / number purchased ` + (hnServers.length > 0 ?
                    `(${nPurchased - hnServers.length} servers + ${hnServers.length} hacknet servers)` : `(${nPurchased})`));
            const home = servers.find(s => s.hostname == "home");
            if (!home) throw new Error("Home server was not returned by the server query");
            // Add Home RAM and Utilization
            val2.push(true, `${formatRam(home.maxRam)} ${(100 * home.ramUsed / home.maxRam).toFixed(1)}%`,
                `Shows total home RAM (and current utilization %)\nDetails: ${home.cpuCores} cores and using ` +
                `${formatRam(home.ramUsed, true)} of ${formatRam(home.maxRam, true)} (${formatRam(home.maxRam - home.ramUsed, true)} free)`);
            // If the user has any scripts running on hacknet servers, assume they want them included in the main "total available RAM" stat
            const includeHacknet = hnServers.some(s => s.ramUsed > 0);
            const fileredServers = servers.filter(s => s.hasAdminRights && !hnServers.includes(s));
            const [sMax, sUsed] = fileredServers.reduce(([tMax, tUsed], s) => [tMax + s.maxRam, tUsed + s.ramUsed] as [number, number], [0, 0]);
            const [hMax, hUsed] = hnServers.reduce(([tMax, tUsed], s) => [tMax + s.maxRam, tUsed + s.ramUsed] as [number, number], [0, 0]);
            const [tMax, tUsed] = [sMax + hMax, sUsed + hUsed];
            let statText = includeHacknet ?
                `${formatRam(tMax)} ${(100 * tUsed / tMax).toFixed(1)}%` :
                `${formatRam(sMax)} ${(100 * sUsed / sMax).toFixed(1)}%`;
            let toolTip = `Shows the sum-total RAM and utilization across all rooted hosts on the network` + (9 in dictSourceFiles || 9 == bitNode ?
                (includeHacknet ? "\n(including hacknet servers, because you have scripts running on them)" : " (excluding hacknet servers)") : "") +
                `\nUsing ${formatRam(tUsed, true)} of ${formatRam(tMax, true)} (${formatRam(tMax - tUsed, true)} free) across all servers`;
            if (hMax > 0) toolTip +=
                `\nUsing ${formatRam(sUsed, true)} of ${formatRam(sMax, true)} (${formatRam(sMax - sUsed, true)} free) excluding  hacknet` +
                `\nUsing ${formatRam(hUsed, true)} of ${formatRam(hMax, true)} (${formatRam(hMax - hUsed, true)} free) of hacknet servers`;
            // Add Total Network RAM and Utilization
            val3.push(true, statText, toolTip);
        } else {
            val1.push(false)
            val2.push(false)
            val3.push(false)
        }
        hudData.push(val1, val2, val3)
    }

    hudData.push(...await darknetHud(ns));

    // Show current share power
    {
        const val: HudRowConfig = ["Share Pwr"]
        const sharePower = await getNsDataThroughFile(ns, 'ns.getSharePower()', null, [], false, 5, 50, false, parseNumber);
        // Bitburner bug: Trace amounts of share power sometimes left over after we stop sharing
        if (sharePower > 1.0001) {
            val.push(true, formatNumberShort(sharePower, 3, 2),
                "Uses RAM to boost faction reputation gain rate while working for factions (tapers off at ~1.65). " +
                "Current daemon/hack orchestration does not schedule share work.");
        } else val.push(false)
        hudData.push(val)
    }


    hudData.push(...await progressionRows(ns, bitNode, dictSourceFiles));
    return hudData
}


// PROGRESSION-HUD-V1

let progressionSample: ProgressionSample | null = null;
let progressionAt = 0;
let progressionFaction = "";

function progressionJson(ns: NS, file: string): Record<string, unknown> {
    try {
        return JSON.parse(ns.read(file)) ?? {};
    } catch {
        return {};
    }
}

function progressionKey(key: unknown): string {
    return String(key || "").toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

async function progressionRows(ns: NS, bitNode: number, sf: Record<number, number>): Promise<HudRowConfig[]> {
    const rows: HudRowConfig[] = [
        ["Infil", false],
        ["Rep", false],
        ["ETA", false],
        ["Until", false],
        ["Activity", false]
    ];

    if (bitNode !== 4 && !(4 in sf)) return rows;

    const ps: HudProcessInfo[] = ns.ps("home");

    const targetData = progressionJson(
        ns, "/Temp/work-for-factions-rep-target.txt"
    );

    const noteData = progressionJson(
        ns, "/Temp/focus-stop.txt"
    );
    const target: ProgressionTarget = {
        status: typeof targetData["status"] === "string" ? targetData["status"] : "",
        pid: typeof targetData["pid"] === "number" ? targetData["pid"] : -1,
        factionName: typeof targetData["factionName"] === "string" ? targetData["factionName"] : "",
        currentRep: typeof targetData["currentRep"] === "number" ? targetData["currentRep"] : 0,
        targetRep: typeof targetData["targetRep"] === "number" ? targetData["targetRep"] : 0,
        updated: typeof targetData["updated"] === "number" ? targetData["updated"] : 0,
        remainingRep: typeof targetData["remainingRep"] === "number" ? targetData["remainingRep"] : 0,
        etaMs: typeof targetData["etaMs"] === "number" ? targetData["etaMs"] : 0,
    };
    const note: FocusStopNote = {
        type: typeof noteData["type"] === "string" ? noteData["type"] : "",
        key: typeof noteData["key"] === "string" ? noteData["key"] : "",
        pid: typeof noteData["pid"] === "number" ? noteData["pid"] : -1,
        until: typeof noteData["until"] === "string" ? noteData["until"] : "",
    };

    const runner = ps.find(
        p => p.filename.endsWith("infiltration-runner.js")
    );

    const arg = (flag: string): string => {
        const i = runner ? runner.args.indexOf(flag) : -1;
        return i >= 0 && runner ?
            String(runner.args[i + 1] || "") : "";
    };

    const validTarget = target.status === "active" &&
        ps.some(p => p.pid === target.pid &&
            p.filename.endsWith("work-for-factions.js"));

    const faction = runner ? arg("--faction") : "";

    const objective = runner ?
        (runner.args.includes("--cash") ? "Cash" : faction) : "";

    if (objective) {
        rows[0] = [
            "Infil", true, objective,
            arg("--company") + " / " + arg("--city")
        ];
    }

    // Reuse the existing HUD loop.
    // Refresh additional Singularity data every 5 seconds.

    if (Date.now() - progressionAt >= 5000 ||
        faction !== progressionFaction) {

        progressionAt = Date.now();
        progressionFaction = faction;

        try {
            progressionSample = await getNsDataThroughFile(
                ns,
                '({work: ns.singularity.getCurrentWork(), rep: ns.args[0] ? ns.singularity.getFactionRep(ns.args[0]) : null})',
                "/Temp/progression-hud-sample.txt",
                [faction], false, 1, 50, true, parseProgressionSample
            );
        } catch {
            progressionSample = null;
        }
    }

    if (faction && validTarget &&
        target.factionName === faction) {

        const live = progressionSample?.rep;

        const rep = typeof live === "number" && Number.isFinite(live) ?
            live : target.currentRep;

        const left = Math.max(0, target.targetRep - rep);
        const age = Date.now() - target.updated;

        const eta = target.remainingRep > 0 &&
            Number.isFinite(target.etaMs) ?
            Math.max(0, target.etaMs *
                left / target.remainingRep) : 0;

        const minutes = Math.ceil(eta / 60000);

        const etaText = age > 240000 ? "Stale" :
            minutes >= 60 ?
                Math.floor(minutes / 60) + "h " +
                minutes % 60 + "m" :
                minutes + "m";

        rows[1] = [
            "Rep", true,
            formatNumberShort(rep, 4, 1) + "/" +
            formatNumberShort(target.targetRep, 4, 1),
            typeof live === "number" && Number.isFinite(live) ?
                "Live reputation" : "Last worker estimate"
        ];

        rows[2] = [
            "ETA", true, etaText,
            "Worker estimate, updated " +
            Math.floor(age / 1000) + "s ago"
        ];
    }

    const work = progressionSample?.work;
    // Show live focus independently of infiltration. A missing focus is a real
    // idle slot, not a reason to silently hide the activity row.
    const gymNames: Record<string, string>={str:"Strength",def:"Defense",dex:"Dexterity",agi:"Agility"};
    const activity=work?.type==="CLASS"?(gymNames[String(work.classType).toLowerCase()]?
        "Gym: "+gymNames[String(work.classType).toLowerCase()]:"Study: "+(work.classType||"unknown")):
        work?.type==="COMPANY"?work.companyName:
        work?.type==="FACTION"?work.factionName:
        work?.type==="CRIME"?work.crimeType:
        work?.type==="GRAFTING"?"Grafting":
        work?.type|| (progressionSample?"Idle":"Unknown");
    rows[4]=["Activity",true,activity,
        runner?"Background Singularity activity during infiltration (sampled every 5s).":"Current Singularity activity (sampled every 5s)."];

    if (work?.type) {
        const key = work.classType ||
            work.crimeType ||
            work.companyName ||
            work.factionName;

        const matches = note.type === work.type &&
            progressionKey(note.key) === progressionKey(key) &&
            ps.some(p => p.pid === note.pid &&
                p.filename.endsWith("work-for-factions.js"));

        const until = matches ? note.until :
            work.type === "GRAFTING" ? "Graft complete" :
            work.type === "FACTION" && validTarget &&
                target.factionName === work.factionName ?
                "Rep ≥ " + formatNumberShort(target.targetRep) :
                "Not recorded";

        rows[3] = [
            "Until", true, until,
            "Current work stop condition. Background work may be re-evaluated earlier."
        ];
    }

    return rows;
}


/** @param {number} value
 *  @returns {string} The number formatted as a string with up to 6 significant digits, but no more than the specified number of decimal places. */
function formatSixSigFigs(value: number, minDecimalPlaces = 0, maxDecimalPlaces = 0): string {
    return value >= 1E7 ? formatNumberShort(value, 6, 3) :
        value.toLocaleString(undefined, { minimumFractionDigits: minDecimalPlaces, maximumFractionDigits: maxDecimalPlaces });
}

/** @param {NS} ns
 *  @returns {Promise<GangGenInfo|boolean>} Gang information, if we're in a gang, or False */
async function getGangInfo(ns: NS): Promise<GangHudInfo | false> {
    return await getNsDataThroughFile(ns, 'ns.gang.inGang() ? ns.gang.getGangInformation() : false', '/Temp/gang-stats.txt', [], false, 5, 50, false, parseGangInfo)
}

/** @param {NS} ns
 * @returns {Promise<Server[]>} **/
async function getAllServersInfo(ns: NS): Promise<HudServerInfo[]> {
    const serverNames = await getNsDataThroughFile(ns, 'scanAllServers(ns)', null, [], false, 5, 50, false, parseStringArray);
    return await getNsDataThroughFile(ns, 'ns.args.map(ns.getServer)', '/Temp/getServers.txt', serverNames, false, 5, 50, false, parseHudServers);
}

/** Inject the CSS that controls how custom HUD elements are displayed. */
function addCSS(doc: Document): void {
    let priorCss = doc.getElementById("statsCSS");
    if (priorCss) priorCss.parentNode?.removeChild(priorCss); // Remove old CSS to facilitate tweaking css above
    // Hopefully this logic remains valid for detecting which element is the HUD draggable window
    const hudParent = doc.getElementById("overview-extra-hook-0")?.closest(".MuiCollapse-root")?.parentElement ??
        doc.querySelector('[aria-label="expand or collapse character overview"]')?.closest<HTMLElement>(".MuiPaper-root");
    if (hudParent) hudParent.style.zIndex = "10000"; // Tail windows start around 1500, this should keep the HUD above them
    const gameWindow: Window = eval('window');
    doc.head.insertAdjacentHTML('beforeend', css(hudParent ? gameWindow.getComputedStyle(hudParent) : null));
}
const css = (rootStyle: HudWindowStyle | null) => `<style id="statsCSS">
    .MuiTooltip-popper { z-index: 10001 } /* Sadly, not parented by its owners, so must be updated with MuiCollapse-root's parent */
    .tooltip  { margin: 0; position: relative; }
    .tooltip.hidden { display: none; }
    .tooltip:hover .tooltiptext { visibility: visible; opacity: 0.85; }
    .tooltip .tooltiptext {
        visibility: hidden; position: absolute; z-index: 1;
        right: 20px; top: 19px; padding: 2px 10px;
        text-align: right; white-space: pre;
        border-radius: 6px; border: ${rootStyle?.border || "inherit"};
        background-color: ${rootStyle?.backgroundColor || "#900C"};
    }
</style>`;


// DARKNET-HUD-V1

let dnHosts = new Set<string>(["darkweb"]);
let dnLogs = new Map<number, string[]>();
let dnSamples: DarknetSample[] = [];
let dnXp = 0;
let dnLast = 0;
let dnMax = 0;
let dnUsed = 0;
let dnActive = 0;
let dnError = false;

async function darknetHud(ns: NS): Promise<HudRowConfig[]> {
    if (!ns.fileExists("DarkscapeNavigator.exe", "home"))
        return [
            ["DN RAM", true, "Locked", "Requires DarkscapeNavigator.exe"],
            ["DN Inc", false],
            ["DN XP", false]
        ];

    const now = Date.now();

    if (now - dnLast >= 5000) {
        dnLast = now;

        try {
            const topology: unknown = JSON.parse(
                ns.read("/Temp/darknet-topology.txt") || "{}"
            );

            if (isRecord(topology)) {
                const parents = topology["parents"];
                if (isRecord(parents)) {
                    for (const [host, parent] of Object.entries(parents)) {
                        if (typeof parent !== "string") continue;
                        dnHosts.add(host);
                        dnHosts.add(parent);
                    }
                }
                const childrenByHost = topology["children"];
                if (isRecord(childrenByHost)) {
                    for (const [host, children] of Object.entries(childrenByHost)) {
                        if (!Array.isArray(children)) continue;
                        dnHosts.add(host);
                        for (const child of children)
                            if (typeof child === "string") dnHosts.add(child);
                    }
                }
            }
        } catch {}

        try {
            const data: DarknetData = await getNsDataThroughFile(
                ns, `(() => {
                    const result = {
                        money: ns.getMoneySources().sinceInstall.darknet || 0,
                        max: 0, used: 0, active: 0, logs: []
                    };

                    for (const host of JSON.parse(ns.args[0])) {
                        if (!ns.dnet.isDarknetServer(host)) continue;

                        try {
                            const processes = ns.ps(host);
                            const workers = processes.filter(p =>
                                /(^|\\/)darknet[^/]*\\.js$/.test(p.filename)
                            );

                            if (!workers.length) continue;

                            result.active++;
                            result.max += ns.getServerMaxRam(host);
                            result.used += ns.getServerUsedRam(host);

                            for (const p of workers)
                                result.logs.push([
                                    p.pid, ns.getScriptLogs(p.pid)
                                ]);
                        } catch {}
                    }

                    return result;
                })()`,
                "/Temp/darknet-hud-sample.txt",
                [JSON.stringify([...dnHosts])],
                false, 1, 50, true, parseDarknetData
            );

            dnError = false;
            dnMax = data.max;
            dnUsed = data.used;
            dnActive = data.active;

            const nextLogs = new Map<number, string[]>();

            for (const [pid, logs] of data.logs) {
                nextLogs.set(pid, logs);

                const old = dnLogs.get(pid);
                if (!old) continue;

                // Find overlap with previous log snapshot.
                let overlap = Math.min(old.length, logs.length);

                while (overlap > 0 &&
                    !old.slice(-overlap).every(
                    (line: string, i: number) => line === logs[i]
                    ))
                    overlap--;

                for (const line of logs.slice(overlap)) {
                    // Avoid duplicate worker-generated messages.
                    if (line.includes("SUCCESS:")) continue;

                    const match = line.match(
                        /Gained ([0-9.,]+)([kmbtqQ]?) cha xp/i
                    );

                    if (!match) continue;

                    const powers: Record<string, number> = {
                        k: 1e3, m: 1e6, b: 1e9,
                        t: 1e12, q: 1e15, Q: 1e18
                    };

                    const xpText = match[1] ?? "";
                    const suffix = match[2] ?? "";
                    const xp = Number(
                        xpText.replaceAll(",", "")
                    ) * (powers[suffix] || 1);

                    if (Number.isFinite(xp))
                        dnXp += xp;
                }
            }

            dnLogs = nextLogs;

            const previousSample = dnSamples.at(-1);
            if (previousSample && data.money < previousSample.money)
                dnSamples = [];

            dnSamples.push({
                time: Date.now(),
                money: data.money,
                xp: dnXp
            });

            while (dnSamples.length > 1 && dnSamples[0] &&
                Date.now() - dnSamples[0].time > 60000)
                dnSamples.shift();

        } catch {
            dnError = true;
        }
    }

    const first = dnSamples[0];
    const last = dnSamples.at(-1);

    const seconds = first && last ?
        (last.time - first.time) / 1000 : 0;

    const ready = seconds >= 10;

    const income = ready && first && last ?
        (last.money - first.money) / seconds : 0;

    const xpRate = ready && first && last ?
        (last.xp - first.xp) / seconds : 0;

    const ramText = dnMax > 0 ?
        formatRam(dnMax) + " " +
        (100 * dnUsed / dnMax).toFixed(1) + "%" :
        "Idle";

    return [
        ["DN RAM", true,
            dnError ? "Unavailable" : ramText,
            dnActive + " observed active Darknet servers. " +
            formatRam(dnUsed) + " used of " +
            formatRam(dnMax)],

        ["DN Inc", true,
            dnError ? "Stale" : ready ?
            formatMoney(income, 3, 2) + "/sec" : "Measuring",
            "Darknet income over the last minute"],

        ["DN XP", true,
            dnError ? "Stale" : ready ?
            "~" + formatNumberShort(xpRate, 3, 2) + "/sec" :
            "Measuring",
            "Estimated Darknet charisma XP/sec from reward logs. " +
            "Excludes gym and university training."]
    ];
}

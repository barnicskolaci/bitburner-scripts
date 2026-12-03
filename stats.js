import {
    log, disableLogs, instanceCount, getConfiguration, getNsDataThroughFile, getActiveSourceFiles,
    getStocksValue, formatNumberShort, formatMoney, formatRam, getFilePath
} from './helpers.js'

const argsSchema = [
    ['show-peoplekilled', false],
    ['hide-stocks', false],
    ['hide-RAM-utilization', false],
];

export function autocomplete(data, args) {
    data.flags(argsSchema);
    return [];
}

let doc, hook0, hook1;
let playerInBladeburner = false, nodeMap = {}

/** @param {NS} ns **/
export async function main(ns) {
    const options = getConfiguration(ns, argsSchema);
    if (!options || (await instanceCount(ns)) > 1) return; // Prevent multiple instances of this script from being started, even with different args.

    const dictSourceFiles = await getActiveSourceFiles(ns, false); // Find out what source files the user has unlocked
    let resetInfo = await getNsDataThroughFile(ns, 'ns.getResetInfo()');
    const bitNode = resetInfo.currentNode;
    disableLogs(ns, ['sleep']);

    // Globals need to reset at startup. Otherwise, they can survive e.g. flumes and new BNs and return stale results
    playerInBladeburner = false;
    nodeMap = {};
    progressionSample = null;
    progressionAt = 0;
    progressionFaction = "";
    taskPopupRequested = false;
    taskButton = null;
    taskRefreshAt = 0;
    doc = eval('document');
    doc.getElementById('progression-task-popup')?.remove();
    taskPopup = null; taskFields = null;
    hook0 = doc.getElementById('overview-extra-hook-0');
    hook1 = doc.getElementById('overview-extra-hook-1');

    // Hook script exit to clean up after ourselves.
    ns.atExit(() => { closeTaskPopup(); if(hook0)hook0.innerHTML=""; if(hook1)hook1.innerHTML=""; });

    addCSS(doc);

    // Main stats update loop
    while (true) {
        try {
            const hudData = await getHudData(ns, bitNode, dictSourceFiles, options)

            // React can recreate the overview hooks when changing game pages.
            const h0=doc.getElementById("overview-extra-hook-0"), h1=doc.getElementById("overview-extra-hook-1");
            if (h0 && h1 && (h0!==hook0 || h1!==hook1 || !nodeMap[makeID(hudData[0][0])+"-title"]?.[2]?.isConnected)) {
                hook0=h0; hook1=h1; hook0.innerHTML=""; hook1.innerHTML=""; nodeMap={};
                prepareHudElements(hudData);
            }
            // update HUD elements with info collected above.
            for (const [header, show, formattedValue, toolTip] of (h0&&h1?hudData:[])) {
                // Ensure values are never shown glued to the header by adding a non-breaking space to the left of each. 
                const paddedValue = formattedValue == null ? null : ' ' + formattedValue?.trim();
                updateHudElement(header, show, paddedValue, toolTip)
            }
        } catch (err) {
            // Might run out of ram from time to time, since we use it dynamically
            log(ns, `WARNING: stats.js Caught (and suppressed) an unexpected error in the main loop. Update Skipped:\n` +
                (typeof err === 'string' ? err : err.message || JSON.stringify(err)), false, 'warning');
        }
        // Keep the optional popup isolated from the ordinary HUD update and the
        // game's infiltration UI. Only this script loop may call Netscript APIs.
        try {
            if(hook0?.isConnected && hook1?.isConnected) {
                ensureTaskButton();
                if(taskPopupRequested && !taskPopup?.isConnected)openTaskPopup();
                if(!taskPopupRequested && taskPopup?.isConnected)closeTaskPopup();
                if(taskPopupRequested && taskPopup?.isConnected)refreshTaskPopup(ns,resetInfo);
            }
        } catch(err) {
            taskPopupRequested=false;
            try { closeTaskPopup(); } catch {}
            ns.print("WARN: Tasks popup unavailable: "+String(err));
        }
        await ns.sleep(1000);
    }
}

/** Creates the new UI elements which we will be adding custom HUD data to. 
 * @param {HudRowConfig[]} hudData */
function prepareHudElements(hudData) {
    const newline = (id, txt, toolTip = "") => {
        const p = doc.createElement("p");
        p.className = "tooltip hidden";
        const text = doc.createElement("span");
        text.textContent = txt;
        p.appendChild(text);
        const tooltip = doc.createElement("span");
        p.appendChild(tooltip);
        tooltip.textContent = toolTip;
        tooltip.className = "tooltiptext";
        nodeMap[id] = [text, tooltip, p]
        return p;
    }

    for (const [header, _, value, toolTip] of hudData) {
        const id = makeID(header)
        hook0.appendChild(newline(id + "-title", header.padEnd(9, " "), toolTip))
        hook1.appendChild(newline(id + "-value", value, toolTip))
    }
}

function makeID(header) {
    return header.replace(" ", "") ?? "empty-header"
}

/** Creates the new UI elements which we will be adding custom HUD data to.
 * @param {string} header - The stat name which appears in the first column of the custom HUD row
 * @param {boolean} visible - Indicates whether the current HUD row should be displayed (true) or hidden (false)
 * @param {string} value - The value to display in the second column of the custom HUD row
 * @param {string} toolTip - The tooltip to display if the user hovers over this HUD row with their cursor. */
function updateHudElement(header, visible, value, toolTip) {
    const id = makeID(header),
        valId = id + "-value",
        titleId = id + "-title",
        maybeUpdate = (id, index, value) => {
            if (nodeMap[id][index].textContent != value)
                nodeMap[id][index].textContent = value
        }

    if (visible) {
        maybeUpdate(valId, 0, value)
        maybeUpdate(valId, 1, toolTip)
        maybeUpdate(titleId, 1, toolTip)
        nodeMap[titleId][2].classList.remove("hidden")
        nodeMap[valId][2].classList.remove("hidden")
    } else {
        nodeMap[titleId][2].classList.add("hidden")
        nodeMap[valId][2].classList.add("hidden")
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
async function getHudData(ns, bitNode, dictSourceFiles, options) {
    const hudData = (/**@returns {HudRowConfig[]}*/() => [])();

    // Show what bitNode we're currently playing in
    {
        const val = ["BitNode", true, `${bitNode}.${1 + (dictSourceFiles[bitNode] || 0)}`,
            `Detected as being one more than your current owned SF level (${dictSourceFiles[bitNode] || 0}) in the current bitnode (${bitNode}).`]
        hudData.push(val)
    }

    // Show Hashes
    {
        const val1 = ["Hashes"];
        const val2 = [" "]; // Blank line placeholder for when hashes are being liquidated
        if (9 in dictSourceFiles || 9 == bitNode) { // Section not relevant if you don't have access to hacknet servers
            const hashes = await getNsDataThroughFile(ns, '[ns.hacknet.numHashes(), ns.hacknet.hashCapacity()]', '/Temp/hash-stats.txt')
            if (hashes[1] > 0) {
                val1.push(true, `${formatNumberShort(hashes[0], 3, 1)}/${formatNumberShort(hashes[1], 3, 1)}`,
                    `Current Hashes ${hashes[0].toLocaleString('en')} / Current Hash Capacity ${hashes[1].toLocaleString('en')}`)
                // Detect and notify the HUD if any scripts are liquidating hashes (selling them as quickly as possible)
                const spendHashesScript = getFilePath('spend-hacknet-hashes.js');
                const liquidatingHashes = await (/**@returns{Promise<ProcessInfo[]>}*/async () =>
                    await getNsDataThroughFile(ns,
                        `ns.ps('home').filter(p => p.filename == ns.args[0] && p.args.includes('--liquidate'))`,
                        '/Temp/hash-liquidation-scripts.txt', [spendHashesScript])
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
        const val = ["Stock"]
        // Show Stocks (only if stockmaster.js isn't already doing the same)
        if (!options['hide-stocks'] && !doc.getElementById("stock-display-1")) {
            const stkPortfolio = await getStocksValue(ns);
            // Also, don't bother showing a section for stock if we aren't holding anything
            if (stkPortfolio > 0) val.push(true, formatMoney(stkPortfolio))
            else val.push(false)
        } else val.push(false)
        hudData.push(val)
    }

    // Show total instantaneous script income and experience per second (values provided directly by the game)
    const totalScriptInc = await getNsDataThroughFile(ns, 'ns.getTotalScriptIncome()');
    const totalScriptExp = await getNsDataThroughFile(ns, 'ns.getTotalScriptExpGain()');
    hudData.push(["Scr Inc", true, formatMoney(totalScriptInc[0], 3, 2) + '/sec', "Total 'instantaneous' income per second being earned across all scripts running on all servers."]);
    hudData.push(["Scr Exp", true, formatNumberShort(totalScriptExp, 3, 2) + '/sec', "Total 'instantaneous' hack experience per second being earned across all scripts running on all servers."]);

    // Show reserved money
    {
        const val = ["Reserve"]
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
        const val1 = ["Gang Inc"]
        const val2 = ["Territory"]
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
        const val = ["Karma"]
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
        const val = ["Kills"]
        if (options['show-peoplekilled']) {
            const playerInfo = await getNsDataThroughFile(ns, 'ns.getPlayer()');
            const numPeopleKilled = playerInfo.numPeopleKilled;
            val.push(true, formatSixSigFigs(numPeopleKilled), "Count of successful Homicides. Note: The most kills you need is 30 for 'Speakers for the Dead'");
        } else val.push(false)
        hudData.push(val)
    }

    // Show Bladeburner Rank and Skill Points
    {
        const val1 = ["BB Rank"]
        const val2 = ["BB SP"]
        // Bladeburner API unlocked
        if ((7 in dictSourceFiles || 7 == bitNode)
            // Check if we're in bladeburner. Once we find we are, we don't have to check again.
            && (playerInBladeburner = playerInBladeburner || await getNsDataThroughFile(ns, 'ns.bladeburner.inBladeburner()'))) {
            const bbRank = await getNsDataThroughFile(ns, 'ns.bladeburner.getRank()');
            const bbSP = await getNsDataThroughFile(ns, 'ns.bladeburner.getSkillPoints()');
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
        const val1 = ["Servers"]
        const val2 = ["Home RAM"]
        const val3 = ["All RAM"]
        if (!options['hide-RAM-utilization']) {
            const servers = await getAllServersInfo(ns);
            const hnServers = servers.filter(s => s.hostname.startsWith("hacknet-server-") || s.hostname.startsWith("hacknet-node-"));
            const nRooted = servers.filter(s => s.hasAdminRights).length;
            const nPurchased = servers.filter(s => s.hostname != "home" && s.purchasedByPlayer).length; // "home" counts as purchased by the game
            // Add Server count.
            val1.push(true, `${servers.length}/${nRooted}/${nPurchased}`, `The number of servers on the network (${servers.length}) / ` +
                `number rooted (${nRooted}) / number purchased ` + (hnServers.length > 0 ?
                    `(${nPurchased - hnServers.length} servers + ${hnServers.length} hacknet servers)` : `(${nPurchased})`));
            const home = servers.find(s => s.hostname == "home");
            // Add Home RAM and Utilization
            val2.push(true, `${formatRam(home.maxRam)} ${(100 * home.ramUsed / home.maxRam).toFixed(1)}%`,
                `Shows total home RAM (and current utilization %)\nDetails: ${home.cpuCores} cores and using ` +
                `${formatRam(home.ramUsed, true)} of ${formatRam(home.maxRam, true)} (${formatRam(home.maxRam - home.ramUsed, true)} free)`);
            // If the user has any scripts running on hacknet servers, assume they want them included in the main "total available RAM" stat
            const includeHacknet = hnServers.some(s => s.ramUsed > 0);
            const fileredServers = servers.filter(s => s.hasAdminRights && !hnServers.includes(s));
            const [sMax, sUsed] = fileredServers.reduce(([tMax, tUsed], s) => [tMax + s.maxRam, tUsed + s.ramUsed], [0, 0]);
            const [hMax, hUsed] = hnServers.reduce(([tMax, tUsed], s) => [tMax + s.maxRam, tUsed + s.ramUsed], [0, 0]);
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
        const val = ["Share Pwr"]
        const sharePower = await getNsDataThroughFile(ns, 'ns.getSharePower()');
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


// Task popup: read existing controller telemetry; no extra manager or gameplay actions.
let taskPopup = null, taskButton = null, taskFields = null, taskRefreshAt = 0;
let taskPopupRequested = false;
function closeTaskPopup() {
    taskPopup?.remove(); taskPopup = null; taskFields = null;
    if(taskButton?.isConnected)taskButton.setAttribute("aria-expanded","false");
}
function ensureTaskButton() {
    if(taskButton?.isConnected && hook1.contains(taskButton))return;
    const label=doc.createElement("p"); label.textContent="Tasks"; label.style.margin="0";
    const line=doc.createElement("p"); line.style.margin="0";
    const button=doc.createElement("button");
    button.id="progression-task-button"; button.type="button"; button.textContent="View ▸";
    button.title="Open current work and next progression objective";
    button.setAttribute("aria-expanded",String(!!taskPopup?.isConnected));
    Object.assign(button.style,{font:"inherit",color:"inherit",background:"transparent",
        border:"1px solid currentColor",padding:"0 4px",cursor:"pointer",lineHeight:"inherit"});
    // DOM callbacks must never call Netscript APIs while ns.sleep or a
    // RAM-dodged helper is running. Queue intent for the next normal loop.
    button.addEventListener("mousedown",event=>{event.preventDefault();event.stopPropagation();});
    button.addEventListener("click",event=>{
        event.preventDefault(); event.stopPropagation();
        taskPopupRequested = !taskPopupRequested;
        button.setAttribute("aria-expanded",String(taskPopupRequested));
    });
    line.appendChild(button); hook0.appendChild(label); hook1.appendChild(line); taskButton=button;
}
function openTaskPopup() {
    closeTaskPopup();
    const host=doc.createElement("div");
    host.id="progression-task-popup";
    const overview=hook0?.closest(".MuiCollapse-root")?.parentElement;
    const theme=eval("window").getComputedStyle(overview || hook0);
    const root=host.attachShadow({mode:"open"});
    const panel=doc.createElement("section");
    panel.setAttribute("role","dialog"); panel.setAttribute("aria-label","Automation tasks");
    Object.assign(host.style,{position:"fixed",top:"8px",zIndex:"10002",width:"min(440px, calc(100vw - 16px))",
        color:theme.color,background:theme.backgroundColor==="rgba(0, 0, 0, 0)"?"#111":theme.backgroundColor,
        font:theme.font,border:"1px solid "+theme.color,boxShadow:"0 5px 18px #0009"});
    Object.assign(panel.style,{padding:"14px",maxHeight:"75vh",overflow:"auto",overflowWrap:"anywhere",whiteSpace:"pre-wrap"});
    const header=doc.createElement("div");
    Object.assign(header.style,{display:"flex",justifyContent:"space-between",alignItems:"center",gap:"12px",marginBottom:"14px"});
    const title=doc.createElement("strong");title.textContent="AUTOMATION TASKS";
    const close=doc.createElement("button");close.type="button";close.textContent="×";close.title="Close tasks";
    close.setAttribute("aria-label","Close tasks");Object.assign(close.style,{font:"inherit",color:"inherit",background:"transparent",border:"1px solid currentColor",cursor:"pointer"});
    close.addEventListener("mousedown",event=>{event.preventDefault();event.stopPropagation();});
    close.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();taskPopupRequested=false;});
    header.append(title,close);panel.append(header);
    taskFields={};
    for(const [key,label] of [["current","CURRENT ACTIVITY"],["next","NEXT OBJECTIVE"],["progress","PROGRESS / STOP CONDITION"],["planner","AUTOPILOT / AUGMENTATION PLAN"],["updated",""]]){
        const box=doc.createElement("div");box.style.marginBottom="12px";
        if(label){const heading=doc.createElement("strong");heading.textContent=label;heading.style.display="block";heading.style.opacity=".7";heading.style.marginBottom="4px";box.append(heading);}
        const value=doc.createElement("div");value.textContent="Reading telemetry…";box.append(value);panel.append(box);taskFields[key]=value;
    }
    root.append(panel);doc.body.append(host);taskPopup=host;
    taskButton?.setAttribute("aria-expanded","true");taskRefreshAt=0;
}
function taskTime(ms) {
    if(!Number.isFinite(ms)||ms<0)return "unknown";
    const seconds=Math.ceil(ms/1000);
    return seconds>=3600?Math.floor(seconds/3600)+"h "+Math.floor(seconds%3600/60)+"m":
        seconds>=60?Math.floor(seconds/60)+"m "+seconds%60+"s":seconds+"s";
}
function taskSnapshot({target,note,work,runner,auto,plan,now}) {
    const number=n=>Number.isFinite(n)?formatNumberShort(n,4,1):"unknown";
    const args=runner?.args||[];
    const arg=flag=>args.includes(flag)?String(args[args.indexOf(flag)+1]??""):"";
    const focusKey=work?.classType||work?.crimeType||work?.companyName||work?.factionName||work?.augmentation;
    const matches=work?.type&&note?.type===work.type&&progressionKey(note.key)===progressionKey(focusKey);
    const focus=work?.type?({
        CLASS:"Training / study: "+(focusKey||"unknown"),
        CRIME:"Crime: "+(focusKey||"unknown"),
        COMPANY:"Company work: "+(focusKey||"unknown"),
        FACTION:"Faction work: "+(focusKey||"unknown"),
        GRAFTING:"Grafting"+(focusKey?": "+focusKey:"")
    }[work.type]||work.type):"";
    const current=runner?("Infiltrating "+(arg("--company")||"company")+" for "+(args.includes("--cash")?"cash":arg("--faction")||"reputation")+
        (focus?"\nBackground: "+focus:"")):focus||
        (target?.status==="active"?"Faction target: "+target.factionName:auto?.status?.split("\n")[0]||"No current activity reported.");
    const details=[];
    if(matches&&note.until)details.push("Until: "+note.until);
    if(target?.status==="active"){
        details.push(target.factionName+": "+number(target.currentRep)+" / "+number(target.targetRep)+" rep");
        if(Number.isFinite(target.etaMs)&&target.etaMs>=0)details.push("Worker ETA: "+taskTime(target.etaMs));
        if(Number.isFinite(target.remainingRuns))details.push("Estimated runs left: "+target.remainingRuns);
    }
    const ready=[...new Set([...(plan?.awaiting||[]),...(plan?.affordable||[])])];
    const countdown=Number(plan?.countdown)||0;
    const next=plan?.installing?"Install augmentations / restart":
        countdown>now?"Install planned augmentations after countdown ("+taskTime(countdown-now)+")":
        plan?.blocker|| (target?.status==="active"?"Reach "+number(target.targetRep)+" reputation with "+target.factionName+
            "; then re-evaluate augmentation purchases.":ready.length?"Re-evaluate the ready augmentation batch (not yet committed).":
            auto?.status?"Re-evaluate the active autopilot objective.":"No next objective published yet.");
    const planner=[auto?.status,plan?.status&&plan.status!==auto?.status?plan.status:null,
        ready.length?"Ready / queued: "+ready.join(", "):null,
        Number.isFinite(plan?.cost)&&plan.cost>0?"Quoted batch cost: "+formatMoney(plan.cost):null].filter(Boolean).join("\n");
    return {current,next,progress:details.join("\n")||"No measured stop condition reported.",planner:planner||"No current planner telemetry."};
}
function refreshTaskPopup(ns,reset) {
    if(!taskPopup?.isConnected||!taskFields)return;
    const win=eval("window");
    const overview=hook0?.closest(".MuiCollapse-root")?.parentElement;
    const edge=overview?.getBoundingClientRect().left??win.innerWidth;
    const width=taskPopup.getBoundingClientRect().width;
    taskPopup.style.left=Math.max(8,Math.min(win.innerWidth-width-8,edge-width-8))+"px";
    const now=Date.now();if(now-taskRefreshAt<2000)return;taskRefreshAt=now;
    try{
        const cycle=p=>p?.nodeStart===reset.lastNodeReset&&p.augStart===reset.lastAugReset;
        const live=p=>Number.isFinite(p?.pid)&&ns.isRunning(p.pid);
        const recent=(p,limit)=>Number.isFinite(p?.updated)&&now>=p.updated&&now-p.updated<=limit;
        let target=progressionJson(ns,"/Temp/work-for-factions-rep-target.txt");
        if(target.lastAugReset!==reset.lastAugReset||!live(target)||!recent(target,240000))target=null;
        let note=progressionJson(ns,"/Temp/focus-stop.txt");if(!live(note))note=null;
        let auto=progressionJson(ns,"/Temp/autopilot-task-status.txt");if(!cycle(auto)||!live(auto))auto=null;
        let plan=progressionJson(ns,"/Temp/faction-task-plan.txt");if(!cycle(plan)||!recent(plan,180000))plan=null;
        const runner=ns.ps("home").find(p=>p.filename.endsWith("infiltration-runner.js"));
        const values=taskSnapshot({target,note,work:progressionSample?.work,runner,auto,plan,now});
        values.updated="Refreshed "+new Date(now).toLocaleTimeString()+" · next objective is conditional, not a fixed queue.";
        for(const [key,value] of Object.entries(values))if(taskFields[key].textContent!==value)taskFields[key].textContent=value;
    }catch{taskFields.updated.textContent="Telemetry temporarily unavailable; retrying.";}
}

// PROGRESSION-HUD-V1

let progressionSample = null;
let progressionAt = 0;
let progressionFaction = "";

function progressionJson(ns, file) {
    try {
        return JSON.parse(ns.read(file)) ?? {};
    } catch {
        return {};
    }
}

function progressionKey(key) {
    return String(key || "").toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

async function progressionRows(ns, bitNode, sf) {
    const rows = [
        ["Infil", false],
        ["Rep", false],
        ["ETA", false],
        ["Until", false],
        ["Activity", false]
    ];

    if (bitNode !== 4 && !(4 in sf)) return rows;

    const ps = ns.ps("home");

    const target = progressionJson(
        ns, "/Temp/work-for-factions-rep-target.txt"
    );

    const note = progressionJson(
        ns, "/Temp/focus-stop.txt"
    );

    const runner = ps.find(
        p => p.filename.endsWith("infiltration-runner.js")
    );

    const arg = flag => {
        const i = runner ? runner.args.indexOf(flag) : -1;
        return i >= 0 ?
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
                [faction], false, 1, 50, true
            );
        } catch {
            progressionSample = null;
        }
    }

    if (faction && validTarget &&
        target.factionName === faction) {

        const live = progressionSample?.rep;

        const rep = Number.isFinite(live) ?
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
            Number.isFinite(live) ?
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
    const gymNames={str:"Strength",def:"Defense",dex:"Dexterity",agi:"Agility"};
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
function formatSixSigFigs(value, minDecimalPlaces = 0, maxDecimalPlaces = 0) {
    return value >= 1E7 ? formatNumberShort(value, 6, 3) :
        value.toLocaleString(undefined, { minimumFractionDigits: minDecimalPlaces, maximumFractionDigits: maxDecimalPlaces });
}

/** @param {NS} ns
 *  @returns {Promise<GangGenInfo|boolean>} Gang information, if we're in a gang, or False */
async function getGangInfo(ns) {
    return await getNsDataThroughFile(ns, 'ns.gang.inGang() ? ns.gang.getGangInformation() : false', '/Temp/gang-stats.txt')
}

/** @param {NS} ns
 * @returns {Promise<Server[]>} **/
async function getAllServersInfo(ns) {
    const serverNames = await getNsDataThroughFile(ns, 'scanAllServers(ns)');
    return await getNsDataThroughFile(ns, 'ns.args.map(ns.getServer)', '/Temp/getServers.txt', serverNames);
}

/** Inject the CSS that controls how custom HUD elements are displayed. */
function addCSS(doc) {
    let priorCss = doc.getElementById("statsCSS");
    if (priorCss) priorCss.parentNode.removeChild(priorCss); // Remove old CSS to facilitate tweaking css above
    // Hopefully this logic remains valid for detecting which element is the HUD draggable window
    const hudParent = doc.getElementById("overview-extra-hook-0")?.closest(".MuiCollapse-root")?.parentElement ??
        doc.querySelector('[aria-label="expand or collapse character overview"]')?.closest(".MuiPaper-root");
    if (hudParent) hudParent.style.zIndex = 1E4; // Tail windows start around 1500, this should keep the HUD above them
    doc.head.insertAdjacentHTML('beforeend', css(hudParent ? eval('window').getComputedStyle(hudParent) : null));
}
const css = (rootStyle) => `<style id="statsCSS">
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

let dnHosts = new Set(["darkweb"]);
let dnLogs = new Map();
let dnSamples = [];
let dnXp = 0;
let dnLast = 0;
let dnMax = 0;
let dnUsed = 0;
let dnActive = 0;
let dnError = false;

async function darknetHud(ns) {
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
            const topology = JSON.parse(
                ns.read("/Temp/darknet-topology.txt") || "{}"
            );

            for (const [host, parent] of
                Object.entries(topology.parents || {})) {
                dnHosts.add(host);
                dnHosts.add(parent);
            }

            for (const [host, children] of
                Object.entries(topology.children || {})) {
                dnHosts.add(host);
                for (const child of children)
                    dnHosts.add(child);
            }
        } catch {}

        try {
            const data = await getNsDataThroughFile(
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
                false, 1, 50, true
            );

            dnError = false;
            dnMax = data.max;
            dnUsed = data.used;
            dnActive = data.active;

            const nextLogs = new Map();

            for (const [pid, logs] of data.logs) {
                nextLogs.set(pid, logs);

                const old = dnLogs.get(pid);
                if (!old) continue;

                // Find overlap with previous log snapshot.
                let overlap = Math.min(old.length, logs.length);

                while (overlap > 0 &&
                    !old.slice(-overlap).every(
                        (line, i) => line === logs[i]
                    ))
                    overlap--;

                for (const line of logs.slice(overlap)) {
                    // Avoid duplicate worker-generated messages.
                    if (line.includes("SUCCESS:")) continue;

                    const match = line.match(
                        /Gained ([0-9.,]+)([kmbtqQ]?) cha xp/i
                    );

                    if (!match) continue;

                    const powers = {
                        k: 1e3, m: 1e6, b: 1e9,
                        t: 1e12, q: 1e15, Q: 1e18
                    };

                    const xp = Number(
                        match[1].replaceAll(",", "")
                    ) * (powers[match[2]] || 1);

                    if (Number.isFinite(xp))
                        dnXp += xp;
                }
            }

            dnLogs = nextLogs;

            if (dnSamples.length &&
                data.money < dnSamples.at(-1).money)
                dnSamples = [];

            dnSamples.push({
                time: Date.now(),
                money: data.money,
                xp: dnXp
            });

            while (dnSamples.length > 1 &&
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

    const income = ready ?
        (last.money - first.money) / seconds : 0;

    const xpRate = ready ?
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

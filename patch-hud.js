
/** @param {NS} ns */
export async function main(ns) {
    const S = "stats.js";
    const W = "work-for-factions.js";
    const marker = "// PROGRESSION-HUD-V1";
    const backup = "progression-hud-backup.txt";

    const original = {
        [S]: ns.read(S),
        [W]: ns.read(W)
    };

    const src = { ...original };

    function replace(file, from, to, count = 1) {
        if (src[file].split(from).length - 1 !== count)
            throw Error("Source mismatch: " + file + "\n" + from);

        src[file] = src[file].split(from).join(to);
    }

    try {
        for (const file of [S, W]) {
            if (!src[file] || src[file].includes(marker))
                throw Error("Missing or already patched: " + file);
        }

        // ==========================================
        // HUD: EXISTING STATS.JS UPDATE LOOP
        // ==========================================

        replace(S, "    nodeMap = {};",
            `    nodeMap = {};
    progressionSample = null;
    progressionAt = 0;
    progressionFaction = "";`);

        replace(S, "    return hudData\n}", `
    hudData.push(...await progressionRows(ns, bitNode, dictSourceFiles));
    return hudData
}

${marker}

let progressionSample = null;
let progressionAt = 0;
let progressionFaction = "";

function progressionJson(ns, file) {
    try {
        return JSON.parse(ns.read(file));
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
        ["Until", false]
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
`);

        // ==========================================
        // RECORD ACTUAL WORK STOP CONDITIONS
        // ==========================================

        replace(W,
            "function writeFactionRepTargetStatus(ns, status) {",
            `${marker}

function recordFocusStop(ns, type, key, until) {
    const file = "/Temp/focus-stop.txt";
    const data = JSON.stringify({
        pid: ns.pid, type, key, until
    });

    if (ns.read(file) !== data)
        ns.write(file, data, "w");
}

function writeFactionRepTargetStatus(ns, status) {`);

        replace(W,
            "    ns.rm(factionRepHashTargetFile);",
            '    ns.rm(factionRepHashTargetFile);\n    ns.rm("/Temp/focus-stop.txt");');

        // University studies

        replace(W,
            "async function study(ns, focus, course, university = null) {",
            'async function study(ns, focus, course, university = null, until = "Not recorded") {');

        replace(W,
            "        log(ns, `Started studying '${course}' at '${university}'`, false, 'success');",
            "        recordFocusStop(ns, 'CLASS', course, until);\n" +
            "        log(ns, `Started studying '${course}' at '${university}'`, false, 'success');");

        replace(W,
            'study(ns, focusStudy, "Algorithms")',
            'study(ns, focusStudy, "Algorithms", null, "Hack ≥ " + requirement)');

        replace(W,
            'study(ns, focusStudy, "Computer Science")',
            'study(ns, focusStudy, "Computer Science", null, "Hack ≥ " + requirement)');

        // Gym training

        replace(W,
            'async function workOutAtGym(ns, focus, stat, gymName = "Powerhouse Gym") {',
            'async function workOutAtGym(ns, focus, stat, gymName = "Powerhouse Gym", until = "Not recorded") {');

        replace(W,
            '        log(ns, `Started training "${stat}" at "${gymName}"`, false, \'success\');',
            '        recordFocusStop(ns, "CLASS", stat, until);\n' +
            '        log(ns, `Started training "${stat}" at "${gymName}"`, false, \'success\');');

        replace(W,
            "workOutAtGym(ns, shouldFocus, expectedGymStat, gymName)",
            'workOutAtGym(ns, shouldFocus, expectedGymStat, gymName, "Combat ≥ " + requirement)');

        // Background training, including continuous
        // training without a defined numerical target.

        for (const [name, until] of [
            ["startBackgroundCombatTraining",
                '"Combat ≥ " + requirement'],
            ["ensureBackgroundWeakestCombatTraining",
                '"No fixed target"']
        ]) {
            const start = src[W].indexOf(
                "async function " + name + "("
            );

            const end = src[W].indexOf("\n}", start) + 2;

            if (start < 0 || end < start)
                throw Error("Missing function: " + name);

            const block = src[W].slice(start, end);

            const existing =
                "if (currentClassType === expectedGymStat && currentWork.location === gymName) return true;";

            const launch =
                "workOutAtGym(ns, false, expectedGymStat, gymName)";

            if (block.split(existing).length !== 2 ||
                block.split(launch).length !== 2)
                throw Error("Source mismatch: " + name);

            const updated = block
                .replace(existing,
                    `if (currentClassType === expectedGymStat && currentWork.location === gymName) {
        recordFocusStop(ns, "CLASS", expectedGymStat, ${until});
        return true;
    }`)
                .replace(launch,
                    `workOutAtGym(ns, false, expectedGymStat, gymName, ${until})`);

            replace(W, block, updated);
        }

        // Existing charisma patch

        replace(W,
            '    if (String(work.classType || "").toLowerCase() === "leadership")\n        return true;',
            `    if (String(work.classType || "").toLowerCase() === "leadership") {
        recordFocusStop(ns, "CLASS", "Leadership",
            "Cha ≥ " + getMinCombatStat(player));
        return true;
    }`);

        replace(W,
            'return await study(ns, false, "Leadership", uniByCity[city]);',
            'return await study(ns, false, "Leadership", uniByCity[city], "Cha ≥ " + getMinCombatStat(player));');

        // Charisma training for company promotions

        replace(W,
            "async function studyForCharisma(ns, focus) {",
            "async function studyForCharisma(ns, focus, until) {");

        replace(W,
            "return await study(ns, focus, 'Leadership', 'ZB Institute of Technology');",
            "return await study(ns, focus, 'Leadership', 'ZB Institute of Technology', until);");

        replace(W,
            "studyForCharisma(ns, shouldFocus)",
            'studyForCharisma(ns, shouldFocus, "Cha ≥ " + requiredCha)',
            2);

        // Crime targets

        replace(W,
            "        // Periodic status update with progress",
            `        if (crimeTime > 0)
            recordFocusStop(ns, "CRIME", crime,
                forever ? "No fixed target" :
                getRemainingRequirements(player)
                    .map(x => x.split(" (Have")[0])
                    .join(", ") || "Goals met");

        // Periodic status update with progress`);

        replace(W,
            "    await ns.sleep(Math.max(loopSleepInterval, mugStats.time || 0));",
            `    recordFocusStop(ns, "CRIME", "Mug",
        "Cash ≥ " + formatMoney(fallbackTarget));

    await ns.sleep(Math.max(loopSleepInterval, mugStats.time || 0));`);

        // Company work

        replace(W,
            "        if (lastStatus != status || (Date.now() - lastStatusUpdateTime) > statusUpdateInterval) {",
            `        if (isWorking && !isStudying)
            recordFocusStop(ns, "COMPANY", companyName,
                "Rep ≥ " + formatNumberShort(repRequiredForFaction));

        if (lastStatus != status || (Date.now() - lastStatusUpdateTime) > statusUpdateInterval) {`);

        // ==========================================
        // INSTALL
        // ==========================================

        if (ns.args.includes("--dry-run")) {
            ns.tprint("SUCCESS: HUD patch compatible.");
            ns.tprint("No files modified.");
            return;
        }

        await ns.write(backup, JSON.stringify(original), "w");

        try {
            for (const file of [S, W]) {
                await ns.write(file, src[file], "w");

                if (ns.read(file) !== src[file])
                    throw Error("Write verification failed: " + file);
            }
        } catch (error) {
            for (const file of [S, W])
                await ns.write(file, original[file], "w");

            throw error;
        }

        ns.tprint("SUCCESS: Progression HUD installed.");
        ns.tprint("Added: Infil, Rep, ETA, Until.");
        ns.tprint("Existing progression logic unchanged.");

    } catch (error) {
        ns.tprint("ERROR: " + String(error));
    }
}

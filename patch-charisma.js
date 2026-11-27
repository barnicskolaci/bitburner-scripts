
/** @param {NS} ns */
export async function main(ns) {
    const file = "work-for-factions.js";
    const backup = "work-for-factions-pre-charisma.txt";
    const marker = "// INFILTRATION-CHARISMA-V1";

    const original = ns.read(file);
    let src = original;

    if (!src || src.includes(marker)) {
        ns.tprint("ERROR: File missing or already patched.");
        return;
    }

    const helper = `
${marker}
async function trainInfiltrationCharisma(ns, preferredCity) {
    if (options['no-studying']) return false;

    const player = await getPlayerInfo(ns);

    if (player.skills.charisma >= getMinCombatStat(player))
        return false;

    const work = await getCurrentWorkInfo(ns);

    if (work.type === "GRAFTING") return false;

    if (String(work.classType || "").toLowerCase() === "leadership")
        return true;

    const city = uniByCity[player.city] ? player.city :
        (uniByCity[preferredCity] ? preferredCity : "Volhaven");

    if (city !== player.city &&
        !isCrossCityBackgroundTrainingEnabled())
        return false;

    const travel =
        (city !== player.city ? cityTravelCost : 0) +
        (preferredCity && preferredCity !== city ? cityTravelCost : 0);

    if (player.money < options['pay-for-studies-threshold'] + travel ||
        (isBn8() && player.money < bn8CashReserve + travel))
        return false;

    if (city !== player.city && !await goToCity(ns, city))
        return false;

    return await study(ns, false, "Leadership", uniByCity[city]);
}

`;

    const anchors = [
        'async function startBackgroundCombatTraining(ns, requirement, factionName = "unknown faction", preferredCity = null) {',
        'async function ensureBackgroundWeakestCombatTraining(ns, reason = "infiltration", preferredCity = null) {'
    ];

    for (const anchor of anchors) {
        if (src.split(anchor).length !== 2) {
            ns.tprint("ERROR: Source mismatch: " + anchor);
            return;
        }
    }

    for (const anchor of anchors) {
        src = src.replace(
            anchor,
            anchor + "\n    if (await trainInfiltrationCharisma(ns, preferredCity)) return true;"
        );
    }

    src = src.replace(anchors[0], helper + anchors[0]);

    if (ns.args.includes("--dry-run")) {
        ns.tprint("SUCCESS: Charisma patch compatible.");
        ns.tprint("No files modified.");
        return;
    }

    await ns.write(backup, original, "w");

    if (ns.read(backup) !== original) {
        ns.tprint("ERROR: Backup verification failed.");
        return;
    }

    await ns.write(file, src, "w");

    if (ns.read(file) !== src) {
        await ns.write(file, original, "w");
        ns.tprint("ERROR: Write failed. Restored original.");
        return;
    }

    ns.tprint("SUCCESS: Charisma patch installed.");
}

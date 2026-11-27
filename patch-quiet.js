/** @param {NS} ns */
export async function main(ns) {
    const file = "work-for-factions.js";
    const src = ns.read(file);

    const from = 'By stat: ${formatCombatTrainingPlan(trainingPlan)}.`, false, \'info\');';
    const to = 'By stat: ${formatCombatTrainingPlan(trainingPlan)}.`, false);';

    if (src.split(from).length !== 2) {
        ns.tprint("ERROR: Source mismatch.");
        return;
    }

    await ns.write(file, src.replace(from, to), "w");
    ns.tprint("SUCCESS: Training notification spam disabled.");
}
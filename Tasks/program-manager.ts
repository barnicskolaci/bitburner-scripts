// INFRASTRUCTURE-ECONOMY-V1
import type { NS } from '../types/NetscriptDefinitions.js';
/** @param {NS} ns
 * the purpose of the program-manager is to buy all the programs
 * from the darkweb we can afford so we don't have to do it manually
 * or write them ourselves. Like tor-manager, this script dies a natural death
 * once all programs are bought. **/
export async function main(ns: NS): Promise<void> {
    const programNames = ns.singularity.getDarkwebPrograms();

    if (!programNames.length) return;

    await ns.write(
        "/Temp/darkweb-program-catalog.txt",
        programNames.join("\n"), "w"
    );

    const order = [
        "BruteSSH.exe", "FTPCrack.exe", "relaySMTP.exe",
        "HTTPWorm.exe", "SQLInject.exe",
        "DarkscapeNavigator.exe"
    ];

    const rank = (p: string): number => p === "Formulas.exe" ? 1000 :
        order.includes(p) ? order.indexOf(p) : 100;

    programNames.sort((a: string,b: string) => rank(a)-rank(b));
    const interval = 2000;

    const keepRunning = ns.args.length > 0 && ns.args[0] == "-c";
    if (!keepRunning)
        ns.print(`program-manager will run once. Run with argument "-c" to run continuously.`)

    let foundMissingProgram;
    do {
        foundMissingProgram = false;
        for (const prog of programNames) {
            if (ns.fileExists(prog, "home")) continue;
            const cost =
                ns.singularity.getDarkwebProgramCost(prog);

            let reserve = Math.max(
                0, Number(ns.read("reserve.txt")) || 0
            );

            if (prog === "Formulas.exe") {
                try {
                    const p = JSON.parse(
                        ns.read("/Temp/home-ram-priority.txt")
                    );

                    if (p.homeRam === ns.getServerMaxRam("home") &&
                        Date.now() - p.updated < 120000 &&
                        p.cost > 0)
                        reserve = Math.max(reserve, p.reserve || 0)
                            + p.cost;
                } catch {}
            }

            if (!Number.isFinite(cost) || cost < 0 ||
                ns.getServerMoneyAvailable("home") - reserve < cost) {
                foundMissingProgram = true;
                continue;
            }

            if (ns.singularity.purchaseProgram(prog))
                ns.toast(`Purchased ${prog}`, 'success');
            else
                foundMissingProgram = true;
        }
        if (keepRunning && foundMissingProgram)
            await ns.sleep(interval);
    } while (keepRunning && foundMissingProgram);
}

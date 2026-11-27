
/** @param {NS} ns */
export async function main(ns) {
    const D = "daemon.js";
    const A = "autopilot.js";

    const original = {
        [D]: ns.read(D),
        [A]: ns.read(A)
    };

    const src = { ...original };

    function replace(file, from, to) {
        if (src[file].split(from).length !== 2)
            throw Error("Source mismatch: " + file + "\n" + from);

        src[file] = src[file].replace(from, to);
    }

    try {
        // Allow program manager to use reserved RAM.
        replace(D,
            'name: "/Tasks/program-manager.js", shouldRun:',
            'name: "/Tasks/program-manager.js", ignoreReservedRam: true, shouldRun:');

        // Allow TOR manager to use reserved RAM.
        // Also ensure correct TOR detection.

        const tor = /\{ interval: 25000, name: "\/Tasks\/tor-manager\.js", shouldRun: \(\) => 4 in dictSourceFiles && !(?:allHostNames\.includes\("darkweb"\)|ns\.hasTorRouter\(\)) \},/g;

        if ([...src[D].matchAll(tor)].length !== 1)
            throw Error("TOR scheduler source mismatch.");

        src[D] = src[D].replace(tor,
            '{ interval: 25000, name: "/Tasks/tor-manager.js", ignoreReservedRam: true, shouldRun: () => hasSingularityAccess() && !ns.hasTorRouter() },');

        // Enable emergency port cracker purchases
        // in every BN with Singularity access.

        replace(A,
            'if (resetInfo.currentNode != 8 || !installedAugmentations.includes(augTRP))',
            'if (!singularityAvailable || !installedAugmentations.includes(augTRP))');

        // Correct TOR detection in emergency purchases.

        replace(A,
            '`ns.scan("home").includes("darkweb")`, \'/Temp/has-tor-router.txt\'',
            '`ns.hasTorRouter()`, \'/Temp/has-tor-router.txt\'');

        src[A] = src[A].replaceAll(
            "BN8 final path", "World Daemon final path"
        );

        if (ns.args.includes("--dry-run")) {
            ns.tprint("SUCCESS: All changes compatible.");
            return;
        }

        const backup = "program-unlock-backup.txt";

        if (ns.fileExists(backup, "home"))
            throw Error("Backup already exists.");

        await ns.write(backup, JSON.stringify(original), "w");

        try {
            for (const file of [D, A]) {
                await ns.write(file, src[file], "w");

                if (ns.read(file) !== src[file])
                    throw Error("Write failed: " + file);
            }
        } catch (error) {
            for (const file of [D, A])
                await ns.write(file, original[file], "w");

            throw error;
        }

        ns.tprint("SUCCESS: Program unlocking fixed.");
        ns.tprint("TOR/program managers may use reserved RAM.");
        ns.tprint("Emergency port purchases enabled in all BNs.");

    } catch (error) {
        ns.tprint("ERROR: " + String(error));
    }
}

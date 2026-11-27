
/** @param {NS} ns */
export async function main(ns) {
    const FILE = "infiltrate.js";
    const BACKUP = "infiltrate-pre-performance.txt";
    const MARKER = "// INFILTRATION-PERFORMANCE-V2";

    const dry = ns.args.includes("--dry-run");
    const rollback = ns.args.includes("--rollback");
    const original = ns.read(FILE);
    let src = original;

    const print = msg => ns.tprint("[INF-PATCH] " + msg);

    function replace(old, replacement, label) {
        if (src.split(old).length !== 2)
            throw new Error("Unexpected source: " + label);

        src = src.replace(old, () => replacement);
        print("Verified: " + label);
    }

    async function writeChecked(file, content) {
        await ns.write(file, content, "w");

        if (ns.read(file) !== content)
            throw new Error("Write failed: " + file);
    }

    try {
        if (ns.getHostname() !== "home")
            throw new Error("Run on home.");

        if (!original.trim())
            throw new Error("Solver missing.");

        if (!dry || rollback) {
            const running = ns.ps("home").filter(p =>
                /(^|\/)(autopilot|daemon|work-for-factions|infiltration-runner|infiltrate)\.js$/
                    .test(p.filename));

            if (running.length)
                throw new Error("Run stop first.");
        }

        if (rollback) {
            if (!ns.fileExists(BACKUP, "home"))
                throw new Error("Backup missing.");

            const backup = JSON.parse(ns.read(BACKUP));

            if (original !== backup.patched &&
                original !== backup.original)
                throw new Error("Local modifications detected.");

            await writeChecked(FILE, backup.original);
            print("Rollback complete. Reload game.");
            return;
        }

        if (src.includes(MARKER)) {
            print("Already patched.");
            return;
        }

        // 1. Retain active solver speed.
        // Throttle idle scans only.

        replace(
            "const speed = 22;",
            `const speed = 22;
const idleScanMs = 100;
let lastIdleScan = -Infinity;
let lastHospitalScan = -Infinity;`,
            "Idle scan throttling"
        );

        // 2. Restore event handlers only on explicit stop.

        replace(
            "\twnd.tmrAutoInfIds = [];\n\tendInfiltration();",
            "\twnd.tmrAutoInfIds = [];\n\tunwrapEventListeners();\n\tendInfiltration();",
            "Explicit listener cleanup"
        );

        // 3. Reduce unnecessary idle DOM scanning.

        replace(
            "function infLoop() {\n\tif (!state.started) {\n\t\twaitForStart();\n\t} else {\n\t\tplayGame();\n\t}\n}",
            `function infLoop() {
    if (!state.started) {
        const now = Date.now();
        if (now - lastIdleScan < idleScanMs) return;
        lastIdleScan = now;
        waitForStart();
    } else {
        playGame();
    }
}`,
            "Optimised solver loop"
        );

        // 4. Preserve listener mappings until React
        // has finished cleaning up the infiltration UI.

        replace(
            'function endInfiltration() {\n\tunwrapEventListeners();\n\tstate.company = "";\n\tstate.started = false;\n}',
            `function endInfiltration() {
    state.company = "";
    state.started = false;
    state.game = {};
    lastHospitalScan = -Infinity;
}`,
            "Safe infiltration lifecycle"
        );

        // 5. Avoid expensive layout-triggering reads.
        // Hospitalisation detection remains enabled.

        replace(
            'const bodyText = doc.body?.innerText || "";',
            `const now = Date.now();
    const scanHospital = now - lastHospitalScan >= 200;
    if (scanHospital) lastHospitalScan = now;
    const bodyText = scanHospital
        ? (doc.body?.textContent || "") : "";`,
            "Optimised hospitalisation detection"
        );

        replace(
            "samples[i].innerText",
            "samples[i].textContent",
            "Optimised wire minigame text reads"
        );

        // 6. Add listener-count diagnostics.

        replace(
            'print("Automated infiltration is active");',
            `print("Automated infiltration is active");
            print("Tracked keydown listeners: " +
                (doc.__bbInfKeyShim?.count() ?? 0));`,
            "Listener diagnostics"
        );

        // 7. Replace the leaking listener implementation.

        const anchor = "function wrapEventListeners() {";

        if (src.split(anchor).length !== 2 ||
            src.split("function unwrapEventListeners() {").length !== 2 ||
            !src.trimEnd().endsWith("delete doc.eventListeners;\n}"))
            throw new Error("Unexpected listener implementation.");

        const shim = `
function wrapEventListeners() {
    if (doc.__bbInfKeyShim) return;

    if (doc._addEventListener || doc._removeEventListener)
        unwrapEventListeners();

    const add = doc.addEventListener;
    const remove = doc.removeEventListener;
    const active = new Map();

    const captureOf = o =>
        typeof o === "boolean" ? o : !!o?.capture;

    function forget(callback, capture, rec) {
        const row = active.get(callback);

        if (!row || row.get(capture) !== rec) return;

        row.delete(capture);

        if (!row.size)
            active.delete(callback);

        if (rec.abort)
            rec.signal.removeEventListener("abort", rec.abort);
    }

    function trusted(event) {
        if (event.isTrusted) return event;

        const copy = {};

        for (const key in event) {
            try {
                const v = event[key];

                Object.defineProperty(copy, key, {
                    value: typeof v === "function"
                        ? v.bind(event) : v,
                    writable: true,
                    configurable: true
                });
            } catch (_) {}
        }

        for (const key of ["isTrusted", "key", "code", "keyCode"]) {
            Object.defineProperty(copy, key, {
                value: key === "isTrusted" ? true : event[key],
                writable: true,
                configurable: true
            });
        }

        Object.setPrototypeOf(copy, KeyboardEvent.prototype);
        return copy;
    }

    doc.addEventListener = function(type, callback, options) {
        if (type !== "keydown" || !callback ||
            (typeof callback !== "function" &&
             typeof callback.handleEvent !== "function"))
            return add.call(this, type, callback, options);

        const capture = captureOf(options);
        const signal = options?.signal;

        if (signal?.aborted) return;

        let row = active.get(callback);

        if (!row)
            active.set(callback, row = new Map());

        if (row.has(capture)) return;

        const rec = {
            options,
            signal,
            abort: null,
            wrapper: null
        };

        rec.wrapper = function(event) {
            if (options?.once)
                forget(callback, capture, rec);

            const e = trusted(event);

            if (typeof callback === "function")
                return callback.call(this, e);

            return callback.handleEvent(e);
        };

        row.set(capture, rec);

        try {
            add.call(this, type, rec.wrapper, options);

            if (signal) {
                rec.abort = () =>
                    forget(callback, capture, rec);

                signal.addEventListener(
                    "abort", rec.abort, { once: true }
                );
            }
        } catch (e) {
            forget(callback, capture, rec);
            throw e;
        }
    };

    doc.removeEventListener = function(type, callback, options) {
        const capture = captureOf(options);

        const rec = type === "keydown" &&
            active.get(callback)?.get(capture);

        if (!rec)
            return remove.call(this, type, callback, options);

        remove.call(this, type, rec.wrapper, capture);
        forget(callback, capture, rec);
    };

    doc.__bbInfKeyShim = {
        count() {
            let n = 0;

            for (const row of active.values())
                n += row.size;

            return n;
        },

        restore() {
            for (const [callback, row] of active) {
                for (const [capture, rec] of row) {
                    remove.call(
                        doc, "keydown", rec.wrapper, capture
                    );

                    if (rec.abort)
                        rec.signal.removeEventListener(
                            "abort", rec.abort
                        );

                    if (!rec.signal?.aborted)
                        add.call(
                            doc, "keydown", callback, rec.options
                        );
                }
            }

            active.clear();

            doc.addEventListener = add;
            doc.removeEventListener = remove;

            delete doc.__bbInfKeyShim;
        }
    };
}

function unwrapEventListeners() {
    if (doc.__bbInfKeyShim) {
        doc.__bbInfKeyShim.restore();
        return;
    }

    // Compatibility with the original solver.

    const add = doc._addEventListener;
    const remove = doc._removeEventListener;

    if (add && remove && doc.eventListeners) {
        for (const [type, entries] of
            Object.entries(doc.eventListeners)) {

            for (const entry of entries) {
                if (!entry.wrapped) continue;

                remove.call(
                    doc, type, entry.wrapped, entry.useCapture
                );

                add.call(
                    doc, type, entry.listener, entry.useCapture
                );
            }
        }
    }

    if (add) {
        doc.addEventListener = add;
        delete doc._addEventListener;
    }

    if (remove) {
        doc.removeEventListener = remove;
        delete doc._removeEventListener;
    }

    delete doc.eventListeners;
}
`;

        src = src.slice(0, src.indexOf(anchor)) + shim;
        print("Verified: keyboard listener replacement");

        const patched = MARKER + "\n" + src;

        if (dry) {
            print("DRY RUN PASSED. No files changed.");
            return;
        }

        if (ns.fileExists(BACKUP, "home")) {
            const backup = JSON.parse(ns.read(BACKUP));

            if (backup.original !== original)
                throw new Error("Backup belongs to different source.");
        }

        await writeChecked(BACKUP, JSON.stringify({
            original,
            patched,
            created: Date.now()
        }));

        try {
            await writeChecked(FILE, patched);
        } catch (e) {
            await writeChecked(FILE, original);
            throw e;
        }

        print("================================");
        print("INFILTRATION PERFORMANCE PATCHED");
        print("================================");
        print("Active solver interval: 22ms");
        print("Idle scan interval: 100ms");
        print("Hospitalisation scan: 200ms");
        print("Keyboard-only listener tracking.");
        print("Automatic listener cleanup.");
        print("Save and reload the game before start.");

    } catch (e) {
        print("ERROR: " + String(e));
    }
}

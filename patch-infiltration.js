
/** @param {NS} ns */
export async function main(ns) {
    const file = "infiltrate.js";
    const backup = "infiltrate-original.txt";
    const marker = "// INFILTRATION-PERFORMANCE-PATCH";

    const original = ns.read(file);

    if (!original || original.includes(marker)) {
        ns.tprint("File missing or already patched.");
        return;
    }

    let code = original;

    function replace(before, after) {
        if (!code.includes(before))
            throw new Error("Unexpected source version: " + before);
        code = code.replace(before, after);
    }

    try {
        replace(
            "const speed = 22;",
            `const speed = 22;
const idleSpeed = 100;
let lastIdleScan = 0;`
        );

        replace(
            "waitForStart();",
            `if (Date.now() - lastIdleScan < idleSpeed) return;
        lastIdleScan = Date.now();
        waitForStart();`
        );

        replace(
            'const bodyText = doc.body?.innerText || "";',
            'const bodyText = doc.body?.textContent || "";'
        );

        replace(
            'state.company = "";',
            `state.company = "";
    state.game = {};`
        );

        const start = code.indexOf("function wrapEventListeners() {");

        if (start < 0 || !code.includes("function unwrapEventListeners()"))
            throw new Error("Listener functions not found.");

        code = code.slice(0, start) + `
function wrapEventListeners() {
    const key = "__bbInfPerformanceHook";

    if (doc[key]) {
        doc[key].active = true;
        return;
    }

    const hook = {
        active: true,
        listeners: new WeakMap(),
        add: doc.addEventListener,
        remove: doc.removeEventListener
    };

    doc[key] = hook;

    function capture(options) {
        return typeof options === "boolean"
            ? options : !!options?.capture;
    }

    doc.addEventListener = function(type, callback, options) {
        if (type !== "keydown" || !callback)
            return hook.add.call(this, type, callback, options);

        const c = capture(options);
        let slots = hook.listeners.get(callback);
        let wrapper = slots?.get(c);

        if (!wrapper && !hook.active)
            return hook.add.call(this, type, callback, options);

        if (!wrapper) {
            if (!slots) {
                slots = new Map();
                hook.listeners.set(callback, slots);
            }

            wrapper = function(event) {
                let ev = event;

                if (hook.active && !event.isTrusted) {
                    ev = new Proxy(event, {
                        get(target, prop) {
                            if (prop === "isTrusted") return true;

                            const value = Reflect.get(
                                target, prop, target
                            );

                            return typeof value === "function"
                                ? value.bind(target)
                                : value;
                        }
                    });
                }

                if (typeof callback === "function")
                    return callback.call(this, ev);

                return callback.handleEvent(ev);
            };

            slots.set(c, wrapper);
        }

        return hook.add.call(this, type, wrapper, options);
    };

    doc.removeEventListener = function(type, callback, options) {
        if (type === "keydown" && callback) {
            const c = capture(options);
            const slots = hook.listeners.get(callback);
            const wrapper = slots?.get(c);

            if (wrapper) {
                hook.remove.call(this, type, wrapper, options);
                slots.delete(c);

                if (!slots.size)
                    hook.listeners.delete(callback);
            }
        }

        return hook.remove.call(this, type, callback, options);
    };
}

function unwrapEventListeners() {
    // Keep removal mapping available for React cleanup.
    // Disable synthetic event modification between sessions.
    if (doc.__bbInfPerformanceHook)
        doc.__bbInfPerformanceHook.active = false;
}
`;

        code = marker + "\n" + code;

        await ns.write(backup, original, "w");
        await ns.write(file, code, "w");

        ns.tprint("SUCCESS: Infiltration performance patch installed.");
        ns.tprint("Original backed up to " + backup);
        ns.tprint("Save and reload the game before restarting.");
    } catch (error) {
        ns.tprint("PATCH ABORTED: " + error.message);
        ns.tprint("Original file left unchanged.");
    }
}

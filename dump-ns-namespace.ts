import type { NS } from '@ns';

/** Prints the keys and values of the Netscript namespace, without invoking functions. */
export async function main(ns: NS): Promise<void> {
    const requestedName = ns.args.length > 0 ? String(ns.args[0]) : null;
    const target: unknown = requestedName === null ? ns : Reflect.get(ns, requestedName);
    const targetName = requestedName === null ? 'ns' : `ns.${requestedName}`;

    if ((typeof target !== 'object' || target === null) && typeof target !== 'function') {
        throw new TypeError(`Cannot inspect ${targetName} because it is not an object`);
    }

    // Print all keys.
    ns.tprint(Object.keys(target));

    // Print properties and identify functions, but never invoke them.
    for (const key of Object.keys(target)) {
        const memberName = `${targetName}.${key}`;
        try {
            const member: unknown = Reflect.get(target, key);
            if (typeof member === 'function')
                ns.tprint(`${memberName}(): (function)`);
            else
                ns.tprint(`${memberName}: ${JSON.stringify(member)}`);
        } catch {
            // Ignore members that throw on access.
        }
    }
}

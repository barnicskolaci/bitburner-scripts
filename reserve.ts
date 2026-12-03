import type { NS } from './types/NetscriptDefinitions.js';
import { parseShortNumber } from './helpers.js';

export async function main(ns: NS): Promise<void> {
    const argument = ns.args[0];
    const parsed = argument === undefined ? parseShortNumber()
        : typeof argument === 'string' ? parseShortNumber(argument)
            : Number(argument);
    await Reflect.apply(ns.write, ns, ['reserve.txt', parsed, "w"]);
    ns.tprint(`Set to reserve ${parsed.toLocaleString('en')}`);
}

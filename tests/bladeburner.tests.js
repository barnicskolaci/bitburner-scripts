import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocomplete, main } from '../bladeburner.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

function createNs({ sourceFiles = {}, currentNode = 0, skills = {}, flags = {} } = {}) {
    const files = new Map([['helpers.js', helperSource]]);
    const calls = { queries: [], logs: [], terminal: [], toasts: [], disabled: [] };
    const player = { skills: { strength: 0, defense: 0, dexterity: 0, agility: 0, ...skills }, factions: [] };
    return {
        args: [], pid: 11, files, calls,
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        getScriptName: () => 'bladeburner.js',
        flags: (schema) => ({ ...Object.fromEntries(schema), ...flags }),
        disableLog: (name) => calls.disabled.push(name),
        print: (message) => calls.logs.push(String(message)),
        tprint: (message) => calls.terminal.push(String(message)),
        toast: (message, style) => calls.toasts.push({ message, style }),
        read: (path) => files.get(path) ?? '',
        write(path, contents) { files.set(path, contents); return true; },
        run(path) {
            const script = files.get(path);
            assert.ok(script, `temporary query ${path} was written before launch`);
            const resultPath = script.match(/const f="([^"]+)"/)?.[1];
            const query = script.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1]?.trim();
            assert.ok(resultPath && query, 'temporary query contains a command and result path');
            calls.queries.push(query);
            let result;
            if (query.includes('ns.ps(')) result = [];
            else if (query.includes('getOwnedSourceFiles()')) result = sourceFiles;
            else if (query.includes('ns.getResetInfo()')) result = { currentNode, lastNodeReset: 0, lastAugReset: 0 };
            else if (query.includes('ns.getPlayer()')) result = player;
            else if (query.includes('ns.bladeburner.inBladeburner()')) result = false;
            else assert.fail(`Unexpected Netscript query: ${query}`);
            files.set(resultPath, JSON.stringify(result));
            return 42;
        },
        isRunning: () => false,
        async sleep() {},
    };
}

let autocompleteSchema;
assert.deepEqual(autocomplete({ flags: (schema) => { autocompleteSchema = schema; } }, []), []);
assert.deepEqual(autocompleteSchema.map(([name]) => name), [
    'success-threshold', 'chaos-recovery-threshold', 'max-chaos', 'toast-upgrades', 'toast-operations',
    'toast-relocations', 'low-stamina-pct', 'high-stamina-pct', 'training-limit', 'update-interval',
    'ignore-busy-status', 'allow-raiding-highest-pop-city', 'reserved-action-count', 'disable-spending-hashes',
]);

const locked = createNs();
await main(locked);
assert.ok(locked.calls.terminal.some((message) => message.includes('need SF7')));
assert.equal(locked.calls.queries.some((query) => query.includes('inBladeburner()')), false);

const nodeEight = createNs({ sourceFiles: { 7: 1 }, currentNode: 8 });
await main(nodeEight);
assert.ok(nodeEight.calls.terminal.some((message) => message.includes('completely disabled in Bitnode 8')));
assert.equal(nodeEight.calls.queries.some((query) => query.includes('inBladeburner()')), false);

const belowJoinThreshold = createNs({ sourceFiles: { 7: 1 }, currentNode: 0 });
await main(belowJoinThreshold);
assert.ok(belowJoinThreshold.calls.terminal.some((message) => message.includes('physical stats must reach 100')));
assert.ok(belowJoinThreshold.calls.queries.some((query) => query.includes('inBladeburner()')));
assert.equal(belowJoinThreshold.calls.queries.some((query) => query.includes('joinBladeburnerDivision()')), false);

console.log('Bladeburner autocomplete, SF7/BitNode gates, and physical-stat join checks passed');

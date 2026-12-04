import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocomplete, main } from '../gangs.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

function createNs({ sourceFiles = {} } = {}) {
    const files = new Map([['helpers.js', helperSource]]);
    const calls = { queries: [], logs: [] };
    return {
        args: [], pid: 7, files, calls,
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        getScriptName: () => 'gangs.js',
        flags: (schema) => Object.fromEntries(schema),
        disableLog() {},
        print: (message) => calls.logs.push(String(message)),
        tprint: (message) => calls.logs.push(String(message)),
        toast() {},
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
            else assert.fail(`Unexpected Netscript query before the SF2 gate: ${query}`);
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
    'training-percentage', 'no-training', 'no-auto-ascending', 'ascend-multi-threshold',
    'ascend-multi-threshold-spacing', 'min-training-ticks', 'reserve', 'augmentations-budget',
    'equipment-budget', 'money-focus', 'reputation-focus',
]);
assert.deepEqual(autocompleteSchema, [
    ['training-percentage', 0.05], ['no-training', false], ['no-auto-ascending', false],
    ['ascend-multi-threshold', 1.05], ['ascend-multi-threshold-spacing', 0.05],
    ['min-training-ticks', 10], ['reserve', null], ['augmentations-budget', null],
    ['equipment-budget', null], ['money-focus', false], ['reputation-focus', false],
]);

const locked = createNs();
await main(locked);
assert.ok(locked.calls.logs.some((message) => message.includes('no yet unlocked gangs')));
assert.equal(locked.calls.queries.some((query) => query.includes('ns.gang.')), false);

console.log('Gang autocomplete and SF2 startup gate checks passed');

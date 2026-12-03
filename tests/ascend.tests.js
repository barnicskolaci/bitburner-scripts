import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { main } from '../ascend.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');
const files = new Map();
const queries = [];
const runs = [];
const printed = [];
const ns = {
    args: [],
    pid: 1,
    ui: { getGameInfo: () => ({ versionNumber: 44 }) },
    getScriptName: () => 'ascend.js',
    read: path => path === 'helpers.js' ? helperSource : files.get(path) ?? '',
    write: async (path, contents) => { files.set(path, contents); return true; },
    flags: schema => Object.assign(Object.fromEntries(schema), { _: [] }),
    disableLog: () => {},
    print: message => printed.push(message),
    tprint: message => printed.push(message),
    toast: () => {},
    run: scriptPath => {
        runs.push(scriptPath);
        const script = files.get(scriptPath);
        assert.ok(script, `temporary command ${scriptPath} was written before run`);
        const command = script.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1] ?? '';
        queries.push(command);
        const resultPath = script.match(/const f="([^"]+)"/)?.[1];
        assert.ok(resultPath, 'temporary command includes its result path');
        const result = command.includes('ns.singularity.getOwnedSourceFiles()') ? []
            : command.includes('ns.getResetInfo()') ? { currentNode: 1, lastNodeReset: 0, lastAugReset: 0 }
                : assert.fail(`unexpected source-file safety query: ${command}`);
        files.set(resultPath, JSON.stringify(result));
        return 42;
    },
    isRunning: () => false,
    sleep: async () => { assert.fail('augmentation automation must not sleep without SF4'); },
};

await main(ns);

assert.ok(printed.some(message => message.includes('unlocked singularity access (SF4)')));
assert.equal(queries.some(command => command.includes('ns.singularity.installAugmentations')), false);
assert.equal(queries.some(command => command.includes('getOwnedSourceFiles')), true, JSON.stringify({ runs, queries }));
console.log('1 ascend singularity-access safety check passed');

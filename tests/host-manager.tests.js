import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { main } from '../host-manager.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');
const files = new Map();
const printed = [];
const evaluated = [];

const ns = {
    args: [],
    pid: 1,
    getScriptName: () => 'host-manager.js',
    getResetInfo: () => ({ currentNode: 1, lastNodeReset: 0, lastAugReset: 0 }),
    ui: { getGameInfo: () => ({ versionNumber: 44 }) },
    read: path => path === 'helpers.js' ? helperSource : files.get(path) ?? '',
    write: async (path, contents) => { files.set(path, contents); return true; },
    flags: schema => Object.assign(Object.fromEntries(schema), { _: [] }),
    disableLog: () => {},
    print: message => { printed.push(message); },
    tprint: () => {},
    run: scriptPath => {
        const script = files.get(scriptPath);
        assert.ok(script, `temporary command ${scriptPath} was written before run`);
        const command = script.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1] ?? '';
        evaluated.push(command);
        const resultPath = script.match(/const f="([^"]+)"/)?.[1];
        assert.ok(resultPath, 'temporary command includes its result path');
        const result = command.includes('ns.ps(') ? []
            : command.includes('ns.cloud.getServerLimit()') ? 0
                : assert.fail(`unexpected command in zero-server-limit scenario: ${command}`);
        files.set(resultPath, JSON.stringify(result));
        return 42;
    },
    isRunning: () => false,
    sleep: async () => {},
};

await main(ns);

assert.ok(evaluated.some(command => command.includes('ns.cloud.getServerLimit()')));
assert.equal(evaluated.some(command => command.includes('ns.cloud.getRamLimit()')), false,
    'host manager exits before querying RAM limits when server purchasing is disabled');
assert.ok(printed.some(message => message.includes('Shutting down due to host purchasing being disabled')));
console.log('1 host manager disabled-purchasing check passed');

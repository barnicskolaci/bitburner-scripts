import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocomplete, main, playerGymStat, playerStudiesHacking } from '../sleeve.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

function createNs() {
    const files = new Map();
    const calls = { commands: [], warnings: [], sleeps: [] };
    return {
        calls,
        args: [],
        pid: 17,
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        disableLog: () => {},
        getScriptName: () => 'sleeve.js',
        getHostname: () => 'home',
        flags: schema => Object.fromEntries(schema),
        read: path => path === 'helpers.js' ? helperSource : files.get(path) ?? '',
        async write(path, contents) { files.set(path, contents); return true; },
        run: (scriptPath, _options, ...args) => {
            const script = files.get(scriptPath);
            const resultPath = script?.match(/const f="([^"]+)"/)?.[1];
            const expression = script?.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1];
            assert.ok(resultPath && expression, 'temporary helper has a query and result path');
            const result = expression.includes('ns.ps(') ? []
                : expression.includes('getOwnedSourceFiles()') ? {}
                    : expression.includes('ns.getResetInfo()') ? { currentNode: 1 }
                        : assert.fail(`unexpected startup query: ${expression}`);
            calls.commands.push({ expression, args });
            files.set(resultPath, JSON.stringify(result));
            return 19;
        },
        isRunning: () => false,
        sleep: async duration => { calls.sleeps.push(duration); },
        print: () => {},
        tprint: message => calls.warnings.push(message),
        toast: () => {},
    };
}

let schemaLength = 0;
assert.deepEqual(autocomplete({ flags: schema => { schemaLength = schema.length; } }, []), []);
assert.equal(schemaLength, 24, 'sleeve manager retains its current flag schema');

const noSleeveAccess = createNs();
await main(noSleeveAccess);
assert.deepEqual(noSleeveAccess.calls.warnings, ['WARNING: You cannot run sleeve.js until you do BN10.']);
assert.ok(noSleeveAccess.calls.commands.every(({ expression }) =>
    expression.includes('ns.ps(') || expression.includes('getOwnedSourceFiles()') || expression === 'ns.getResetInfo()'));
assert.deepEqual(noSleeveAccess.calls.sleeps, [], 'no game loop starts without BN10/SF10 access');

assert.equal(playerGymStat({ type: 'CLASS', classType: 'agi' }), 'agi', 'player gym workout is mirrored by sleeves');
assert.equal(playerGymStat({ type: 'CLASS', classType: 'Strength' }), 'str');
assert.equal(playerGymStat({ type: 'CLASS', classType: 'Algorithms' }), null, 'university study is not gym training');
assert.equal(playerGymStat({ type: 'FACTION' }), null);
assert.equal(playerGymStat(null), null);
assert.equal(playerStudiesHacking({ type: 'CLASS', classType: 'Algorithms' }), true, 'hacking study is mirrored by sleeves');
assert.equal(playerStudiesHacking({ type: 'CLASS', classType: 'Leadership' }), false);
assert.equal(playerStudiesHacking({ type: 'CLASS', classType: 'agi' }), false);
assert.equal(playerStudiesHacking(null), false);

console.log('3 sleeve manager argument, BN10-access and gym-mirroring checks passed');

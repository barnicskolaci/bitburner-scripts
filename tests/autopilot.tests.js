import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocomplete, main } from '../autopilot.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');
const autopilotSource = readFileSync(new URL('../autopilot.js', import.meta.url), 'utf8');

function createNs() {
    const files = new Map([['helpers.js', helperSource], ['autopilot.js', autopilotSource]]);
    const calls = { flags: [], logs: [], ramOverrides: [], otherApi: [] };
    return {
        args: ['--unknown-option'], pid: 31, files, calls,
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        getScriptName: () => 'autopilot.js',
        flags: (schema) => { calls.flags.push(schema); throw new Error('Unknown option: --unknown-option'); },
        ramOverride: (ram) => calls.ramOverrides.push(ram),
        disableLog() {},
        print: (message) => calls.logs.push(String(message)),
        tprint: (message) => calls.logs.push(String(message)),
        toast() {},
        read: (path) => files.get(path) ?? '',
        write(path, contents) { files.set(path, contents); return true; },
        run() { calls.otherApi.push('run'); throw new Error('invalid arguments must stop before launching scripts'); },
        exec() { calls.otherApi.push('exec'); throw new Error('invalid arguments must stop before launching scripts'); },
        ps() { calls.otherApi.push('ps'); throw new Error('invalid arguments must stop before process inspection'); },
        async sleep() { calls.otherApi.push('sleep'); },
    };
}

let completionScripts;
assert.deepEqual(autocomplete({
    flags: () => {},
    scripts: ['autopilot.js', 'daemon.js'],
}, ['--on-completion-script', '']), ['autopilot.js', 'daemon.js']);
assert.deepEqual(autocomplete({ flags: (schema) => { completionScripts = schema; }, scripts: [] }, []), []);
assert.ok(completionScripts.some(([name]) => name === 'next-bn'));

const invalid = createNs();
await main(invalid);
assert.deepEqual(invalid.calls.ramOverrides, [4.2], 'autopilot reserves its existing startup RAM budget before parsing flags');
assert.equal(invalid.calls.flags.length, 1);
const flagDefaults = Object.fromEntries(invalid.calls.flags[0]);
assert.equal(flagDefaults['next-bn'], 0, 'the default next BitNode remains the existing BitNode order');
assert.equal(flagDefaults['install-at-aug-count'], 6, 'the base augmentation install threshold is preserved');
assert.equal(flagDefaults['install-at-aug-plus-nf-count'], 10, 'the NeuroFlux-inclusive install threshold is preserved');
assert.deepEqual(flagDefaults['install-for-augs'], ['The Red Pill'], 'the Red Pill remains an explicit install target');
assert.equal(flagDefaults['disable-auto-destroy-bn'], false, 'automatic BitNode completion stays enabled by default');
assert.equal(flagDefaults['disable-opportunistic-soa'], false, 'opportunistic Shadows of Anarchy purchases stay enabled by default');
assert.equal(flagDefaults['cross-city-background-training'], true, 'background training remains enabled by default');
assert.deepEqual(invalid.calls.otherApi, [], 'invalid arguments stop before process inspection and child launches');

console.log('Autopilot autocomplete, startup RAM override, and invalid-argument exit checks passed');

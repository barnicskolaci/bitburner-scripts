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

const lowRam = createNs();
let handoff;
lowRam.args = [];
lowRam.flags = (schema) => { lowRam.calls.flags.push(schema); return Object.fromEntries(schema); };
lowRam.ps = () => [];
lowRam.getServerMaxRam = () => 8;
lowRam.getResetInfo = () => ({ currentNode: 1, lastAugReset: 100, lastNodeReset: 100, ownedAugs: new Map() });
lowRam.getServerMoneyAvailable = () => 1000;
lowRam.getMoneySources = () => ({ sinceInstall: { casino: 0 } });
lowRam.run = (...args) => { handoff = args; return 47; };
await main(lowRam);
assert.ok(!lowRam.calls.logs.some(line => line.includes('previously enabled the flag')), 'disabled flags must not be reported as enabled');
assert.deepEqual(handoff, [
    'spawn-handoff.js',
    { threads: 1, ramOverride: 3.6, temporary: true },
    'casino.js',
    JSON.stringify(['--game', 'roulette', '--bootstrap-seed', '--kill-all-scripts', true, '--on-completion-script', 'autopilot.js']),
], '8GB startup hands off to the casino before any infiltration');
assert.equal(lowRam.files.has('/Temp/autopilot-pre-casino-infiltration.txt'), false);
assert.deepEqual(lowRam.calls.ramOverrides, [4.2], 'the low-RAM handoff occurs before the 6.4GB startup override');

console.log('Autopilot autocomplete, startup RAM override, invalid-argument exit, and low-RAM casino handoff checks passed');

const postCasino = createNs();
postCasino.args = [];
postCasino.flags = (schema) => Object.fromEntries(schema);
postCasino.ps = () => [];
postCasino.getServerMaxRam = () => 8;
postCasino.getResetInfo = lowRam.getResetInfo;
postCasino.getServerMoneyAvailable = () => 1e9;
postCasino.getMoneySources = () => ({ sinceInstall: { casino: 1e9 } });
postCasino.files.set('/Temp/autopilot-casino-complete.txt', JSON.stringify({ lastAugReset: 100, currentNode: 1, reason: 'earnings-limit' }));
let postHandoff;
postCasino.run = (...args) => { postHandoff = args; return 48; };
await main(postCasino);
assert.deepEqual(postHandoff, [
    'spawn-handoff.js',
    { threads: 1, ramOverride: 3.6, temporary: true },
    'infiltration-runner.js',
    JSON.stringify(['--city', 'Sector-12', '--company', 'MegaCorp', '--cash', '--allow-travel',
        '--result-file', '/Temp/autopilot-post-casino-infiltration-result.txt', '--on-completion-script', 'autopilot.js',
        '--on-completion-script-args', '[]']),
], 'after casino completion, hand off to MegaCorp with travel enabled');
assert.equal(JSON.parse(postCasino.files.get('/Temp/autopilot-post-casino-infiltration.txt')).lastAugReset, 100);

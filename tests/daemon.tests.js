import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocomplete, main } from '../daemon.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

function createNs(args = ['--unknown-option']) {
    const files = new Map([['helpers.js', helperSource]]);
    const calls = { flags: [], api: [], logs: [] };
    return {
        args, pid: 23, files, calls,
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        getScriptName: () => 'daemon.js',
        flags: (schema) => { calls.flags.push(schema); throw new Error('Unrecognized option: --unknown-option'); },
        print: (message) => calls.logs.push(String(message)),
        tprint: (message) => calls.logs.push(String(message)),
        toast() {},
        disableLog() {},
        read: (path) => path === 'daemon.js' ? 'const argsSchema = [];\n' : files.get(path) ?? '',
        write(path, contents) { files.set(path, contents); return true; },
        run() { calls.api.push('run'); throw new Error('invalid configuration must stop before launching scripts'); },
        exec() { calls.api.push('exec'); throw new Error('invalid configuration must stop before launching scripts'); },
        ps() { calls.api.push('ps'); throw new Error('invalid configuration must stop before process inspection'); },
        async sleep() { calls.api.push('sleep'); },
    };
}

let completionScripts;
const schema = autocomplete({
    flags: (entries) => { completionScripts = entries; },
    scripts: ['hack.js', 'daemon.js'],
}, ['--run-script', '']);
assert.deepEqual(schema, ['hack.js', 'daemon.js']);
assert.ok(completionScripts.some(([name]) => name === 'reserved-ram'));
assert.ok(completionScripts.some(([name]) => name === 'money-focus-min-batches'));

const invalid = createNs();
await main(invalid);
assert.equal(invalid.calls.flags.length, 1, 'daemon parses the shared startup flags once');
const flagDefaults = Object.fromEntries(invalid.calls.flags[0]);
assert.equal(flagDefaults['reserved-ram'], 32, 'the daemon keeps its existing home RAM reserve');
assert.equal(flagDefaults['double-reserve-threshold'], 512, 'the reserve still doubles at the existing RAM threshold');
assert.equal(flagDefaults['money-focus-min-batches'], 400, 'money-focus keeps its stabilized minimum batch count');
assert.equal(flagDefaults['money-focus-initial-batches'], 400, 'money-focus keeps its bounded initial batch count');
assert.equal(flagDefaults['autopilot-mode'], false, 'daemon ownership stays opt-in');
assert.equal(flagDefaults['looping-mode'], false, 'perpetual scheduling stays opt-in');
assert.equal(flagDefaults['run-once'], false, 'the ordinary loop remains the default');
assert.deepEqual(invalid.calls.api, [], 'invalid arguments stop before process inspection or script launches');
assert.ok(invalid.calls.logs.some((message) => message.includes('daemon.js possible arguments')));

const lowRam = createNs(['--cycle-timing-delay', '250', '--money-focus-min-batches', '300']);
let bootstrap;
lowRam.flags = (entries) => {
    lowRam.calls.flags.push(entries);
    return Object.fromEntries(entries);
};
lowRam.ps = (server) => { lowRam.calls.api.push(`ps:${server}`); return []; };
lowRam.getServerMaxRam = (server) => { lowRam.calls.api.push(`max-ram:${server}`); return 8; };
lowRam.spawn = (...args) => { bootstrap = args; return 31; };
await main(lowRam);
assert.deepEqual(bootstrap, [
    'hack.js',
    { threads: 1, spawnDelay: 100 },
    '--cycle-timing-delay', '250',
    '--money-focus-min-batches', '300',
    '--reserved-ram', 8,
    '--double-reserve-threshold', Number.MAX_SAFE_INTEGER,
    '--no-tail-windows',
], 'an 8GB home bootstraps the hack runner with forwarded options and a full-RAM reserve');
assert.deepEqual(lowRam.calls.api, ['ps:home', 'max-ram:home', 'max-ram:home', 'max-ram:home']);
assert.equal(lowRam.calls.api.some((call) => ['run', 'exec'].includes(call)), false, 'the low-RAM path starts before temporary helper use');

console.log('Daemon autocomplete, startup flags, invalid-configuration exit, and low-RAM bootstrap checks passed');

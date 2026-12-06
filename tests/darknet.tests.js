import assert from 'node:assert/strict';
import { main } from '../darknet.js';

function createNs({ flags = {}, dnet = undefined, files = [] } = {}) {
  const output = { disabled: [], prints: [], terminal: [], fileChecks: [], darknetChecks: [], sleeps: [] };
  const defaults = {
    worker: 'darknet-worker.js',
    'phishing-worker': 'darknet-phishing.js',
    'migration-worker': 'darknet-migration.js',
    'stock-worker': 'darknet-stock.js',
    'storm-worker': 'darknet-storm.js',
    stasis: 'stasis.js',
    interval: 30000,
    'migration-interval': 60000,
    'stock-promotion-interval': 60000,
    'promote-stock': '',
    'disable-migration': false,
    'disable-stock-promotion': false,
    'legacy-resource-allocation': false,
    'no-tail-windows': false,
    'verbose-terminal': false,
    help: false,
  };
  return {
    output,
    flags: () => ({ ...defaults, ...flags }),
    getScriptName: () => 'darknet.js',
    disableLog: (value) => output.disabled.push(value),
    print: (message) => output.prints.push(message),
    tprint: (message) => output.terminal.push(message),
    fileExists(path, host) {
      output.fileChecks.push([path, host]);
      return files.includes(path);
    },
    dnet,
    written: {},
    read(path) { return this.written[path] ?? ''; },
    write(path, data) { this.written[path] = String(data); },
    async sleep(ms) { output.sleeps.push(ms); },
  };
}

const help = createNs({ flags: { help: true } });
await main(help);
assert.equal(help.output.terminal.length, 1);
assert.ok(help.output.terminal[0].includes('Usage: run darknet.js'));
assert.deepEqual(help.output.fileChecks, [], 'help exits before checking Darknet availability');

const unavailable = createNs({ flags: { 'no-tail-windows': true, 'verbose-terminal': true } });
await main(unavailable);
assert.deepEqual(unavailable.output.disabled, ['ALL']);
assert.deepEqual(unavailable.output.terminal, [
  'INFO: ns.dnet is unavailable. Buy TOR + DarkscapeNavigator.exe before running darknet automation.',
]);

const locked = createNs({ dnet: {}, flags: { 'verbose-terminal': false } });
await main(locked);
assert.equal(locked.output.prints[0], 'INFO: Darknet is not unlocked yet. Buy TOR + DarkscapeNavigator.exe before running darknet automation.');
assert.deepEqual(locked.output.fileChecks, [['DarkscapeNavigator.exe', 'home']]);

const checkedDarknetHosts = [];
const noServer = createNs({
  dnet: { isDarknetServer: (host) => { checkedDarknetHosts.push(host); return false; } },
  files: ['DarkscapeNavigator.exe'],
});
await main(noServer);
assert.deepEqual(checkedDarknetHosts, ['darkweb']);
// The loop samples karma telemetry before the unlock check; this mock has no reset-info API.
assert.deepEqual(noServer.output.prints, [
  'INFO: Darknet scripts changed; refresh generation 1 -> 2.',
  'WARN: Darknet karma telemetry unavailable: ns.getResetInfo is not a function',
  'INFO: Darknet is not unlocked yet. Buy DarkscapeNavigator.exe and rerun.',
]);
assert.deepEqual(noServer.output.sleeps, [], 'the locked darknet exits without polling');
assert.equal(noServer.written['refresh-generation.txt'], '2', 'a first run records the code signature and bumps the refresh generation');

// Same code on the next start: the generation stays.
const again = createNs({ dnet: { isDarknetServer: () => false }, files: ['DarkscapeNavigator.exe'] });
again.written = { ...noServer.written };
await main(again);
assert.equal(again.written['refresh-generation.txt'], '2', 'unchanged darknet scripts keep the refresh generation');
assert.ok(!again.output.prints.some(line => line.includes('refresh generation')));

// A changed worker on home bumps it again, so running darknet workers get replaced.
const changed = createNs({ dnet: { isDarknetServer: () => false }, files: ['DarkscapeNavigator.exe'] });
changed.written = { ...noServer.written, 'darknet-worker.js': 'new code' };
await main(changed);
assert.equal(changed.written['refresh-generation.txt'], '3', 'changed darknet scripts bump the refresh generation');

// darknet.js itself replaced while running: it respawns instead of continuing with the old code.
let reads = 0;
const spawned = [];
const updated = createNs({ dnet: { isDarknetServer: () => true }, files: ['DarkscapeNavigator.exe'] });
updated.read = path => path === 'darknet.js' ? (reads++ === 0 ? 'old' : 'new') : (updated.written[path] ?? '');
updated.args = ['--no-tail-windows'];
updated.spawn = (script, options, ...args) => spawned.push([script, args]);
await main(updated);
assert.deepEqual(spawned, [['darknet.js', ['--no-tail-windows']]], 'an updated darknet.js restarts itself with the same arguments');

console.log('darknet help, API/executable gates, and locked-server exit checks passed');

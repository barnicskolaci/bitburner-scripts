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
    read: () => '',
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
  'WARN: Darknet karma telemetry unavailable: ns.getResetInfo is not a function',
  'INFO: Darknet is not unlocked yet. Buy DarkscapeNavigator.exe and rerun.',
]);
assert.deepEqual(noServer.output.sleeps, [], 'the locked darknet exits without polling');

console.log('darknet help, API/executable gates, and locked-server exit checks passed');

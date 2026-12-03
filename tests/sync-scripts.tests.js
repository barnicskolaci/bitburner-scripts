import assert from 'node:assert/strict';
import { main } from '../sync-scripts.js';

function createNs({ homeFiles, remoteFiles, processes = {} }) {
  const output = { disabledLogs: [], scans: [], copies: [], writes: [], kills: [], executions: [], sleeps: [], prints: [] };
  const home = new Map(Object.entries(homeFiles));
  const remotes = new Map(Object.entries(remoteFiles).map(([host, files]) => [host, new Map(Object.entries(files))]));
  return {
    output,
    disableLog: (log) => output.disabledLogs.push(log),
    print: (message) => output.prints.push(message),
    scan(host) { output.scans.push(host); return ({ home: ['n1'], n1: ['home', 'n2'], n2: ['n1'] })[host] ?? []; },
    ls(host) { return host === 'home' ? [...home.keys()] : [...(remotes.get(host)?.keys() ?? [])]; },
    read: (path) => home.get(path) ?? '',
    async scp(path, destination, source = 'home') {
      output.copies.push({ path, destination, source });
      if (destination === 'home') home.set(path, remotes.get(source)?.get(path) ?? '');
      else if (source === 'home') remotes.get(destination)?.set(path, home.get(path) ?? '');
      return true;
    },
    async write(path, contents, mode) {
      output.writes.push({ path, contents, mode });
      home.set(path, contents);
      return true;
    },
    ps(host) { return processes[host] ?? []; },
    kill(pid) { output.kills.push(pid); return true; },
    exec(...args) { output.executions.push(args); return 1; },
    async sleep(ms) { output.sleeps.push(ms); },
  };
}

const ns = createNs({
  homeFiles: { 'worker.js': 'current' },
  remoteFiles: {
    n1: { 'worker.js': 'current' },
    n2: { 'worker.js': 'old' },
  },
  processes: {
    n2: [{ filename: 'worker.js', pid: 42, threads: 3, args: ['--mode', 'fast'] }],
  },
});
await main(ns);

assert.deepEqual(ns.output.disabledLogs, ['scan', 'scp']);
assert.ok(ns.output.scans.includes('home') && ns.output.scans.includes('n1') && ns.output.scans.includes('n2'),
  'the recursive scan finds each reachable server');
assert.ok(ns.output.copies.some(({ path, destination, source }) => path === 'worker.js' && destination === 'home' && source === 'n2'));
assert.ok(ns.output.copies.some(({ path, destination, source }) => path === 'worker.js' && destination === 'n2' && source === 'home'));
assert.deepEqual(ns.output.writes, [{ path: 'worker.js', contents: 'current', mode: 'w' }]);
assert.deepEqual(ns.output.kills, [42]);
assert.deepEqual(ns.output.executions, [['worker.js', 'n2', 3, '--mode', 'fast']]);
assert.deepEqual(ns.output.sleeps, [], 'the default one-shot mode does not poll');

console.log('sync-scripts server discovery, comparison, update, and restart checks passed');

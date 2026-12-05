import assert from 'node:assert/strict';
import { main, normalizeParallelism } from '../git-pull.js';
assert.equal(normalizeParallelism(-1), 1); assert.equal(normalizeParallelism(100), 16);
const base = { github: 'u', repository: 'r', branch: 'b', download: ['a.js', 'b.js', 'c.js', 'local.config.txt'], 'new-file': [], subfolder: '', extension: ['.js', '.txt'], 'omit-folder': ['Temp/'], 'status-file': '/Temp/result.txt', 'strict-listing': false, 'skip-cleanup': true, 'preserve-config': true, parallel: 2 };
const disk = new Map([['local.config.txt', 'keep']]), downloads = [], statuses = [], runs = [];
let active = 0, max = 0;
const ns = { pid: 4, flags: () => ({ ...base }), getScriptName: () => 'git-pull.js', fileExists: name => disk.has(name), read: name => disk.get(name) ?? '',
  write: async (name, value) => { disk.set(name, value); if (name === '/Temp/result.txt') statuses.push(JSON.parse(value)); }, print() {}, tprint() {}, run: name => runs.push(name),
  wget: async (_url, name) => { downloads.push(name); active++; max = Math.max(max, active); await Promise.resolve(); active--; return true; },
};
await main(ns);
assert.deepEqual(downloads, ['a.js', 'b.js', 'c.js']); assert.equal(max, 2); assert.equal(statuses[0].ok, false); assert.equal(statuses.at(-1).ok, true); assert.deepEqual(runs, []); assert.equal(disk.get('local.config.txt'), 'keep');
ns.wget = async () => false;
await main(ns);
assert.equal(statuses.at(-1).ok, false, 'failed downloads leave updating status rather than reporting success');
assert.deepEqual(runs, []);
const originalFetch = globalThis.fetch;
try {
  base.download = []; base['strict-listing'] = true;
  ns.wget = async (_url, name) => { downloads.push(name); return true; };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ truncated: false, tree: [
    { type: 'blob', path: 'autopilot.js' }, { type: 'blob', path: 'Temp/no.js' }, { type: 'blob', path: 'benchmark-local.txt' },
  ] }) });
  downloads.length = 0;
  await main(ns);
  assert.deepEqual(downloads, ['autopilot.js']);
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ truncated: false, tree: [] }) });
  await assert.rejects(main(ns), /Incomplete repository listing/);
} finally { globalThis.fetch = originalFetch; }
console.log('Updater batching, status, config preservation, listing and failure checks passed');

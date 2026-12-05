import assert from 'node:assert/strict';
import { main } from '../refresh.js';

const calls = [];
const files = new Map();
const ns = {
  args: ['--branch', 'typescript-migration'],
  pid: 1,
  getHostname: () => 'home',
  ps: () => [{ pid: 2, filename: 'autopilot.js', args: ['--verbose'] }],
  read: file => files.get(file) ?? '',
  write: async (file, value) => { files.set(file, value); },
  tprint: () => {},
  kill: () => {},
  killall: () => {},
  scan: () => [],
  fileExists: () => false,
  wget: async (url, file) => { calls.push(['wget', url, file]); return true; },
  rm: file => files.delete(file),
  run: (file, ...args) => {
    calls.push(['run', file, ...args]);
    files.set('/Temp/refresh-pull-status.txt', JSON.stringify({ ok: true, pid: 5, updated: ['autopilot.js'] }));
    return 5;
  },
  isRunning: () => false,
  spawn: (...args) => calls.push(['spawn', ...args]),
};
await main(ns);
assert.match(calls.find(call => call[0] === 'wget')[1], /\/typescript-migration\/git-pull\.js\?/);
assert.ok(calls.find(call => call[0] === 'run').includes('typescript-migration'));
assert.deepEqual(calls.find(call => call[0] === 'spawn').slice(1), ['autopilot.js', {threads: 1, spawnDelay: 100}, '--verbose']);
console.log('Branch refresh downloads the selected branch and preserves autopilot arguments.');

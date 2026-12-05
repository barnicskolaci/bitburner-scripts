import assert from 'node:assert/strict';
import { autocomplete, main } from '../hack.js';

const captured = [];
assert.deepEqual(autocomplete({ flags: schema => captured.push(schema) }, []), []);
assert.deepEqual(captured[0].map(([name]) => name), [
  'disable-hybrid-rolling',
  'disable-hybrid-allocation',
  'xp-only',
  'money-focus',
  'initial-study-time',
  'initial-hack-xp-time',
  'money-focus-max-loop-time',
  'money-focus-cycle-window-multiplier',
  'money-focus-min-batches',
  'money-focus-initial-batches',
  'money-focus-max-top-up-batches-per-target',
  'money-focus-spare-xp-utilization',
  'disable-stock-influence',
  'preserve-hacknet-servers',
  'reserved-ram',
  'double-reserve-threshold',
  'initial-max-targets',
  'cycle-timing-delay',
  'money-focus-cycle-timing-delay',
  'queue-delay',
  'money-focus-queue-delay',
  'recovery-thread-padding',
  'max-batches',
  'money-focus-max-batches',
  'max-steal-percentage',
  'money-focus-max-steal-percentage',
  'looping-mode',
  'i',
  'silent-misfires',
  'no-tail-windows',
  'hack-only',
  'verbose',
  'run-once',
]);

{
  const files = new Map();
  const kills = [];
  const messages = [];
  const stop = new Error('stop after duplicate-daemon cleanup');
  let processes = [
    { filename: 'hack.js', pid: 10, args: ['--old-options'] },
    { filename: 'hack.js', pid: 20, args: [] },
  ];
  const ns = {
    args: [],
    pid: 20,
    flags: schema => Object.fromEntries(schema),
    getScriptName: () => 'hack.js',
    disableLog: () => {},
    print: message => messages.push(String(message)),
    tprint: message => messages.push(String(message)),
    toast: () => {},
    read: path => files.get(path) ?? '',
    write: (path, contents) => { files.set(path, String(contents)); },
    ps: () => processes,
    kill: pid => {
      kills.push(pid);
      processes = processes.filter(process => process.pid !== pid);
    },
    exec: (_scriptPath, _host, _options, ...pids) => {
      for (const pid of pids) ns.kill(pid);
      return 23;
    },
    sleep: async () => { throw stop; },
    ui: { getGameInfo: () => ({ versionNumber: 44 }) },
  };

  await assert.rejects(main(ns), error => error === stop);
  assert.deepEqual(kills, [10], 'startup stops the older home daemon before initializing the scheduler');
  assert.equal(processes.some(process => process.pid === 20), true, 'the current process remains running');
}

console.log('Hacking scheduler option schema, autocomplete, and duplicate-daemon startup checks passed');

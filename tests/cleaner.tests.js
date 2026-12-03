import assert from 'node:assert/strict';
import { main } from '../cleaner.js';

function createNs({ args = [], files: initialFiles = {}, hosts = { home: ['n1'], n1: ['home'] }, processes = {}, scriptName = 'cleaner.js', onPs } = {}) {
  const files = new Map(Object.entries(initialFiles));
  const calls = { events: [], logs: [], terminal: [], removals: [] };
  let psCalls = 0;
  return {
    files,
    calls,
    args,
    disableLog: () => {},
    getHostname: () => 'home',
    getScriptName: () => scriptName,
    scan: host => hosts[host] ?? [],
    ps: host => {
      const result = onPs ? onPs(host, psCalls++) : processes[host] ?? [];
      return result;
    },
    ls: (_host, suffix) => [...files.keys()].filter(name => name.endsWith(suffix)),
    read: path => files.get(path) ?? '',
    fileExists: path => files.has(path),
    async write(path, contents) {
      calls.events.push(['write', path]);
      files.set(path, contents);
      return true;
    },
    rm(path) {
      calls.events.push(['rm', path]);
      calls.removals.push(path);
      return files.delete(path);
    },
    print: message => calls.logs.push(message),
    tprint: message => calls.terminal.push(message),
  };
}

const audit = createNs({
  files: {
    'auto-cloud.js': 'retired but referenced',
    'cloud-auto.js': 'retired but running',
    'patch-reset.js': 'retired and unused',
    'keep.js': 'import "auto-cloud.js"',
    'cleaner.js': 'current cleaner',
  },
  processes: { n1: [{ filename: 'cloud-auto.js' }] },
});
await main(audit);
assert.deepEqual(audit.calls.removals, []);
assert.ok(audit.calls.logs.some(line => line.includes('CANDIDATE patch-reset.js')));
assert.ok(!audit.calls.logs.some(line => line.includes('CANDIDATE auto-cloud.js')));
assert.ok(!audit.calls.logs.some(line => line.includes('CANDIDATE cloud-auto.js')));
assert.ok(audit.calls.logs.some(line => line.includes('AUDIT ONLY')));

const restore = createNs({
  args: ['--restore', 'cleaner-backup-prior.txt'],
  files: {
    'cleaner-backup-prior.txt': JSON.stringify({ version: 1, files: [
      { name: 'old.js', source: 'restored source' },
      { name: 'already.js', source: 'leave existing file' },
      { name: 'bad name.js', source: 'reject path' },
      { name: 'wrong.js', source: 5 },
    ] }),
    'already.js': 'existing source',
  },
});
await main(restore);
assert.equal(restore.files.get('old.js'), 'restored source');
assert.equal(restore.files.get('already.js'), 'existing source');
assert.equal(restore.files.has('bad name.js'), false);
assert.ok(restore.calls.logs.some(line => line.includes('Restored 1 scripts; 1 existing scripts left untouched.')));

const remove = createNs({
  args: ['--delete'],
  files: {
    'auto-cloud.js': 'retired one',
    'cloud-auto.js': 'retired two',
    'dn-agent.js': 'retired three',
    'cleaner.js': 'current cleaner',
  },
  onPs: (_host, call) => call < 2 ? [] : [{ filename: 'cloud-auto.js' }],
});
await main(remove);
assert.deepEqual(remove.calls.removals, ['auto-cloud.js', 'dn-agent.js']);
assert.ok(remove.files.has('cleaner-last-backup.txt'));
const backupName = remove.files.get('cleaner-last-backup.txt');
const backup = JSON.parse(remove.files.get(backupName));
assert.deepEqual(backup.files.map(file => file.name), ['auto-cloud.js', 'cloud-auto.js', 'dn-agent.js']);
assert.ok(remove.calls.events.findIndex(([kind]) => kind === 'write') < remove.calls.events.findIndex(([kind]) => kind === 'rm'));
assert.ok(remove.calls.logs.some(line => line.includes('SKIPPED running cloud-auto.js')));
assert.ok(remove.calls.logs.some(line => line.includes('Finished: 2 deleted, 1 skipped/failed.')));

const wrongHost = createNs({});
wrongHost.getHostname = () => 'n1';
await main(wrongHost);
assert.ok(wrongHost.calls.terminal.some(line => line === '[CLEAN] Run on home.'));
assert.equal(wrongHost.calls.events.length, 0);

console.log('cleaner audit, restore, backup-before-delete, live recheck, and home-only checks passed');

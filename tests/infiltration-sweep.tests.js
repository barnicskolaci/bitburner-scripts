import assert from 'node:assert/strict';
import { main } from '../infiltration-sweep.js';

const SAVE_FILE = 'infiltration-sweep-progress.txt';
const locations = [
  { name: 'SectorCo', city: 'Sector-12' },
  { name: 'AevumCo', city: 'Aevum' },
  { name: 'HardCo', city: 'Chongqing' },
];

function createNs({ flags = {}, saved = { version: 1, completed: [] }, difficulty = { SectorCo: 1.0, AevumCo: 2.0, HardCo: 3.2 }, city = 'Aevum', hostname = 'home' } = {}) {
  const files = new Map([[SAVE_FILE, typeof saved === 'string' ? saved : JSON.stringify(saved)]]);
  const calls = { flags: null, writes: [], terminal: [], logs: [], infiltrations: [] };
  return {
    calls,
    files,
    args: [],
    flags(schema) { calls.flags = schema; return { ...Object.fromEntries(schema), ...flags }; },
    disableLog: () => {},
    getHostname: () => hostname,
    getPlayer: () => ({ city }),
    infiltration: {
      getPossibleLocations: () => locations,
      getInfiltration(name) {
        calls.infiltrations.push(name);
        return { location: locations.find(location => location.name === name), difficulty: difficulty[name] };
      },
    },
    read: path => files.get(path) ?? '',
    async write(path, contents) { files.set(path, contents); calls.writes.push([path, contents]); return true; },
    print: message => calls.logs.push(message),
    tprint: message => calls.terminal.push(message),
  };
}

async function runWithoutUi(ns) {
  const prior = globalThis.window;
  globalThis.window = { document: { querySelectorAll: () => [] } };
  try { await main(ns); }
  finally {
    if (prior === undefined) delete globalThis.window;
    else globalThis.window = prior;
  }
}

const status = createNs({ flags: { status: true }, saved: { version: 1, completed: ['AevumCo', 'UnknownCo'] } });
await runWithoutUi(status);
assert.ok(status.calls.terminal.some(message => message.includes('1/3 companies recorded complete.')));
assert.ok(status.calls.terminal.some(message => message.includes('Completed: AevumCo')));
assert.equal(status.calls.writes.length, 0);

const marked = createNs({ flags: { mark: 'SectorCo, AevumCo' }, saved: { version: 1, completed: ['AevumCo'] } });
await runWithoutUi(marked);
assert.deepEqual(JSON.parse(marked.files.get(SAVE_FILE)).completed, ['AevumCo', 'SectorCo']);
assert.equal(marked.calls.writes.length, 1);

const invalidMark = createNs({ flags: { mark: 'SectorCo, UnknownCo' } });
await runWithoutUi(invalidMark);
assert.equal(invalidMark.calls.writes.length, 0);
assert.ok(invalidMark.calls.terminal.some(message => message.includes('Unknown company name(s): UnknownCo')));

const reset = createNs({ flags: { reset: true }, saved: { version: 1, completed: ['SectorCo'] } });
await runWithoutUi(reset);
assert.deepEqual(JSON.parse(reset.files.get(SAVE_FILE)).completed, []);
assert.ok(reset.calls.terminal.some(message => message.includes('No companies were infiltrated')));

const dryRun = createNs({ flags: { 'dry-run': true, 'max-difficulty': 3.0 } });
await runWithoutUi(dryRun);
const nextLines = dryRun.calls.terminal.filter(message => message.startsWith('NEXT:'));
assert.deepEqual(nextLines.map(message => message.split(' / ')[1]?.split(' (')[0]), ['AevumCo', 'SectorCo']);
assert.ok(dryRun.calls.terminal.some(message => message === 'TOO HARD: HardCo (3.20)'));
assert.equal(dryRun.calls.writes.length, 0);

const malformed = createNs({ saved: '{not-json' });
await assert.rejects(runWithoutUi(malformed), /Progress file is malformed/);

const wrongHost = createNs({ hostname: 'n00dles' });
await runWithoutUi(wrongHost);
assert.deepEqual(wrongHost.calls.terminal, ['SWEEP: Run this script on home.']);

console.log('infiltration sweep status, mark validation, reset, dry-run ordering, malformed progress, and home-only checks passed');

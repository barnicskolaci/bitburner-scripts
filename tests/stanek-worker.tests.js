import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocomplete, main } from '../stanek.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

function createNs({ flags = {}, otherPids = [], fragments = [{ id: 0, x: 2, y: 3, numCharge: 1, highestCharge: 1 }], startPid = 21 } = {}) {
  const files = new Map([['helpers.js', helperSource]]);
  const calls = { queries: [], runs: [], logs: [], toasts: [], sleeps: [], disabledLogs: [] };
  return {
    files,
    calls,
    args: [],
    pid: 11,
    ui: {
      getGameInfo: () => ({ versionNumber: 44 }),
      openTail: () => {}, windowSize: () => [1200, 800], resizeTail: () => {}, moveTail: () => {}, closeTail: () => {},
    },
    flags: schema => ({ ...Object.fromEntries(schema), ...flags }),
    print: message => calls.logs.push(message),
    tprint: message => calls.logs.push(message),
    toast: (message, style) => calls.toasts.push({ message, style }),
    disableLog: name => calls.disabledLogs.push(name),
    getScriptName: () => 'stanek.js',
    getServerMaxRam: host => { calls.runs.push(['max-ram', host]); return 128; },
    getServerUsedRam: host => { calls.runs.push(['used-ram', host]); return 0; },
    read: path => files.get(path) ?? '',
    async write(path, contents) { files.set(path, contents); return true; },
    run(path, options, ...args) {
      if (path === '/Temp/stanek.js.charge.js') {
        calls.runs.push(['charge', options, args]);
        return startPid;
      }
      if (path === 'startup.js' || path === 'completion.js') {
        calls.runs.push([path, options, args]);
        return 22;
      }
      if (path === 'stanek.js.create.js') {
        calls.runs.push(['create-grid', options, args]);
        return 0;
      }
      const source = files.get(path);
      assert.ok(source, `script ${path} was written before launch`);
      const resultPath = source.match(/const f="([^"]+)"/)?.[1];
      const query = source.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1]?.trim();
      assert.ok(resultPath && query, 'temporary helper contains a query and result path');
      calls.queries.push(query);
      let result;
      if (query.includes('ns.ps(')) result = otherPids;
      else if (query.includes('ns.stanek.activeFragments()')) result = fragments;
      else if (query.includes('ns.getHostname()')) result = 'home';
      else if (query.includes('getOwnedSourceFiles()')) result = [];
      else if (query.includes('ns.getResetInfo()')) result = { currentNode: 0 };
      else assert.fail(`Unexpected Netscript query: ${query}`);
      files.set(resultPath, JSON.stringify(result));
      return 23;
    },
    isRunning: () => false,
    async sleep(ms) { calls.sleeps.push(ms); },
  };
}

let autocompleteSchema;
assert.deepEqual(autocomplete({ flags: schema => { autocompleteSchema = schema; } }, []), []);
assert.deepEqual(autocompleteSchema.map(([name]) => name), [
  'reserved-ram', 'reserved-ram-ideal', 'max-charges', 'on-startup-script', 'on-startup-script-args',
  'on-completion-script', 'on-completion-script-args', 'no-tail', 'reputation-threshold',
]);

const duplicate = createNs({ otherPids: [4, 5] });
await main(duplicate);
assert.equal(duplicate.calls.queries.some(query => query.includes('activeFragments')), false);
assert.ok(duplicate.calls.logs.some(message => message.includes('multiple versions')));

const ns = createNs({ flags: {
  'max-charges': 1,
  'no-tail': true,
  'on-startup-script': 'startup.js',
  'on-startup-script-args': ['--before'],
  'on-completion-script': 'completion.js',
  'on-completion-script-args': ['--after'],
} });
await main(ns);
assert.deepEqual(ns.calls.runs.find(([kind]) => kind === 'charge'), ['charge', { threads: 48, temporary: true }, [2, 3]]);
assert.equal(ns.files.get('/Temp/stanek.js.charge.js'), 'export async function main(ns) { await ns.stanek.chargeFragment(ns.args[0], ns.args[1]); }');
const startupIndex = ns.calls.runs.findIndex(([name]) => name === 'startup.js');
const chargeIndex = ns.calls.runs.findIndex(([name]) => name === 'charge');
const completionIndex = ns.calls.runs.findIndex(([name]) => name === 'completion.js');
assert.ok(startupIndex < chargeIndex && chargeIndex < completionIndex, 'startup, charge, and completion retain their order');
assert.deepEqual(ns.calls.runs[startupIndex], ['startup.js', 1, ['--before']]);
assert.deepEqual(ns.calls.runs[completionIndex], ['completion.js', 1, ['--after']]);
assert.ok(ns.calls.logs.some(message => message.includes('All stanek fragments at desired charge 1')));

const emptyGrid = createNs({ fragments: [] });
await main(emptyGrid);
assert.ok(emptyGrid.calls.logs.some(message => message.includes('must manually populate your stanek grid')));
assert.equal(emptyGrid.calls.runs.some(([kind]) => kind === 'charge'), false);

console.log('Stanek worker flags, duplicate admission, RAM sizing, temporary charging, startup/completion order, and empty-grid checks passed');

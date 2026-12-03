import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { main } from '../stanek.js.create.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

function createNs({ flags = {}, activeFragments = [], width = 5, height = 5, node = 0, placeResult = true } = {}) {
  const files = new Map([['helpers.js', helperSource]]);
  const calls = { queries: [], placements: [], logs: [], toasts: [] };
  return {
    calls,
    args: [],
    pid: 8,
    ui: { getGameInfo: () => ({ versionNumber: 44 }) },
    print: message => calls.logs.push(message),
    tprint: message => calls.logs.push(message),
    toast: (message, style) => calls.toasts.push({ message, style }),
    disableLog: () => {},
    getScriptName: () => 'stanek.js.create.js',
    flags: schema => ({ ...Object.fromEntries(schema), ...flags }),
    read: path => files.get(path) ?? '',
    async write(path, contents) { files.set(path, contents); return true; },
    run(path, _options, ...args) {
      const source = files.get(path);
      assert.ok(source, 'the temporary Netscript query was written before launch');
      const resultPath = source.match(/const f="([^"]+)"/)?.[1];
      const query = source.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1]?.trim();
      assert.ok(resultPath && query, 'the temporary query includes its command and result path');
      calls.queries.push(query);
      let result;
      if (query.includes('ns.ps(')) result = [];
      else if (query.includes('ns.stanek.activeFragments()')) result = activeFragments;
      else if (query.includes('ns.stanek.giftHeight()')) result = height;
      else if (query.includes('ns.stanek.giftWidth()')) result = width;
      else if (query.includes('getOwnedSourceFiles()')) result = [];
      else if (query.includes('ns.getResetInfo()')) result = { currentNode: node };
      else if (query.includes('ns.stanek.clearGift()')) result = true;
      else if (query.includes('placeFragment(')) {
        calls.placements.push(JSON.parse(args[0]));
        result = placeResult;
      } else assert.fail(`Unexpected Netscript query: ${query}`);
      files.set(resultPath, JSON.stringify(result));
      return 42;
    },
    isRunning: () => false,
    async sleep() {},
  };
}

const alreadyPlaced = createNs({ activeFragments: [{ id: 1, x: 0, y: 0 }] });
await main(alreadyPlaced);
assert.equal(alreadyPlaced.calls.placements.length, 0);
assert.ok(alreadyPlaced.calls.logs.some(line => line.includes("already populated Stanek's Gift")));

const exactFit = createNs({ flags: { 'force-height': 4, 'force-width': 5 } });
await main(exactFit);
assert.deepEqual(exactFit.calls.placements[0].map(fragment => fragment.id), [0, 1, 25, 104]);
assert.ok(exactFit.calls.queries.includes('ns.stanek.giftHeight()') === false, 'forced dimensions skip game dimension queries');
assert.ok(exactFit.calls.queries.includes('ns.stanek.giftWidth()') === false);

const bladeburner = createNs({ flags: { clear: true, 'force-height': 4, 'force-width': 5 }, node: 6, placeResult: false });
await main(bladeburner);
assert.ok(bladeburner.calls.queries.some(query => query.includes('ns.stanek.clearGift()')));
assert.ok(bladeburner.calls.placements[0].some(fragment => fragment.id === 30));
assert.ok(!bladeburner.calls.placements[0].some(fragment => fragment.id === 0));
assert.ok(bladeburner.calls.toasts.some(({ style }) => style === 'error'));

console.log('Stanek layout selection, existing-grid guard, clear flow, Bladeburner substitution, and placement-failure checks passed');

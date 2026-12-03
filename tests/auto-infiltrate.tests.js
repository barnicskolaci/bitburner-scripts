import assert from 'node:assert/strict';

globalThis.window = {
  document: {},
  autoInfFarmOwner: 42,
};
const { main } = await import('../auto-infiltrate.js');
const capturedFlags = [];
const output = [];
const ns = {
  flags: schema => {
    capturedFlags.push(schema);
    return {
      farm: false,
      manual: false,
      rank: false,
      start: false,
      stop: false,
      status: true,
      quiet: false,
      'max-difficulty': 3.45,
      'refresh-every': 0,
      'company-coop': false,
      money: false,
    };
  },
  disableLog: () => {},
  tprint: message => output.push(message),
};

await main(ns);
assert.deepEqual(capturedFlags[0], [
  ['farm', false], ['manual', false], ['rank', false], ['start', false],
  ['stop', false], ['status', false], ['quiet', false],
  ['max-difficulty', 3.45], ['refresh-every', 0], ['company-coop', false],
  ['money', false],
]);
assert.deepEqual(output, ['[INF-FARM] Solver=false, farm=true, company=(none)']);
delete globalThis.window;
console.log('Infiltration controller flags and status output passed');

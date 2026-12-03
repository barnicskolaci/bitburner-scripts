import assert from 'node:assert/strict';
import { main } from '../spawn-handoff.js';

const events = [];
await main({
    args: ['autopilot.js', '["--start", 2, true]'],
    ramOverride: ram => events.push(['ram', ram]),
    sleep: async ms => events.push(['sleep', ms]),
    spawn: (...args) => events.push(['spawn', ...args]),
});
assert.deepEqual(events, [
    ['ram', 3.6],
    ['sleep', 100],
    ['spawn', 'autopilot.js', { threads: 1, spawnDelay: 100 }, '--start', 2, true],
]);

const defaults = [];
await main({
    args: ['worker.js'],
    ramOverride: ram => defaults.push(['ram', ram]),
    sleep: async ms => defaults.push(['sleep', ms]),
    spawn: (...args) => defaults.push(['spawn', ...args]),
});
assert.deepEqual(defaults, [
    ['ram', 3.6], ['sleep', 100], ['spawn', 'worker.js', { threads: 1, spawnDelay: 100 }],
]);

await assert.rejects(main({
    args: ['worker.js', '{bad'], ramOverride: () => {},
    sleep: async () => assert.fail('invalid JSON must fail before delay'),
    spawn: () => assert.fail('invalid JSON must fail before spawn'),
}));
console.log('5 spawn handoff ordering and argument checks passed');
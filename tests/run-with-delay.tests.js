import assert from 'node:assert/strict';
import { main } from '../Tasks/run-with-delay.js';

const events = [];
await main({
    args: ['next.js', 0, 'arg', 7],
    sleep: async ms => events.push(['sleep', ms]),
    run: (...args) => { events.push(['run', ...args]); return 23; },
    tprint: message => events.push(['print', message]),
});
assert.deepEqual(events, [
    ['sleep', 100],
    ['run', 'next.js', { temporary: true }, 'arg', 7],
]);

const failed = [];
await main({
    args: ['missing.js', 25],
    sleep: async ms => failed.push(['sleep', ms]),
    run: (...args) => { failed.push(['run', ...args]); return 0; },
    tprint: message => failed.push(['print', message]),
});
assert.deepEqual(failed, [
    ['sleep', 25],
    ['run', 'missing.js', { temporary: true }],
    ['print', 'Failed to spawn "missing.js" with args:  (bad file name or insufficient RAM?)'],
]);
console.log('3 delayed launch and argument checks passed');
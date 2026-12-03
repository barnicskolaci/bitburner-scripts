import assert from 'node:assert/strict';
import { main } from '../Remote/weak-target.js';

const originalNow = Date.now;
Date.now = () => 200;
try {
    const toasts = [];
    const calls = [];
    await main({
        args: ['n00dles', 100, 50, 'Batch 1', false, false],
        weaken: async (target, options) => { calls.push([target, { ...options }]); return 0; },
        toast: (message, style) => toasts.push([message, style]),
    });
    assert.deepEqual(calls, [['n00dles', { additionalMsec: 0 }]]);
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0][1], 'warning');
    assert.match(toasts[0][0], /started 100 ms too late/);

    Date.now = () => 1000;
    const sentinel = new Error('stop looping test');
    const loopCalls = [];
    await assert.rejects(main({
        args: ['foodnstuff', 1100, 320, 'loop', true, true],
        weaken: async (_target, options) => {
            loopCalls.push({ ...options });
            if (loopCalls.length === 2) throw sentinel;
            return 0.1;
        },
        toast: () => assert.fail('silent loop must not toast'),
    }), error => error === sentinel);
    assert.deepEqual(loopCalls.map(options => options.additionalMsec), [100, 0]);
} finally {
    Date.now = originalNow;
}
console.log('4 weaken timing, warning, and loop checks passed');
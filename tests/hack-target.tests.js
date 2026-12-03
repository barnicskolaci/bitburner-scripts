import assert from 'node:assert/strict';
import { main } from '../Remote/hack-target.js';

const originalNow = Date.now;
Date.now = () => 200;
try {
    const toasts = [];
    const calls = [];
    await main({
        args: ['n00dles', 100, 50, 'batch', true, false, false],
        hack: async (target, options) => { calls.push([target, { ...options }]); return 0; },
        toast: (message, style) => toasts.push([message, style]),
    });
    assert.deepEqual(calls, [['n00dles', { stock: true, additionalMsec: 0 }]]);
    assert.deepEqual(toasts.map(([, style]) => style), ['warning', 'warning']);
    assert.match(toasts[0][0], /started 100 ms too late/);
    assert.match(toasts[1][0], /stole 0 money/);

    Date.now = () => 500;
    const sentinel = new Error('stop looping test');
    const loopCalls = [];
    await assert.rejects(main({
        args: ['foodnstuff', 700, 100, 'FarmXP', false, false, true],
        hack: async (_target, options) => {
            loopCalls.push({ ...options });
            if (loopCalls.length === 2) throw sentinel;
            return 1;
        },
        toast: () => assert.fail('FarmXP loop must not toast'),
    }), error => error === sentinel);
    assert.deepEqual(loopCalls.map(options => options.additionalMsec), [500, 300]);
} finally {
    Date.now = originalNow;
}
console.log('4 hack timing, toast, stock, and loop checks passed');
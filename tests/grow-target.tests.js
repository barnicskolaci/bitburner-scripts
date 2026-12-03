import assert from 'node:assert/strict';
import { main } from '../Remote/grow-target.js';

const originalNow = Date.now;
Date.now = () => 200;
try {
    const toasts = [];
    const calls = [];
    await main({
        args: ['n00dles', 100, 50, 'batch', true, false, false],
        grow: async (target, options) => { calls.push([target, { ...options }]); return 0; },
        toast: (message, style) => toasts.push([message, style]),
    });
    assert.deepEqual(calls, [['n00dles', { stock: true, additionalMsec: 0 }]]);
    assert.deepEqual(toasts.map(([, style]) => style), ['warning', 'warning']);
    assert.match(toasts[0][0], /started 100 ms too late/);
    assert.match(toasts[1][0], /achieved no growth/);

    Date.now = () => 1000;
    const sentinel = new Error('stop looping test');
    const loopCalls = [];
    await assert.rejects(main({
        args: ['foodnstuff', 1100, 320, 'loop', false, true, true],
        grow: async (_target, options) => {
            loopCalls.push({ ...options });
            if (loopCalls.length === 2) throw sentinel;
            return 1;
        },
        toast: () => assert.fail('silent loop must not toast'),
    }), error => error === sentinel);
    assert.deepEqual(loopCalls.map(options => options.additionalMsec), [180, 80]);
} finally {
    Date.now = originalNow;
}
console.log('4 grow timing, toast, stock, and loop checks passed');
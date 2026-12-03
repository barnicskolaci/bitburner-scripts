import assert from 'node:assert/strict';
import { main } from '../Remote/manualhack-target.js';

const originalNow = Date.now;
Date.now = () => 1000;
try {
    const sleeps = [];
    const toasts = [];
    let hacks = 0;
    await main({
        args: ['ignored-target', 1200, 500, 'batch', true, false, false],
        sleep: async ms => sleeps.push(ms),
        singularity: { manualHack: async () => { hacks++; return false; } },
        toast: (message, style) => toasts.push([message, style]),
    });
    assert.deepEqual(sleeps, [200]);
    assert.equal(hacks, 1);
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0][1], 'warning');

    const stop = new Error('stop loop');
    const fastLoopSleeps = [];
    await assert.rejects(main({
        args: ['ignored-target', 1000, 10, 'fast', false, true, true],
        sleep: async ms => { fastLoopSleeps.push(ms); throw stop; },
        singularity: { manualHack: async () => true },
        toast: () => assert.fail('warnings disabled'),
    }), error => error === stop);
    assert.deepEqual(fastLoopSleeps, [-5]);
} finally {
    Date.now = originalNow;
}
console.log('4 manual hack timing, warning, and loop checks passed');
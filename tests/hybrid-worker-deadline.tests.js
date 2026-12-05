import assert from 'node:assert/strict';
import { main as grow } from '../Remote/grow-target.js';
import { main as hack } from '../Remote/hack-target.js';
import { main as weaken } from '../Remote/weak-target.js';

const now = Date.now;
Date.now = () => 1000;
try {
    for (const [main, operation, durationMethod, weakenArgs] of [
        [grow, 'grow', 'getGrowTime', false],
        [hack, 'hack', 'getHackTime', false],
        [weaken, 'weaken', 'getWeakenTime', true],
    ]) {
        let options;
        let durationCalls = 0;
        const ns = {
            args: ['n00dles', 1300, 500, 'Batch hybrid-test', ...(weakenArgs ? [false, false] : [false, false, false])],
            [durationMethod]: target => { assert.equal(target, 'n00dles'); durationCalls++; return 200; },
            [operation]: async (_target, value) => { options = { ...value }; return 1; },
            toast: () => assert.fail('unexpected warning'),
        };
        await main(ns);
        assert.equal(options.additionalMsec, 600);
        assert.equal(durationCalls, 1);
        ns.args[3] = 'ordinary';
        await main(ns);
        assert.equal(options.additionalMsec, 300);
        assert.equal(durationCalls, 1);
    }
} finally {
    Date.now = now;
}
console.log('Hybrid worker deadlines and ordinary scheduling passed');

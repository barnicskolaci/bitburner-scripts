import assert from 'node:assert/strict';
import { scalePrepGrowAndWeakenThreads } from '../hack-schedule-policy.js';
import { getBaselinePrepGrowRecoveryPlan } from './fixtures/hack-schedule-baseline.js';

const plans = [
    [10, 2, 20],
    [10, 10, 20],
    [10, 11, 20],
    [17, 9, 20],
    [1, 1, 1],
    [0, 3, 2],
];

for (const [grow, recoveryWeaken, allowable] of plans) {
    assert.deepEqual(
        scalePrepGrowAndWeakenThreads(grow, recoveryWeaken, allowable),
        getBaselinePrepGrowRecoveryPlan(grow, recoveryWeaken, allowable),
        `prep grow/recovery scaling matches the original for grow=${grow}, weaken=${recoveryWeaken}, allowable=${allowable}`,
    );
}

console.log('6 prep grow/recovery scaling cases match the original JavaScript');

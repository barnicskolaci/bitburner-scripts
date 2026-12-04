import assert from 'node:assert/strict';
import { getFullStealGrowPlan } from '../hack-schedule-policy.js';
import { getBaselineFullStealGrowPlan } from './fixtures/hack-schedule-baseline.js';

const cases = [
    [100, 1.03, 0.004, 0.002, 0.05],
    [1_000, 1.04, 0.008, 0.004, 0.05],
    [1_000_000, 1.02, 0.01, 0.004, 0.05],
    [1_000_000, 1.08, 0.03, 0.004, 0.05],
    [8_000_000, 1.015, 0.006, 0.005, 0.04],
    [100_000_000, 1.05, 0.02, 0.002, 0.08],
];

for (const [maxMoney, growthRate, serverGrowth, hardening, weakenPotency] of cases) {
    assert.deepEqual(
        getFullStealGrowPlan(() => maxMoney, () => growthRate, () => serverGrowth, hardening, () => weakenPotency),
        getBaselineFullStealGrowPlan(maxMoney, growthRate, serverGrowth, hardening, weakenPotency),
        `full-steal grow allocation matches the original at maxMoney=${maxMoney}`,
    );
}

console.log('6 full-steal grow allocation cases match the original JavaScript');

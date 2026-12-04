import assert from 'node:assert/strict';
import {
    getGrowThreadsNeededAfterTheft,
    getHackThreadsNeeded,
    getWeakenThreadsNeededAfterGrowth,
    getWeakenThreadsNeededAfterTheft,
} from '../hack-schedule-policy.js';
import {
    getBaselineGrowThreadsNeededAfterTheft,
    getBaselineHackThreadsNeeded,
    getBaselineWeakenThreadsNeededAfterGrowth,
    getBaselineWeakenThreadsNeededAfterTheft,
} from './fixtures/hack-schedule-baseline.js';

const cases = [
    { percentage: 0.01, perThread: 0.002, money: 1_000_000, cycles: 155, growth: 0.02, hackHardening: 0.002, growHardening: 0.004, weaken: 0.05, padding: 1 },
    { percentage: 0.25, perThread: 0.01, money: 10_000_000, cycles: 190, growth: 0.01, hackHardening: 0.002, growHardening: 0.004, weaken: 0.05, padding: 1.2 },
    { percentage: 0.7, perThread: 0.013, money: 100, cycles: 120, growth: 0.03, hackHardening: 0.002, growHardening: 0.004, weaken: 0.08, padding: 1.75 },
];

for (const input of cases) {
    const hackThreads = getHackThreadsNeeded(input.percentage, input.perThread);
    const baselineHackThreads = getBaselineHackThreadsNeeded(input.percentage, input.perThread);
    assert.equal(hackThreads, baselineHackThreads, 'hack-thread rounding matches the original');

    const growThreads = getGrowThreadsNeededAfterTheft(input.money, input.cycles, input.growth, input.padding);
    const baselineGrowThreads = getBaselineGrowThreadsNeededAfterTheft(input.money, input.cycles, input.growth, input.padding);
    assert.equal(growThreads, baselineGrowThreads, 'post-theft grow count and recovery minimum match the original');

    assert.equal(
        getWeakenThreadsNeededAfterTheft(hackThreads, input.hackHardening, input.weaken, input.padding),
        getBaselineWeakenThreadsNeededAfterTheft(baselineHackThreads, input.hackHardening, input.weaken, input.padding),
        'post-theft weaken count and recovery minimum match the original',
    );
    assert.equal(
        getWeakenThreadsNeededAfterGrowth(growThreads, input.growHardening, input.weaken, input.padding),
        getBaselineWeakenThreadsNeededAfterGrowth(baselineGrowThreads, input.growHardening, input.weaken, input.padding),
        'post-growth weaken count and recovery minimum match the original',
    );
}

console.log('12 hack batch thread-count cases match the original JavaScript');

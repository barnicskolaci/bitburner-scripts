import assert from 'node:assert/strict';
import { getHackPerformanceSnapshot, getOptimalPacedCycles } from '../hack-schedule-policy.js';
import { getBaselineOptimalPacedCycles, getBaselinePerformanceSnapshot } from './fixtures/hack-schedule-baseline.js';

const pacingCases = [
    [10000, 4000, false, 2, 1, 10],
    [12000, 4000, false, 2, 1, 10],
    [12000, 4000, true, 3, 1.75, 8],
    [1000, 4000, true, 5, 2, 3],
    [100000, 1000, false, 2, 1, 20],
];

for (const [weakenTime, delay, moneyFocus, minBatches, multiplier, maxBatches] of pacingCases) {
    const baseline = getBaselineOptimalPacedCycles(weakenTime, delay, moneyFocus, minBatches, multiplier, maxBatches);
    const typed = getOptimalPacedCycles({
        timeToWeaken: weakenTime,
        cycleTimingDelay: delay,
        moneyFocus,
        moneyFocusMinBatches: minBatches,
        moneyFocusCycleWindowMultiplier: multiplier,
        maxBatches,
    });
    assert.equal(typed, baseline, 'paced-cycle count matches the original JavaScript formula');
}

const snapshotCases = [
    {
        name: 'ordinary four-step batch',
        input: { weakenThreadsAfterTheft: 3, weakenThreadsAfterGrowth: 4, growThreadsAfterTheft: 8, hackThreads: 2,
            weakenRamCost: 2, growRamCost: 1.75, hackRamCost: 1.7, listOfServersFreeRam: [32, 16, 8], maxBatches: 10,
            percentageToSteal: 0.125, timeToWeaken: 12000, cycleTimingDelay: 4000, moneyFocus: false,
            moneyFocusMinBatches: 2, moneyFocusCycleWindowMultiplier: 1 },
        hackOnly: false,
    },
    {
        name: 'hack-only jobs omit other tools',
        input: { weakenThreadsAfterTheft: 0, weakenThreadsAfterGrowth: 0, growThreadsAfterTheft: 0, hackThreads: 5,
            weakenRamCost: 2, growRamCost: 1.75, hackRamCost: 1.7, listOfServersFreeRam: [9, 8.5, 8.4], maxBatches: 8,
            percentageToSteal: 0.25, timeToWeaken: 6000, cycleTimingDelay: 2000, moneyFocus: true,
            moneyFocusMinBatches: 3, moneyFocusCycleWindowMultiplier: 2 },
        hackOnly: true,
    },
    {
        name: 'fragmented RAM stops when a job cannot fit',
        input: { weakenThreadsAfterTheft: 5, weakenThreadsAfterGrowth: 4, growThreadsAfterTheft: 6, hackThreads: 2,
            weakenRamCost: 2, growRamCost: 1.75, hackRamCost: 1.7, listOfServersFreeRam: [9, 8, 7, 6], maxBatches: 30,
            percentageToSteal: 0.0625, timeToWeaken: 10000, cycleTimingDelay: 3000, moneyFocus: false,
            moneyFocusMinBatches: 2, moneyFocusCycleWindowMultiplier: 1 },
        hackOnly: false,
    },
    {
        name: 'zero free RAM',
        input: { weakenThreadsAfterTheft: 1, weakenThreadsAfterGrowth: 1, growThreadsAfterTheft: 1, hackThreads: 1,
            weakenRamCost: 2, growRamCost: 1.75, hackRamCost: 1.7, listOfServersFreeRam: [], maxBatches: 0,
            percentageToSteal: 0, timeToWeaken: 1000, cycleTimingDelay: 500, moneyFocus: false,
            moneyFocusMinBatches: 1, moneyFocusCycleWindowMultiplier: 1 },
        hackOnly: false,
    },
    {
        name: 'max-batch boundary and exact-fit jobs',
        input: { weakenThreadsAfterTheft: 1, weakenThreadsAfterGrowth: 1, growThreadsAfterTheft: 1, hackThreads: 1,
            weakenRamCost: 2, growRamCost: 2, hackRamCost: 2, listOfServersFreeRam: [12], maxBatches: 1,
            percentageToSteal: 0.5, timeToWeaken: 4000, cycleTimingDelay: 1000, moneyFocus: false,
            moneyFocusMinBatches: 1, moneyFocusCycleWindowMultiplier: 1 },
        hackOnly: false,
    },
];

for (const testCase of snapshotCases) {
    const input = { ...testCase.input, hackOnly: testCase.hackOnly };
    const policyInput = { ...input, percentageToSteal: () => input.percentageToSteal };
    assert.deepEqual(getHackPerformanceSnapshot(policyInput), getBaselinePerformanceSnapshot(input),
        `${testCase.name} matches original RAM scheduling snapshot`);
}

console.log(`${pacingCases.length + snapshotCases.length} hack pacing and RAM snapshot cases match the original JavaScript`);

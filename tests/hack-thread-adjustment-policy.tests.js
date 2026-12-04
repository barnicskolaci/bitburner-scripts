import assert from 'node:assert/strict';
import { getHackThreadAdjustment } from '../hack-schedule-policy.js';
import { getBaselineHackThreadAdjustment } from './fixtures/hack-schedule-baseline.js';

const snapshot = (canBeScheduled, maxCompleteCycles, optimalPacedCycles) => ({
    percentageToSteal: 0.2, canBeScheduled, maxCompleteCycles, optimalPacedCycles,
});
const base = {
    lastPercentageToSteal: 0.2,
    percentPerHackThread: 0.05,
    maxStealPercentage: 0.5,
    currentHackThreads: 4,
    incrementalHackThreads: 2,
    snapshot: snapshot(true, 4, 3),
};
const cases = [
    { name: 'cannot schedule current batch', input: { ...base, snapshot: snapshot(false, 4, 3) }, comparison: null, expected: -2 },
    { name: 'capacity below optimal pacing', input: { ...base, snapshot: snapshot(true, 2, 3) }, comparison: null, expected: -2 },
    { name: 'capacity equal to optimal pacing', input: { ...base, snapshot: snapshot(true, 3, 3) }, comparison: null, expected: 0 },
    { name: 'spare capacity accepts a capped increase', input: base, comparison: snapshot(true, 3, 3), expected: 2 },
    { name: 'candidate capacity overshoots', input: base, comparison: snapshot(true, 2, 3), expected: 0 },
    { name: 'current steal reaches configured maximum', input: { ...base, lastPercentageToSteal: 0.5 }, comparison: null, expected: 0 },
    { name: 'current threads already reach max', input: { ...base, maxStealPercentage: 0.3, currentHackThreads: 6 }, comparison: null, expected: 0 },
    { name: 'increment is capped at max hack threads', input: { ...base, incrementalHackThreads: 10 }, comparison: snapshot(true, 3, 3), expected: 6 },
];

for (const testCase of cases) {
    const baselineCalls = [];
    const typedCalls = [];
    const baseline = getBaselineHackThreadAdjustment(testCase.input, threads => {
        baselineCalls.push(threads);
        return testCase.comparison;
    });
    const typed = getHackThreadAdjustment({
        ...testCase.input,
        currentHackThreads: () => testCase.input.currentHackThreads,
        snapshotWithAdditionalHackThreads: threads => {
            typedCalls.push(testCase.input.currentHackThreads + threads);
            return testCase.comparison;
        },
    });
    assert.equal(baseline, testCase.expected, `${testCase.name} baseline fixture expectation`);
    assert.equal(typed, baseline, `${testCase.name} matches original JavaScript`);
    assert.deepEqual(typedCalls, baselineCalls, `${testCase.name} preserves candidate snapshot timing`);
}

console.log(`${cases.length} hack-thread adjustment cases match the original JavaScript`);

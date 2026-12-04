import assert from 'node:assert/strict';
import { buildHackBatchTiming } from '../hack-schedule-policy.js';
import { getBaselineScheduleTiming } from './fixtures/hack-schedule-baseline.js';

const cases = [
    { name: 'hack is fastest', durations: [1000, 5000, 2000], delay: 4000, hackOnly: false },
    { name: 'weaken is fastest', durations: [5000, 9000, 7000], delay: 2400, hackOnly: false },
    { name: 'grow is fastest', durations: [2000, 5000, 12000], delay: 6000, hackOnly: false },
    { name: 'hack-only start', durations: [1000, 5000, 2000], delay: 4000, hackOnly: true },
    { name: 'fractional spacing', durations: [1375, 2800, 4425], delay: 1350, hackOnly: false },
    { name: 'equal operation times', durations: [8000, 8000, 8000], delay: 1000, hackOnly: false },
];

const scheduleTimestamps = schedule => Object.fromEntries(
    Object.entries(schedule).map(([key, value]) => [key, value instanceof Date ? value.getTime() : value]),
);

for (const testCase of cases) {
    const start = new Date('2026-01-15T12:34:56.789Z');
    const [hackTime, weakenTime, growTime] = testCase.durations;
    const currentTarget = {
        timeToHack: () => hackTime,
        timeToWeaken: () => weakenTime,
        timeToGrow: () => growTime,
    };
    const baseline = getBaselineScheduleTiming(start, currentTarget, testCase.delay, testCase.hackOnly);
    const typed = buildHackBatchTiming(start, { hackTime, weakenTime, growTime }, testCase.delay, testCase.hackOnly);
    assert.deepEqual(scheduleTimestamps(typed), scheduleTimestamps(baseline), `${testCase.name} matches original JavaScript timing`);
    assert.equal(typed.batchStart, start, `${testCase.name} retains the caller's batch start Date`);
}

console.log(`${cases.length} hack batch timing cases match the original JavaScript`);

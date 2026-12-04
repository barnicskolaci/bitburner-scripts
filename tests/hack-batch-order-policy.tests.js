import assert from 'node:assert/strict';
import { getDescendingThreadOrder } from '../hack-schedule-policy.js';
import { getBaselineDescendingThreadOrder } from './fixtures/hack-schedule-baseline.js';

const cases = [
    ['hack', 12, 'grow', 7],
    ['hack', 7, 'grow', 12],
    ['hack', 8, 'grow', 8],
    ['weak1', 12, 'weak2', 7],
    ['weak1', 7, 'weak2', 12],
    ['weak1', 8, 'weak2', 8],
];

for (const [firstItem, firstThreads, secondItem, secondThreads] of cases) {
    assert.deepEqual(
        getDescendingThreadOrder(firstItem, firstThreads, secondItem, secondThreads),
        getBaselineDescendingThreadOrder(firstItem, firstThreads, secondItem, secondThreads),
        `batch item order matches the original for ${firstItem}=${firstThreads}, ${secondItem}=${secondThreads}`,
    );
}

console.log('6 hack batch execution-order cases match the original JavaScript');

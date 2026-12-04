import assert from 'node:assert/strict';
import { findPurchaseOrderPrereqIssues, formatPurchaseOrderPrereqIssues } from '../augmentation-prereq-policy.js';

const neuroFlux = 'NeuroFlux Governor';
const augmentation = (name, prereqs = []) => ({ name, prereqs });

assert.deepEqual(findPurchaseOrderPrereqIssues([], [], neuroFlux), [], 'empty purchase orders have no prerequisite issues');
assert.deepEqual(findPurchaseOrderPrereqIssues([augmentation('A')], [], neuroFlux), [], 'augmentations without prerequisites are valid');
assert.deepEqual(findPurchaseOrderPrereqIssues([augmentation('B', ['A']), augmentation('A')], [], neuroFlux), [
    { aug: augmentation('B', ['A']), missingPrereqs: ['A'] },
], 'a prerequisite must be owned or appear earlier in the purchase order');

const prerequisite = augmentation('A');
const dependent = augmentation('B', ['A']);
assert.deepEqual(findPurchaseOrderPrereqIssues([prerequisite, dependent], [], neuroFlux), [], 'earlier purchase-order prerequisites satisfy dependents');
assert.deepEqual(findPurchaseOrderPrereqIssues([dependent], ['A'], neuroFlux), [], 'owned prerequisites satisfy dependents');
assert.deepEqual(findPurchaseOrderPrereqIssues([dependent], [neuroFlux], neuroFlux), [
    { aug: dependent, missingPrereqs: ['A'] },
], 'NeuroFlux ownership is excluded from the initial owned prerequisite set');
assert.deepEqual(findPurchaseOrderPrereqIssues([augmentation('B', ['A', 'C'])], [], neuroFlux)[0]?.missingPrereqs, ['A', 'C'],
    'all missing prerequisites retain their declared order');
assert.deepEqual(findPurchaseOrderPrereqIssues([augmentation('A'), augmentation('B', ['A'])], [neuroFlux], neuroFlux), [],
    'NeuroFlux is still added as an earlier planned augmentation for subsequent checks');

const issues = [
    { aug: augmentation('B'), missingPrereqs: ['A', 'C'] },
    { aug: augmentation('D'), missingPrereqs: ['E'] },
    { aug: augmentation('G'), missingPrereqs: ['F'] },
];
assert.equal(formatPurchaseOrderPrereqIssues(issues), '"B" missing "A", "C"; "D" missing "E"; "G" missing "F"',
    'issue formatting preserves names and prerequisite order');
assert.equal(formatPurchaseOrderPrereqIssues(issues, 2), '"B" missing "A", "C"; "D" missing "E"; ... 1 more',
    'issue formatting limits displayed issues and reports the remainder');
assert.equal(formatPurchaseOrderPrereqIssues([], 2), '', 'empty issue formatting stays empty');

console.log('11 augmentation prerequisite policy checks passed');

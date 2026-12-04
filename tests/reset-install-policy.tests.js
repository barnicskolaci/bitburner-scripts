import assert from 'node:assert/strict';
import { adaptiveResetDecision } from '../reset-install-policy.js';

const minute = 60 * 1000;
const hour = 60 * minute;
const decide = (overrides = {}) => adaptiveResetDecision({
    ageMs: 10 * minute,
    queued: 0,
    ready: 1,
    gain: 1.05,
    nextEtaMs: null,
    eligible: true,
    ...overrides,
});

assert.equal(decide({ eligible: false }).reason, 'no eligible useful batch');
assert.equal(decide({ ready: 0, queued: 3 }).reason, 'no eligible useful batch');

const nearWait = decide({ ageMs: 2 * hour - 1, queued: 3, ready: 3, gain: 2, nextEtaMs: 5 * minute });
assert.equal(nearWait.waitNear, true, 'wait for a plausible target at the five-minute boundary before two hours');
assert.equal(nearWait.install, false);
assert.equal(decide({ ageMs: 2 * hour, queued: 3, ready: 3, gain: 2, nextEtaMs: 5 * minute }).waitNear, false,
    'the near-target wait ends at two hours');
assert.equal(decide({ ageMs: 2 * hour - 1, nextEtaMs: 5 * minute + 1 }).waitNear, false,
    'a target beyond five minutes does not delay installation');

const breakEven = decide({ ageMs: 30 * minute, gain: 2, nextEtaMs: 6 * minute });
assert.equal(breakEven.install, true, 'install when estimated wait reaches reset break-even after 30 minutes');
assert.equal(breakEven.recoveryMs, 5 * minute, 'recovery estimate has a five-minute floor');
assert.equal(breakEven.breakEvenMs, 5 * minute);
assert.equal(decide({ ageMs: 30 * minute - 1, gain: 2, nextEtaMs: 6 * minute }).install, false,
    'break-even install requires at least 30 minutes of augmentation age');
assert.equal(decide({ ageMs: 30 * minute, gain: 1, nextEtaMs: 60 * minute }).install, false,
    'no break-even exists when multiplier gain is one');
assert.equal(decide({ ageMs: 30 * minute, gain: 1.09, nextEtaMs: 60 * minute }).install, false,
    'break-even install requires at least 1.1 multiplier gain');

assert.equal(decide({ ageMs: 90 * minute, queued: 3, gain: 1 }).install, true,
    'three queued augmentations qualify after 90 minutes independent of gain');
assert.equal(decide({ ageMs: 90 * minute - 1, queued: 3 }).install, false,
    'queued-count install requires at least 90 minutes');
assert.equal(decide({ ageMs: 2 * hour, queued: 0, ready: 3, gain: 1.1 }).install, true,
    'three ready augmentations qualify after two hours with 1.1 gain');
assert.equal(decide({ ageMs: 2 * hour, queued: 0, ready: 3, gain: 1.09 }).install, false,
    'the two-hour batch requires 1.1 gain');
assert.equal(decide({ ageMs: 3 * hour, queued: 1, gain: 1.05 }).install, true,
    'one queued augmentation qualifies after three hours with 1.05 gain');
assert.equal(decide({ ageMs: 3 * hour - 1, queued: 1, gain: 1.05 }).install, false,
    'single-augmentation install requires at least three hours');

assert.equal(decide({ ageMs: 3 * hour }).recoveryMs, 30 * minute,
    'recovery estimate has a 30-minute ceiling');

console.log('18 reset install policy checks passed');

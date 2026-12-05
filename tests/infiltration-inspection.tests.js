import assert from 'node:assert/strict';
import { inspectionPauseRemaining, pauseForInspection, resumeAfterInspection, isManualInfiltrationCancel } from '../infiltration-reward-policy.js';
assert.equal(inspectionPauseRemaining(100), 0);
globalThis.window = {};
try {
    pauseForInspection(1000);
    assert.equal(inspectionPauseRemaining(2000), 299000);
    assert.equal(inspectionPauseRemaining(400000), 0);
    resumeAfterInspection();
    assert.equal(inspectionPauseRemaining(2000), 0);
    const button = { textContent: 'Cancel Infiltration' };
    assert.equal(isManualInfiltrationCancel({ isTrusted: true, target: { closest: () => button } }), true);
    assert.equal(isManualInfiltrationCancel({ isTrusted: false, target: { closest: () => button } }), false);
    const heading = { textContent: 'Infiltrating Example' };
    const cancel = { textContent: 'Cancel', closest: () => ({ querySelector: () => heading }) };
    assert.equal(isManualInfiltrationCancel({ isTrusted: true, target: { closest: () => cancel } }), true);
    heading.textContent = 'Other';
    assert.equal(isManualInfiltrationCancel({ isTrusted: true, target: { closest: () => cancel } }), false);
} finally { delete globalThis.window; }
console.log('Manual inspection pause and trusted cancel checks passed');

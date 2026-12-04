import assert from 'node:assert/strict';
import { parseResetIntent } from '../reset-intent-policy.js';

const reset = { lastNodeReset: 100, lastAugReset: 200 };
const valid = { nodeStart: 100, augStart: 200, requestedAt: 300, attempts: 1, extra: 'preserved' };

assert.deepEqual(parseResetIntent(JSON.stringify(valid), reset), valid, 'valid intent preserves its stored fields');
assert.deepEqual(parseResetIntent(JSON.stringify({ ...valid, attempts: -1 }), reset),
    { ...valid, attempts: -1 }, 'finite negative attempt counts remain accepted by the existing validation');
assert.deepEqual(parseResetIntent(JSON.stringify({ ...valid, minimumNeuroFlux: 0 }), reset),
    { ...valid, minimumNeuroFlux: 0 });
assert.deepEqual(parseResetIntent(JSON.stringify({ ...valid, minimumNeuroFlux: null }), reset),
    { ...valid, minimumNeuroFlux: null });
assert.deepEqual(parseResetIntent(JSON.stringify({ ...valid, minimumNeuroFlux: 4 }), reset),
    { ...valid, minimumNeuroFlux: 4 });

assert.equal(parseResetIntent('', reset), null, 'empty file has no intent');
assert.equal(parseResetIntent('{', reset), null, 'malformed JSON has no intent');
assert.equal(parseResetIntent('null', reset), null);
assert.equal(parseResetIntent('[]', reset), null);
assert.equal(parseResetIntent(JSON.stringify({ ...valid, nodeStart: 101 }), reset), null, 'stale node cycle is rejected');
assert.equal(parseResetIntent(JSON.stringify({ ...valid, augStart: 201 }), reset), null, 'stale augmentation cycle is rejected');
assert.equal(parseResetIntent(JSON.stringify({ ...valid, requestedAt: '300' }), reset), null,
    'timestamp must be a finite number');
assert.equal(parseResetIntent(JSON.stringify({ ...valid, attempts: '1' }), reset), null,
    'attempt count must be a finite number');
assert.equal(parseResetIntent(JSON.stringify({ ...valid, minimumNeuroFlux: -1 }), reset), null);
assert.equal(parseResetIntent(JSON.stringify({ ...valid, minimumNeuroFlux: 1.5 }), reset), null);
assert.equal(parseResetIntent(JSON.stringify({ ...valid, minimumNeuroFlux: Number.MAX_SAFE_INTEGER + 1 }), reset), null);
assert.equal(parseResetIntent(JSON.stringify({ ...valid, minimumNeuroFlux: '2' }), reset), null);
assert.deepEqual(parseResetIntent(JSON.stringify({ ...valid, minimumNeuroFlux: undefined }), reset), valid,
    'an omitted optional minimum retains the valid intent');

console.log('18 reset intent policy checks passed');

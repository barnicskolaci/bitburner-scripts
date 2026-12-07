import assert from 'node:assert/strict';
import { pickHashBoostServer } from '../hack-schedule-policy.js';

const candidates = [
    { hostname: 'rho-construction', gainRate: 900 },
    { hostname: 'phantasy', gainRate: 300 },
    { hostname: 'max-hardware', gainRate: 200 },
    { hostname: 'n00dles', gainRate: 10 },
];
const now = 10_000_000;
const minute = 60_000;

// BN9 evidence: hack.js targets phantasy/max-hardware/n00dles, never rho-construction.
const seen = new Map([['phantasy', now - 5 * minute], ['max-hardware', now - minute], ['n00dles', now]]);
assert.equal(pickHashBoostServer(candidates, seen, now)?.hostname, 'phantasy', 'best gain among targeted servers');

// A target that dropped out briefly still counts within the window, so the choice does not flap.
assert.equal(pickHashBoostServer(candidates, new Map([['phantasy', now - 14 * minute], ['n00dles', now]]), now)?.hostname, 'phantasy');
// Older than the window: no longer eligible.
assert.equal(pickHashBoostServer(candidates, new Map([['phantasy', now - 16 * minute], ['max-hardware', now]]), now)?.hostname, 'max-hardware');
// Only a weak bootstrap target is live (n00dles right after an install): not worth boosting, sell hashes instead.
assert.equal(pickHashBoostServer(candidates, new Map([['phantasy', now - 16 * minute], ['n00dles', now]]), now), null);
assert.equal(pickHashBoostServer(candidates, new Map([['n00dles', now]]), now, undefined, 0), candidates[3], 'share floor can be disabled');

// Targets reported, but none are candidates (or all stale): boost nothing.
assert.equal(pickHashBoostServer(candidates, new Map([['foodnstuff', now]]), now), null);
assert.equal(pickHashBoostServer(candidates, new Map([['phantasy', now - 60 * minute]]), now), null);

// No report at all (older hack.js): previous behaviour, overall best.
assert.equal(pickHashBoostServer(candidates, null, now)?.hostname, 'rho-construction');
assert.equal(pickHashBoostServer(candidates, new Map(), now)?.hostname, 'rho-construction');
assert.equal(pickHashBoostServer([], null, now), null);

console.log('hash boost target selection passes');

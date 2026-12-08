import assert from 'node:assert/strict';
import { decidePreCasinoInfiltrationLaunch, maxPreCasinoInfiltrationLaunches, parsePreCasinoAttemptRecord } from '../pre-casino-infiltration-policy.js';

const marker = "1796737711908:Joe's Guns:cash";

// New reset: always launch once.
let d = decidePreCasinoInfiltrationLaunch(marker, "1796737029686:Joe's Guns:cash", null, true);
assert.equal(d.launch, true);
assert.deepEqual(d.record, { marker, launches: 1 });

// Non-retryable result: stop, normal automation takes over.
d = decidePreCasinoInfiltrationLaunch(marker, marker, { marker, launches: 1 }, false);
assert.equal(d.launch, false);
assert.equal(d.reason, 'ended');

// BN6.1 13:48-14:15 replay: the runner keeps ending with a retryable result and every autopilot
// restart relaunched it. The budget now stops after maxPreCasinoInfiltrationLaunches.
let record = null;
let launches = 0;
let storedMarker = '';
for (let restart = 0; restart < 8; restart++) {
    d = decidePreCasinoInfiltrationLaunch(marker, storedMarker, record, true);
    record = parsePreCasinoAttemptRecord(JSON.stringify(d.record));
    if (d.launch) { launches++; storedMarker = marker; }
}
assert.equal(launches, maxPreCasinoInfiltrationLaunches);
assert.equal(d.reason, 'launch-budget-exhausted');

// A marker written before the budget existed counts as one launch already.
d = decidePreCasinoInfiltrationLaunch(marker, marker, null, true);
assert.equal(d.launch, true);
assert.deepEqual(d.record, { marker, launches: 2 });

// A record from an older reset does not carry over.
d = decidePreCasinoInfiltrationLaunch(marker, 'old', { marker: 'old', launches: 9 }, true);
assert.deepEqual(d.record, { marker, launches: 1 });

assert.equal(parsePreCasinoAttemptRecord(''), null);
assert.equal(parsePreCasinoAttemptRecord('{"launches":2}'), null);

console.log('pre-casino-infiltration-policy tests passed');

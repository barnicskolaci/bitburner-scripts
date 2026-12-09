import assert from 'node:assert/strict';
import { summarizeKarmaSnapshots } from '../darknet.js';

// BN15 gives The Red Pill only through the labyrinth; the newest worker-reported attempt must reach telemetry.
const reset = { lastNodeReset: 1000, lastAugReset: 2000 };
const base = { nodeStart: 1000, augStart: 2000, startedAt: 3000, opened: 0, natural: 0, phishing: 0,
    naturalKarma: 0, phishingKarma: 0, unreportedKarmaCaches: 0 };
const older = { ...base, host: 'a', pid: 1, ts: 4000, labyrinth: { host: 'maze', attempts: 1, solved: false, moves: 20000, reason: 'move budget 20000 used', ts: 3900 } };
const newer = { ...base, host: 'b', pid: 2, ts: 4100, labyrinth: { host: 'maze', attempts: 2, solved: true, moves: 812, reason: null, ts: 4050 } };
const plain = { ...base, host: 'c', pid: 3, ts: 4200 };
let { record } = summarizeKarmaSnapshots([older, newer, plain], null, reset, 5000);
assert.equal(record.labyrinth.solved, true, 'newest labyrinth attempt wins');
assert.equal(record.labyrinth.worker, 'b');
({ record } = summarizeKarmaSnapshots([plain], null, reset, 5000));
assert.equal(record.labyrinth, null, 'no labyrinth attempt reported');
// Snapshots from another augmentation cycle are ignored.
({ record } = summarizeKarmaSnapshots([{ ...older, augStart: 1 }], null, reset, 5000));
assert.equal(record.labyrinth, null, 'stale-cycle labyrinth status ignored');
console.log('darknet karma labyrinth telemetry checks passed');

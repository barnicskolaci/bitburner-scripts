import assert from "node:assert/strict";
import { bestFactionWorkRate, focusPenaltyFor } from "../faction-work-rate-policy.js";

// rep/s = 5 cycles/s * per-cycle rep * focus penalty
assert.deepEqual(bestFactionWorkRate({ hacking: 200, field: 150, security: 0 }, 1), { bestWork: "hacking", bestRepRate: 1000 });
assert.deepEqual(bestFactionWorkRate({ hacking: 100, field: 150 }, 0.8), { bestWork: "field", bestRepRate: 600 });
// No usable data -> null, so the caller falls back to probing.
assert.equal(bestFactionWorkRate(null, 1), null);
assert.equal(bestFactionWorkRate({}, 1), null);
assert.equal(bestFactionWorkRate({ hacking: NaN, field: -1, security: "x" }, 1), null);
assert.equal(focusPenaltyFor(true, false), 0.8);
assert.equal(focusPenaltyFor(true, true), 1);
assert.equal(focusPenaltyFor(false, false), 1);
console.log("faction-work-rate tests passed");

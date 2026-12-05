import { hackRunnerHomeRamFloor, progressionHomeRamFloor } from "../victory-policy.js";
import assert from "node:assert/strict";
// BN3.3 2026-12-05: after a restart, home held 110.6GB of 128GB with a 48.45GB helper reserve; hack.js never relaunched.
const stalled = { running: false, homeMaxRam: 128, homeUsedRam: 110.6, hackRam: 10, reserve: 48.45 };
assert.equal(hackRunnerHomeRamFloor(stalled), 256);
assert.equal(hackRunnerHomeRamFloor({ ...stalled, running: true }), 0, "running runner needs nothing");
assert.equal(hackRunnerHomeRamFloor({ ...stalled, homeUsedRam: 60 }), 0, "fits beside the reserve");
assert.equal(hackRunnerHomeRamFloor({ ...stalled, hackRam: 0 }), 0, "unknown script RAM");
assert.equal(hackRunnerHomeRamFloor({ ...stalled, homeUsedRam: NaN }), 0);
assert.equal(hackRunnerHomeRamFloor({ ...stalled, homeMaxRam: 256, homeUsedRam: 220 }), 512);
assert.ok(hackRunnerHomeRamFloor(stalled) > stalled.homeMaxRam);
assert.equal(progressionHomeRamFloor([10, 20], 48.45), 128);
console.log("hack-runner-home-ram tests passed");

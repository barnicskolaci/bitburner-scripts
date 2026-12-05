import { hybridXpLaunchDue } from "../infrastructure-policy.js";
import assert from "node:assert/strict";
// BN3.3 2026-12-05 08:50-09:14Z: hacking 1290->1540, INT 20000; joesguns XP waves ended well inside the
// fixed 5 s relaunch gap, so hybrid xpRam was 0 in ~50% of hack_scheduler samples (7.9k of 9.6k GB idle).
assert.equal(hybridXpLaunchDue({ now: 10000, lastLaunch: 7000, waveEnd: 9000 }), true, "wave finished: relaunch before 5 s");
assert.equal(hybridXpLaunchDue({ now: 10000, lastLaunch: 7000, waveEnd: 12000 }), false, "wave still running: wait");
assert.equal(hybridXpLaunchDue({ now: 10000, lastLaunch: 4999, waveEnd: 60000 }), true, "5 s cap still tops up long waves");
assert.equal(hybridXpLaunchDue({ now: 10000, lastLaunch: 9500, waveEnd: 0 }), false, "never more often than 1 s");
assert.equal(hybridXpLaunchDue({ now: 10000, lastLaunch: 0, waveEnd: 0 }), true, "first launch");
assert.equal(hybridXpLaunchDue({ now: 10000, lastLaunch: undefined, waveEnd: NaN }), true);
console.log("hybrid-xp-relaunch tests passed");

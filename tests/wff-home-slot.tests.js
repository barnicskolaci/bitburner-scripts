import { workForFactionsHomeSlot } from "../victory-policy.js";
import assert from "node:assert/strict";
// BN3.3 2026-12-05 06:57-07:13Z: home 206.6/256GB used, hack.js reserve 48.45GB; work-for-factions.js (15.8GB) could not launch for 17 min.
const live = { enabled: true, homeMaxRam: 256, reserve: 48.45, wffRam: 16.6, hackRam: 7.4 };
assert.equal(workForFactionsHomeSlot(live), 16.6);
assert.equal(workForFactionsHomeSlot({ ...live, enabled: false }), 0, "disabled helper keeps no slot");
assert.equal(workForFactionsHomeSlot({ ...live, homeMaxRam: 128 }), 0, "small home keeps all RAM for hacking");
assert.equal(workForFactionsHomeSlot({ ...live, wffRam: NaN }), 0);
assert.equal(workForFactionsHomeSlot({ ...live, wffRam: 0 }), 0);
assert.equal(workForFactionsHomeSlot({ ...live, reserve: undefined }), 16.6);
assert.equal(workForFactionsHomeSlot({ ...live, homeMaxRam: 1024 }), 16.6, "constant, independent of running state");
console.log("wff-home-slot tests passed");

import assert from "node:assert/strict";
import { shouldPrioritizeDaedalus, usesDaedalusVictoryPriority } from "../victory-policy.js";

const specializedNodes = [6, 7, 8, 10];
const ordinaryNodes = [1, 2, 3, 4, 5, 9, 11, 12, 14, 15, 16, 17];
const invalidNodes = [0, -1, 1.5, NaN, Infinity, "5", null, undefined];

for (const node of specializedNodes) {
  assert.equal(usesDaedalusVictoryPriority(node), false, `BitNode ${node} keeps its specialized route`);
  assert.equal(shouldPrioritizeDaedalus(node, ["Daedalus"], false), node === 10, "only BN10 keeps the pre-Pill Daedalus priority");
}

for (const node of ordinaryNodes) {
  assert.equal(usesDaedalusVictoryPriority(node), true, `BitNode ${node} uses the ordinary victory route`);
  assert.equal(shouldPrioritizeDaedalus(node, ["Daedalus"], false), true);
  assert.equal(shouldPrioritizeDaedalus(node, ["Daedalus"], true), false, "an owned Red Pill ends Daedalus priority");
  assert.equal(shouldPrioritizeDaedalus(node, ["CyberSec"], false), false, "Daedalus must be joined");
}

for (const node of invalidNodes) {
  assert.equal(usesDaedalusVictoryPriority(node), false, `invalid node ${String(node)} has no victory priority`);
  assert.equal(shouldPrioritizeDaedalus(node, ["Daedalus"], false), node === 10, "only BN10 keeps the pre-Pill Daedalus priority");
}

console.log("70 Daedalus victory priority checks passed");

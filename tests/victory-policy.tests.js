import assert from "node:assert/strict";
import { shouldPrioritizeDaedalus, usesDaedalusVictoryPriority } from "../victory-policy.js";
import { gangSpendBudget } from "../victory-policy.js";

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

// Gang spending outside BN2/BN3/BN8: 10% of income or 2x gang income, minus what was already spent.
assert.equal(gangSpendBudget(null), Number.POSITIVE_INFINITY);
assert.equal(gangSpendBudget({ hacking: 1000e9, gang: 2.7e6, gang_expenses: -351e9, total: 400e9 }), 0);
assert.equal(gangSpendBudget({ hacking: 1000e9, gang: 0, gang_expenses: -40e9 }), 60e9);
assert.equal(gangSpendBudget({ hacking: 100e9, gang: 500e9, gang_expenses: -200e9 }), 800e9);

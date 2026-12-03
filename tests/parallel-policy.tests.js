import assert from "node:assert/strict";
import {
  chooseParallelRepTarget,
  parallelWorkCompatible,
  prioritizeCompanyContinuity,
} from "../parallel-policy.js";

const target = (faction, currentRep, targetRep, order, victory = false) => ({
  faction,
  currentRep,
  targetRep,
  order,
  victory,
});

assert.equal(chooseParallelRepTarget([]), null);
assert.equal(chooseParallelRepTarget([
  target("complete", 100, 100, 0),
  target("backward", 200, 100, 1),
  target("invalid", NaN, 500, 2),
]), null, "ignore complete, backward, and non-finite reputation goals");

const closest = target("closest", 0, 5, 2);
const other = target("other", 0, 10, 0);
const victory = target("victory", 0, 100, 10, true);
assert.equal(chooseParallelRepTarget([other, closest, victory]), victory, "victory target takes priority");
assert.equal(chooseParallelRepTarget([other, closest]), closest, "otherwise choose the smallest reputation gap");
const earliest = target("earliest", 20, 30, 1);
const later = target("later", 20, 30, 3);
assert.equal(chooseParallelRepTarget([later, earliest]), earliest, "stable ties use original order");
assert.equal(chooseParallelRepTarget([target("x", 0, Infinity, 0)]), null);

const companyOrder = ["AeroCorp", "MegaCorp", "ECorp"];
assert.deepEqual(prioritizeCompanyContinuity(companyOrder, "MegaCorp"), ["MegaCorp", "AeroCorp", "ECorp"]);
assert.deepEqual(prioritizeCompanyContinuity(["A", "B", "A"], "A"), ["A", "B"]);
assert.equal(prioritizeCompanyContinuity(companyOrder, null), companyOrder);
assert.equal(prioritizeCompanyContinuity(companyOrder, "Missing"), companyOrder);

for (const type of [undefined, null, "", "CLASS", "COMPANY"]) {
  assert.equal(parallelWorkCompatible(type), true, `${String(type)} can be interrupted safely`);
}
for (const type of ["FACTION", "GYM", "CRIME", "OTHER"]) {
  assert.equal(parallelWorkCompatible(type), false, `${type} cannot be interrupted safely`);
}

console.log("19 parallel progression policy checks passed");

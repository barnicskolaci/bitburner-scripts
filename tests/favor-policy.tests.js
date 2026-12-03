import assert from "node:assert/strict";
import { evaluateFavorReset, observeFavorCycle, reputationForFavor } from "../favor-policy.js";

assert.equal(reputationForFavor(0, 150), 462492);
assert.equal(reputationForFavor(75, 150), 377096);
assert.equal(reputationForFavor(150, 150), 0);
assert.equal(reputationForFavor(200, 150), 0);
assert.equal(reputationForFavor(150, 200), 824634);

const resetInput = {
  rep: 1_000_000,
  favor: 100,
  threshold: 150,
  targetRep: 1_500_000,
  repRate: 1000,
  rejoinMs: 60_000,
  netMoneyRate: 1_000_000_000,
  donationMultiplier: 1000,
  price: 1_000_000_000,
  donationPermitted: true,
};
const reset = evaluateFavorReset(resetInput);
assert.equal(reset.requiredRep, 306375);
assert.equal(reset.decision, "reset");
assert.equal(reset.reason, "estimated-saving-at-least-20-percent");
assert.equal(reset.postResetDonation, 1_500_000_000);
assert.equal(reset.rebuildMs, 195000);
assert.equal(reset.fundingMs, 133333.33333333334);
assert.equal(reset.resetMs, 328333.3333333334);
assert.equal(evaluateFavorReset({ ...resetInput, donationPermitted: false }).reason, "donation-ineligible-or-unlocked");
assert.equal(evaluateFavorReset({ ...resetInput, favor: 150 }).reason, "donation-ineligible-or-unlocked");
assert.equal(evaluateFavorReset({ ...resetInput, rep: 1_500_000 }).reason, "target-reached");
assert.equal(evaluateFavorReset({ ...resetInput, rep: 100_000 }).reason, "favor-milestone-not-reached");
assert.equal(evaluateFavorReset({ ...resetInput, repRate: 0 }).reason, "insufficient-rate-evidence");
assert.equal(evaluateFavorReset({ ...resetInput, netMoneyRate: 1_000_000 }).decision, "grind");

let cycle = observeFavorCycle(null, {
  nodeStart: 1, augStart: 2, now: 1000, rep: 0, wealth: 100, joined: false,
});
assert.equal(cycle.netMoneyRate, null);
assert.equal(cycle.joinedAt, null);
cycle = observeFavorCycle(cycle, {
  nodeStart: 1, augStart: 2, now: 121000, rep: 10, wealth: 130, joined: true,
});
assert.equal(cycle.joinedAt, 121000);
assert.equal(cycle.repAnchor, 10);
assert.equal(cycle.netMoneyRate, 0.25);
cycle = observeFavorCycle(cycle, {
  nodeStart: 1, augStart: 2, now: 151000, rep: 5, wealth: 145, joined: true,
});
assert.equal(cycle.repAnchor, 5, "a reputation drop resets the observation anchor");
assert.equal(cycle.repRate, null);
cycle = observeFavorCycle(cycle, {
  nodeStart: 1, augStart: 2, now: 211000, rep: 65, wealth: 160, joined: true,
});
assert.equal(cycle.repRate, 1);
assert.equal(cycle.repRateAt, 211000);
const nextCycle = observeFavorCycle(cycle, {
  nodeStart: 3, augStart: 4, now: 220000, rep: 100, wealth: 170, joined: true,
});
assert.equal(nextCycle.firstTs, 220000);
assert.equal(nextCycle.repRate, null);

console.log("29 faction favor policy checks passed");

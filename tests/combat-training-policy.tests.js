import assert from 'node:assert/strict';
import { calculateExpForSkill, estimateGymTrainingMs } from '../combat-training-policy.js';

const expFor = (skill, multiplier = 1) => Math.max(0, Math.exp((skill / multiplier + 200) / 32) - 534.6);
const training = (overrides = {}) => estimateGymTrainingMs({
    currentSkill: 10,
    requirement: 20,
    skillMultiplier: 1,
    currentExp: undefined,
    expRatePerSecond: 10,
    ...overrides,
});

assert.equal(calculateExpForSkill(10), expFor(10));
assert.equal(calculateExpForSkill(100, 2), expFor(100, 2), 'skill multiplier changes the exponential threshold');
assert.equal(calculateExpForSkill(-1000), 0, 'negative skill thresholds floor at zero experience');

assert.equal(training({ currentSkill: 20, expRatePerSecond: 0 }), 0,
    'a skill already at requirement needs no training even when the rate is invalid');
assert.equal(training(), (expFor(20) - expFor(10)) / 10 * 1000,
    'default current experience is inferred from the current skill');
assert.equal(training({ currentExp: 100 }), (expFor(20) - 100) / 10 * 1000,
    'observed current experience takes precedence over the inferred value');
assert.equal(training({ currentExp: 10000 }), 0, 'experience gaps are floored at zero');
assert.equal(training({ currentSkill: 0, currentExp: undefined }), (expFor(20) - expFor(1)) / 10 * 1000,
    'zero skill uses the original level-one estimate when experience is absent');
assert.equal(training({ skillMultiplier: 2 }), (expFor(20, 2) - expFor(10, 2)) / 10 * 1000,
    'skill multiplier is applied to both current and required experience');
assert.equal(training({ expRatePerSecond: 0 }), Number.POSITIVE_INFINITY);
assert.equal(training({ expRatePerSecond: -1 }), Number.POSITIVE_INFINITY,
    'non-positive experience rates remain unbounded');
assert.equal(training({ currentExp: Number.NaN }), Number.NaN,
    'explicit NaN experience remains observable through the original nullish fallback');

console.log('11 combat training policy checks passed');

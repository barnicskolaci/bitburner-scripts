import assert from 'node:assert/strict';
import { buildGymTrainingPlan, calculateExpForSkill, chooseTrainingGym, estimateGymTrainingMs, requiredTrainingFunds } from '../combat-training-policy.js';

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

const steps = [
    { stat: 'strength', gymStat: 'str', current: 10, etaMs: 1000 },
    { stat: 'defense', gymStat: 'def', current: 20, etaMs: 3000 },
    { stat: 'agility', gymStat: 'agi', current: 30, etaMs: 2000 },
];
assert.deepEqual(buildGymTrainingPlan(steps), {
    stats: [steps[1], steps[2], steps[0]],
    sequentialEtaMs: 6000,
    hypotheticalParallelEtaMs: 3000,
}, 'training steps are ordered longest-first and both ETA summaries are retained');
assert.deepEqual(steps.map(step => step.stat), ['strength', 'defense', 'agility'],
    'planning leaves the input sequence unchanged');
assert.deepEqual(buildGymTrainingPlan([]), { stats: [], sequentialEtaMs: 0, hypotheticalParallelEtaMs: 0 },
    'empty plans report zero for both estimates');

const etaCalls = [];
const chooseGym = (candidateGyms, affordableGyms, currentCityGym = 'Current Gym') => chooseTrainingGym({
    candidateGyms,
    affordableGyms,
    currentCityGym,
    defaultGym: 'Powerhouse Gym',
    estimateEta: gymName => { etaCalls.push(gymName); return ({ Fast: 10, Affordable: 20, Slow: 30 })[gymName] ?? 100; },
});
assert.equal(chooseGym(['Fast', 'Affordable'], ['Affordable']), 'Affordable',
    'an affordable gym wins even when an unaffordable gym is faster');
assert.deepEqual(etaCalls, ['Affordable'], 'etas are calculated only for the eligible gym subset');
etaCalls.length = 0;
assert.equal(chooseGym(['Slow', 'Fast'], []), 'Fast', 'if none are affordable, rank every candidate');
assert.equal(chooseGym(['Slow', 'Fast'], ['Slow', 'Fast']), 'Fast');
assert.equal(chooseGym(['Fast', 'Fast'], []), 'Fast', 'input order resolves equal ETA ties');
assert.equal(chooseGym([], [], null), 'Powerhouse Gym', 'no candidate uses the default gym');
assert.equal(chooseGym([], [], 'City Gym'), 'City Gym', 'current city gym is the first fallback');

const funds = (overrides = {}) => requiredTrainingFunds({
    playerCity: 'Aevum',
    gymCity: 'Aevum',
    finalCity: null,
    cityTravelCost: 200000,
    trainingThreshold: 1000000,
    bn8CashReserve: 500000,
    isBn8: false,
    ...overrides,
});
assert.equal(funds(), 1000000, 'same-city training adds no travel cost');
assert.equal(funds({ gymCity: 'Sector-12' }), 1200000, 'travel to a different gym city is included');
assert.equal(funds({ finalCity: 'Sector-12' }), 1200000, 'travel back to a final city is included');
assert.equal(funds({ playerCity: 'Chongqing', gymCity: 'Aevum', finalCity: 'Sector-12' }), 1400000,
    'outbound gym travel and return travel are both budgeted');
assert.equal(funds({ isBn8: true }), 1000000, 'BN8 keeps the larger training threshold or cash reserve');
assert.equal(funds({ isBn8: true, bn8CashReserve: 1500000 }), 1500000, 'BN8 cash reserve wins when higher');
assert.equal(funds({ isBn8: true, bn8CashReserve: 1500000, gymCity: 'Sector-12' }), 1700000,
    'BN8 reserve also includes the route cost');

console.log('27 combat training policy checks passed');

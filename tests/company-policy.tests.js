import assert from 'node:assert/strict';
import * as policy from '../company-policy.js';

const jobs = [
    {
        name: 'IT', reqRep: [0, 7000, 35000, 175000], reqHck: [225, 250, 375, 475],
        reqCha: [0, 0, 275, 300], repMult: [0.9, 1.1, 1.3, 1.4], chaWeight: [0.1, 0.15, 0.2, 0.2],
    },
    {
        name: 'Software', reqRep: [0, 8000, 40000, 200000], reqHck: [225, 275, 475, 625],
        reqCha: [0, 0, 275, 375], repMult: [0.9, 1.1, 1.3, 1.5], chaWeight: [0.15, 0.15, 0.2, 0.25],
    },
];
const skills = { hacking: 500, charisma: 350, intelligence: 50 };

const candidates = policy.companyPromotionCandidates(jobs, skills, 9000, 224, false);
assert.deepEqual(candidates.map(({ role, tier, minHack, minCha, minRep }) => ({ role, tier, minHack, minCha, minRep })), [
    { role: 'Software', tier: 1, minHack: 499, minCha: 0, minRep: 8000 },
    { role: 'IT', tier: 1, minHack: 474, minCha: 0, minRep: 7000 },
    { role: 'IT', tier: 0, minHack: 449, minCha: 0, minRep: 0 },
    { role: 'Software', tier: 0, minHack: 449, minCha: 0, minRep: 0 },
]);
assert.equal(candidates[0].performance, 0.59);
assert.equal(policy.companyPromotionCandidates(jobs, skills, 6000, 224, true).some(candidate => candidate.role === 'IT' && candidate.tier === 1), true,
    'backdoor discounts company reputation requirements');
assert.equal(policy.companyPromotionCandidates(jobs, skills, 5000, 224, true).some(candidate => candidate.role === 'IT' && candidate.tier === 1), false,
    'the discounted reputation threshold still applies');

const estimate = policy.estimateCompanyUnlock({
    jobs, skills, rep: 9000, favor: 100, offset: 224, backdoored: false, companyRepMult: 1.2, nodeRepMult: 1.5,
});
assert.deepEqual(estimate, { etaMs: 36817325.800376646, initialRate: 10.62, target: 400000 });
assert.equal(policy.estimateCompanyUnlock({
    jobs, skills, rep: 9000, favor: 100, backdoored: true, companyRepMult: 0, nodeRepMult: 1,
}), null, 'unusable reputation rate has no estimate');
assert.equal(policy.estimateCompanyUnlock({
    jobs, skills, rep: 400000, favor: 100, backdoored: false, companyRepMult: 1, nodeRepMult: 1,
}).etaMs, 0, 'already reaching the target has zero remaining time');

assert.equal(policy.companyFavorAfterReset(100, 50000), 112.31058145291553);
assert.equal(policy.companyFavorAfterReset(35331, 1e12), 35331, 'favor estimate preserves the cap');

const ranked = policy.rankCompanyUnlocks([
    { faction: 'first', etaMs: 120000, exclusive: 2, shared: 1, order: 0 },
    { faction: 'fast', etaMs: 60000, exclusive: 1, shared: 3, order: 2 },
    { faction: 'unavailable', etaMs: null, exclusive: 4, shared: 0, order: 1 },
    { faction: 'invalid', etaMs: -1, exclusive: 10, shared: 0, order: 3 },
    { faction: 'tie-later', etaMs: 60000, exclusive: 1, shared: 3, order: 4 },
]);
assert.deepEqual(ranked.map(({ faction, score }) => ({ faction, score })), [
    { faction: 'fast', score: 4 / 150000 },
    { faction: 'tie-later', score: 4 / 150000 },
    { faction: 'first', score: 2.2 / 120000 },
]);
console.log('11 company policy checks passed');

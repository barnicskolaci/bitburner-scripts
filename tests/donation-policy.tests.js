import assert from 'node:assert/strict';
import {
    getFactionDonationFavorThreshold,
    canDonateToFaction,
    getReputationDonationCost,
    getRequiredReputationDonation,
    shouldAllowAugmentationDonation,
    aggregateMaxFactionDonationCosts,
} from '../donation-policy.js';

assert.equal(getFactionDonationFavorThreshold(1), 150, 'the default donation threshold is 150 favor');
assert.equal(getFactionDonationFavorThreshold(0.5), 75, 'favor threshold respects the BitNode multiplier');
assert.equal(getFactionDonationFavorThreshold(1.01), 151, 'favor threshold rounds down after applying the multiplier');

const canDonate = (faction, threshold = 150, excluded = ['Gang', 'Bladeburners']) =>
    canDonateToFaction(faction, threshold, excluded);
assert.equal(canDonate(undefined), undefined, 'a missing faction preserves the original undefined result');
assert.equal(canDonate({ name: 'CyberSec', joined: false, favor: 200 }), false, 'the faction must be joined');
assert.equal(canDonate({ name: 'CyberSec', joined: true, favor: 149 }), false, 'favor below the threshold blocks donations');
assert.equal(canDonate({ name: 'CyberSec', joined: true, favor: 150 }), true, 'favor at the threshold permits donations');
assert.equal(canDonate({ name: 'CyberSec', joined: true, favor: 200 }), true, 'favor above the threshold permits donations');
assert.equal(canDonate({ name: 'CyberSec', joined: true }, 0), false, 'missing favor does not pass even a zero threshold');
assert.equal(canDonate({ name: 'Gang', joined: true, favor: 200 }), false, "the player's gang faction is excluded");
assert.equal(canDonate({ name: 'Bladeburners', joined: true, favor: 200 }), false, 'configured non-donation factions are excluded');

assert.equal(getReputationDonationCost(1, 1, 1), 1_000_000, 'one reputation costs one million at unit multipliers');
assert.equal(getReputationDonationCost(0.000001, 1, 1), 1, 'positive fractional donation costs round up');
assert.equal(getReputationDonationCost(1, 2, 1), 500_000, 'player faction reputation multiplier reduces donation cost');
assert.equal(getReputationDonationCost(1, 1, 2), 500_000, 'BitNode faction work multiplier reduces donation cost');
assert.equal(getReputationDonationCost(0, 1, 1), 0, 'zero reputation has zero donation cost');

assert.equal(getRequiredReputationDonation(10, 4, 1, 1), 6_000_000, 'donations cover only the missing reputation');
assert.equal(getRequiredReputationDonation(4, 10, 1, 1), 0, 'no donation is needed when current reputation is sufficient');
assert.equal(getRequiredReputationDonation(-1, 0, 1, 1), 0, 'negative reputation requirements are clamped to zero');

const allow = (augmentation, overrides = {}) => shouldAllowAugmentationDonation({
    bitNode: 1,
    augmentation,
    neuroFluxName: 'NeuroFlux Governor',
    redPillName: 'The Red Pill',
    ownedAugmentations: [],
    deferRedPill: () => false,
    ...overrides,
});
assert.equal(allow({ name: 'Desired Aug', desired: true }), true, 'desired non-special augmentations may use donations');
assert.equal(allow({ name: 'Ordinary Aug', desired: false }), false, 'undesired augmentations do not use donations');
assert.equal(allow({ name: 'NeuroFlux Governor', desired: true }), false, 'NeuroFlux never uses donations');
assert.equal(allow({ name: 'The Red Pill', desired: true }), true, 'the Red Pill may use donations when not deferred');
assert.equal(allow({ name: 'The Red Pill' }, { deferRedPill: () => true }), false, 'the Red Pill donation is blocked while deferred');
assert.equal(allow({ name: 'Desired Aug', desired: true }, { bitNode: 3 }), false, 'ordinary desired-augmentation donations are disabled in BitNode 3');
assert.equal(allow({ name: 'The Red Pill' }, { bitNode: 8 }), true, 'the Red Pill exception remains available in BitNode 8');
assert.equal(allow({ name: 'The Red Pill' }, { bitNode: 10 }), true, 'the Red Pill exception remains available in BitNode 10');
assert.equal(allow({ name: 'The Red Pill' }, { ownedAugmentations: ['The Red Pill'] }), false, 'owned Red Pill donations are disabled');
assert.equal(allow({ name: 'Desired Aug', desired: true }, { ownedAugmentations: ['Desired Aug'] }), false, 'owned augmentations do not use donations');
let deferralChecks = 0;
assert.equal(allow({ name: 'Desired Aug', desired: true }, { deferRedPill: () => { deferralChecks++; return true; } }), true,
    'ordinary augmentation donation checks do not evaluate Red Pill deferral');
assert.equal(deferralChecks, 0, 'Red Pill deferral remains lazy for non-Red Pill augmentations');

assert.deepEqual(aggregateMaxFactionDonationCosts([]), { costByFaction: {}, totalCost: 0 },
    'an empty donation plan has no faction costs');
assert.deepEqual(aggregateMaxFactionDonationCosts([{ factionName: 'Daedalus', amount: 100 }]), {
    costByFaction: { Daedalus: 100 }, totalCost: 100,
}, 'a single faction donation is counted once');
assert.deepEqual(aggregateMaxFactionDonationCosts([
    { factionName: 'Daedalus', amount: 100 },
    { factionName: 'Daedalus', amount: 250 },
    { factionName: 'Daedalus', amount: 175 },
]), { costByFaction: { Daedalus: 250 }, totalCost: 250 },
'multiple planned augmentations from one faction use the largest required donation, not a sum');
assert.deepEqual(aggregateMaxFactionDonationCosts([
    { factionName: 'Daedalus', amount: 250 },
    { factionName: 'CyberSec', amount: 50 },
    { factionName: 'Daedalus', amount: 100 },
]), { costByFaction: { Daedalus: 250, CyberSec: 50 }, totalCost: 300 },
'donation maxima are summed across distinct factions');
assert.deepEqual(aggregateMaxFactionDonationCosts([
    { factionName: 'CyberSec', amount: 50 },
    { factionName: 'Daedalus', amount: 250 },
]), aggregateMaxFactionDonationCosts([
    { factionName: 'Daedalus', amount: 250 },
    { factionName: 'CyberSec', amount: 50 },
]), 'the result is independent of augmentation order');
assert.deepEqual(aggregateMaxFactionDonationCosts([
    { factionName: 'Daedalus', amount: 0 },
    { factionName: 'CyberSec', amount: -10 },
]), { costByFaction: {}, totalCost: 0 }, 'zero and negative donations do not add faction costs');

console.log('36 donation policy checks passed');

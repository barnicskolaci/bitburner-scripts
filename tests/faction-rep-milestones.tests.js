import assert from 'node:assert/strict';
import * as worker from '../work-for-factions.js';

assert.equal(typeof worker.isDesiredFactionAugmentation, 'function', 'faction work needs a real stat filter');
const { isDesiredFactionAugmentation: isDesired, chooseFactionRepMilestone, usesIncrementalFactionRepTargets } = worker;
const ordinaryStats = ['hacking', 'faction_rep', 'company_rep', 'charisma', 'hacknet', 'crime_money'];
const armor = 'NEMEAN Subdermal Weave';
const armorStats = { hacking: 1, hacking_exp: 1, faction_rep: 1, crime_money: 1, defense: 2.2 };

assert.equal(isDesired(armor, armorStats, ordinaryStats, []), false, 'neutral API entries do not match desired stats');
assert.equal(isDesired(armor, armorStats, ['def'], []), true, 'a combat route can value the armor');
assert.equal(isDesired(armor, armorStats, ordinaryStats, [armor]), true, 'an explicit augmentation is protected');
assert.equal(isDesired('hacking aug', { hacking_exp: 1.2, defense: 1 }, ordinaryStats, []), true);
assert.equal(isDesired('hash upgrade', { hacknet_node_purchase_cost: 0.9 }, ordinaryStats, []), true, 'lower cost is meaningful');
assert.equal(isDesired('special aug', { hacking: 1, defense: 1 }, ordinaryStats, []), true, 'keep augmentations with special effects');
assert.equal(isDesired('hacking aug', undefined, ordinaryStats, []), false, 'missing stat data does not imply a special effect');

const option = (name, requiredRep, cost) => ({ name, requiredRep, cost });
const first = option('Neural implant', 25_000, 22e6);
const alternative = option('Cheaper implant', 25_000, 17e6);
const expensive = option('Next tier', 1_750_000, 1e9);
const owned = option('Already queued', 15_000, 10e6);
const goals = [expensive, first, owned, alternative];
assert.equal(chooseFactionRepMilestone(goals, 10_000, new Set([owned.name])), alternative);
assert.equal(chooseFactionRepMilestone(goals, 25_000, new Set()), expensive, 'reassess after reaching the previous tier');
assert.equal(chooseFactionRepMilestone(goals, 1_750_000, new Set()), null);
assert.equal(chooseFactionRepMilestone([option('Invalid goal', NaN, 10)], 0, new Set()), null);

assert.equal(usesIncrementalFactionRepTargets(10, {}, 'The Syndicate'), true);
assert.equal(usesIncrementalFactionRepTargets(10, { first: ['The_Syndicate'] }, 'The Syndicate'), true,
    'prioritizing an invitation does not force a full faction buyout');
assert.equal(usesIncrementalFactionRepTargets(10, {}, 'The Covenant'), false, 'preserve the sleeve route');
assert.equal(usesIncrementalFactionRepTargets(10, {}, 'Daedalus'), false, 'preserve the victory route');
assert.equal(usesIncrementalFactionRepTargets(10, { 'crime-focus': true }, 'The Syndicate'), false);
assert.equal(usesIncrementalFactionRepTargets(10, { 'get-invited-to-every-faction': true }, 'The Syndicate'), false);
assert.equal(usesIncrementalFactionRepTargets(10, { 'prioritize-invites': true }, 'The Syndicate'), false);
for (const node of [6, 7, 8])
    assert.equal(usesIncrementalFactionRepTargets(node, {}, 'The Syndicate'), false);
for (const node of [1, 2, 3, 13])
    assert.equal(usesIncrementalFactionRepTargets(node, {}, 'The Syndicate'), true, 'Daedalus victory nodes use incremental targets');
console.log('Faction reputation stat filtering, milestones, and route checks passed');

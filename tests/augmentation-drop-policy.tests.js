import assert from 'node:assert/strict';
import { getAugmentationBudgetDropCandidate, shouldDemoteRedPillBudgetPriority } from '../augmentation-drop-policy.js';

const nf = 'NeuroFlux Governor';
const aug = (name, reputation = 0, price = 0, prereqs = []) => ({ name, reputation, price, prereqs });
const select = (augs, protectedPriorities = []) => getAugmentationBudgetDropCandidate(augs, protectedPriorities, nf);
const demotionBase = {
    bitNode: 3,
    redPillInstalled: false,
    daedalusJoined: true,
    redPillName: 'The Red Pill',
    redPill: { price: 100, reputation: 100 },
    plannedAugmentations: [aug('The Red Pill', 100, 100)],
    isDaedalusBatchTarget: item => item.name !== 'The Red Pill',
};
const demote = (overrides = {}) => shouldDemoteRedPillBudgetPriority({ ...demotionBase, ...overrides });

const nfLow = aug(nf, 100, 10);
const nfHigh = aug(nf, 200, 30);
assert.equal(select([aug('Protected', 0, 0), nfLow, nfHigh], ['Protected']), nfHigh,
    'the most expensive NeuroFlux level is dropped before other augmentations');

const prerequisite = aug('Prerequisite', 1, 1);
const dependent = aug('Dependent', 100, 100, ['Prerequisite']);
assert.equal(select([prerequisite, dependent]), dependent, 'unprotected leaf augmentations are dropped before their prerequisites');

const tieA = aug('Alpha', 1, 10);
const tieB = aug('Beta', 1, 10);
assert.equal(select([tieA, tieB]), tieB, 'ties use reverse name order after reputation and price');
assert.equal(select([aug('Expensive', 1, 20), aug('Cheap', 1, 10)]).name, 'Cheap',
    'price breaks ties after reputation');
assert.equal(select([aug('LowRep', 1, 100), aug('HighRep', 2, 1)]).name, 'LowRep',
    'reputation is the first tie-breaker');

const child = aug('Child', 0, 0, ['Root']);
const root = aug('Root', 0, 0, ['Child']);
assert.equal(select([child, root]), root,
    'when a prerequisite cycle leaves no unprotected leaf, the existing fallback considers all unprotected choices');

const priorityA = aug('Priority A');
const priorityB = aug('Priority B');
assert.equal(select([priorityA, priorityB], ['Priority A', 'Priority B']), priorityB,
    'when all choices are protected, the last present priority in priority order is dropped');
assert.equal(select([priorityA, aug('Ordinary')], ['Priority A']).name, 'Ordinary',
    'unprotected choices are preferred over protected priority augmentations');
assert.equal(select([priorityA], ['Missing', 'Priority A']), priorityA,
    'missing priorities are skipped when selecting the last protected candidate');
assert.equal(select([], []), null, 'an empty order has no drop candidate');

const betterTarget = aug('Daedalus Target', 101, 100);
const higherPriceTarget = aug('Expensive Target', 100, 101);
assert.equal(demote({ plannedAugmentations: [...demotionBase.plannedAugmentations, betterTarget] }), true,
    'a planned Red Pill is demoted when an eligible Daedalus target needs more reputation');
assert.equal(demote({ plannedAugmentations: [...demotionBase.plannedAugmentations, higherPriceTarget] }), true,
    'a planned Red Pill is demoted when an eligible Daedalus target costs more');
assert.equal(demote({ plannedAugmentations: [...demotionBase.plannedAugmentations, aug('Equal Target', 100, 100)] }), false,
    'equal reputation and price do not demote the Red Pill');
assert.equal(demote({ bitNode: 2 }), false, 'the demotion rule only applies in BitNode 3');
assert.equal(demote({ redPillInstalled: true }), false, 'an installed Red Pill disables the demotion rule');
assert.equal(demote({ daedalusJoined: false }), false, 'Daedalus must be joined');
assert.equal(demote({ redPill: undefined }), false, 'Red Pill data must exist');
assert.equal(demote({ plannedAugmentations: [betterTarget] }), false, 'the Red Pill must be in the planned batch');
assert.equal(demote({ isDaedalusBatchTarget: () => false, plannedAugmentations: [...demotionBase.plannedAugmentations, betterTarget] }), false,
    'only eligible Daedalus batch targets can trigger demotion');

console.log('19 augmentation drop policy checks passed');

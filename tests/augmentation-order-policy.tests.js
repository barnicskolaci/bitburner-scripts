import assert from 'node:assert/strict';
import { sortAugmentationsInPurchaseOrder } from '../augmentation-order-policy.js';

const nf = 'NeuroFlux Governor';
const aug = (name, { price = 0, reputation = 0, desired = false, prereqs = [] } = {}) =>
    ({ name, price, reputation, desired, prereqs });
const sort = (augmentations, bitNode = 1, owned = []) =>
    sortAugmentationsInPurchaseOrder(augmentations, bitNode, nf, owned);

const normal = [
    aug('Cheap', { price: 10, reputation: 1 }),
    aug('HighRep', { price: 50, reputation: 100 }),
    aug('Desired', { price: 20, reputation: 10, desired: true }),
    aug(nf, { price: 100, reputation: 500 }),
];
const normalArray = normal.slice();
const normalResult = sort(normalArray);
assert.equal(normalResult.augmentations, normalArray, 'sorting mutates and returns the supplied array');
assert.deepEqual(normalArray.map(({ name }) => name), ['HighRep', 'Desired', 'Cheap', nf],
    'ordinary nodes rank by reputation, then price, desired status, and put NeuroFlux last');
assert.deepEqual(normalResult.unresolved, [], 'fully sortable purchase orders have no unresolved augmentations');

const bn8 = [
    aug('Expensive', { price: 50, reputation: 100 }),
    aug('HighRepCheap', { price: 10, reputation: 100 }),
    aug('DesiredCheap', { price: 10, reputation: 1, desired: true }),
    aug(nf, { price: 5, reputation: 500 }),
];
sort(bn8, 8);
assert.deepEqual(bn8.map(({ name }) => name), [nf, 'DesiredCheap', 'HighRepCheap', 'Expensive'],
    'BN8 ranks by price before reputation and orders NeuroFlux like other augmentations by cost');

const prerequisite = aug('Prerequisite', { price: 100, reputation: 1 });
const dependent = aug('Dependent', { price: 1, reputation: 100, prereqs: ['Prerequisite'] });
const dependencyOrder = [dependent, prerequisite];
sort(dependencyOrder);
assert.deepEqual(dependencyOrder.map(({ name }) => name), ['Prerequisite', 'Dependent'],
    'prerequisites are scheduled ahead of higher-ranked dependents');

const ownedPrereq = aug('OwnedDependent', { prereqs: ['Owned'] });
const ownedArray = [ownedPrereq];
assert.deepEqual(sort(ownedArray, 1, ['Owned']).unresolved, [], 'owned prerequisites allow a candidate to be scheduled');

const cycleA = aug('Cycle A', { prereqs: ['Cycle B'] });
const cycleB = aug('Cycle B', { prereqs: ['Cycle A'] });
const cycleC = aug('Cycle C', { prereqs: ['Missing'] });
const unresolvedArray = [cycleB, cycleC, cycleA];
const unresolvedResult = sort(unresolvedArray);
assert.deepEqual(unresolvedResult.unresolved, [cycleA, cycleB, cycleC],
    'when no candidate is currently eligible, the remaining priority-sorted sequence is preserved');
assert.deepEqual(unresolvedArray, unresolvedResult.unresolved, 'the unresolved suffix remains in the in-place result');

const orderedNf = [aug(nf, { price: 20 }), aug('Regular'), aug(nf, { price: 5 })];
sort(orderedNf);
assert.deepEqual(orderedNf.map(({ name, price }) => [name, price]), [['Regular', 0], [nf, 5], [nf, 20]],
    'multiple NeuroFlux levels are ordered cheapest-first at the end');

console.log('7 augmentation order policy checks passed');

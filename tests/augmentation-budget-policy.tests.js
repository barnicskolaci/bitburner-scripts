import assert from 'node:assert/strict';
import { getAffordablePrefixByPurchaseOrder, getAugmentationPurchaseTotalCost } from '../augmentation-budget-policy.js';

const augs = [{ name: 'A', price: 100 }, { name: 'B', price: 100 }, { name: 'C', price: 50 }];
const affordable = (budget, multiplier = 1.5, order = augs) =>
    getAffordablePrefixByPurchaseOrder(order, budget, multiplier);

assert.deepEqual(affordable(99), [], 'an unaffordable first augmentation stops the prefix');
assert.deepEqual(affordable(100), [augs[0]], 'the first augmentation is included at the exact budget');
assert.deepEqual(affordable(249), [augs[0]], 'the next cost uses the augmentation count multiplier');
assert.deepEqual(affordable(250), [augs[0], augs[1]], 'the cumulative boundary includes the second augmentation');
assert.deepEqual(affordable(362.5), [augs[0], augs[1], augs[2]], 'each later price compounds the multiplier by count');
assert.deepEqual(affordable(1000, 1, [augs[2], augs[0], augs[1]]), [augs[2], augs[0], augs[1]],
    'the policy preserves the supplied purchase order');
assert.deepEqual(affordable(1000, 0), augs, 'a zero multiplier makes later count-adjusted costs zero');
assert.deepEqual(affordable(0, 1, []), [], 'empty purchase orders stay empty');
assert.deepEqual(affordable(Number.POSITIVE_INFINITY, 1, [{ name: 'Infinite', price: Number.POSITIVE_INFINITY }]),
    [{ name: 'Infinite', price: Number.POSITIVE_INFINITY }], 'infinite budgets retain the original comparison behavior');

assert.equal(getAugmentationPurchaseTotalCost([], 1.9), 0, 'an empty purchase order has zero total cost');
assert.equal(getAugmentationPurchaseTotalCost([{ price: 100 }], 1.9), 100, 'the first augmentation uses its base price');
assert.equal(getAugmentationPurchaseTotalCost([{ price: 100 }, { price: 100 }], 1.5), 250,
    'purchase-order cost applies the multiplier by purchase position');
assert.equal(getAugmentationPurchaseTotalCost([{ price: 100 }, { price: 100 }, { price: 50 }], 1.5), 362.5,
    'purchase-order total compounds the multiplier for each later item');
assert.equal(getAugmentationPurchaseTotalCost([{ price: 100 }, { price: 25 }], 1), 125,
    'a unit multiplier leaves prices unscaled');

console.log('14 augmentation budget policy checks passed');

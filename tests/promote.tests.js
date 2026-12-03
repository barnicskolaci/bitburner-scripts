import assert from 'node:assert/strict';
import { main } from '../promote.js';

const stop = new Error('stop loop');
const reads = ['  ECP  ', ''];
const promotions = [];
let sleeps = 0;
await assert.rejects(main({
    read: () => reads.shift() ?? '',
    dnet: { promoteStock: async symbol => promotions.push(symbol) },
    sleep: async milliseconds => {
        assert.equal(milliseconds, 5000);
        sleeps++;
        throw stop;
    },
}), error => error === stop);
assert.deepEqual(promotions, ['ECP']);
assert.equal(sleeps, 1);
console.log('2 promotion polling checks passed');
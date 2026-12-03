import assert from 'node:assert/strict';
import { main } from '../reserve.js';

const writes = [];
const prints = [];
const ns = {
    args: ['1.5m'],
    write: async (...args) => { writes.push(args); return true; },
    tprint: message => prints.push(message),
};

await main(ns);
assert.deepEqual(writes, [['reserve.txt', 1_500_000, 'w']]);
assert.deepEqual(prints, ['Set to reserve 1,500,000']);

const invalidWrites = [];
await main({ ...ns, args: ['not-a-number'], write: async (...args) => { invalidWrites.push(args); return true; } });
assert.equal(Number.isNaN(invalidWrites[0][1]), true, 'retain the helper behavior for an invalid numeric argument');
console.log('2 reserve argument and output checks passed');

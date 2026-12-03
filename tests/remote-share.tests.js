import assert from 'node:assert/strict';
import { main } from '../Remote/share.js';

let shares = 0;
await main({ share: async () => { shares++; } });
assert.equal(shares, 1);
console.log('1 remote share worker check passed');
import assert from 'node:assert/strict';
import { main } from '../share-home-worker.js';

const stop = new Error('stop sharing loop');
let shares = 0;
await assert.rejects(main({
    args: [],
    disableLog: () => {},
    share: async () => { shares++; throw stop; },
}), error => error === stop);
assert.equal(shares, 1, 'ordinary home sharing remains active without the lease flag');

shares = 0;
await main({
    args: ['--darknet-lease'],
    disableLog: () => {},
    getHostname: () => 'worker-1',
    fileExists: () => false,
    scp: async () => true,
    read: () => '',
    share: async () => { shares++; },
});
assert.equal(shares, 0, 'missing lease terminates the worker');

const originalNow = Date.now;
Date.now = () => 1000;
try {
const lease = JSON.stringify({
    status: 'active', method: 'direct-work', updated: 1000,
    etaMs: 60000, remainingRep: 1,
});
await assert.rejects(main({
    args: ['--darknet-lease'],
    disableLog: () => {},
    getHostname: () => 'worker-1',
    fileExists: () => true,
    scp: async () => true,
    read: () => lease,
    share: async () => { throw stop; },
}), error => error === stop, 'valid lease reaches the share call');
} finally {
    Date.now = originalNow;
}
console.log('3 share lease, expiry, and ordinary mode checks passed');
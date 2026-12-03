import assert from 'node:assert/strict';
import { main } from '../Tasks/tor-manager.js';

const onceCalls = { purchased: 0, sleeps: [], toasts: [], printed: [] };
let hasTor = false;
await main({
    args: [],
    hasTorRouter: () => hasTor,
    singularity: { purchaseTor: () => { onceCalls.purchased++; hasTor = true; return true; } },
    sleep: async ms => onceCalls.sleeps.push(ms),
    toast: (...args) => onceCalls.toasts.push(args),
    print: message => onceCalls.printed.push(message),
});
assert.equal(onceCalls.purchased, 1);
assert.deepEqual(onceCalls.sleeps, []);
assert.deepEqual(onceCalls.toasts, []);

const already = { purchases: 0, printed: [] };
await main({
    args: [],
    hasTorRouter: () => true,
    singularity: { purchaseTor: () => { already.purchases++; return true; } },
    sleep: async () => {},
    toast: () => {},
    print: message => already.printed.push(message),
});
assert.equal(already.purchases, 0);
assert.equal(already.printed.length, 2);
assert.equal(already.printed[1], 'Player already has Tor');

const continuous = { purchases: 0, sleeps: [], toasts: [] };
let checks = 0;
await main({
    args: ['-c'],
    hasTorRouter: () => ++checks === 3,
    singularity: { purchaseTor: () => { continuous.purchases++; return true; } },
    sleep: async ms => continuous.sleeps.push(ms),
    toast: (...args) => continuous.toasts.push(args),
    print: () => {},
});
assert.equal(continuous.purchases, 1);
assert.deepEqual(continuous.sleeps, [2000]);
assert.deepEqual(continuous.toasts, [['Purchased the Tor router!', 'success']]);
console.log('4 TOR early-purchase and retry checks passed');
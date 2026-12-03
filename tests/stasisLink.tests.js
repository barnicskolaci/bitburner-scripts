import assert from 'node:assert/strict';
import { main } from '../stasisLink.js';

async function run({ hostname = 'worker-1', linked = [], limit = 2, maxRam = 256 } = {}) {
    const calls = [];
    await main({
        getHostname: async () => hostname,
        dnet: {
            getStasisLinkedServers: async () => linked,
            getStasisLinkLimit: async () => limit,
            setStasisLink: async enabled => calls.push(enabled),
        },
        getServerMaxRam: async host => { assert.equal(host, hostname); return maxRam; },
    });
    return calls;
}

assert.deepEqual(await run(), [true]);
assert.deepEqual(await run({ hostname: 'home' }), []);
assert.deepEqual(await run({ linked: ['worker-1'] }), []);
assert.deepEqual(await run({ linked: ['a', 'b'], limit: 2 }), []);
assert.deepEqual(await run({ maxRam: 255.99 }), []);
console.log('5 stasis-link eligibility checks passed');
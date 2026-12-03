import assert from 'node:assert/strict';
import { upgradeHacknet } from '../hacknet-upgrade-manager.js';

function makeNs({ money = 1000, reserve = '', cost = 100, purchaseResult = 0 } = {}) {
    const writes = [];
    const ns = {
        pid: 7,
        args: [],
        getPlayer: () => ({ money, mults: { hacknet_node_money: 1 } }),
        getResetInfo: () => ({ currentNode: 1, lastNodeReset: 10, lastAugReset: 20 }),
        read: () => reserve,
        write: async (...args) => { writes.push(args); return true; },
        print: () => {},
        toast: () => {},
        hacknet: {
            numNodes: () => 0,
            maxNumNodes: () => 4,
            hashCapacity: () => 0,
            getPurchaseNodeCost: () => cost,
            purchaseNode: () => purchaseResult,
        },
    };
    return { ns, writes };
}

const options = { 'calibrated-roi': true, 'hash-servers': false, 'node-money-multiplier': 1, reserve: null, toast: false };
const ready = makeNs();
assert.equal(await upgradeHacknet(ready.ns, 500, 100, options), 100);
assert.equal(ready.writes.length, 1);
const record = JSON.parse(ready.writes[0][1]);
assert.equal(record.event, 'hacknet_roi_purchase');
assert.equal(record.kind, 'new');
assert.equal(record.payoffSeconds, 100 / 1.5);

const longPayback = makeNs();
assert.equal(await upgradeHacknet(longPayback.ns, 500, 30, options), false);
assert.equal(longPayback.writes.length, 0);

const reserved = makeNs({ reserve: '950' });
assert.equal(await upgradeHacknet(reserved.ns, 500, 100, options), false);
assert.equal(reserved.writes.length, 0);

const failed = makeNs({ purchaseResult: -1 });
assert.equal(await upgradeHacknet(failed.ns, 500, 100, options), 0);
assert.equal(failed.writes.length, 0);
console.log('4 Hacknet manager purchase checks passed');

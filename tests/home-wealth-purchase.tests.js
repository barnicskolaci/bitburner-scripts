import assert from 'node:assert/strict';
import { checkInfrastructure, homeWealthPurchase } from '../infrastructure-policy.js';
import { liquidateForHomeRam, requestHomeRamLiquidity } from '../Tasks/ram-manager.js';

const inputs = { cost: 30, cash: 100, stocks: 300, reserve: 20 };
assert.equal(homeWealthPurchase(inputs).allow, true, 'cash plus stocks determines the 10% budget');
assert.equal(homeWealthPurchase({ ...inputs, cost: 40 }).allow, true, 'exactly ten percent is permitted');
assert.equal(homeWealthPurchase({ ...inputs, cost: 41 }).allow, false, 'each purchase is limited to ten percent of current wealth');
assert.equal(homeWealthPurchase({ ...inputs, cash: 35 }).allow, false, 'protected cash remains available');
assert.equal(homeWealthPurchase({ ...inputs, cash: 10, reserve: 0 }).reason, 'home-wealth-liquidation-needed', 'liquidate when stocks can fund a qualifying upgrade');
assert.equal(homeWealthPurchase({ ...inputs, cash: 10, stocks: 0 }).allow, false, 'cannot invest unavailable wealth');
assert.equal(homeWealthPurchase({ ...inputs, sleeveFundable: true }).allow, false, 'fundable sleeve purchases remain protected');
assert.equal(homeWealthPurchase({ ...inputs, stocks: NaN }).allow, false, 'unknown wealth cannot authorize spending');
const ns = { getResetInfo: () => ({lastNodeReset: 1, lastAugReset: 2}), read: () => '' };
const decision = checkInfrastructure(ns, {kind: 'home', cost: 30, addedRam: 512, homeRam: 512, cash: 100,
  reserve: 20, homeWealth: {stocks: 300}});
assert.equal(decision.reason, 'home-wealth-purchase', 'home RAM can use the wealth allowance without scheduler pressure');
assert.equal(checkInfrastructure(ns, {kind:'home',cost:41,addedRam:512,homeRam:512,cash:100,
  reserve:20,homeWealth:{stocks:300}}).reason, 'home-wealth-limit', 'other purchase paths do not bypass the 10% ceiling');
const calls = [];
const liquidator = { run: (...args) => { calls.push(args); return 42; }, isRunning: () => false, sleep: async () => {} };
assert.equal(await liquidateForHomeRam(liquidator), true);
assert.deepEqual(calls[0], ['stockmaster.js', 1, '--liquidate', '--keep-trader', '--liquidation-pause-ms', 60000]);
assert.equal(await liquidateForHomeRam({ ...liquidator, run: () => 0 }), false, 'failure to launch defers the upgrade');
let priority;
const trader = { ps: () => [{filename:'stockmaster.js',args:[]}],
  getResetInfo: () => ({lastNodeReset:1,lastAugReset:2}),
  write: async (_file,value) => { priority=JSON.parse(value); } };
assert.equal(await requestHomeRamLiquidity(trader,512,30,20), true);
assert.equal(priority.cost,30);
assert.equal(priority.reserve,20);
assert.equal(await requestHomeRamLiquidity({...trader,ps:()=>[]},512,30,20), false);
console.log('Home wealth purchase budget and reserve checks passed');

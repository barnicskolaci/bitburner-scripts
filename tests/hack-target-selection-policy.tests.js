import assert from 'node:assert/strict';
import { getBestXpFarmTarget, getXpFarmTargetsByExp, isViableMoneyTarget } from '../hack-schedule-policy.js';
import {
    getBaselineBestXpFarmTarget,
    getBaselineMoneyTargetViability,
    getBaselineXpFarmTargets,
} from './fixtures/hack-schedule-baseline.js';

const target = (name, { root = false, canCrack = false, canHack = true, shouldHack = true, exp = 0 } = {}) => ({
    name,
    hasRoot: () => root,
    canCrack: () => canCrack,
    canHack: () => canHack,
    shouldHack: () => shouldHack,
    getExpPerSecond: () => exp,
});
const servers = [
    target('Rooted lower XP', { root: true, exp: 4 }),
    target('Crackable high XP', { canCrack: true, exp: 9 }),
    target('Unrooted unavailable', { exp: 99 }),
    target('Rooted but cannot hack', { root: true, canHack: false, exp: 100 }),
    target('Rooted but excluded', { root: true, shouldHack: false, exp: 1000 }),
    target('Rooted XP tie', { root: true, exp: 9 }),
];
const gates = {
    hasRootOrCanCrack: server => server.hasRoot() || server.canCrack(),
    canHack: server => server.canHack(),
    shouldHack: server => server.shouldHack(),
    expPerSecond: server => server.getExpPerSecond(),
};

assert.deepEqual(getXpFarmTargetsByExp(servers, gates), getBaselineXpFarmTargets(servers),
    'XP targets use root/crack, hackability, and shouldHack gates with descending stable XP ranking');
assert.equal(getBestXpFarmTarget(servers, gates), getBaselineBestXpFarmTarget(servers),
    'the best XP target is the first item from the original ordering');
assert.equal(getBestXpFarmTarget([], gates), undefined, 'an empty target list keeps its undefined best target');

let percentageChecks = 0;
const moneyServer = {
    shouldHack: () => true,
    percentageStolenPerHackThread: () => { percentageChecks++; return 0.2; },
};
let baselinePercentageChecks = 0;
const baselineMoneyServer = {
    shouldHack: () => true,
    percentageStolenPerHackThread: () => { baselinePercentageChecks++; return 0.2; },
};
const viability = (server, moneyFocus, maxStealPercentage) => isViableMoneyTarget(
    server, moneyFocus, maxStealPercentage, targetServer => targetServer.shouldHack(),
    targetServer => targetServer.percentageStolenPerHackThread(),
);
for (const [moneyFocus, cap] of [[false, 0], [true, 0.2], [true, 0.19], [true, 0.3]]) {
    assert.equal(viability(moneyServer, moneyFocus, cap),
        getBaselineMoneyTargetViability(baselineMoneyServer, moneyFocus, cap),
        `money target viability matches the original formula for focus=${moneyFocus}, cap=${cap}`);
}
assert.equal(percentageChecks, 3, 'money-focus percentage is evaluated only for money-focused candidates');
assert.equal(baselinePercentageChecks, 3, 'the original formula evaluates percentage only for money-focused candidates');
const rejectedServer = { shouldHack: () => false, percentageStolenPerHackThread: () => assert.fail('percentage check must short-circuit') };
assert.equal(viability(rejectedServer, true, 1), false, 'shouldHack failure prevents a percentage query');

console.log('9 hack target-selection policy cases match the original JavaScript');

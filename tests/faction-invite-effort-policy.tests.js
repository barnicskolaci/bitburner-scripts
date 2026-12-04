import assert from 'node:assert/strict';
import {
    assessMandatoryInvite,
    estimateInviteCrimeMs,
    getFactionInviteBudgetMs,
    shouldDeferOptionalCombatTraining,
} from '../faction-invite-effort-policy.js';

const hour = 60 * 60 * 1000;

assert.equal(getFactionInviteBudgetMs(10, 30, false, 2 * hour), 30 * 60 * 1000,
    'a positive configured budget overrides the node default');
assert.equal(getFactionInviteBudgetMs(10, 0, false, 2 * hour), hour,
    'BN10 gets a one-hour default when invites are not explicitly prioritized');
assert.equal(getFactionInviteBudgetMs(10, 0, true, 2 * hour), 2 * hour,
    'explicitly prioritized BN10 invites get the normal combat-training budget');
assert.equal(getFactionInviteBudgetMs(9, Number.NaN, false, 2 * hour), 2 * hour,
    'other nodes use the normal budget for invalid configured values');
assert.equal(getFactionInviteBudgetMs(10, Number.POSITIVE_INFINITY, false, 2 * hour), hour,
    'non-finite configuration falls back to the BN10 default');

assert.equal(estimateInviteCrimeMs(0, 0, null, Number.NaN), 0,
    'no crime requirement needs no estimate even if telemetry is absent');
assert.equal(estimateInviteCrimeMs(1, 0, null, 0.5), null,
    'missing crime data leaves a required crime estimate unknown');
assert.equal(estimateInviteCrimeMs(1, 0, { time: 10, kills: 1, karma: -1 }, 0), Number.POSITIVE_INFINITY,
    'zero crime chance makes a required crime target impractical');
assert.equal(estimateInviteCrimeMs(10, 0, { time: 10000, kills: 3, karma: -1 }, 0.5), 80000,
    'kill count rounds up to whole successes and accounts for chance');
assert.equal(estimateInviteCrimeMs(0, 20, { time: 7000, kills: 0, karma: -6 }, 0.8), 35000,
    'karma estimate uses the absolute per-success karma change');
assert.equal(estimateInviteCrimeMs(10, 20, { time: 1000, kills: 2, karma: -5 }, 2), 5000,
    'combined estimate uses the larger requirement and caps chance at one');
assert.equal(estimateInviteCrimeMs(1, 0, { time: 1, kills: 0, karma: 0 }, 0.5), Number.POSITIVE_INFINITY,
    'a required target with no matching crime progress is unbounded');

const within = { combatMs: 30000, crimeMs: 30000, hackBlocked: false, crimeBlocked: false, budgetMs: 60000 };
assert.deepEqual(assessMandatoryInvite(within), { defer: false, reason: 'within assessed focus budget' });
assert.deepEqual(assessMandatoryInvite({ ...within, crimeBlocked: true }),
    { defer: true, reason: 'required crime disabled' }, 'crime block has first precedence');
assert.deepEqual(assessMandatoryInvite({ ...within, combatMs: Number.POSITIVE_INFINITY, hackBlocked: true }),
    { defer: true, reason: 'combat training exceeds budget' }, 'combat feasibility precedes the hacking blocker');
assert.deepEqual(assessMandatoryInvite({ ...within, hackBlocked: true }),
    { defer: true, reason: 'hacking requirement currently impractical' });
assert.deepEqual(assessMandatoryInvite({ ...within, crimeMs: Number.POSITIVE_INFINITY }),
    { defer: true, reason: 'estimated focus time exceeds budget' });
assert.deepEqual(assessMandatoryInvite({ ...within, crimeMs: 30001 }),
    { defer: true, reason: 'estimated focus time exceeds budget' }, 'combined focus time over budget is deferred');
assert.deepEqual(assessMandatoryInvite({ ...within, crimeMs: null }),
    { defer: false, reason: 'within assessed focus budget' }, 'an unknown crime estimate does not add time');
assert.deepEqual(assessMandatoryInvite({ ...within, crimeMs: undefined }),
    { defer: false, reason: 'within assessed focus budget' }, 'an omitted crime estimate remains unknown');

assert.equal(shouldDeferOptionalCombatTraining('Other', ['Target'], 9 * hour, 8 * hour), false,
    'non-required factions are never delayed by the optional training estimate');
assert.equal(shouldDeferOptionalCombatTraining('Target', ['Target'], 8 * hour, 8 * hour), false,
    'the maximum optional training estimate is inclusive');
assert.equal(shouldDeferOptionalCombatTraining('Target', ['Target'], 8 * hour + 1, 8 * hour), true);
assert.equal(shouldDeferOptionalCombatTraining('Target', ['Target'], Number.POSITIVE_INFINITY, 8 * hour), true,
    'an unbounded optional training estimate is deferred');

console.log('23 faction invite effort policy checks passed');

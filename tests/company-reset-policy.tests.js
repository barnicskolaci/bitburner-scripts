import assert from 'node:assert/strict';
import { companyResetMaxMs, corporateFactions, evaluateCompanyReset } from '../company-reset-policy.js';

const base = {
    now: 1000,
    company: 'ECorp',
    faction: 'ECorp',
    rep: 950000,
    target: 1000000,
    favor: 0,
    repPerSec: 200,
    exclusive: 1,
    eligible: true,
};
const evaluate = overrides => evaluateCompanyReset({ ...base, ...overrides });

assert.equal(companyResetMaxMs, 600000);
assert.equal(corporateFactions['Fulcrum Technologies'], 'Fulcrum Secret Technologies');
assert.deepEqual(evaluate({ critical: true }), { decision: 'reset', reason: 'priority-reset', hold: null });
assert.equal(evaluate({ prior: { company: 'ECorp', faction: 'ECorp', startedAt: 0, deadline: 2000, closed: true } }).reason, 'hold-already-used');
assert.equal(evaluate({ prior: { company: 'ECorp', faction: 'ECorp', startedAt: 0, deadline: 900, closed: false } }).reason, 'deadline-reached');
assert.deepEqual(evaluate({ prior: { company: 'ECorp', faction: 'ECorp', startedAt: 500, deadline: 2000, closed: false }, joined: true }), {
    decision: 'reset', reason: 'faction-joined', heldMs: 500,
    hold: { company: 'ECorp', faction: 'ECorp', startedAt: 500, deadline: 2000, closed: true },
});
assert.equal(evaluate({ prior: { company: 'MegaCorp', faction: 'ECorp', startedAt: 0, deadline: 2000, closed: false } }).reason, 'company-changed');
assert.equal(evaluate({ eligible: false }).reason, 'no-useful-active-unlock');
assert.equal(evaluate({ exclusive: 0 }).reason, 'no-useful-active-unlock');
assert.equal(evaluate({ rep: Number.NaN }).reason, 'unknown-reputation');
assert.equal(evaluate({ rep: 700000 }).reason, 'too-far-from-unlock');

const hold = evaluate({});
assert.equal(hold.decision, 'hold');
assert.equal(hold.reason, 'near-useful-company-unlock');
assert.deepEqual(hold.hold, { company: 'ECorp', faction: 'ECorp', startedAt: 1000, deadline: 601000, closed: false });
assert.equal(hold.etaMs, 250000);
assert.equal(evaluate({ rep: 1000000, repPerSec: 0 }).reason, 'awaiting-invite-or-join');
assert.equal(evaluate({ rep: 900000, repPerSec: 100 }).reason, 'unlock-outside-hold-budget');
assert.equal(evaluate({ rep: 800000, repPerSec: 1000 }).reason, 'reset-rebuild-competitive');

const prior = { company: 'ECorp', faction: 'ECorp', startedAt: 0, deadline: 600000, closed: false };
assert.equal(evaluate({ now: 550000, prior }).reason, 'unlock-outside-hold-budget');
assert.equal(evaluate({ now: 550000, prior: { ...prior, deadline: 1100000 } }).decision, 'hold');
console.log('17 company reset policy checks passed');

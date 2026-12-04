import assert from 'node:assert/strict';
import {
    compareRepInfiltrationTargets,
    estimateInfiltrationRunTimeMs,
    estimateRepInfiltrationEtaMs,
    getRepInfiltrationTargetStats,
} from '../infiltration-rep-policy.js';

const runtime = infiltration => infiltration.runMs;
const target = ({ tradeRep = 0, difficulty = 0, city = 'A', marketEtaMs, runMs = 1000 } = {}) => ({
    reward: { tradeRep }, difficulty, location: { city },
    marketPlan: marketEtaMs === undefined ? undefined : { etaMs: marketEtaMs }, runMs,
});

assert.equal(estimateInfiltrationRunTimeMs(4, 2, 500), 500, 'a valid observed runtime wins');
assert.equal(estimateInfiltrationRunTimeMs(4, 2, 0), 20000, 'fallback runtime combines clearance and difficulty');
assert.equal(estimateInfiltrationRunTimeMs(0, 0, Number.NaN), 4000, 'fallback clearance and difficulty use their original defaults');
assert.equal(estimateInfiltrationRunTimeMs(4, 2, Number.POSITIVE_INFINITY), 20000, 'invalid observations use the fallback');

const cached = target({ tradeRep: 100, marketEtaMs: 1500, runMs: 9000 });
assert.equal(estimateRepInfiltrationEtaMs(cached, 100, false, runtime), 1500,
    'a finite market-plan ETA is authoritative without training');
assert.equal(estimateRepInfiltrationEtaMs(cached, 100, false, runtime, 1), 9001,
    'training time disables the cached ETA and is added to a fresh run estimate');
assert.equal(estimateRepInfiltrationEtaMs(target({ tradeRep: 10, runMs: 5000 }), 21, true, runtime), 45000,
    'reputation ETA rounds up runs and adds the 30-second travel penalty');
assert.equal(estimateRepInfiltrationEtaMs(target({ tradeRep: 0, runMs: 5000 }), 0, false, runtime), 5000,
    'ETA retains a minimum one-run estimate when remaining reputation is zero');

assert.deepEqual(getRepInfiltrationTargetStats(target({ tradeRep: 100, difficulty: 5 }), 80, 'A', runtime), {
    tradeRep: 100, difficulty: 5, runCount: 1, overshoot: 20, travelPenalty: 0, etaMs: 1000,
});
assert.deepEqual(getRepInfiltrationTargetStats(target({ tradeRep: 0, difficulty: 2, city: 'B' }), 10, 'A', runtime), {
    tradeRep: 0, difficulty: 2, runCount: Number.POSITIVE_INFINITY, overshoot: Number.POSITIVE_INFINITY,
    travelPenalty: 1, etaMs: 40000,
});

assert.ok(compareRepInfiltrationTargets(
    target({ tradeRep: 100, difficulty: 9, runMs: 5000 }),
    target({ tradeRep: 80, difficulty: 1, runMs: 1000 }), 50, 'A', runtime,
) > 0, 'single-run targets rank by ETA before difficulty');
assert.ok(compareRepInfiltrationTargets(
    target({ tradeRep: 100, runMs: 10000 }), target({ tradeRep: 80, runMs: 1000 }), 150, 'A', runtime,
) < 0, 'multi-run targets rank by reputation per run before ETA');
assert.ok(compareRepInfiltrationTargets(
    target({ tradeRep: 100, difficulty: 1, city: 'A' }),
    target({ tradeRep: 100, difficulty: 1, city: 'B' }), 80, 'A', runtime,
) < 0, 'travel is a tie-breaker after difficulty for single-run targets');

console.log('11 infiltration reputation policy checks passed');

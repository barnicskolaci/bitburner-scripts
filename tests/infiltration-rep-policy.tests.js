import assert from 'node:assert/strict';
import {
    compareRepInfiltrationTargets,
    canHandleRepInfiltrationDifficulty,
    estimateInfiltrationRunTimeMs,
    estimateBlendedTrainingInfiltrationEtaMs,
    estimateRepInfiltrationEtaMs,
    getRepInfiltrationTargetStats,
    rankInfiltrationTrainingCandidates,
    observeInfiltrationRun,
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

const trainingTarget = target({ tradeRep: 30, city: 'B', runMs: 5000 });
const currentBest = target({ tradeRep: 10, runMs: 10000, marketPlanEtaMs: undefined });
currentBest.marketPlan = { nextReward: 20 };
assert.equal(estimateBlendedTrainingInfiltrationEtaMs(currentBest,
    { location: trainingTarget, trainingTimeMs: 25000 }, 100, 'A', runtime), 65000,
    'blended ETA credits two current runs during training, then includes target travel and runs');
assert.equal(estimateBlendedTrainingInfiltrationEtaMs(currentBest,
    { location: trainingTarget, trainingTimeMs: 50000 }, 100, 'A', runtime), 50000,
    'training alone completes the remaining reputation target');

const trainingCandidates = [
    { location: target({ tradeRep: 10 }), requiredCombatStat: 100, blendedEtaMs: 100, trainingTimeMs: 1, totalEtaMs: 2 },
    { location: target({ tradeRep: 30 }), requiredCombatStat: 200, blendedEtaMs: 80, trainingTimeMs: 1, totalEtaMs: 2 },
    { location: target({ tradeRep: 50 }), requiredCombatStat: 300, blendedEtaMs: 80, trainingTimeMs: 1, totalEtaMs: 2 },
    { location: target({ tradeRep: 70 }), requiredCombatStat: 150, blendedEtaMs: 80, trainingTimeMs: 1, totalEtaMs: 2 },
    { location: target({ tradeRep: 90 }), requiredCombatStat: 10, blendedEtaMs: 150, trainingTimeMs: 1, totalEtaMs: 2 },
];
assert.deepEqual(rankInfiltrationTrainingCandidates(trainingCandidates, 150),
    [trainingCandidates[3], trainingCandidates[2], trainingCandidates[1], trainingCandidates[0]],
    'training candidates beat the current ETA first, then rank by blended ETA, rep, and required stat');

let requiredStatCalls = 0;
const requiredStat = () => { requiredStatCalls++; return 0; };
assert.equal(canHandleRepInfiltrationDifficulty(9, Number.NaN, requiredStat, 10), true,
    'difficulty below the target cap is immediately feasible');
assert.equal(requiredStatCalls, 0, 'easier targets skip the combat-floor calculation');
assert.equal(canHandleRepInfiltrationDifficulty(10, 100, requiredStat, 10), true,
    'at-cap targets qualify when current combat stats meet the floor');
assert.equal(canHandleRepInfiltrationDifficulty(10, 100, () => 1, 10), false,
    'at-cap targets defer when additional combat training is required');
assert.equal(canHandleRepInfiltrationDifficulty(11, Number.POSITIVE_INFINITY, requiredStat, 10), false,
    'missing or invalid security data cannot qualify a high-difficulty target');

const initialObservation = { reliability: 1, runtimeMs: undefined };
assert.equal(observeInfiltrationRun(initialObservation, null), null, 'missing results are ignored');
assert.equal(observeInfiltrationRun(initialObservation, { success: true, durationMs: 0 }), null,
    'non-positive run durations are ignored');
assert.equal(observeInfiltrationRun(initialObservation, { success: true, durationMs: Number.NaN }), null,
    'non-finite run durations are ignored');
assert.deepEqual(observeInfiltrationRun(initialObservation, { success: true, durationMs: 1000 }), {
    reliability: 1, runtimeMs: 1000, updateReliability: true, updateRuntime: true,
}, 'successful runs retain full reliability and seed the runtime');
assert.deepEqual(observeInfiltrationRun({ reliability: 0.5, runtimeMs: 5000 }, { success: true, durationMs: 1000 }), {
    reliability: 0.625, runtimeMs: 3400, updateReliability: true, updateRuntime: true,
}, 'successful runs smooth runtime at the existing 60/40 weighting');
assert.deepEqual(observeInfiltrationRun(initialObservation, { success: false, durationMs: 1000, reason: 'hospitalized' }), {
    reliability: 0.75, runtimeMs: undefined, updateReliability: true, updateRuntime: false,
}, 'hospitalization lowers reliability without changing runtime');
assert.deepEqual(observeInfiltrationRun({ reliability: 0.8, runtimeMs: 5000 }, { success: false, durationMs: 1000, reason: 'timeout' }), {
    reliability: 0.6000000000000001, runtimeMs: 5000, updateReliability: true, updateRuntime: false,
}, 'timeout updates reliability while preserving the successful runtime estimate');
assert.equal(observeInfiltrationRun(initialObservation, { success: false, durationMs: 1000, reason: 'unexpected' }), null,
    'unclassified failures do not affect observations');

console.log('26 infiltration reputation policy checks passed');

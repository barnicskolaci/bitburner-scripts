import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as policy from '../neuroflux-policy.js';

const hour = 60 * 60 * 1000;
const baseline = {
    ageMs: 3 * hour, nextEtaMs: null, queued: 0, budget: 1e12, price: 1e6,
    repRequired: 1000, supplierRep: 1e6, queuePriceMultiplier: 1.9, levelGain: 1.01
};

const evaluate = overrides => policy.evaluateNeuroFluxReset({ ...baseline, ...overrides });
assert.deepEqual(policy.inferNeuroFluxLevels(500 * 1.14 ** 4 * 1.5, 1.5,
    ['NeuroFlux Governor'], ['NeuroFlux Governor', 'NeuroFlux Governor', 'NeuroFlux Governor']),
    { installed: 2, queued: 2 });
assert.deepEqual(policy.inferNeuroFluxLevels(500 * 1.14 ** 4.2, 1.5, [], []), { installed: null, queued: 0 });
assert.equal(policy.countQueuedNeuroFlux(['NeuroFlux Governor'], ['NeuroFlux Governor', 'NeuroFlux Governor', 'NeuroFlux Governor']), 2);
assert.ok(Math.abs(policy.queuedAugmentationPriceMultiplier(2) - 1.786) < 1e-12);
assert.equal(Number.isNaN(policy.queuedAugmentationPriceMultiplier(4)), true);
assert.equal(policy.isNeuroFluxLeftoverPolicy(5), true);
assert.equal(policy.isNeuroFluxLeftoverPolicy(10), false);
assert.equal(policy.meetsInstallCount({ leftoverOnly: true, unique: 2, total: 20, uniqueThreshold: 3, totalThreshold: 10 }), false);
assert.equal(policy.meetsInstallCount({ leftoverOnly: false, unique: 2, total: 10, uniqueThreshold: 3, totalThreshold: 10 }), true);

assert.equal(evaluate().install, true, 'an affordable batch pays back before the planning horizon');
assert.equal(evaluate().minimumLevels, 16, 'minimum comes from recovery and multiplier gain');
assert.equal(evaluate({ budget: 1e6 }).install, false, 'one cheap level does not cover recovery');
assert.equal(evaluate({ nextEtaMs: 5 * 60 * 1000 }).install, false, 'wait for a nearby concrete target');
assert.equal(evaluate({ ageMs: 10 * 60 * 1000 }).install, false, 'do not churn during recovery');
assert.equal(evaluate({ supplierRep: 999 }).install, false, 'cash alone cannot buy levels');
assert.equal(evaluate({ budget: 0, queued: 16 }).install, true, 'queued levels require no new cash or rep');
assert.equal(evaluate({ budget: 0, queued: 15 }).install, false, 'queued filler does not trigger a reset');
assert.equal(evaluate({ levelGain: 1 }).install, false, 'no progression gain means no payback');

const quote = options => policy.quoteNeuroFluxLevels({ ...baseline, ...options });
assert.deepEqual(quote({ budget: 3_166_000 }), { levels: 2, cost: 3_166_000 });
assert.equal(quote({ budget: 3_165_999 }).levels, 1, 'apply both price multipliers');
assert.equal(quote({ supplierRep: 1139 }).levels, 1, 'apply reputation scaling after each level');
assert.equal(quote({ price: 0 }).levels, 0, 'refuse an invalid quote');

// Run ascend's real entry point and generated sweep command against a mock game.
const ascendUrl = new URL('../ascend.js', import.meta.url).href;
const helpers = `
    export const log = (ns, text) => ns.logs.push(text);
    export const getConfiguration = ns => ns.options;
    export const optionalStringOption = name => [name, null];
    export const getFilePath = path => path;
    export const getActiveSourceFiles = async () => ({ 4: 3 });
    export const waitForProcessToComplete = async () => {};
    export const getStockSymbols = async () => [];
    export const liquidateAugmentationStocks = async ns => ({ ok: ns.settled });
    export const runCommand = async (ns, command) => {
        if (command.includes('installAugmentations')) ns.install();
        if (command.includes('softReset')) throw Error('Unexpected soft reset');
        return 1;
    };
    export const getNsDataThroughFile = async (ns, command, path, args) =>
        Function('ns', 'return ' + command)({ ...ns, args });
`;
const hook = registerHooks({
    resolve(specifier, context, next) {
        if (context.parentURL === ascendUrl && specifier === './helpers.js')
            return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(helpers)}` };
        return next(specifier, context);
    }
});
const { main } = await import(ascendUrl);
hook.deregister();

async function runAscend({ cash = 4e6, settled = true, minimum = 2, failAfter = Infinity, queued = 0 } = {}) {
    const name = 'NeuroFlux Governor';
    const installed = [name];
    const owned = [...installed, ...Array(queued).fill(name)];
    const reset = { currentNode: 10, lastNodeReset: 1, lastAugReset: 2 };
    const launched = [];
    let bought = 0, installs = 0;
    const ns = {
        options: { 'install-augmentations': true, 'minimum-neuroflux': minimum, 'sweep-exclusions': '{}',
            'skip-faction-manager-purchase': true, 'on-reset-script': 'autopilot.js' },
        settled, logs: [], disableLog() {}, sleep: async () => {}, write: async () => {},
        read: () => '{"nodeStart":1,"augStart":2,"attempts":1}', scriptRunning: () => false,
        getScriptName: () => 'ascend.js', isRunning: () => false, getResetInfo: () => ({ ...reset }),
        run: script => launched.push(script), install: () => { installs++; reset.lastAugReset++; },
        getPlayer: () => ({ money: cash, factions: ['CyberSec'] }),
        singularity: {
            stopAction() {},
            getOwnedAugmentations: pending => pending ? owned : installed,
            getAugmentationsFromFaction: () => [name],
            getAugmentationPrice: () => 1e6 * (1.14 * 1.9) ** bought,
            getAugmentationRepReq: () => 500 * 1.14 ** bought,
            getFactionRep: () => 1e5,
            purchaseAugmentation() {
                if (bought >= failAfter) return false;
                cash -= this.getAugmentationPrice();
                bought++;
                owned.push(name);
                return true;
            }
        }
    };
    await main(ns);
    return { bought, installs, launched };
}

assert.deepEqual(await runAscend(), { bought: 2, installs: 1, launched: ['spend-hacknet-hashes.js', 'cleanup.js'] });
assert.equal((await runAscend({ cash: 9e6 })).bought, 3, 'sweep continues past the required minimum');
assert.deepEqual(await runAscend({ cash: 2e6 }),
    { bought: 0, installs: 0, launched: ['spend-hacknet-hashes.js', 'autopilot.js'] }, 'live budget changed');
assert.deepEqual(await runAscend({ settled: false }),
    { bought: 0, installs: 0, launched: ['spend-hacknet-hashes.js', 'autopilot.js'] }, 'liquidation failed');
assert.deepEqual(await runAscend({ failAfter: 1 }),
    { bought: 1, installs: 0, launched: ['spend-hacknet-hashes.js', 'autopilot.js'] }, 'partial purchase does not pay back');
assert.equal((await runAscend({ queued: 2, cash: 0 })).installs, 1, 'same-cycle committed queue can be installed');
console.log('NeuroFlux reset, queue, and handoff checks passed');

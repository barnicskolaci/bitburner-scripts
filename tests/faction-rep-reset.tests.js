import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Use the real reset decision and history readers with saved Bitburner status fixtures.
const managerUrl = new URL('../faction-manager.js', import.meta.url).href;
const hook = registerHooks({
    load(url, context, next) {
        const loaded = next(url, context);
        if (url !== managerUrl) return loaded;
        return {
            ...loaded,
            source: String(loaded.source) + `
                export function evaluateFixture(ns, reset, status) {
                    bitNode = reset.currentNode;
                    options = {};
                    playerData = { money: 1e9 };
                    stockValue = 0;
                    ownedAugmentations = []; installedAugmentations = []; purchaseableAugs = [];
                    desiredStatsFilters = ['hacking'];
                    factionNames = ['The Syndicate'];
                    factionData = {
                        'The Syndicate': new FactionData('The Syndicate', false, true, 800, 0, ['Next upgrade'])
                    };
                    augmentationData = {
                        'Next upgrade': new AugmentationData('Next upgrade', 1000, 1e6, { hacking: 1.1 }, [])
                    };
                    return evaluateCurrentReset(ns, reset, status, getRecentFactionWorkIdleStatus(ns, reset));
                }
            `
        };
    }
});
const { evaluateFixture } = await import(managerUrl);
hook.deregister();

const now = Date.now();
const minute = 60_000;
const reset = { currentNode: 10, lastNodeReset: now - 200 * minute, lastAugReset: now - 100 * minute };
const status = {
    awaiting_install_augs: ['First upgrade', 'Second upgrade', 'Third upgrade'],
    affordable_augs: [],
    total_rep_cost: 0,
    total_aug_cost: 0
};
const target = {
    factionName: 'The Syndicate', status: 'active', lastAugReset: reset.lastAugReset,
    currentRep: 800, targetRep: 1000, remainingRep: 200, etaMs: 2 * minute,
    updated: now - 1.5 * minute
};
const idle = {
    reason: 'nothing-actionable', lastAugReset: reset.lastAugReset, updated: now - minute
};

// Near-term waits apply only to young cycles; old cycles install queued batches.
const young = { ...reset, lastAugReset: now - 30 * minute };
const inCycle = (r, value) => value && { ...value, lastAugReset: r.lastAugReset };

async function evaluate(repTarget, idleStatus, r = reset) {
    const files = {
        '/Temp/work-for-factions-rep-target-history.txt': JSON.stringify([inCycle(r, repTarget)]),
        '/Temp/work-for-factions-idle-status.txt': JSON.stringify(idleStatus === null ? null : inCycle(r, idleStatus))
    };
    return evaluateFixture({ read: path => files[path] || '', write: () => {} }, r, status);
}

const abandoned = await evaluate(target, idle);
assert.equal(abandoned.waitNear, false, 'newer same-cycle idle report clears the old reputation ETA');
assert.equal(abandoned.install, true, 'the queued batch can install after the reputation work stopped');
assert.equal((await evaluate(target, idle, young)).waitNear, false, 'idle report clears the ETA in a young cycle');
assert.equal((await evaluate({ ...target, updated: now }, idle, young)).waitNear, true, 'resumed work can still defer the install');
assert.equal((await evaluate({ ...target, updated: idle.updated }, idle, young)).waitNear, true,
    'reputation reports at the same millisecond retain their existing precedence');
assert.equal((await evaluateFixture({ read: path => ({
        '/Temp/work-for-factions-rep-target-history.txt': JSON.stringify([inCycle(young, target)]),
        '/Temp/work-for-factions-idle-status.txt': JSON.stringify({ ...idle, lastAugReset: young.lastAugReset - 1 })
    })[path] || '', write: () => {} }, young, status)).waitNear, true,
    'idle from a prior cycle is ignored');
assert.equal((await evaluate(target, { ...idle, updated: 'invalid' }, young)).waitNear, true,
    'malformed idle report does not clear valid reputation work');
assert.equal((await evaluate({ ...target, updated: 'invalid' }, null, young)).waitNear, false,
    'malformed reputation timestamp cannot defer the install');
assert.equal((await evaluate({ ...target, updated: now + minute }, null, young)).waitNear, false,
    'future reputation timestamp cannot defer the install');
console.log('9 faction reputation reset checks passed');

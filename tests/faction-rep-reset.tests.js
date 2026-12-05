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
                    desiredStatsFilters = ['hacking'];
                    factionNames = ['The Syndicate'];
                    factionData = {
                        'The Syndicate': new FactionData('The Syndicate', false, true, 800, 0, ['Next upgrade'])
                    };
                    augmentationData = {
                        'Next upgrade': new AugmentationData('Next upgrade', 1000, 1e6, { hacking: 1.1 }, [])
                    };
                    return evaluateCurrentReset(ns, reset, status);
                }
            `
        };
    }
});
const { evaluateFixture } = await import(managerUrl);
hook.deregister();

const now = Date.now();
const minute = 60_000;
const reset = { currentNode: 10, lastAugReset: now - 100 * minute };
const status = {
    awaiting_install_augs: ['First upgrade', 'Second upgrade', 'Third upgrade'],
    affordable_augs: []
};
const target = {
    factionName: 'The Syndicate', status: 'active', lastAugReset: reset.lastAugReset,
    currentRep: 800, targetRep: 1000, remainingRep: 200, etaMs: 2 * minute,
    updated: now - 2 * minute
};
const idle = {
    reason: 'nothing-actionable', lastAugReset: reset.lastAugReset, updated: now - minute
};

function evaluate(repTarget, idleStatus) {
    const files = {
        '/Temp/work-for-factions-rep-target-history.txt': JSON.stringify([repTarget]),
        '/Temp/work-for-factions-idle-status.txt': JSON.stringify(idleStatus)
    };
    return evaluateFixture({ read: path => files[path] || '' }, reset, status);
}

const abandoned = evaluate(target, idle);
assert.equal(abandoned.waitNear, false, 'newer same-cycle idle report clears the old reputation ETA');
assert.equal(abandoned.install, true, 'the queued batch can install after the reputation work stopped');
assert.equal(evaluate({ ...target, updated: now }, idle).waitNear, true, 'resumed work can still defer the install');
assert.equal(evaluate({ ...target, updated: idle.updated }, idle).waitNear, true,
    'reputation reports at the same millisecond retain their existing precedence');
assert.equal(evaluate(target, { ...idle, lastAugReset: reset.lastAugReset - 1 }).waitNear, true,
    'idle from a prior cycle is ignored');
assert.equal(evaluate(target, { ...idle, updated: 'invalid' }).waitNear, true,
    'malformed idle report does not clear valid reputation work');
assert.equal(evaluate({ ...target, updated: 'invalid' }, null).waitNear, false,
    'malformed reputation timestamp cannot defer the install');
assert.equal(evaluate({ ...target, updated: now + minute }, null).waitNear, false,
    'future reputation timestamp cannot defer the install');
console.log('8 faction reputation reset checks passed');

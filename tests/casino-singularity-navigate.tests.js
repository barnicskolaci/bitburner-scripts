import assert from 'node:assert/strict';
import { casinoSingularityNavigate } from '../casino-lib.js';

// casino-roulette must reach Aevum without the sidebar "Travel" button (BN6.1 2026-12-08: the button was missing and
// roulette failed 5 times per launch, leaving autopilot dead). The helper runs a temp Singularity worker.
function fakeNs(workerResult, { launch = true } = {}) {
    const files = {};
    const runs = [];
    return {
        files, runs, pid: 7,
        read: f => files[f] ?? '',
        write: (f, data) => { files[f] = data; },
        run: (file, _opts, resultFile, kind, target) => {
            if (!launch) return 0;
            runs.push([file, kind, target]);
            if (workerResult !== undefined) files[resultFile] = JSON.stringify(workerResult);
            return 42;
        },
        ps: () => [],
        sleep: async () => {},
        kill: () => true,
    };
}

let ns = fakeNs(true);
assert.equal(await casinoSingularityNavigate(ns, 'travel', 'Aevum'), true);
assert.deepEqual(ns.runs, [['/Temp/casino-nav-worker.js', 'travel', 'Aevum']]);
assert.match(ns.files['/Temp/casino-nav-worker.js'], /travelToCity/);

ns = fakeNs(false);
assert.equal(await casinoSingularityNavigate(ns, 'location', 'Iker Molina Casino'), false, 'a refused move falls back to the UI');
ns = fakeNs(undefined);
assert.equal(await casinoSingularityNavigate(ns, 'travel', 'Aevum'), false, 'a worker without a result falls back to the UI');
ns = fakeNs(true, { launch: false });
assert.equal(await casinoSingularityNavigate(ns, 'travel', 'Aevum'), false, 'no RAM for the worker falls back to the UI');

console.log('casino Singularity navigation worker falls back cleanly');

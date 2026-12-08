import assert from 'node:assert/strict';
import { singularityGoToLocation } from '../infiltration-runner.js';

function fakeNs({ runPid = 9, workerResult = 'true', writeAfterSleeps = 1 } = {}) {
    const files = new Map();
    const runs = [];
    let sleeps = 0;
    let started = false;
    return {
        runs, files,
        pid: 42,
        read: f => files.get(f) ?? '',
        write: (f, d) => { files.set(f, d); },
        run: (...args) => { runs.push(args); started = !!runPid; return runPid; },
        sleep: async () => {
            sleeps++;
            if (started && sleeps >= writeAfterSleeps && workerResult !== null) files.set('/Temp/infiltration-nav-result-42.txt', workerResult);
        },
    };
}

{ // success: worker reports true
    const ns = fakeNs();
    assert.equal(await singularityGoToLocation(ns, "Joe's Guns"), true);
    assert.equal(ns.runs.length, 1);
    assert.equal(ns.runs[0][0], '/Temp/infiltration-nav-worker.js');
    assert.deepEqual(ns.runs[0].slice(2), ['/Temp/infiltration-nav-result-42.txt', "Joe's Guns"]);
    assert.match(ns.files.get('/Temp/infiltration-nav-worker.js'), /singularity\.goToLocation/);
}
{ // worker reports false
    assert.equal(await singularityGoToLocation(fakeNs({ workerResult: 'false' }), "Joe's Guns"), false);
}
{ // worker could not start (no RAM)
    const ns = fakeNs({ runPid: 0 });
    assert.equal(await singularityGoToLocation(ns, "Joe's Guns"), false);
}
{ // worker never answers: gives up instead of hanging
    assert.equal(await singularityGoToLocation(fakeNs({ workerResult: null }), "Joe's Guns"), false);
}
console.log('infiltration-runner-navigate tests passed');

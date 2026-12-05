import assert from 'node:assert/strict';
import { main } from '../money-infiltration.js';

const options = {
    'max-infiltration-difficulty': 3.2,
    'low-money-max-infiltration-difficulty': 2.5,
    'travel-buffer': 200000,
    'result-file': '/Temp/money-infiltration-result.txt',
    interval: 1000,
    'retry-interval': 100,
    'run-once': true,
    'stop-at-money': 0,
};

function makeNs(overrides = {}) {
    const writes = [];
    const ns = {
        flags: () => ({ ...options, ...(overrides.options ?? {}) }),
        disableLog: () => {},
        write: async (...args) => writes.push(args),
        ps: () => [],
        getPlayer: () => ({ money: 0, city: 'Sector-12', skills: {}, hp: { current: 100, max: 100 } }),
        infiltration: { getPossibleLocations: () => [] },
        getResetInfo: () => ({ lastNodeReset: 0 }),
        print: () => {},
        sleep: async () => {},
        ...overrides.ns,
    };
    return { ns, writes };
}

{
    const { ns, writes } = makeNs({ ns: { ps: () => [{ filename: 'infiltration-runner.js' }] } });
    const result = await main(ns);
    assert.equal(result, undefined);
    assert.equal(JSON.parse(writes.at(-1)[1]).reason, 'runner-already-active');
}

{
    const { ns, writes } = makeNs({
        options: { 'stop-at-money': 1000 },
        ns: { getPlayer: () => ({ money: 1500, city: 'Sector-12', skills: {}, hp: { current: 100, max: 100 } }) },
    });
    const result = await main(ns);
    assert.equal(result, undefined);
    assert.equal(JSON.parse(writes.at(-1)[1]).reason, 'stop-money-reached');
}

{
    const stop = new Error('stop after retry delay');
    const { ns, writes } = makeNs({
        options: { 'run-once': false },
        ns: { sleep: async ms => { assert.equal(ms, 100); throw stop; } },
    });
    await assert.rejects(main(ns), error => error === stop);
    assert.equal(JSON.parse(writes.at(-1)[1]).reason, 'no-feasible-target');
}

{
    const originalNow = Date.now;
    Date.now = () => 1000;
    globalThis.window = { bbInspectionPauseUntil: 11000 };
    try {
        const delays = [];
        const { ns, writes } = makeNs({ ns: { sleep: async ms => delays.push(ms), ps: () => assert.fail('pause should precede admission') } });
        await main(ns);
        assert.deepEqual(delays, [5000]);
        assert.equal(JSON.parse(writes.at(-1)[1]).reason, 'manual-inspection-pause');
    } finally { delete globalThis.window; Date.now = originalNow; }
}
console.log('4 money infiltration admission, pause, stop-threshold, and retry checks passed');

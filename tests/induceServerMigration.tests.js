import assert from 'node:assert/strict';
import { main } from '../induceServerMigration.js';

const originalRandom = Math.random;
try {
    Math.random = () => 0.9;
    let probes = 0;
    let migrations = 0;
    await main({ dnet: {
        probe: () => { probes++; return ['a']; },
        induceServerMigration: async () => { migrations++; },
    } });
    assert.equal(probes, 1);
    assert.equal(migrations, 0);

    const randomValues = [0.1, 0.75];
    Math.random = () => randomValues.shift() ?? 0;
    let target;
    await main({ dnet: {
        probe: () => ['a', 'b'],
        induceServerMigration: async host => { target = host; throw new Error('stationary'); },
    } });
    assert.equal(target, 'b', 'failed migration attempts remain best effort');

    Math.random = () => 0.1;
    await main({ dnet: {
        probe: () => [],
        induceServerMigration: async () => assert.fail('no neighbor to migrate'),
    } });
} finally {
    Math.random = originalRandom;
}
console.log('3 probabilistic migration checks passed');
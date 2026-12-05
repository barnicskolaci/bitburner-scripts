import assert from 'node:assert/strict';
import { main } from '../share-home-worker.js';
const now = Date.now;
Date.now = () => 100000;
try {
    const stop = new Error('shared');
    const target = { factionName: 'A', status: 'active', method: 'direct-work', updated: 100000, remainingRep: 10 };
    const run = lease => main({
        args: ['--home-faction-lease'], disableLog() {},
        read: path => JSON.stringify(path.includes('lease') ? lease : target),
        share: async () => { throw stop; },
    });
    await assert.rejects(run({ faction: 'A', updated: 100000 }), error => error === stop);
    await run({ faction: 'B', updated: 100000 });
    await run({ faction: 'A', updated: 69999 });
} finally { Date.now = now; }
console.log('Home sharing checks faction match and lease freshness');

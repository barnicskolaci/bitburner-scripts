import assert from 'node:assert/strict';
import { main } from '../money.js';

const exactRunning = [
    { filename: 'stats.js', args: [] },
    { filename: 'hack.js', args: ['--money-focus'] },
    { filename: 'other.js', args: [] },
];
const starts = [];
await main({
    ps: host => { assert.equal(host, 'home'); return exactRunning; },
    run: (...args) => { starts.push(args); return 1; },
});
assert.deepEqual(starts, [
    ['corporation.js', 1],
    ['stockmaster.js', 1],
    ['darknet.js', 1, ''],
    ['contractors.js', 1, ''],
    ['gangs.js', 1, ''],
    ['hack.js', 1, '--money-focus', '--preserve-hacknet-servers', '--money-focus-spare-xp-utilization', '0.97'],
]);
console.log('7 money orchestrator exact-argument checks passed');
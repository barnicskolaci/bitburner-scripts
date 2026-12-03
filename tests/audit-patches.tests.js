import assert from 'node:assert/strict';
import { main } from '../audit-patches.js';

const output = [];
const files = new Map([
    ['faction-manager.js', '66TON99-PROGRESSION-V2'],
    ['infiltrate.js', 'INFILTRATION-PERFORMANCE-V2'],
    ['work-for-factions.js', 'older version'],
    ['infrastructure-economy-backup.txt', JSON.stringify({ patched: { 'daemon.js': 'saved daemon', 'stockmaster.js': 'saved stock' } })],
    ['infiltrate-pre-performance.txt', JSON.stringify({ patched: 'INFILTRATION-PERFORMANCE-V2' })],
    ['daemon.js', 'saved daemon'],
    ['stockmaster.js', 'changed stock'],
    ['home-ram-priority.txt', 'daemon'],
]);
const ns = {
    tprint: value => output.push(value),
    read: path => files.get(path) ?? '',
    scan: host => host === 'home' ? ['darkweb'] : [],
    fileExists: file => file === 'DarkscapeNavigator.exe',
    getScriptRam: file => file.length,
    getServerMaxRam: () => 64,
    getServerUsedRam: () => 40,
    ps: host => {
        if (host === 'darkweb') throw new Error('darkweb unavailable');
        return [
            { pid: 4, filename: 'daemon.js', args: ['--quiet'], threads: 1 },
            { pid: 5, filename: 'unrelated.js', args: [], threads: 1 },
        ];
    },
};

await main(ns);
assert.ok(output.includes('PATCH PRESENT: faction-manager.js | 66TON99-PROGRESSION-V2'));
assert.ok(output.includes('PATCH PRESENT: infiltrate.js | INFILTRATION-PERFORMANCE-V2'));
assert.ok(output.includes('PATCH MISSING: work-for-factions.js | INFILTRATION-CHARISMA-V1'));
assert.ok(output.includes('EXACT MATCH: daemon.js'));
assert.ok(output.includes('DIFFERS: stockmaster.js'));
assert.ok(output.includes('EXACT MATCH: infiltrate.js'));
assert.ok(output.includes('TOR: true'));
assert.ok(output.includes('Navigator: true'));
assert.ok(output.includes('Formulas: false'));
assert.ok(output.includes('Free: 24 GB'));
assert.ok(output.includes('4: daemon.js ["--quiet"]'));
assert.ok(output.includes('Cannot inspect darkweb processes.'));
assert.ok(output.includes('===== AUDIT COMPLETE ====='));
assert.equal(output.some(line => typeof line === 'string' && line.includes('unrelated.js')), false);
console.log('13 patch, backup, RAM, process-filter, and failure-report checks passed');

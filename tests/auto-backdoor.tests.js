import assert from 'node:assert/strict';
import { main } from '../auto-backdoor.js';

const originalDocument = globalThis.document;
const doc = { getElementById: () => null };
globalThis.document = doc;
try {
    const graph = {
        home: ['n00dles', 'CSEC', 'w0r1d_d43m0n'],
        n00dles: ['home'],
        CSEC: ['home', 'avmnite-02h'],
        'avmnite-02h': ['CSEC'],
        w0r1d_d43m0n: ['home'],
    };
    const printed = [];
    let terminalCommands = 0;
    await main({
        args: ['--dry-run'],
        disableLog: () => {},
        getHostname: () => 'home',
        ps: () => [],
        getScriptName: () => 'auto-backdoor.js',
        scan: host => graph[host] ?? [],
        getServer: host => ({
            purchasedByPlayer: false,
            backdoorInstalled: false,
            requiredHackingSkill: host === 'CSEC' ? 10 : 1,
        }),
        getHackingLevel: () => 100,
        hasRootAccess: () => true,
        tprint: message => printed.push(message),
        print: () => {},
        run: () => { terminalCommands++; return 1; },
        singularity: { installBackdoor: async () => { terminalCommands++; } },
    });
    assert.deepEqual(printed.slice(-4), [
        'CSEC: home; connect CSEC; backdoor',
        'avmnite-02h: home; connect CSEC; connect avmnite-02h; backdoor',
        'n00dles: home; connect n00dles; backdoor',
        'DRY RUN: 3 eligible servers. No changes made.',
    ]);
    assert.equal(terminalCommands, 0);

    const warnings = [];
    await main({
        args: ['--dry-run'], disableLog: () => {}, getHostname: () => 'worker-1',
        tprint: message => warnings.push(message),
    });
    assert.deepEqual(warnings, ['ERROR: Run backdoor-ui.js on home.']);
} finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
}
console.log('2 auto-backdoor dry-run and home-guard checks passed');
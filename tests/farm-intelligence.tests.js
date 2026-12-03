import assert from 'node:assert/strict';
import { main } from '../farm-intelligence.js';

function createNs({ lastAugReset, invites = Array.from({ length: 10 }, (_, i) => `Faction-${i}`) }) {
    const calls = { softReset: [], run: [], write: [], logs: [], terminal: [] };
    return {
        calls,
        getResetInfo: () => ({ lastAugReset }),
        getScriptName: () => 'farm-intelligence.js',
        singularity: {
            checkFactionInvitations: () => invites,
            softReset: file => { calls.softReset.push(file); return 'reset'; },
        },
        print: message => calls.logs.push(message),
        tprint: message => calls.terminal.push(message),
        toast: () => {},
        disableLog: () => {},
        isRunning: () => false,
        run: file => { calls.run.push(file); return 17; },
        async write(...args) { calls.write.push(args); return true; },
    };
}

const now = Date.now();

const late = createNs({ lastAugReset: now - 20 * 60 * 1000 - 1 });
await main(late);
assert.equal(late.calls.softReset.length, 0);
assert.equal(late.calls.run.length, 0);
assert.match(late.calls.terminal[0], /It's been .* since your last reset/);

const recentReset = createNs({ lastAugReset: now - 5001 });
assert.equal(await main(recentReset), 'reset');
assert.deepEqual(recentReset.calls.softReset, ['farm-intelligence.js']);
assert.equal(recentReset.calls.run.length, 0);

const missingInvites = createNs({ lastAugReset: now, invites: Array.from({ length: 9 }, (_, i) => `Faction-${i}`) });
await main(missingInvites);
assert.equal(missingInvites.calls.run.length, 0);
assert.match(missingInvites.calls.terminal[0], /only have invites to join 9 factions/);

const ready = createNs({ lastAugReset: now });
await main(ready);
assert.deepEqual(ready.calls.run, ['cleanup.js', '/Temp/farm-intelligence.js']);
assert.equal(ready.calls.write.length, 1);
assert.equal(ready.calls.write[0][0], '/Temp/farm-intelligence.js');
assert.equal(ready.calls.write[0][2], 'w');
assert.match(ready.calls.write[0][1], /Faction-0.*Faction-9/s);
assert.match(ready.calls.write[0][1], /softReset\('\/Temp\/farm-intelligence\.js'\)/);
assert.match(ready.calls.terminal[0], /Beginning soft-reset loop/);

console.log('4 farm-intelligence reset-safety and launch checks passed');

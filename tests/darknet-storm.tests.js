import assert from 'node:assert/strict';
import { main } from '../darknet-storm.js';

function createNs({ options = {}, api = true, program = true, results = [] } = {}) {
    const events = [];
    let calls = 0;
    const ns = {
        flags: () => ({ interval: 60000, 'verbose-terminal': false, help: false, ...options }),
        tprint: message => events.push(['tprint', message]),
        print: message => events.push(['print', message]),
        getScriptName: () => 'darknet-storm.js',
        getHostname: () => 'darkweb',
        disableLog: name => events.push(['disableLog', name]),
        fileExists: (file, host) => {
            events.push(['fileExists', file, host]);
            return program;
        },
        sleep: async ms => events.push(['sleep', ms]),
    };
    if (api) ns.dnet = { unleashStormSeed: () => {
        calls++;
        const next = results.shift();
        if (next instanceof Error) throw next;
        return next ?? { success: false, code: 503, message: 'pending' };
    } };
    return { ns, events, calls: () => calls };
}

const help = createNs({ options: { help: true } });
await main(help.ns);
assert.ok(help.events.some(([kind, message]) => kind === 'tprint' && message.includes('Usage: run darknet-storm.js')));
assert.ok(!help.events.some(([kind]) => kind === 'disableLog'));

const noApi = createNs({ api: false });
await main(noApi.ns);
assert.equal(noApi.calls(), 0);

const noProgram = createNs({ program: false });
await main(noProgram.ns);
assert.ok(noProgram.events.some(([kind, message]) => kind === 'print' && message.includes('STORM_SEED.exe not found on darkweb')));
assert.equal(noProgram.calls(), 0);

const success = createNs({ options: { 'verbose-terminal': true }, results: [{ success: true, code: 200 }] });
await main(success.ns);
assert.equal(success.calls(), 1);
assert.ok(success.events.some(([kind, message]) => kind === 'tprint' && message.includes('Unleashed storm seed on darkweb')));
assert.ok(!success.events.some(([kind]) => kind === 'sleep'));

const missing = createNs({ results: [{ success: false, code: 404 }] });
await main(missing.ns);
assert.equal(missing.calls(), 1);
assert.ok(!missing.events.some(([kind]) => kind === 'sleep'));

const retry = createNs({ options: { interval: 5 }, results: [{ success: false, code: 503 }, { success: true, code: 200 }] });
await main(retry.ns);
assert.equal(retry.calls(), 2);
assert.ok(retry.events.some(([kind, ms]) => kind === 'sleep' && ms === 1000));

const hiddenNotFound = createNs({ results: [new Error('server not found'), { success: true, code: 200 }] });
await main(hiddenNotFound.ns);
assert.ok(!hiddenNotFound.events.some(([kind, message]) => kind === 'print' && String(message).includes('Storm helper failed')));

const generalError = createNs({ results: [new Error('connection dropped'), { success: true, code: 200 }] });
await main(generalError.ns);
assert.ok(generalError.events.some(([kind, message]) => kind === 'print' && String(message).includes('WARN: Storm seed helper failed on darkweb: connection dropped')));

console.log('8 Darknet storm startup, seed, retry, and logging checks passed');

import assert from 'node:assert/strict';
import { main } from '../darknet-phishing.js';

function createNs({ options = {}, phishingAttack, sleep } = {}) {
    const events = [];
    const ns = {
        flags: () => ({ 'retry-delay': 250, 'status-interval': 60000, 'verbose-terminal': false, ...options }),
        disableLog: name => events.push(['disableLog', name]),
        getHostname: () => 'darkweb',
        self: () => ({ threads: 3 }),
        print: message => events.push(['print', message]),
        tprint: message => events.push(['tprint', message]),
        sleep: async ms => {
            events.push(['sleep', ms]);
            if (sleep) return sleep(ms);
            throw new Error('stop');
        },
    };
    if (phishingAttack) ns.dnet = { phishingAttack };
    return { ns, events };
}

const offline = createNs();
await main(offline.ns);
assert.deepEqual(offline.events, [], 'exit without an available Darknet API');

let now = 1_000_000;
const originalNow = Date.now;
Date.now = () => now;
try {
    let attempts = 0;
    const status = createNs({
        options: { 'status-interval': 10_000, 'verbose-terminal': true },
        phishingAttack: async () => {
            attempts++;
            if (attempts === 1) {
                now += 10_001;
                return { success: true };
            }
            throw new Error('stop');
        },
        sleep: async ms => {
            assert.equal(ms, 250);
            throw new Error('stop');
        },
    });
    await assert.rejects(main(status.ns), /stop/);
    assert.equal(attempts, 2);
    assert.ok(status.events.some(([kind, message]) => kind === 'tprint' && message.includes('1/1 successful attempts with 3 threads')));
    assert.ok(status.events.some(([kind, message]) => kind === 'print' && message.includes('phishing failed on darkweb: stop')));
} finally {
    Date.now = originalNow;
}

console.log('3 Darknet phishing startup, status, and retry checks passed');

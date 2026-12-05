import assert from 'node:assert/strict';
import { main } from '../darknet-stock.js';
import { darknetStockStatusFile, stockPositionFile } from '../stock-influence-policy.js';

function createNs({ options = {}, host = 'home', positions = '', outcomes = [], copy = true, threads = 2,
    sleepLimit = 0, failWrite = false } = {}) {
    const events = [];
    const promotions = [];
    const statuses = [];
    const copies = [];
    let sleeps = 0;
    const ns = {
        args: [],
        pid: 12,
        flags: () => ({ origin: 'home', 'promotion-v2': false, 'refresh-generation': 7, interval: 60000, 'promote-stock': '', 'verbose-terminal': false, help: false, ...options }),
        tprint: message => events.push(['tprint', message]),
        print: message => events.push(['print', message]),
        getScriptName: () => 'darknet-stock.js',
        getHostname: () => host,
        getRunningScript: () => ({ threads }),
        disableLog: name => events.push(['disableLog', name]),
        read: file => file === stockPositionFile ? positions : '',
        write: async (file, data) => {
            if (failWrite) throw new Error('disk full');
            if (file === darknetStockStatusFile) statuses.push(JSON.parse(data));
            return true;
        },
        scp: async (...args) => {
            copies.push(args);
            return copy;
        },
        sleep: async ms => {
            events.push(['sleep', ms]);
            if (sleeps++ >= sleepLimit) throw new Error('stop');
        },
    };
    ns.dnet = { promoteStock: async symbol => {
        promotions.push(symbol);
        const next = outcomes.shift();
        if (next instanceof Error) throw next;
        return next ?? { success: false, code: 503, message: 'pending' };
    } };
    return { ns, events, promotions, statuses, copies };
}

const help = createNs({ options: { help: true } });
await main(help.ns);
assert.ok(help.events.some(([kind, message]) => kind === 'tprint' && message.includes('Usage: run darknet-stock.js')));
assert.ok(!help.events.some(([kind]) => kind === 'disableLog'));

const explicit = createNs({
    options: { 'promote-stock': 'AAA, BBB AAA', 'verbose-terminal': true, interval: 5 },
    outcomes: [{ success: true }, { success: false, code: 503, message: 'not eligible' }],
    sleepLimit: 1,
    threads: 4,
});
await assert.rejects(main(explicit.ns), /stop/);
assert.deepEqual(explicit.promotions, ['AAA', 'BBB'], 'deduplicate and round-robin explicit symbols');
assert.equal(explicit.statuses[0].symbol, 'AAA');
assert.equal(explicit.statuses[0].generation, 7);
assert.equal(explicit.statuses[0].reason, 'promoted-volatility');
assert.equal(explicit.statuses[0].successes, 1);
assert.equal(explicit.statuses[0].threads, 4);
assert.equal(explicit.statuses[1].symbol, 'BBB');
assert.equal(explicit.statuses[1].reason, 'promotion-rejected: not eligible');
assert.equal(explicit.statuses[1].attempts, 2);
assert.ok(explicit.events.some(([kind, message]) => kind === 'tprint' && message.includes('Promoted volatility for AAA (explicit)')));
assert.ok(explicit.events.some(([kind, ms]) => kind === 'sleep' && ms === 1000));

const automatic = createNs({
    positions: JSON.stringify({ lastUpdate: Date.now(), positions: {
        AAA: { position: 'long', shares: 10, value: 100, forecast: 0.9 },
        BBB: { position: 'short', shares: 10, value: 50, forecast: 0.1 },
    } }),
    outcomes: [{ success: true }],
});
await assert.rejects(main(automatic.ns), /stop/);
assert.deepEqual(automatic.promotions, ['AAA'], 'pick the highest-scoring eligible holding');
assert.equal(automatic.statuses[0].position, 'long');
assert.equal(automatic.statuses[0].forecast, 0.9);
assert.equal(automatic.statuses[0].heldCount, 2);

const remoteCopyFailure = createNs({ host: 'darkweb', copy: false });
await assert.rejects(main(remoteCopyFailure.ns), /stop/);
assert.equal(remoteCopyFailure.statuses[0].reason, 'positions-copy-failed');
assert.deepEqual(remoteCopyFailure.copies, [
    [stockPositionFile, 'darkweb', 'home'],
    [darknetStockStatusFile, 'home', 'darkweb'],
]);

const promotionError = createNs({ options: { 'promote-stock': 'AAA' }, outcomes: [new Error('connection dropped')] });
await assert.rejects(main(promotionError.ns), /stop/);
assert.equal(promotionError.statuses[0].reason, 'error: connection dropped');

const publicationFailure = createNs({ failWrite: true });
await assert.rejects(main(publicationFailure.ns), /stop/);
assert.ok(publicationFailure.events.some(([kind, message]) => kind === 'print' && message.includes('Promotion status publication failed: disk full')));

console.log('5 Darknet stock worker selection, publication, and error checks passed');

import assert from 'node:assert/strict';
import { autocomplete, main } from '../spend-hacknet-hashes.js';

function createNs() {
    const events = [];
    const purchases = [];
    let hashes = 100;
    const options = {
        liquidate: true,
        interval: 50,
        'spend-on': ['Sell for Money'],
        'spend-on-server': null,
        'no-capacity-upgrades': false,
        reserve: null,
        'ignore-reserve-if-upgrade-cost-less-than-pct': 0.01,
        'reserve-buffer': 1,
        'max-purchases-per-loop': 10000,
        _: [],
    };
    const ns = {
        args: [],
        getScriptName: () => 'spend-hacknet-hashes.js',
        flags: () => options,
        read: () => '',
        print: message => events.push(['print', message]),
        tprint: message => events.push(['tprint', message]),
        toast: (...args) => events.push(['toast', ...args]),
        disableLog: () => {},
        sleep: async ms => {
            events.push(['sleep', ms]);
            if (events.filter(([kind]) => kind === 'sleep').length > 1) throw new Error('end test loop');
        },
        getServerMoneyAvailable: () => 0,
        hacknet: {
            numNodes: () => 1,
            hashCapacity: () => 1000,
            numHashes: () => hashes,
            getNodeStats: () => ({ production: 0, hashCapacity: 1000 }),
            hashCost: action => action === 'Sell for Money' ? 10 : 25,
            spendHashes: (action, server, quantity) => {
                purchases.push([action, server, quantity]);
                hashes -= 10 * quantity;
                return true;
            },
        },
    };
    return { ns, events, purchases, options };
}

const run = createNs();
await assert.rejects(main(run.ns), /end test loop/);
assert.deepEqual(run.purchases, [['Sell for Money', undefined, 10]],
    'liquidate mode spends the full available balance in a single bulk sale');
assert.ok(run.events.some(([kind, message]) => kind === 'print' && message.includes('liquidate mode active')));

const choices = autocomplete({ flags: () => {} }, ['--spend-on', '']);
assert.ok(choices.includes('Sell_for_Money'));
assert.ok(choices.includes("'Reduce Minimum Security'"));
console.log('3 Hacknet hash spender purchase and autocomplete checks passed');

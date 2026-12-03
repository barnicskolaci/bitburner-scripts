import assert from 'node:assert/strict';
import { main } from '../darknet-migration.js';

function createNs({ options = {}, api = true, neighbors = [], details = {}, migrate = () => ({ success: false }) } = {}) {
    const events = [];
    const calls = [];
    const ns = {
        flags: () => ({ origin: 'home', interval: 60000, 'verbose-terminal': false, help: false, ...options }),
        tprint: message => events.push(['tprint', message]),
        print: message => events.push(['print', message]),
        getScriptName: () => 'darknet-migration.js',
        getHostname: () => 'darkweb',
        disableLog: name => events.push(['disableLog', name]),
        sleep: async ms => {
            events.push(['sleep', ms]);
            throw new Error('stop');
        },
    };
    if (api) ns.dnet = {
        probe: includeCurrent => {
            calls.push(['probe', includeCurrent]);
            return neighbors;
        },
        getServerDetails: details.getServerDetails,
        getServer: details.getServer,
        getServerAuthDetails: details.getServerAuthDetails,
        induceServerMigration: target => {
            calls.push(['migrate', target]);
            return migrate(target);
        },
    };
    return { ns, events, calls };
}

const help = createNs({ options: { help: true } });
await main(help.ns);
assert.ok(help.events.some(([kind, message]) => kind === 'tprint' && message.includes('Usage: run darknet-migration.js')));
assert.ok(!help.events.some(([kind]) => kind === 'disableLog'));

const noApi = createNs({ api: false });
await main(noApi.ns);
assert.equal(noApi.calls.length, 0);

const eligible = createNs({
    options: { 'verbose-terminal': true, interval: 25 },
    neighbors: ['home', 'darkweb', 'offline', 'stationary', 'mobile'],
    details: {
        getServerDetails: host => ({ isOnline: host !== 'offline', isStationary: host === 'stationary' }),
        getServer: () => { throw new Error('fallback should not be used'); },
    },
    migrate: host => ({ success: host === 'mobile' }),
});
await assert.rejects(main(eligible.ns), /stop/);
assert.deepEqual(eligible.calls, [['probe', false], ['migrate', 'mobile']]);
assert.ok(eligible.events.some(([kind, ms]) => kind === 'sleep' && ms === 1000), 'enforce the minimum interval');
assert.ok(eligible.events.some(([kind, message]) => kind === 'tprint' && message.includes('Induced migration pressure on mobile')));

const alternateApi = createNs({
    neighbors: ['peer'],
    details: { getServerDetails: undefined, getServer: host => ({ isOnline: host === 'peer', isStationary: false }) },
});
await assert.rejects(main(alternateApi.ns), /stop/);
assert.deepEqual(alternateApi.calls, [['probe', false], ['migrate', 'peer']]);

const noEligible = createNs({ neighbors: ['peer'], details: { getServerAuthDetails: () => ({ isOnline: false }) } });
await assert.rejects(main(noEligible.ns), /stop/);
assert.deepEqual(noEligible.calls, [['probe', false]]);

const migrationError = createNs({
    neighbors: ['peer'],
    details: { getServerDetails: () => ({ isOnline: true, isStationary: false }) },
    migrate: () => { throw new Error('connection dropped'); },
});
await assert.rejects(main(migrationError.ns), /stop/);
assert.ok(migrationError.events.some(([kind, message]) => kind === 'print' && String(message).includes('Darknet migration helper failed on darkweb: connection dropped')));

console.log('6 Darknet migration admission, API fallback, interval, and logging checks passed');

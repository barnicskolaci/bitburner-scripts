import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { main } from '../Tasks/darknet-manager.js';

const stop = new Error('stop polling');
assert.ok((await readFile(new URL('../Tasks/darknet-manager.js', import.meta.url), 'utf8'))
    .includes('INFRASTRUCTURE-ECONOMY-V1'), 'preserve the patch marker checked by audit-patches.js');
async function run(options, state = {}) {
    const events = [];
    await assert.rejects(main({
        args: [],
        flags: () => options,
        getScriptName: () => 'Tasks/darknet-manager.js',
        disableLog: (...args) => events.push(['disableLog', ...args]),
        fileExists: (file, host) => host === 'home' && !(state.missing ?? []).includes(file),
        hasTorRouter: () => Boolean(state.tor),
        ps: () => state.processes ?? [],
        getScriptRam: () => state.ram ?? 5,
        getServerMaxRam: () => state.maxRam ?? 100,
        getServerUsedRam: () => state.usedRam ?? 0,
        run: (...args) => { events.push(['run', ...args]); return state.pid ?? 1; },
        print: message => events.push(['print', message]),
        tprint: message => events.push(['tprint', message]),
        sleep: async ms => { events.push(['sleep', ms]); throw stop; },
    }), error => error === stop || options.help);
    return events;
}

const help = await main({ args: [], flags: () => ({ help: true }), getScriptName: () => 'Tasks/darknet-manager.js', tprint: message => assert.match(message, /Keeps Bitburner/) });
assert.equal(help, undefined);

const tor = await run({ interval: 2000, 'home-reserve': 0, 'no-tail-windows': false, 'verbose-terminal': false }, { tor: false, missing: ['DarkscapeNavigator.exe'] });
assert.ok(tor.some(event => event[0] === 'run' && event[1] === 'Tasks/tor-manager.js' && event[3] === '-c'));

const program = await run({ interval: 2000, 'home-reserve': 0, 'no-tail-windows': false, 'verbose-terminal': false }, { tor: true, missing: ['DarkscapeNavigator.exe'] });
assert.ok(program.some(event => event[0] === 'run' && event[1] === 'Tasks/program-manager.js' && event[3] === '-c'));

const existing = await run({ interval: 2000, 'home-reserve': 0, 'no-tail-windows': false, 'verbose-terminal': false }, {
    tor: true, processes: [{ filename: 'darknet.js' }],
});
assert.ok(!existing.some(event => event[0] === 'run'));

const launch = await run({ interval: 2000, 'home-reserve': 5, 'no-tail-windows': true, 'verbose-terminal': true }, { tor: true });
assert.ok(launch.some(event => event[0] === 'disableLog' && event[1] === 'ALL'));
assert.ok(launch.some(event => event[0] === 'run' && event[1] === 'darknet.js' &&
    event[3] === '--no-tail-windows' && event[4] === '--verbose-terminal'));
console.log('5 Darknet manager startup and admission checks passed');

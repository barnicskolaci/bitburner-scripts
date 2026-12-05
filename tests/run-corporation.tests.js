import assert from 'node:assert/strict';
import { main } from '../run-corporation.js';

function makeNs(options = {}, state = {}) {
    const events = [];
    const files = new Map();
    const ns = {
        args: ['--example'],
        pid: 44,
        flags: () => ({ 'no-tail-windows': Boolean(options.noTailWindows) }),
        disableLog: name => events.push(['disableLog', name]),
        print: message => events.push(['print', message]),
        tprint: message => events.push(['tprint', message]),
        getScriptRam: () => state.scriptRam ?? 10,
        getServerMaxRam: host => state.maxRam?.[host] ?? 20,
        getServerUsedRam: host => state.usedRam?.[host] ?? 0,
        scan: host => host === 'home' ? ['n00dles'] : ['home'],
        fileExists: file => ['corporation.js', 'helpers.js', 'corporation-options.js', 'victory-policy.js'].includes(file),
        hasRootAccess: () => true,
        read: file => files.get(file) ?? '',
        write: (file, data) => { files.set(file, data); },
        scp: async (file, destination, source) => { events.push(['scp', file, destination, source]); return true; },
        ps: () => [],
        sleep: async ms => events.push(['sleep', ms]),
        exec: (file, host, options, ...args) => {
            events.push(['exec', file, host, options, ...args]);
            if (file.startsWith('/Temp/corporation-startup-status-') && file.endsWith('.txt.js')) {
                files.set(args[0], JSON.stringify(state.status ?? {
                    hasCorporation: true,
                    currentNode: 3,
                    playerMoney: 0,
                    stockValue: 0,
                }));
                return 11;
            }
            return 22;
        },
        ui: { openTail: pid => events.push(['openTail', pid]) },
        exit: () => { throw state.exit ?? new Error('exit'); },
    };
    return { ns, events, files };
}

{
    const { ns, events } = makeNs({}, { maxRam: { home: 5, n00dles: 8 } });
    await main(ns);
    assert.ok(events.some(event => event[0] === 'tprint' && event[1].startsWith('No servers that can possibly run')));
    assert.ok(!events.some(event => event[0] === 'exec'));
}

{
    const exit = new Error('expected early exit');
    const { ns, events } = makeNs({}, {
        maxRam: { home: 32, n00dles: 32 },
        status: { hasCorporation: false, currentNode: 1, playerMoney: 1e9, stockValue: 0 },
        exit,
    });
    await assert.rejects(main(ns), error => error === exit);
    assert.ok(events.some(event => event[0] === 'tprint' && event[1].includes('self-funding is not affordable')));
    assert.ok(!events.some(event => event[0] === 'exec' && event[1] === 'corporation.js'));
}

{
    const exit = new Error('expected launch exit');
    const { ns, events } = makeNs({ noTailWindows: true }, {
        maxRam: { home: 8, n00dles: 64 },
        status: { hasCorporation: true, currentNode: 1, playerMoney: 1e9, stockValue: 0 },
        exit,
    });
    ns.exit = () => { throw exit; };
    await assert.rejects(main(ns), error => error === exit);
    assert.ok(events.some(event => event[0] === 'exec' && event[1] === 'corporation.js' && event[2] === 'n00dles' && event.at(-1) === '--example'));
    assert.ok(!events.some(event => event[0] === 'openTail'));
}

{
    const { ns, events } = makeNs();
    ns.fileExists = file => file !== 'victory-policy.js';
    await main(ns);
    assert.ok(events.some(event => event[0] === 'tprint' && event[1].includes('victory-policy.js')));
    assert.ok(!events.some(event => event[0] === 'exec'));
}
{
    const { ns, events } = makeNs();
    ns.ps = () => [{ filename: 'corporation.js', pid: 9 }];
    await main(ns);
    assert.ok(events.some(event => event[0] === 'print' && event[1].includes('already running')));
    assert.ok(!events.some(event => event[0] === 'exec'));
}
console.log('5 corporation launcher capacity, funding, launch, dependency, and duplicate checks passed');

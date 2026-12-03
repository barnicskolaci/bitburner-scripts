import assert from 'node:assert/strict';
import { main } from '../Tasks/backdoor-all-servers.js';

function createNs({ freeRam = 100, childPid = 5 } = {}) {
    const files = new Map();
    const events = [];
    const childRuns = [];
    const helperRuns = [];
    const valuesFor = (script, args) => {
        if (script.includes('ns.ps(ns.args[0]).filter(p => p.filename == ns.args[1])')) return [];
        if (script.includes('ns.getHackingLevel()')) return 100;
        if (script.includes('ns.scan(ns.args[0])')) return args[0] === 'home' ? ['n00dles'] : [];
        if (script.includes('ns.args.filter(host => !ns.getServer(host).purchasedByPlayer)')) return ['n00dles'];
        if (script.includes('ns.getServerRequiredHackingLevel(server)')) return { n00dles: 1 };
        if (script.includes('ns.hasRootAccess(server)')) return { n00dles: true };
        if (script.includes('ns.args.filter(server => !ns.getServer(server).backdoorInstalled)')) return ['n00dles'];
        if (script.includes('ns.ps().filter(script => script.filename == ns.args[0])')) return [];
        if (script.includes('ns.getServerMaxRam(ns.args[0]) - ns.getServerUsedRam(ns.args[0])')) return freeRam;
        if (script.includes('ns.args.reduce((success, hop) => success && ns.singularity.connect(hop), true)')) return true;
        if (script.includes('ns.singularity.connect(ns.args[0])')) return true;
        throw new Error(`Unexpected helper command: ${script}`);
    };
    const ns = {
        args: [],
        flags: () => ({ 'spawn-delay': 50, 'reserved-home-ram': 22 }),
        getScriptName: () => 'Tasks/backdoor-all-servers.js',
        print: message => events.push(['print', message]),
        tprint: message => events.push(['tprint', message]),
        toast: (...args) => events.push(['toast', ...args]),
        disableLog: () => {},
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        read: file => file === 'helpers.js' ? '' : files.get(file) ?? '',
        write: (file, data) => { files.set(file, data); return true; },
        sleep: async ms => events.push(['sleep', ms]),
        run: (file, options, ...args) => {
            if (file.startsWith('/Temp/')) {
                helperRuns.push([file, args]);
                const script = files.get(file) ?? '';
                const resultFile = file.slice(0, -3);
                files.set(resultFile, JSON.stringify(valuesFor(script, args)));
                return 1;
            }
            childRuns.push([file, options, ...args]);
            return childPid;
        },
    };
    return { ns, events, childRuns, helperRuns };
}

const success = createNs();
await main(success.ns);
assert.deepEqual(success.childRuns, [[
    '/Tasks/backdoor-all-servers.js.backdoor-one.js', { temporary: true }, 'n00dles',
]]);
assert.ok(success.events.some(([kind, text]) => kind === 'print' && text === 'Hopping to n00dles'));
assert.ok(success.events.some(([kind, text]) => kind === 'print' && text === 'Installing backdoor on "n00dles"...'));
assert.ok(success.events.some(([kind, ms]) => kind === 'sleep' && ms === 50));
assert.ok(success.helperRuns.some(([file, args]) => file.includes('singularity-connect-hop-to-server') && args[0] === 'home' && args[1] === 'n00dles'));

const lowRam = createNs({ freeRam: 10 });
await main(lowRam.ns);
assert.deepEqual(lowRam.childRuns, []);
assert.ok(lowRam.events.some(([kind, message]) => kind === 'print' && message.includes('Home is low on RAM')));
console.log('6 backdoor orchestration, route, reserve, and restart checks passed');
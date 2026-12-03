import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { main } from '../Tasks/contractor.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');
const topologyFile = '/Temp/darknet-topology.txt';
const passwordsFile = '/Temp/darknet-passwords.txt';

function createNs({ contracts = true } = {}) {
    const files = new Map([
        [topologyFile, JSON.stringify({ parents: { 'dark-alpha': 'home' }, children: { home: ['dark-alpha'], 'dark-alpha': [] } })],
        [passwordsFile, JSON.stringify({ 'dark-beta': 'cached-password' })],
    ]);
    const output = { queries: [], launches: [], listings: [], prints: [], disabledLogs: [] };
    return {
        files,
        output,
        getHostname: () => 'home',
        getScriptName: () => 'Tasks/contractor.js',
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        pid: 22,
        args: [],
        print: message => output.prints.push(message),
        disableLog: name => output.disabledLogs.push(name),
        read: path => path === 'helpers.js' ? helperSource : files.get(path) ?? '',
        async write(path, contents) { files.set(path, contents); return true; },
        fileExists: () => false,
        scp: async () => true,
        scan: host => host === 'home' ? ['n00dles'] : ['home'],
        ls: (host, extension) => {
            output.listings.push([host, extension]);
            if (host === 'dark-alpha') throw new Error('cached host is not addressable');
            if (host === '10.0.0.1' && contracts) return ['alpha.cct'];
            return [];
        },
        dnet: { getServerDetails: hostname => hostname === 'dark-alpha' ? { ip: '10.0.0.1' } : null },
        isRunning: () => false,
        run: (scriptPath, _runOptions, ...args) => {
            const source = files.get(scriptPath);
            if (!source) {
                output.launches.push([scriptPath, _runOptions, ...args]);
                return 29;
            }
            const resultPath = source.match(/const f="([^"]+)"/)?.[1];
            const expression = source.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1];
            assert.ok(resultPath && expression, 'temporary query contains a command and result path');
            output.queries.push(expression);
            let result;
            if (expression.includes('ns.ps(')) result = [];
            else if (expression.includes('scanAllServers(ns)')) result = ['home', 'n00dles'];
            else if (expression.includes('getContractType(')) result = JSON.parse(args[0]).map(() => 'Find Largest Prime Factor');
            else if (expression.includes('codingcontract.getData(')) result = JSON.parse(args[0]).map(() => JSON.stringify(91));
            else assert.fail(`unexpected temporary query: ${expression}`);
            files.set(resultPath, JSON.stringify(result));
            return 30;
        },
    };
}

const ns = createNs();
await main(ns);
assert.deepEqual(ns.output.listings, [
    ['home', '.cct'], ['n00dles', '.cct'], ['dark-alpha', '.cct'], ['10.0.0.1', '.cct'],
    ['dark-beta', '.cct'], ['darkweb', '.cct'],
]);
assert.ok(ns.output.prints.some(message => message.includes("Accessing Darknet server 'dark-alpha' by IP 10.0.0.1")));
assert.deepEqual(ns.output.launches, [[
    '/Tasks/run-with-delay.js', { temporary: true }, '/Tasks/contractor.js.solver.js', 1,
    JSON.stringify([{ contract: 'alpha.cct', hostname: '10.0.0.1', type: 'Find Largest Prime Factor', dataJson: '91' }]),
]]);
assert.ok(ns.output.queries.some(command => command.includes('getServerDetails')) === false,
    'Darknet API access is performed in the host process, not a temporary query');

const empty = createNs({ contracts: false });
await main(empty);
assert.deepEqual(empty.output.launches, [], 'no-contract scans do not start a solver');
assert.ok(empty.output.prints.some(message => message === 'Found no contracts to solve.'));

console.log('2 contractor cache discovery, IP fallback, contract gathering, and empty-scan checks passed');

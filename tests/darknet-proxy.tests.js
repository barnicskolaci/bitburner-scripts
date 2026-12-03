import assert from 'node:assert/strict';
import { PROXY_WORKER_FILES, ensureProxyWorkers, proxyAuth, proxyLocal } from '../darknet-proxy.js';

const written = [];
const executions = [];
let execResult = 12;
let ramCost = 3.2;
let portValue = { ok: true };
let portReady = false;
let running = true;
let nextWrites = 0;
const ns = {
    fileExists: () => true,
    write: (...args) => written.push(args),
    getFunctionRamCost: () => {
        if (ramCost instanceof Error) throw ramCost;
        return ramCost;
    },
    getHostname: () => 'home',
    exec: (...args) => { executions.push(args); return execResult; },
    getPortHandle: () => ({
        empty: () => !portReady,
        read: () => portValue,
        async nextWrite() { nextWrites++; portReady = true; },
    }),
    isRunning: () => running,
};

assert.deepEqual(PROXY_WORKER_FILES, ['dnet-proxy.js', 'dnet-proxy-auth.js']);
ensureProxyWorkers(ns);
assert.deepEqual(written.map(([file]) => file), PROXY_WORKER_FILES);
assert.match(written[0][1], /promiseRemoval\(r\)/);
assert.doesNotMatch(written[0][1], /connectToSession/);
assert.match(written[1][1], /connectToSession\(server, password\)/);
ensureProxyWorkers(ns);
assert.equal(written.length, 2);

assert.deepEqual(await proxyLocal(ns, 'dnet.probe', 'darkweb'), { ok: true });
assert.deepEqual(executions[0], [
    'dnet-proxy.js', 'home',
    { threads: 1, temporary: true, ramOverride: 4.800000000000001 },
    'dnet.probe', 'darkweb',
]);
assert.equal(nextWrites, 1);

portReady = true;
portValue = 'NULL PORT DATA';
assert.equal(await proxyAuth(ns, 'darkweb', 'secret', 'dnet.getServerDetails'), undefined);
assert.deepEqual(executions[1], [
    'dnet-proxy-auth.js', 'home',
    { threads: 1, temporary: true, ramOverride: 4.8500000000000005 },
    'darkweb', 'secret', 'dnet.getServerDetails',
]);

ramCost = new Error('unknown function');
execResult = 0;
await assert.rejects(proxyLocal(ns, 'dnet.unknown'), /need 1\.6GB/);
assert.equal(executions[2][2].ramOverride, 1.6);

ramCost = 1;
execResult = 14;
portReady = false;
running = false;
assert.equal(await proxyLocal(ns, 'dnet.probe'), undefined);
console.log('13 proxy worker, RAM, launch, and result-port checks passed');

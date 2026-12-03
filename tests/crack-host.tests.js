import assert from 'node:assert/strict';
import { main } from '../Tasks/crack-host.js';

const calls = [];
const ns = { args: ['n00dles'] };
for (const [api, label] of [
    ['brutessh', 'ssh'], ['ftpcrack', 'ftp'], ['relaysmtp', 'smtp'],
    ['httpworm', 'http'], ['sqlinject', 'sql'], ['nuke', 'nuke'],
]) {
    ns[api] = target => {
        calls.push([label, target]);
        if (label === 'ftp') throw new Error('no FTP tool');
    };
}
await main(ns);
assert.deepEqual(calls, [
    ['ssh', 'n00dles'], ['ftp', 'n00dles'], ['smtp', 'n00dles'],
    ['http', 'n00dles'], ['sql', 'n00dles'], ['nuke', 'n00dles'],
]);
console.log('6 port-opening and NUKE attempt checks passed');
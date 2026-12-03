import assert from 'node:assert/strict';
import { main } from '../pathing.js';

function createNs(args, graph) {
    const printed = [];
    return {
        args,
        scan: host => graph[host] ?? [],
        tprint: message => printed.push(message),
        printed,
    };
}

const graph = {
    home: ['n00dles', 'CSEC'],
    n00dles: ['home'],
    CSEC: ['home', 'avmnite-02h'],
    'avmnite-02h': ['CSEC'],
};
const reachable = createNs(['avmnite-02h'], graph);
await main(reachable);
assert.deepEqual(reachable.printed, [
    'PATH: home -> CSEC -> avmnite-02h',
    'CONNECT COMMANDS:',
    'connect CSEC',
    'connect avmnite-02h',
]);

const missing = createNs(['missing-server'], graph);
await main(missing);
assert.deepEqual(missing.printed, ['ERROR: missing-server not found on the network.']);

const defaultTarget = createNs([], { home: ['The-Cave'], 'The-Cave': ['home'] });
await main(defaultTarget);
assert.deepEqual(defaultTarget.printed, [
    'PATH: home -> The-Cave',
    'CONNECT COMMANDS:',
    'connect The-Cave',
]);
console.log('3 pathing reachability and output checks passed');
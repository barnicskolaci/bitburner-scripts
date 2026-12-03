import assert from 'node:assert/strict';
import { main } from '../dump-ns-namespace.js';

const printed = [];
let functionCalls = 0;
const namespace = {
    args: [],
    tprint: value => printed.push(value),
    sample: 42,
    action: () => { functionCalls++; },
};
Object.defineProperty(namespace, 'unstable', { enumerable: true, get() { throw new Error('unavailable'); } });

await main(namespace);
assert.deepEqual(printed, [
    ['args', 'tprint', 'sample', 'action', 'unstable'],
    'ns.args: []',
    'ns.tprint(): (function)',
    'ns.sample: 42',
    'ns.action(): (function)',
]);
assert.equal(functionCalls, 0);

printed.length = 0;
namespace.args = ['singularity'];
namespace.singularity = { getCurrentWork: () => { functionCalls++; }, inGang: false };
await main(namespace);
assert.deepEqual(printed, [
    ['getCurrentWork', 'inGang'],
    'ns.singularity.getCurrentWork(): (function)',
    'ns.singularity.inGang: false',
]);
assert.equal(functionCalls, 0);
console.log('6 namespace listing, selected-object, and no-call checks passed');

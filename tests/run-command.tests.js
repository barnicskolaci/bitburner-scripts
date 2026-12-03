import assert from 'node:assert/strict';
import { main } from '../run-command.js';

const output = [];
const writes = [];
const ns = {
    args: [],
    tprint: message => output.push(message),
    async write(...args) { writes.push(args); },
    run() { throw new Error('No command should run without an argument'); },
};

await main(ns);
assert.deepEqual(output, ['You must run this script with an argument that is the code to test.']);
assert.deepEqual(writes, []);
await assert.rejects(
    () => main({ ...ns, args: [0] }),
    { name: 'TypeError', message: 'command.trim is not a function' },
);
console.log('3 run-command missing-argument and legacy numeric-argument checks passed');

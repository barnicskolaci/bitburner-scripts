import assert from 'node:assert/strict';
import { main } from '../contractors.js';

const help = [];
await main({
    flags: () => ({ interval: 30000, help: true }),
    tprint: message => help.push(message),
    getScriptName: () => 'contractors.js',
});
assert.deepEqual(help, ['Usage: run contractors.js [--interval 30000]']);

const oldMessages = [];
let oldRuns = 0;
await main({
    flags: () => ({ interval: 30000, help: false }),
    getHostname: () => 'home',
    getScriptName: () => '/contractors.js',
    pid: 10,
    ps: () => [{ filename: 'contractors.js', pid: 5 }],
    run: () => { oldRuns++; return 1; },
    print: message => oldMessages.push(message),
});
assert.equal(oldRuns, 0);
assert.match(oldMessages[0], /Another \/contractors.js instance/);

const stop = new Error('stop loop');
const launches = [];
const sleeps = [];
const messages = [];
await assert.rejects(main({
    flags: () => ({ interval: 1000, help: false }),
    getHostname: () => 'home',
    getScriptName: () => 'contractors.js',
    pid: 20,
    ps: () => [],
    run: (...args) => { launches.push(args); return 0; },
    print: message => messages.push(message),
    sleep: async ms => { sleeps.push(ms); throw stop; },
}), error => error === stop);
assert.deepEqual(launches, [['Tasks/contractor.js', { threads: 1, preventDuplicates: true, temporary: false }]]);
assert.deepEqual(sleeps, [5000]);
assert.ok(messages.some(message => message.includes('Could not launch Tasks/contractor.js')));
console.log('5 contractor scheduler checks passed');
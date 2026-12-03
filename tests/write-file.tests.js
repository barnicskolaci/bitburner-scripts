import assert from 'node:assert/strict';
import { main } from '../Tasks/write-file.js';

const missingMessages = [];
main({ args: [], tprint: message => missingMessages.push(message), write: () => assert.fail('must not write') });
assert.deepEqual(missingMessages, ['You must run this script with the arguments to pass to ns.write']);

const args = ['notes.txt', 'hello'];
const calls = [];
main({ args, tprint: () => {}, write: (...values) => { calls.push(values); return 'write-result'; } });
assert.deepEqual(args, ['notes.txt', 'hello', 'w']);
assert.deepEqual(calls, [['notes.txt', 'hello', 'w']]);

const append = [];
main({ args: ['notes.txt', 17, 'a'], tprint: () => {}, write: (...values) => { append.push(values); } });
assert.deepEqual(append, [['notes.txt', 17, 'a']]);
console.log('3 write-file argument and default-mode checks passed');
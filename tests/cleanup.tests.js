import assert from 'node:assert/strict';
import { main } from '../cleanup.js';

const removed = [];
const ns = {
    ls: (host, prefix) => {
        assert.equal(host, 'home');
        assert.equal(prefix, 'Temp/');
        return ['Temp/a.txt', 'Temp/b.txt', 'Temp/c.txt'];
    },
    rm: file => {
        removed.push(file);
        return file !== 'Temp/b.txt';
    },
    print: message => printed.push(message),
};
const printed = [];

await main(ns);

assert.deepEqual(removed, ['Temp/a.txt', 'Temp/b.txt', 'Temp/c.txt']);
assert.deepEqual(printed, [
    'Removed Temp/a.txt',
    'Failed to remove Temp/b.txt',
    'Removed Temp/c.txt',
]);
console.log('2 Temp cleanup checks passed');
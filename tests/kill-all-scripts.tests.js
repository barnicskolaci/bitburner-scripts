import assert from 'node:assert/strict';
import { main } from '../kill-all-scripts.js';

const connections = new Map([
    ['home', ['alpha', 'beta']],
    ['alpha', ['home']],
    ['beta', ['home', 'gamma']],
    ['gamma', ['beta']],
]);
const events = [];
const ns = {
    print: () => {},
    getHostname: () => 'home',
    scan: host => connections.get(host) ?? [],
    ps: host => { events.push(['ps', host]); return []; },
    killall: host => { events.push(['killall', host]); return true; },
    ls: (host, extension) => extension === '.js' ? [`${host}.js`] : [],
    rm: (file, host) => { events.push(['rm', file, host]); return true; },
    sleep: async duration => { events.push(['sleep', duration]); },
};

await main(ns);

assert.deepEqual(events.filter(([kind]) => kind === 'killall').map(([, host]) => host), [
    'beta', 'gamma', 'alpha', 'home',
]);
assert.deepEqual(events.filter(([kind]) => kind === 'rm'), [
    ['rm', 'beta.js', 'beta'],
    ['rm', 'gamma.js', 'gamma'],
    ['rm', 'alpha.js', 'alpha'],
]);
assert.deepEqual(events.filter(([kind]) => kind === 'sleep'), []);
console.log('1 kill-all traversal, cleanup, and self-last checks passed');

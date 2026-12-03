import assert from 'node:assert/strict';
import { main } from '../direct-connection.js';

const originalDocument = globalThis.document;
const originalKeyboardEvent = globalThis.KeyboardEvent;
const writes = [];
const terminal = [];
const changes = [];
const dispatched = [];
const graph = {
    home: ['alpha', 'beta'],
    alpha: ['home', 'shared'],
    beta: ['home', 'shared'],
    shared: ['alpha', 'beta', 'leaf'],
    leaf: ['shared'],
};
const terminalInput = {
    value: '',
    reactProps: { onChange: event => changes.push(event.target.value) },
    dispatchEvent: event => { dispatched.push(event); return true; },
};
globalThis.document = { getElementById: id => id === 'terminal-input' ? terminalInput : null };
globalThis.KeyboardEvent = class {
    constructor(type, options) { this.type = type; this.options = options; }
};

try {
    await main({
        scan: host => graph[host] ?? [],
        write: (...args) => { writes.push(args); return true; },
        tprint: message => terminal.push(message),
    });
} finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    if (originalKeyboardEvent === undefined) delete globalThis.KeyboardEvent;
    else globalThis.KeyboardEvent = originalKeyboardEvent;
}

const aliases = writes.find(([path]) => path === 'server_graph.txt');
assert.ok(aliases, 'the discovered network graph is saved');
assert.deepEqual(terminal, [
    'Created shortest path from home to alpha',
    'Created shortest path from home to beta',
    'Created shortest path from home to leaf',
    'Created shortest path from home to shared',
    'Created shortest path from home to alpha',
    'Created shortest path from home to beta',
]);
assert.ok(terminal.some(line => line.includes('home to leaf')));
assert.deepEqual(changes, [terminalInput.value]);
assert.equal(dispatched.length, 1);
assert.equal(dispatched[0].type, 'keydown');
assert.equal(dispatched[0].options.keyCode, 13);
assert.match(terminalInput.value, /alias -g cleaf="home;connect alpha;connect shared;connect leaf;";/);
assert.ok(writes.some(([path, content, mode]) => path === 'test_paths.txt' && mode === 'a' && content.includes('connect alpha;connect shared;connect leaf;')));
console.log('1 direct-connection breadth-first path and terminal handoff check passed');

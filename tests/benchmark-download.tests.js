import assert from 'node:assert/strict';
import { writeBenchmark, benchmarkSegmentLimit } from '../benchmark-policy.js';
const files = new Map([['benchmark-auto-download.txt', 'enabled']]);
const ns = { pid: 1, read: name => files.get(name) ?? '', write: (name, data, mode) => files.set(name, (mode === 'a' ? files.get(name) ?? '' : '') + data), print() {} };
let clicks = 0, revocations = 0;
const previousWindow = globalThis.window, previousDocument = globalThis.document;
globalThis.window = { location: { protocol: 'https:' }, navigator: { userAgent: 'browser' }, Blob, URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => revocations++ }, setTimeout: callback => callback() };
globalThis.document = { createElement: () => ({ click: () => clicks++ }) };
try {
    const write = () => writeBenchmark(ns, { event: 'sample', node: 1, nodeStart: 100 }, 'export-test');
    assert.equal(write(), true);
    const first = files.get('/Temp/benchmark-active.txt');
    files.set(first, 'x'.repeat(benchmarkSegmentLimit));
    assert.equal(write(), true);
    assert.equal(clicks, 1); assert.equal(revocations, 1);
    globalThis.window.electronBridge = {};
    const second = files.get('/Temp/benchmark-active.txt');
    files.set(second, 'x'.repeat(benchmarkSegmentLimit));
    assert.equal(write(), true);
    assert.equal(clicks, 1, 'Electron does not request a native save dialog');
} finally {
    if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document; else globalThis.document = previousDocument;
}
console.log('Benchmark export opt-in and Electron suppression checks passed');

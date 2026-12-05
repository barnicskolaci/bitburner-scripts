import assert from 'node:assert/strict';
import * as benchmark from '../benchmark-policy.js';

const files = new Map([['benchmark.txt', 'historical telemetry']]);
const ns = {
    pid: 42,
    read: file => files.get(file) ?? '',
    write: (file, content, mode) => files.set(file, (mode === 'a' ? files.get(file) ?? '' : '') + content),
};
const write = (node, nodeStart) =>
    benchmark.writeBenchmark(ns, { event: 'sample', node, nodeStart, ts: nodeStart + 1 }, 'rotation-test');

assert.equal(write(10, 100), true);
assert.equal(files.get('benchmark.txt'), 'historical telemetry', 'leave existing benchmark history intact');
const first = benchmark.getActiveBenchmarkFile(ns);
assert.match(first, /bn10-100-1\.txt$/);
assert.equal(write(10, 100), true);
assert.equal(benchmark.getActiveBenchmarkFile(ns), first);
assert.equal(files.get(first).trim().split('\n').length, 2);
files.set(first, 'x'.repeat(benchmark.benchmarkSegmentLimit));
assert.equal(write(10, 100), true);
const rollover = benchmark.getActiveBenchmarkFile(ns);
assert.match(rollover, /bn10-100-2\.txt$/);
assert.equal(files.get(first).length, benchmark.benchmarkSegmentLimit);
assert.equal(write(10, 300), true);
const later = benchmark.getActiveBenchmarkFile(ns);
assert.match(later, /bn10-300-1\.txt$/);
assert.equal(write(null, 400), true);
assert.equal(benchmark.getActiveBenchmarkFile(ns), later, 'incomplete reset metadata follows the current segment');
assert.equal(files.get(later).trim().split('\n').length, 2);
console.log('Benchmark keeps legacy history and rotates by run and size');

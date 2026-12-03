import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let achievementModule;
try {
  achievementModule = await import('../achievements.js');
} catch {
  const source = readFileSync(new URL('../achievements.js', import.meta.url), 'utf8')
    .replace('from "./helpers"', `from "${new URL('../helpers.js', import.meta.url).href}"`);
  achievementModule = await import(`data:text/javascript,${encodeURIComponent(source)}`);
}
const { main } = achievementModule;
const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

function createNs({ otherPids = [] } = {}) {
  const files = new Map([['helpers.js', helperSource]]);
  const calls = [];
  return {
    calls,
    args: [],
    pid: 10,
    ui: {
      getGameInfo: () => ({ versionNumber: 44 }),
      openTail: () => {},
      windowSize: () => [1200, 800],
      resizeTail: () => {},
      moveTail: () => {},
    },
    print: () => {},
    disableLog: () => {},
    getScriptName: () => 'achievements.js',
    read: path => files.get(path) ?? '',
    async write(path, contents) { files.set(path, contents); return true; },
    toast: () => {},
    tprint: () => {},
    run(path, _options, ...args) {
      const source = files.get(path);
      assert.ok(source, 'instance scan starts its temporary helper');
      const resultPath = source.match(/const f="([^"]+)"/)?.[1];
      assert.ok(resultPath, 'instance scan helper writes a result file');
      files.set(resultPath, JSON.stringify(otherPids));
      calls.push(['instance-count', args]);
      return 11;
    },
    isRunning: () => false,
    async sleep() {},
    bypass: value => calls.push(['bypass', value]),
    exploit: () => calls.push(['exploit']),
    rainbow: value => { calls.push(['rainbow', value]); return false; },
    alterReality: () => calls.push(['alterReality']),
  };
}

const originalDocument = globalThis.document;
const originalWindow = globalThis.window;
const originalNumberMethod = Object.getOwnPropertyDescriptor(Number.prototype, 'toExponential');
const listeners = [];
const element = { style: '', parentNode: { addEventListener: (event, callback, capture) => listeners.push({ event, callback, capture }) } };
globalThis.document = {
  getElementById: id => id === 'unclickable' ? element : null,
};
globalThis.window = { performance: { now: () => 123 } };
try {
  const duplicate = createNs({ otherPids: [4, 8] });
  await main(duplicate);
  assert.deepEqual(duplicate.calls, [['instance-count', ['home', 'achievements.js']]], 'duplicate admission prevents all exploits and UI changes');

  const ns = createNs();
  await main(ns);
  assert.deepEqual(ns.calls.slice(1).map(([name]) => name), ['bypass', 'exploit', 'rainbow', 'alterReality']);
  assert.equal(ns.calls[3][1], 'noodles');
  assert.equal(globalThis.window.performance.now(), 0, 'time compression is retained');
  assert.match(element.style, /z-index: 10000/);
  assert.equal(listeners.length, 1);
  assert.deepEqual([listeners[0].event, listeners[0].capture], ['click', true]);
  assert.equal(Number.prototype.toExponential.call(1), null, 'prototype patch remains active');
  listeners[0].callback();
  assert.equal(element.style, 'display: none; visibility: hidden;');
} finally {
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
  if (originalNumberMethod) Object.defineProperty(Number.prototype, 'toExponential', originalNumberMethod);
}

console.log('achievement exploit admission, time compression, and unclickable overlay checks passed');

import assert from 'node:assert/strict';

const previousWindow = globalThis.window;
const previousKeyboardEvent = globalThis.KeyboardEvent;
const previousSetInterval = globalThis.setInterval;
const previousClearInterval = globalThis.clearInterval;
const listeners = new Map();
let nextFlags = null;
let timerCallback = null;
let timerDelay = null;
let clearedTimer = null;
const document = {
  addEventListener(type, callback, options) {
    listeners.set(callback, { type, options });
  },
  removeEventListener(_type, callback) {
    listeners.delete(callback);
  },
};
globalThis.window = { document, autoInfFarmOwner: 42 };
globalThis.KeyboardEvent = class KeyboardEvent extends Event {
  key;
  code;
  keyCode;
  constructor(type, init = {}) {
    super(type);
    this.key = init.key ?? '';
    this.code = init.code ?? '';
    this.keyCode = init.keyCode ?? 0;
  }
};
globalThis.setInterval = (callback, delay) => {
  timerCallback = callback;
  timerDelay = delay;
  return 51;
};
globalThis.clearInterval = timer => { clearedTimer = timer; };

try {
  const { main } = await import('../auto-infiltrate.js');
  const capturedFlags = [];
  const output = [];
  const defaults = {
    farm: false,
    manual: false,
    rank: false,
    start: false,
    stop: false,
    status: true,
    quiet: false,
    'max-difficulty': 3.45,
    'refresh-every': 0,
    'company-coop': false,
    money: false,
  };
  const ns = {
    pid: 42,
    flags: schema => {
      capturedFlags.push(schema);
      return { ...defaults, ...nextFlags };
    },
    disableLog: () => {},
    tprint: message => output.push(message),
  };

  await main(ns);
  assert.deepEqual(capturedFlags[0], [
    ['farm', false], ['manual', false], ['rank', false], ['start', false],
    ['stop', false], ['status', false], ['quiet', false],
    ['max-difficulty', 3.45], ['refresh-every', 0], ['company-coop', false],
    ['money', false],
  ]);
  assert.deepEqual(output, ['[INF-FARM] Solver=false, farm=true, company=(none)']);

  globalThis.window.autoInfFarmOwner = undefined;
  nextFlags = { manual: true, status: false, quiet: true };
  await main(ns);
  assert.equal(typeof timerCallback, 'function');
  assert.equal(timerDelay, 25, 'manual solver keeps the 25ms interval');

  let observedEvent;
  const listener = event => { observedEvent = event; };
  document.addEventListener('keydown', listener);
  assert.equal(document.__infFarmKeyShim.count(), 1);
  const installedListener = [...listeners.keys()][0];
  assert.equal(typeof installedListener, 'function');
  installedListener(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', keyCode: 87 }));
  assert.ok(observedEvent instanceof KeyboardEvent, 'React-facing shim keeps KeyboardEvent identity');
  assert.equal(observedEvent.isTrusted, true, 'React-facing shim exposes the legacy trusted flag');
  assert.equal(observedEvent.key, 'w');
  document.removeEventListener('keydown', listener);
  assert.equal(document.__infFarmKeyShim.count(), 0, 'removal uses the original listener identity');

  nextFlags = { stop: true, status: false };
  await main(ns);
  assert.equal(clearedTimer, 51);
  assert.equal(document.__infFarmKeyShim, undefined, 'stop restores the document listeners');
  assert.equal(document.addEventListener.name, 'addEventListener');
  console.log('Infiltration flags, manual lifecycle, trusted event identity, and listener cleanup checks passed');
} finally {
  if (previousWindow === undefined) delete globalThis.window;
  else globalThis.window = previousWindow;
  if (previousKeyboardEvent === undefined) delete globalThis.KeyboardEvent;
  else globalThis.KeyboardEvent = previousKeyboardEvent;
  globalThis.setInterval = previousSetInterval;
  globalThis.clearInterval = previousClearInterval;
}
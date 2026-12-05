import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const listenerCalls = [];
const document = {
    addEventListener: (...args) => listenerCalls.push(['add', ...args]),
    removeEventListener: (...args) => listenerCalls.push(['remove', ...args]),
    dispatchEvent: () => true,
    querySelectorAll: () => [],
    body: { textContent: '' },
};
const originalAddEventListener = document.addEventListener;
const originalRemoveEventListener = document.removeEventListener;
const window = { document, outerWidth: 1000, innerWidth: 1000, outerHeight: 800, innerHeight: 800, tmrAutoInfIds: [] };
const previousWindow = globalThis.window;
const previousSetInterval = globalThis.setInterval;
const previousClearInterval = globalThis.clearInterval;
const previousKeyboardEvent = globalThis.KeyboardEvent;
const cleared = [];
globalThis.window = window;
globalThis.KeyboardEvent = class KeyboardEvent extends Event {};
globalThis.setInterval = (callback, delay) => {
    assert.equal(typeof callback, 'function');
    assert.equal(delay, 22);
    return 73;
};
globalThis.clearInterval = timer => cleared.push(timer);

try {
    const scriptUrl = process.env.INFILTRATE_SCRIPT_PATH
        ? pathToFileURL(process.env.INFILTRATE_SCRIPT_PATH)
        : new URL('../infiltrate.js', import.meta.url);
    const { main } = await import(scriptUrl);
    const makeNs = flags => ({
        flags: () => flags,
        ramOverride: value => assert.equal(value, 1.6),
        tprint: () => {},
    });

    window.bbInspectionPauseUntil = Date.now() + 60000;
    await main(makeNs({ start: true, stop: false, status: false, quiet: true, debug: false, 'single-key': false }));
    assert.equal(window.bbInspectionPauseUntil, undefined);
    assert.equal(window.tmrAutoInf, 73);
    assert.equal(window.bbInfPerformance.version, 'v3');
    assert.equal(typeof document.__bbInfKeyShim?.restore, 'function');
    assert.notEqual(document.addEventListener, originalAddEventListener);

    let receivedKeyEvent;
    const keyHandler = event => { receivedKeyEvent = event; };
    document.addEventListener('keydown', keyHandler);
    document.addEventListener('keydown', keyHandler);
    assert.equal(document.__bbInfKeyShim.count(), 1);
    const wrappedAdd = listenerCalls.find(call => call[0] === 'add');
    wrappedAdd[2]({ isTrusted: false, key: 'w', code: 'KeyW', keyCode: 87 });
    assert.equal(receivedKeyEvent.isTrusted, true);
    assert.equal(receivedKeyEvent.key, 'w');
    assert.equal(receivedKeyEvent.keyCode, 87);
    document.removeEventListener('keydown', keyHandler);
    assert.equal(document.__bbInfKeyShim.count(), 0);

    await main(makeNs({ start: false, stop: true, status: false, quiet: true, debug: false, 'single-key': false }));
    assert.ok(window.bbInspectionPauseUntil > Date.now());
    const pausedUntil = window.bbInspectionPauseUntil;
    await main(makeNs({ stop: true, 'internal-stop': true, quiet: true }));
    assert.equal(window.bbInspectionPauseUntil, pausedUntil);
    assert.deepEqual(cleared, [73]);
    assert.equal(window.tmrAutoInf, undefined);
    assert.equal(document.__bbInfKeyShim, undefined);
    assert.equal(document.addEventListener, originalAddEventListener);
    assert.equal(document.removeEventListener, originalRemoveEventListener);
    assert.equal(listenerCalls.filter(call => call[0] === 'add').length, 1);
    assert.equal(listenerCalls.filter(call => call[0] === 'remove').length, 1);
} finally {
    globalThis.setInterval = previousSetInterval;
    globalThis.clearInterval = previousClearInterval;
    if (previousKeyboardEvent === undefined) delete globalThis.KeyboardEvent;
    else globalThis.KeyboardEvent = previousKeyboardEvent;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
}

console.log('9 infiltration automation lifecycle and listener-shim checks passed');

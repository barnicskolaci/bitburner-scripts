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
const originalAdd = document.addEventListener;
const originalRemove = document.removeEventListener;
const window = { document };
const oldWindow = globalThis.window;
const oldInterval = globalThis.setInterval;
const oldClearInterval = globalThis.clearInterval;
const oldKeyboardEvent = globalThis.KeyboardEvent;
const cleared = [];
globalThis.window = window;
globalThis.KeyboardEvent = class KeyboardEvent extends Event {};
globalThis.setInterval = (callback, delay) => {
    assert.equal(typeof callback, 'function');
    assert.equal(delay, 25);
    return 73;
};
globalThis.clearInterval = timer => cleared.push(timer);

try {
    const scriptUrl = process.env.AUTO_INF_COOP_SCRIPT_PATH
        ? pathToFileURL(process.env.AUTO_INF_COOP_SCRIPT_PATH)
        : new URL('../auto-infiltrate-coop-money.js', import.meta.url);
    const { main } = await import(scriptUrl);
    const output = [];
    const makeNs = (flags, extra = {}) => ({
        pid: 42,
        flags: schema => {
            assert.ok(schema.some(([name]) => name === 'company-coop'));
            assert.ok(schema.some(([name]) => name === 'money'));
            return flags;
        },
        disableLog: value => assert.equal(value, 'ALL'),
        tprint: message => output.push(message),
        ...extra,
    });

    const locations = [
        { name: 'Ecorp', city: 'Aevum' },
        { name: 'MegaCorp', city: 'Sector-12' },
        { name: 'Impossible', city: 'Volhaven' },
    ];
    const details = {
        Ecorp: { location: locations[0], difficulty: 3.2, reward: { tradeRep: 80, sellCash: 250 } },
        MegaCorp: { location: locations[1], difficulty: 3.4, reward: { tradeRep: 120, sellCash: 150 } },
        Impossible: { location: locations[2], difficulty: 3.6, reward: { tradeRep: 999, sellCash: 999 } },
    };
    const nsWithLocations = {
        infiltration: {
            getPossibleLocations: () => locations,
            getInfiltration: name => details[name],
        },
        format: { number: value => String(value) },
    };
    await main(makeNs({ farm: false, manual: false, rank: true, start: false, stop: false, status: false, quiet: true, 'max-difficulty': 3.45, 'refresh-every': 0, 'company-coop': false, money: true }, nsWithLocations));
    assert.deepEqual(output, [
        'Aevum | Ecorp | cash 250 | difficulty 3.20',
        'Sector-12 | MegaCorp | cash 150 | difficulty 3.40',
    ], 'cash ranking uses sell value and excludes locations above the selected difficulty');
    output.length = 0;
    await main(makeNs({ farm: false, manual: false, rank: true, start: false, stop: false, status: false, quiet: true, 'max-difficulty': 3.45, 'refresh-every': 0, 'company-coop': false, money: false }, nsWithLocations));
    assert.deepEqual(output, [
        'Sector-12 | MegaCorp | rep 120 | difficulty 3.40',
        'Aevum | Ecorp | rep 80 | difficulty 3.20',
    ], 'faction ranking uses reputation reward and excludes locations above the selected difficulty');
    output.length = 0;

    const companyLock = { active: true, pauseRequested: true, paused: false, pauseAck: 0 };
    window.__companyRep55k = companyLock;
    const companyCoopSleep = [];
    await main(makeNs({ farm: true, manual: false, rank: false, start: false, stop: false, status: false, quiet: true, 'max-difficulty': 3.45, 'refresh-every': 0, 'company-coop': true, money: true }, {
        ui: { openTail() {}, setTailTitle() {}, resizeTail() {}, renderTail() {} },
        atExit: callback => assert.equal(typeof callback, 'function'),
        sleep: async delay => {
            companyCoopSleep.push(delay);
            companyLock.pauseRequested = false;
            window.autoInfFarmStop = true;
        },
    }));
    assert.deepEqual(companyCoopSleep, [200], 'company cooperation waits in 200ms intervals');
    assert.ok(companyLock.pauseAck > 0, 'the company worker receives a pause acknowledgement');
    assert.equal(companyLock.paused, false, 'the solver releases the company pause on stop');
    assert.equal(window.autoInfFarmOwner, undefined, 'the cooperative run clears its owner on stop');
    delete window.__companyRep55k;
    cleared.length = 0;

    await main(makeNs({ farm: false, manual: true, rank: false, start: false, stop: false, status: false, quiet: true, 'max-difficulty': 3.45, 'refresh-every': 0, 'company-coop': false, money: false }));
    assert.equal(window.tmrAutoInf, 73);
    assert.equal(typeof document.__infFarmKeyShim?.restore, 'function');
    assert.notEqual(document.addEventListener, originalAdd);
    assert.ok(output.some(line => line.includes('Manual-trigger solver enabled')));

    let received;
    const handler = event => { received = event; };
    document.addEventListener('keydown', handler);
    const wrappedAdd = listenerCalls.find(call => call[0] === 'add');
    const syntheticEvent = new KeyboardEvent('keydown');
    Object.assign(syntheticEvent, { key: 'w', code: 'KeyW', keyCode: 87 });
    wrappedAdd[2](syntheticEvent);
    assert.equal(received.isTrusted, true);
    assert.equal(received.key, 'w');
    assert.equal(document.__infFarmKeyShim.count(), 1);
    document.removeEventListener('keydown', handler);
    assert.equal(document.__infFarmKeyShim.count(), 0);

    output.length = 0;
    await main(makeNs({ farm: false, manual: false, rank: false, start: false, stop: false, status: true, quiet: true, 'max-difficulty': 3.45, 'refresh-every': 0, 'company-coop': false, money: false }));
    assert.ok(output.some(line => line.includes('Solver=true')));

    await main(makeNs({ farm: false, manual: false, rank: false, start: false, stop: true, status: false, quiet: true, 'max-difficulty': 3.45, 'refresh-every': 0, 'company-coop': false, money: false }));
    assert.deepEqual(cleared, [73]);
    assert.equal(window.tmrAutoInf, undefined);
    assert.equal(document.__infFarmKeyShim, undefined);
    assert.equal(document.addEventListener, originalAdd);
    assert.equal(document.removeEventListener, originalRemove);
    assert.equal(listenerCalls.filter(call => call[0] === 'add').length, 1);
    assert.equal(listenerCalls.filter(call => call[0] === 'remove').length, 1);
} finally {
    globalThis.setInterval = oldInterval;
    globalThis.clearInterval = oldClearInterval;
    if (oldKeyboardEvent === undefined) delete globalThis.KeyboardEvent;
    else globalThis.KeyboardEvent = oldKeyboardEvent;
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
}

console.log('Manual start, status, and stop lifecycle plus key listener checks passed');


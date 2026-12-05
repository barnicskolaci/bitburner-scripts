import assert from 'node:assert/strict';

function createElement(tagName) {
    const listeners = new Map();
    return {
        tagName: tagName.toUpperCase(),
        style: {},
        children: [],
        id: '',
        href: '',
        textContent: '',
        isConnected: false,
        appendChild(child) {
            this.children.push(child);
            child.parentNode = this;
            if (this.isConnected) child.isConnected = true;
            return child;
        },
        append(...children) {
            for (const child of children) this.appendChild(child);
        },
        addEventListener(name, callback) { listeners.set(name, callback); },
        remove() { this.isConnected = false; },
        click() {
            listeners.get('click')?.({
                preventDefault() {},
                stopPropagation() {},
            });
        },
    };
}

const elements = [];
let existingHud = false;
const body = createElement('body');
body.isConnected = true;
const document = {
    body,
    getElementById(id) {
        if (existingHud && id === 'bb-infiltration-speed-hud') return {};
        return body.children.find(child => child.id === id) ?? null;
    },
    createElement(tagName) {
        const element = createElement(tagName);
        elements.push(element);
        return element;
    },
    createRange() { throw new Error('Copy fallback was not requested'); },
};
const window = {
    document,
    navigator: { clipboard: undefined },
    getSelection() { throw new Error('Copy fallback was not requested'); },
};
const previousWindow = globalThis.window;
globalThis.window = window;

try {
    const { main } = await import('../infiltration-hud.js');
    const attempts = [
        { event: 'infiltration_attempt', ts: 1000, success: true, company: 'ECorp', city: 'Aevum', runnerDurationMs: 1400, durationMs: 2500 },
        { event: 'infiltration_attempt', ts: 2000, success: true, company: 'ECorp', city: 'Aevum', runnerDurationMs: 1000, durationMs: 2100 },
    ];
    let liveLog = `${JSON.stringify(attempts[0])}\n${JSON.stringify(attempts[1])}\n`;
    const output = [];
    let exitHandler;
    let sleeps = 0;
    const ns = {
        disableLog: value => assert.equal(value, 'ALL'),
        tprint: message => output.push(message),
        atExit: callback => { exitHandler = callback; },
        // Benchmark logs are segmented; the active pointer names the live segment.
        read: name => name === '/Temp/benchmark-active.txt' ? 'benchmark-bn1-1-1.txt' : name === 'benchmark-bn1-1-1.txt' ? liveLog : '',
        async sleep(ms) {
            assert.equal(ms, 30000);
            sleeps += 1;
            if (sleeps === 1) {
                liveLog += `${JSON.stringify({ ...attempts[1], ts: 3000, runnerDurationMs: 800 })}\n`;
            } else {
                elements.filter(element => element.tagName === 'A')[4].click();
            }
        },
    };

    await main(ns);
    const hud = body.children[0];
    assert.equal(sleeps, 2);
    assert.equal(hud.children[2].textContent.includes('Attempts: 3 | success: 3'), true);
    assert.equal(hud.children[2].textContent.includes('Latest site: ECorp / Aevum'), true);
    assert.equal(hud.children[1].textContent, 'Live: refresh every 30s.');
    assert.equal(hud.isConnected, false);
    assert.equal(typeof exitHandler, 'function');

    existingHud = true;
    let disabled = false;
    await main({
        disableLog: () => { disabled = true; },
        tprint: message => output.push(message),
        atExit: () => {},
        read: () => '',
        sleep: async () => {},
    });
    assert.equal(disabled, true);
    assert.equal(output.at(-1), 'Infiltration speed HUD is already open.');
    assert.equal(sleeps, 2);
    exitHandler();
    console.log('8 infiltration HUD refresh, close, cleanup, and duplicate checks passed');
} finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
}

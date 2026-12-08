import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const scriptUrl = new URL('../casino-roulette.js', import.meta.url).href;
const helpersSource = `
    export const log = (_ns, message, ...args) => globalThis.rouletteLog.push({ message, args });
    export const getConfiguration = (_ns, schema) => ({
        ...Object.fromEntries(schema),
        'on-completion-script': 'autopilot.js',
        'on-completion-script-args': ['--after-roulette']
    });
    export const getErrorInfo = error => String(error);
    export const tail = () => {};
    export const optionalStringOption = name => [name, null];
`;
const casinoLibSource = `
    export const createCasinoGymRotation = () => ({ sync: async () => {}, onWin: async () => {}, stop: async () => {} });
    export const createCasinoDarknetBootstrap = () => async () => {};
    export const createCasinoXpBootstrap = () => ({ sync: () => {}, stop: () => {} });
    export const casinoSingularityNavigate = async () => true;
    export const checkForKickedOut = async () => false;
    export const ensureInAevum = async () => {};
    export const findCasinoSaveButton = async () => globalThis.saveButton;
    export const navigateToCasino = async () => {};
    export const openCasinoGame = async () => {};
    export const saveCasinoGame = async () => {};
`;
const hook = registerHooks({
    resolve(specifier, context, next) {
        if (context.parentURL !== scriptUrl) return next(specifier, context);
        if (specifier === './helpers.js')
            return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(helpersSource)}` };
        if (specifier === './casino-lib.js')
            return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(casinoLibSource)}` };
        return next(specifier, context);
    }
});

globalThis.HTMLElement = class HTMLElement {};
const input = Object.assign(new globalThis.HTMLElement(), { textContent: '', disabled: false });
let stopButtonThis = 'handler was not called';
const stopButton = Object.assign(new globalThis.HTMLElement(), { textContent: 'Stop playing', _reactProps: { onClick() { stopButtonThis = this; } } });
globalThis.saveButton = new globalThis.HTMLElement();
globalThis.rouletteLog = [];
globalThis.document = {
    body: { innerText: '' },
    evaluate(xpath) {
        return { singleNodeValue: xpath.includes("Stop playing") ? stopButton : xpath.includes("input[@type='number']") ? input : null };
    },
    querySelectorAll: () => [],
};
globalThis.XPathResult = { FIRST_ORDERED_NODE_TYPE: 9 };


const { main } = await import(scriptUrl);
hook.deregister();

const writes = [];
const launches = [];
const ns = {
    args: [],
    disableLog() {},
    sleep: async () => {},
    getMoneySources: () => ({ sinceInstall: { casino: 10_000_000_000 } }),
    getResetInfo: () => ({ lastAugReset: 6, currentNode: 9 }),
    write: async (...args) => writes.push(args),
    spawn: (...args) => { launches.push(args); return 31; },
};

await main(ns);

assert.equal(stopButtonThis, undefined, 'roulette React callback keeps the original unbound invocation');
assert.equal(writes.length, 1, 'roulette completion is recorded once');
assert.equal(writes[0][0], '/Temp/autopilot-casino-complete.txt');
assert.equal(writes[0][2], 'w');
const completion = JSON.parse(writes[0][1]);
assert.deepEqual({ ...completion, timestamp: undefined }, {
    lastAugReset: 6,
    currentNode: 9,
    reason: 'earnings-limit',
    casinoEarnings: 10_000_000_000,
    timestamp: undefined,
});
assert.equal(typeof completion.timestamp, 'number');
assert.deepEqual(launches, [['autopilot.js', { threads: 1, spawnDelay: 100 }, '--after-roulette']]);
assert.ok(rouletteLog.some(({ message }) => message.includes('earnings limit reached')));

console.log('Roulette earnings-limit completion and restart handoff checks passed');

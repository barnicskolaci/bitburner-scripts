import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const scriptUrl = new URL('../casino-blackjack.js', import.meta.url).href;
const helpersSource = `
    export const log = (_ns, message, ...args) => globalThis.blackjackLog.push({ message, args });
    export const getConfiguration = (_ns, schema) => ({
        ...Object.fromEntries(schema),
        'on-completion-script': 'autopilot.js',
        'on-completion-script-args': ['--after-casino']
    });
    export const getFilePath = path => path;
    export const waitForProcessToComplete = async () => {};
    export const runCommand = async () => 1;
    export const getNsDataThroughFile = async () => [];
    export const formatMoney = value => String(value);
    export const getErrorInfo = error => String(error);
    export const tail = () => {};
    export const optionalStringOption = name => [name, null];
`;
const casinoLibSource = `
    export const createCasinoGymRotation = () => ({ sync: async () => {}, onWin: async () => {}, stop: async () => {} });
    export const createCasinoDarknetBootstrap = () => async () => {};
    export const createCasinoXpBootstrap = () => ({ sync: () => {}, stop: () => {} });
    export const ensureInAevum = async () => {};
    export const findCasinoSaveButton = async () => null;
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

globalThis.blackjackLog = [];
globalThis.document = {
    evaluate: () => ({ singleNodeValue: null }),
};
globalThis.XPathResult = { FIRST_ORDERED_NODE_TYPE: 9 };
globalThis.HTMLElement = class HTMLElement {};

const { main } = await import(scriptUrl);
hook.deregister();

const writes = [];
const launches = [];
const ns = {
    args: [],
    disableLog() {},
    sleep: async () => {},
    getMoneySources: () => ({ sinceInstall: { casino: 10_000_000_000 } }),
    getResetInfo: () => ({ lastAugReset: 4, currentNode: 7 }),
    write: async (...args) => writes.push(args),
    run: (...args) => { launches.push(args); return 23; },
};

await main(ns);

assert.equal(writes.length, 1, 'completion is recorded exactly once');
assert.equal(writes[0][0], '/Temp/autopilot-casino-complete.txt');
assert.equal(writes[0][2], 'w');
const completion = JSON.parse(writes[0][1]);
assert.deepEqual({ ...completion, timestamp: undefined }, {
    lastAugReset: 4,
    currentNode: 7,
    reason: 'earnings-limit',
    casinoEarnings: 10_000_000_000,
    timestamp: undefined,
});
assert.equal(typeof completion.timestamp, 'number');
assert.deepEqual(launches, [['autopilot.js', 1, '--after-casino']]);
assert.ok(blackjackLog.some(({ message }) => message.includes('earnings limit reached')));

console.log('Blackjack earnings-limit completion and restart handoff checks passed');

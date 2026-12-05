import assert from 'node:assert/strict';
import { main } from '../infiltration-runner.js';

const writes = [];
const launches = [];
const previousWindow = globalThis.window;
const previousDocument = globalThis.document;
const listeners = [];
globalThis.document = { addEventListener: (...args) => listeners.push(['add', ...args]), removeEventListener: (...args) => listeners.push(['remove', ...args]) };
globalThis.window = { tmrAutoInf: false };
try {
    const result = await main({
        args: [],
        pid: 73,
        ramOverride: value => assert.equal(value, 4.6),
        flags: () => ({
            company: '', city: '', faction: '', cash: false, 'allow-travel': false,
            'result-file': '/Temp/infiltration-runner-result.txt',
            'on-completion-script': '', 'on-completion-script-args': '',
            'location-ready': false, debug: false, 'single-key': false,
        }),
        disableLog: () => {},
        atExit: () => {},
        write: async (...args) => writes.push(args),
        run: (...args) => { launches.push(args); return 0; },
        print: () => {},
    });
    assert.equal(result, false);
    assert.deepEqual(launches, [['infiltrate.js', 1, '--stop', '--quiet', '--internal-stop']]);
    assert.ok(writes.some(([file, data]) => file === '/Temp/work-for-factions-infiltration-active.txt' && data === ''));
    assert.equal(JSON.parse(writes.at(-1)[1]).reason, 'missing-args');
    assert.deepEqual(listeners.map(entry => entry[0]), ['add', 'remove']);
} finally {
    if (previousDocument === undefined) delete globalThis.document; else globalThis.document = previousDocument;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
}

console.log('1 infiltration runner missing-args cleanup check passed');

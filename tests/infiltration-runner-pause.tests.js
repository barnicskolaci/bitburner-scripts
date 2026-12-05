import assert from 'node:assert/strict';
import { main } from '../infiltration-runner.js';
const oldWindow = globalThis.window, oldDocument = globalThis.document;
const operations = [], writes = [], runs = [];
globalThis.window = { tmrAutoInf: false, bbInspectionPauseUntil: Date.now() + 60000 };
globalThis.document = { addEventListener: (...args) => operations.push(['add', ...args]), removeEventListener: (...args) => operations.push(['remove', ...args]) };
try {
    const result = await main({
        args: [], pid: 73, ramOverride() {}, flags: () => ({ company: 'ECorp', city: 'Aevum', cash: true, 'result-file': '/Temp/result.txt' }),
        disableLog() {}, atExit() {}, write: async (...args) => writes.push(args), run: (...args) => { runs.push(args); return 0; }, print() {},
    });
    assert.equal(result, false);
    assert.equal(JSON.parse(writes.at(-1)[1]).reason, 'manual-inspection-pause');
    assert.deepEqual(runs, [['infiltrate.js', 1, '--stop', '--quiet', '--internal-stop']]);
    assert.deepEqual(operations.map(entry => entry[0]), ['add', 'remove']);
} finally {
    if (oldWindow === undefined) delete globalThis.window; else globalThis.window = oldWindow;
    if (oldDocument === undefined) delete globalThis.document; else globalThis.document = oldDocument;
}
console.log('Infiltration runner pause admission and cleanup checks passed');

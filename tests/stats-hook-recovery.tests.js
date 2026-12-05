import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../stats.js', import.meta.url), 'utf8');
const start = source.indexOf('export async function main('), end = source.indexOf('\nfunction errorMessage(', start);
assert.ok(start >= 0 && end > start);
let hooks = [{ innerHTML: 'old left' }, { innerHTML: 'old right' }];
let popupRemoved = false, exit, sleeps = 0;
const prepared = [], updates = [], stop = new Error('stop');
const document = { getElementById(id) { if (id === 'progression-task-popup') return { remove: () => { popupRemoved = true; } }; return id.endsWith('-0') ? hooks[0] : hooks[1]; } };
const context = {
 document, argsSchema: [], getConfiguration: () => ({}), instanceCount: async () => 1,
 getActiveSourceFiles: async () => ({}), getNsDataThroughFile: async () => 1, parseResetNode() {}, disableLogs() {},
 playerInBladeburner: false, nodeMap: {}, progressionSample: null, progressionAt: 0, progressionFaction: '', doc: null, hook0: null, hook1: null,
 addCSS() {}, getHudData: async () => [['Activity', true, 'Idle', 'tip']], makeID: text => text,
 prepareHudElements(rows) { prepared.push(hooks); context.nodeMap['Activity-title'] = [null, null, { isConnected: true }]; },
 updateHudElement(...args) { updates.push(args); }, log() {}, errorMessage: String,
};
const main = runInNewContext(source.slice(start, end).replace('export async function', 'async function') + '; main', context);
await assert.rejects(main({ atExit: fn => { exit = fn; }, sleep: async () => { if (++sleeps === 1) hooks = [{ innerHTML: 'new left' }, { innerHTML: 'new right' }]; else throw stop; } }), error => error === stop);
assert.equal(popupRemoved, true);
assert.equal(prepared.length, 2, 'rebuild rows after overview hooks are replaced');
assert.equal(updates.length, 2);
exit();
assert.equal(hooks[0].innerHTML, ''); assert.equal(hooks[1].innerHTML, '');
console.log('Overview HUD recreates rows and cleans current hooks');

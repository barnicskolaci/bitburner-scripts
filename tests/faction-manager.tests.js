import assert from 'node:assert/strict';
import { main } from '../faction-manager.js';
import { createNs } from './faction-manager-harness.js';

const duplicate = createNs({ otherPids: [4, 9] });
assert.equal(await main(duplicate), undefined);
assert.equal(duplicate.calls.commands.length, 1, 'duplicate guard exits before any game-state query');

const invalidMode = createNs({ flags: { 'purchase-mode': 'invalid-profile' } });
assert.equal(await main(invalidMode), undefined);
assert.equal(invalidMode.calls.commands.length, 1, 'invalid profile exits after only the admission check');
assert.match(invalidMode.calls.terminal[0], /Unknown --purchase-mode/);
assert.equal(invalidMode.calls.toasts[0].style, 'error');

console.log('2 faction manager duplicate-admission and purchase-profile checks passed');

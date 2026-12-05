import assert from 'node:assert/strict';
import { main, normalizeFactionOptions } from '../faction-manager.js';
import { createNs } from './faction-manager-harness.js';

const duplicate = createNs({ otherPids: [4, 9] });
assert.equal(await main(duplicate), undefined);
assert.equal(duplicate.calls.commands.length, 1, 'duplicate guard exits before any game-state query');

const invalidMode = createNs({ flags: { 'purchase-mode': 'invalid-profile' } });
assert.equal(await main(invalidMode), undefined);
assert.equal(invalidMode.calls.commands.length, 1, 'invalid profile exits after only the admission check');
assert.match(invalidMode.calls.terminal[0], /Unknown --purchase-mode/);
assert.equal(invalidMode.calls.toasts[0].style, 'error');

// autopilot/daemon pass `--verbose false`; ns.flags returns the string "false" for the null-default option.
assert.equal(normalizeFactionOptions({ verbose: 'false' }).verbose, false);
assert.equal(normalizeFactionOptions({ verbose: 'true' }).verbose, true);
assert.equal(normalizeFactionOptions({ verbose: null }).verbose, null);
const stringVerbose = createNs({ flags: { verbose: 'false' }, otherPids: [4, 9] });
assert.equal(await main(stringVerbose), undefined);
assert.equal(stringVerbose.calls.commands.length, 1, 'string --verbose false passes option validation and reaches the admission check');

console.log('3 faction manager duplicate-admission, purchase-profile and verbose-string checks passed');

import assert from 'node:assert/strict';
import { autocomplete } from '../go.js';

let capturedFlags;
const data = { flags: schema => { capturedFlags = schema; } };
assert.deepEqual(autocomplete(data, ['run', 'go.js', '--logtime', '']), []);
assert.deepEqual(capturedFlags, [
  ['disable-cheats', false],
  ['cheat-chance-threshold', 0.9],
  ['logtime', false],
  ['runOnce', false],
]);
console.log('Go script autocomplete schema check passed');

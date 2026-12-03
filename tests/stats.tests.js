import assert from 'node:assert/strict';
import { autocomplete } from '../stats.js';

let receivedSchema;
const result = autocomplete({ flags: schema => { receivedSchema = schema; } }, ['--show-peoplekilled']);
assert.deepEqual(receivedSchema, [
    ['show-peoplekilled', false],
    ['hide-stocks', false],
    ['hide-RAM-utilization', false],
]);
assert.deepEqual(result, []);
console.log('4 stats autocomplete schema checks passed');

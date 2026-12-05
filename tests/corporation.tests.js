import assert from 'node:assert/strict';
import { autocomplete } from '../corporation.js';

const captured = [];
assert.deepEqual(autocomplete({ flags: schema => captured.push(schema) }, []), []);
assert.deepEqual(captured[0].map(([name]) => name), [
  'corporation-name',
  'legacy-growth',
  'no-expansion',
  'reserve-amount',
  'verbose',
  'can-accept-funding',
  'can-go-public',
  'issue-shares',
  'can-issue-new-shares',
  'issue-new-shares-min-ownership',
  'can-buy-back-shares',
  'buyback-shares-target-ownership',
  'buyback-shares-budget-fraction',
  'can-sell-divisions',
  'can-spend-hashes',
  'once',
  'interval',
  'mock',
  'price-discovery-only',
  'first',
  'second',
  'no-tail-windows',
]);
console.log('Corporation option schema and empty autocomplete passed');

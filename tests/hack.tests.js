import assert from 'node:assert/strict';
import { autocomplete } from '../hack.js';

const captured = [];
assert.deepEqual(autocomplete({ flags: schema => captured.push(schema) }, []), []);
assert.deepEqual(captured[0].map(([name]) => name), [
  'xp-only', 'money-focus', 'initial-study-time', 'initial-hack-xp-time',
  'money-focus-max-loop-time', 'money-focus-cycle-window-multiplier',
  'money-focus-min-batches', 'money-focus-initial-batches',
  'money-focus-max-top-up-batches-per-target', 'money-focus-spare-xp-utilization',
  'disable-stock-influence', 'preserve-hacknet-servers', 'reserved-ram',
  'double-reserve-threshold', 'initial-max-targets', 'cycle-timing-delay',
  'money-focus-cycle-timing-delay', 'queue-delay', 'money-focus-queue-delay',
  'recovery-thread-padding', 'max-batches', 'money-focus-max-batches',
  'max-steal-percentage', 'money-focus-max-steal-percentage', 'looping-mode',
  'i', 'silent-misfires', 'no-tail-windows', 'hack-only', 'verbose', 'run-once',
]);
console.log('Hacking scheduler option schema and empty autocomplete passed');

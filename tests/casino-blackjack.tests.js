import assert from 'node:assert/strict';
import { autocomplete } from '../casino-blackjack.js';

const capturedFlags = [];
const data = {
  flags: schema => capturedFlags.push(schema),
  scripts: ['autopilot.js', 'daemon.js'],
};

assert.deepEqual(autocomplete(data, ['run', 'casino-blackjack.js', '--enable-logging', '']), []);
assert.equal(capturedFlags.length, 1);
assert.deepEqual(capturedFlags[0].map(([name]) => name), [
  'game',
  'save-sleep-time',
  'click-sleep-time',
  'find-sleep-time',
  'use-basic-strategy',
  'enable-logging',
  'disable-gym-training',
  'disable-darknet',
  'kill-all-scripts',
  'no-deleting-remote-files',
  'on-completion-script',
  'on-completion-script-args',
]);
assert.deepEqual(
  autocomplete(data, ['run', 'casino-blackjack.js', '--on-completion-script', '']),
  data.scripts,
);
console.log('Blackjack autocomplete schema and completion-script suggestions passed');

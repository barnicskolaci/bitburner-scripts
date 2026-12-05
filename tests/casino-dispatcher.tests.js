import assert from 'node:assert/strict';
import { autocomplete, main } from '../casino.js';

assert.deepEqual(autocomplete({}, ['run', '--game', '']), ['blackjack', 'roulette']);
assert.deepEqual(autocomplete({}, ['run', 'casino.js', '--other']), []);

const roulette = [];
await main({
    args: [
        '--game', 'roulette', '--click-sleep-time', 200, '--disable-gym-training', '--disable-darknet', '--unknown', 'discard-me',
        '--on-completion-script', 'autopilot.js', '--on-completion-script-args', '--resume',
    ],
    spawn: (...args) => roulette.push(args),
    tprint: () => assert.fail('valid game should not report an error'),
});
assert.deepEqual(roulette, [[
    'casino-roulette.js',
    { threads: 1, spawnDelay: 100 },
    '--click-sleep-time', 200,
    '--disable-gym-training', '--disable-darknet',
    '--on-completion-script', 'autopilot.js',
    '--on-completion-script-args',
]]);

const blackjack = [];
await main({
    args: ['--game', 'blackjack', '--custom-flag', 'value'],
    spawn: (...args) => blackjack.push(args),
    tprint: () => assert.fail('valid game should not report an error'),
});
assert.deepEqual(blackjack, [[
    'casino-blackjack.js', { threads: 1, spawnDelay: 100 }, '--custom-flag', 'value',
]]);

const errors = [];
await main({ args: ['--game', 'poker'], spawn: () => assert.fail('unsupported game should not spawn'), tprint: message => errors.push(message) });
assert.deepEqual(errors, ['ERROR: Unsupported casino game "poker". Supported values: blackjack, roulette']);
console.log('3 casino dispatch, filtering, and unsupported-game checks passed');

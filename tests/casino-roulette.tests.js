import assert from 'node:assert/strict';

const document = {};
const oldDocument = globalThis.document;
globalThis.document = document;
try {
    const { autocomplete } = await import('../casino-roulette.js');
    const capturedFlags = [];
    const data = {
        flags: schema => capturedFlags.push(schema),
        scripts: ['autopilot.js', 'daemon.js'],
    };
    assert.deepEqual(autocomplete(data, ['run', 'casino-roulette.js', '--enable-logging', '']), []);
    assert.equal(capturedFlags.length, 1);
    assert.deepEqual(capturedFlags[0].map(([name]) => name), [
        'click-sleep-time',
        'find-sleep-time',
        'enable-logging',
        'training-bet',
        'disable-gym-training',
        'disable-darknet',
        'kill-all-scripts',
        'no-deleting-remote-files',
        'on-completion-script',
        'on-completion-script-args',
    ]);
    assert.deepEqual(autocomplete(data, ['run', 'casino-roulette.js', '--on-completion-script', '']), data.scripts);
} finally {
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
}
console.log('Roulette autocomplete schema and completion-script suggestions passed');

import assert from 'node:assert/strict';
import { main } from '../stasis.js';

async function run(args) {
    const calls = [];
    const printed = [];
    await main({
        args,
        dnet: { setStasisLink: async enabled => calls.push(enabled) },
        tprint: message => printed.push(message),
        getScriptName: () => 'stasis.js',
    });
    return { calls, printed };
}

assert.deepEqual(await run([]), { calls: [true], printed: [] });
assert.deepEqual(await run(['OFF']), { calls: [false], printed: [] });
assert.deepEqual(await run(['maybe']), {
    calls: [],
    printed: ['Usage: run stasis.js [true|false]'],
});
console.log('3 stasis argument and API checks passed');
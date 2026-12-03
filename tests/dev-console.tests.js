import assert from 'node:assert/strict';
import { main } from '../dev-console.js';

const previousWindow = globalThis.window;

try {
    const output = [];
    const calls = [];
    globalThis.window = {
        outerWidth: 1600,
        innerWidth: 1000,
        outerHeight: 900,
        innerHeight: 800,
        bbDevConsoleGapThreshold: 500,
        eval: code => calls.push(code),
    };
    const ns = args => ({ args, tprint: message => output.push(message) });

    await main(ns(['--status']));
    assert.equal(output.length, 4);
    assert.match(output[0], /version 2026-05-17-dev-console-detected-open\.1/);
    assert.match(output[1], /detectedOpen=true, active=true/);
    assert.match(output[2], /gap=600x100, threshold>500/);
    assert.match(output[3], /window\.bbDevConsoleGapThreshold = 601/);
    assert.equal(calls.length, 0);

    output.length = 0;
    await main(ns(['--test', '--no-open']));
    assert.equal(calls.length, 1);
    assert.match(calls[0], /test log: active, widthGap=600, heightGap=100/);
    assert.equal(output.length, 4);

    output.length = 0;
    globalThis.window = { outerWidth: 1000, innerWidth: 990, outerHeight: 800, innerHeight: 790 };
    await main(ns(['--test', '--no-open']));
    assert.match(output[0], /test skipped: detectedOpen=false, widthGap=10, heightGap=10/);
    console.log('9 dev-console status, threshold, test-log, and no-open checks passed');
} finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
}

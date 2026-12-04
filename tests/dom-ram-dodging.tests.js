import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
for (const file of ['casino-blackjack.js', 'casino-roulette.js']) {
    const source = readFileSync(resolve(repositoryRoot, file), 'utf8');
    assert.match(source, /const doc = eval\(["']document["']\);/, `${file} keeps the RAM-dodged document lookup`);
    assert.doesNotMatch(source, /\b(?:const|let|var)\s+doc\s*=\s*document\s*;/, `${file} does not add static document RAM`);
}

for (const file of ['auto-infiltrate.js', 'auto-infiltrate-coop-money.js']) {
    const source = readFileSync(resolve(repositoryRoot, file), 'utf8');
    assert.match(source, /const wnd = eval\(["']window["']\);/, `${file} keeps the RAM-dodged window lookup`);
    assert.doesNotMatch(source, /\b(?:const|let|var)\s+wnd\s*=\s*window\s*;/, `${file} does not add static window RAM`);
}

const coopInfiltration = readFileSync(resolve(repositoryRoot, 'auto-infiltrate-coop-money.js'), 'utf8');
assert.match(coopInfiltration, /wireCutsFromLabels\(/, 'the cooperative controller keeps Apollo wire-label decoding');

console.log('Casino and infiltration controllers retain RAM dodging and Apollo wire decoding');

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

const infiltration = readFileSync(resolve(repositoryRoot, 'auto-infiltrate.js'), 'utf8');
assert.match(infiltration, /const wnd = eval\(["']window["']\);/, 'auto-infiltrate.js keeps the RAM-dodged window lookup');
assert.doesNotMatch(infiltration, /\b(?:const|let|var)\s+wnd\s*=\s*window\s*;/, 'auto-infiltrate.js does not add static window RAM');

console.log('Casino and infiltration controllers retain RAM-dodged browser access');

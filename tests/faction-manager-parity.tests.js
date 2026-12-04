import assert from 'node:assert/strict';
import { main as baselineMain } from './fixtures/faction-manager-baseline.mjs';
import { createNs } from './faction-manager-harness.js';
import { main as candidateMain } from '../faction-manager.js';

const scenarios = [
    { name: 'duplicate admission', otherPids: [4, 9] },
    { name: 'invalid purchase profile', flags: { 'purchase-mode': 'invalid-profile' } },
];

for (const scenario of scenarios) {
    const baselineNs = createNs(scenario);
    const candidateNs = createNs(scenario);
    assert.equal(await baselineMain(baselineNs), await candidateMain(candidateNs));
    assert.deepEqual(candidateNs.calls, baselineNs.calls, `${scenario.name} trace matches baseline`);
}

console.log('Faction manager duplicate-admission and invalid-profile traces match the JavaScript baseline');

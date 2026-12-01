import assert from 'node:assert/strict';
import * as analysis from '../profit-analysis-policy.js';

const files = new Map();
const ns = { read: file => files.get(file) ?? '', write: (file, value) => files.set(file, value) };
assert.equal(analysis.claimAutomatedProfitAnalysis(ns, 100_000), true);
assert.equal(analysis.claimAutomatedProfitAnalysis(ns, 100_001), false);
assert.equal(analysis.claimAutomatedProfitAnalysis(ns, 109_999), false);
assert.equal(analysis.claimAutomatedProfitAnalysis(ns, 110_000), true);
assert.equal(analysis.claimAutomatedProfitAnalysis(ns, 90_000), true, 'recover after a clock rollback');
assert.notEqual(analysis.automatedProfitReportFile(true), analysis.automatedProfitReportFile(false));
console.log('Automated profitability analyses share a ten-second cooldown');

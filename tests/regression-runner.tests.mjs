import assert from "node:assert/strict";
import { runRegressionSuite } from "./run-regressions.mjs";

const passing = runRegressionSuite({
  testFiles: ["tests/fixtures/regression-pass.cjs"],
  includeDarknetSelfTest: false,
});
assert.equal(passing.exitCode, 0);
assert.deepEqual(passing.failures, []);

const esm = runRegressionSuite({
  testFiles: ["tests/fixtures/module-mode.tests.js"],
  includeDarknetSelfTest: false,
});
assert.equal(esm.exitCode, 0);
assert.deepEqual(esm.failures, []);

let quietOutput = "";
const originalStdoutWrite = process.stdout.write;
const originalStderrWrite = process.stderr.write;
process.stdout.write = (chunk) => { quietOutput += chunk; return true; };
process.stderr.write = (chunk) => { quietOutput += chunk; return true; };
let failing;
try {
  failing = runRegressionSuite({
    testFiles: ["tests/fixtures/regression-failure.cjs"],
    includeDarknetSelfTest: false,
    quiet: true,
  });
} finally {
  process.stdout.write = originalStdoutWrite;
  process.stderr.write = originalStderrWrite;
}
assert.equal(failing.exitCode, 1);
assert.deepEqual(failing.failures, ["tests/fixtures/regression-failure.cjs"]);
assert.equal(quietOutput, "");
console.log("3 regression runner exit-code checks passed");

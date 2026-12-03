import assert from "node:assert/strict";
import { readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const buildScript = resolve(root, "build/compile.mjs");
const mainOutput = resolve(root, "tests/fixtures/compile-smoke.js");
const helperOutput = resolve(root, "tests/fixtures/compile-smoke-helper.js");
const legacyJavaScript = resolve(root, "benchmark-policy.js");

function compile() {
  const result = spawnSync(process.execPath, [buildScript], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr || result.error?.message || result.stdout);
}

const originalTimes = statSync(legacyJavaScript);
const originalLegacySource = readFileSync(legacyJavaScript);
const sentinelTime = new Date("2000-01-01T00:00:00.000Z");
utimesSync(legacyJavaScript, sentinelTime, sentinelTime);
try {
  compile();
  const mainSource = readFileSync(mainOutput, "utf8");
  const helperSource = readFileSync(helperOutput, "utf8");
  assert.match(mainSource, /from ["']\.\/compile-smoke-helper\.js["']/);
  assert.match(mainSource, /from ["']\.\.\/\.\.\/benchmark-policy\.js["']/);
  assert.match(helperSource, /TypeScript ESM compile fixture/);
  assert.doesNotMatch(mainSource, /from ["']@ns["']/);
  assert.equal(statSync(legacyJavaScript).mtimeMs, sentinelTime.getTime());

  compile();
  assert.equal(readFileSync(mainOutput, "utf8"), mainSource);
  assert.equal(readFileSync(helperOutput, "utf8"), helperSource);
  assert.equal(statSync(legacyJavaScript).mtimeMs, sentinelTime.getTime());
} finally {
  writeFileSync(legacyJavaScript, originalLegacySource);
  utimesSync(legacyJavaScript, originalTimes.atime, originalTimes.mtime);
}
console.log("2 deterministic TypeScript deployment checks passed");

import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const buildScript = resolve(root, "build/compile.mjs");
const mainOutput = resolve(root, "tests/fixtures/compile-smoke.js");
const helperOutput = resolve(root, "tests/fixtures/compile-smoke-helper.js");
const legacyJavaScript = resolve(root, "tests/fixtures/legacy-javascript.js");
const untrackedTypeScript = resolve(root, "Remote/__typescript_migration_path_guard__.ts");
const untrackedJavaScript = resolve(root, "Remote/__typescript_migration_path_guard__.js");

function runCompiler() {
  return spawnSync(process.execPath, [buildScript], {
    cwd: root,
    encoding: "utf8",
  });
}

function compile() {
  const result = runCompiler();
  assert.equal(result.status, 0, result.stderr || result.error?.message || result.stdout);
}

const originalLegacySource = readFileSync(legacyJavaScript, "utf8");
try {
  compile();
  const mainSource = readFileSync(mainOutput, "utf8");
  const helperSource = readFileSync(helperOutput, "utf8");
  assert.equal(readFileSync(legacyJavaScript, "utf8"), originalLegacySource);
  assert.match(mainSource, /from ["']\.\/compile-smoke-helper\.js["']/);
  assert.match(mainSource, /from ["']\.\.\/\.\.\/benchmark-policy\.js["']/);
  assert.match(mainSource, /from ["']\.\/legacy-javascript\.js["']/);
  assert.match(helperSource, /TypeScript ESM compile fixture/);
  assert.doesNotMatch(mainSource, /from ["']@ns["']/);

  compile();
  assert.equal(readFileSync(mainOutput, "utf8"), mainSource);
  assert.equal(readFileSync(helperOutput, "utf8"), helperSource);
  assert.equal(readFileSync(legacyJavaScript, "utf8"), originalLegacySource);

  assert.equal(existsSync(untrackedTypeScript), false);
  assert.equal(existsSync(untrackedJavaScript), false);
  writeFileSync(untrackedTypeScript, "export const pathGuardProbe = true;\n");
  const rejectedCompilation = runCompiler();
  assert.notEqual(rejectedCompilation.status, 0, "the build must reject a TypeScript source without a deployed JavaScript target");
  assert.match(`${rejectedCompilation.stdout}\n${rejectedCompilation.stderr}`, /refus|deployment target/i);
  assert.equal(existsSync(untrackedJavaScript), false, "the rejected build must not create a new deployment path");
} finally {
  writeFileSync(legacyJavaScript, originalLegacySource);
  rmSync(untrackedTypeScript, { force: true });
  rmSync(untrackedJavaScript, { force: true });
}
console.log("2 deterministic TypeScript deployment checks passed");

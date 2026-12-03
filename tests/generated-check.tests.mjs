import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkGeneratedFiles } from "../build/check-generated.mjs";

const temporaryRoot = mkdtempSync(join(tmpdir(), "bitburner-generated-check-"));
const runGit = (...args) => {
  const result = spawnSync("git", args, { cwd: temporaryRoot, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result;
};

try {
  runGit("init", "--quiet");
  runGit("config", "user.name", "Generated check test");
  runGit("config", "user.email", "generated-check@example.invalid");
  mkdirSync(join(temporaryRoot, "nested"));
  const tracked = join(temporaryRoot, "nested", "script.js");
  writeFileSync(tracked, "export const value = 1;\n");
  runGit("add", ".");
  runGit("commit", "--quiet", "-m", "baseline");
  assert.deepEqual(checkGeneratedFiles(temporaryRoot), { status: 0, output: "" });

  writeFileSync(tracked, "export const value = 2;\n");
  const modified = checkGeneratedFiles(temporaryRoot);
  assert.equal(modified.status, 1);
  assert.match(modified.output, /nested\/script\.js/);

  writeFileSync(tracked, readFileSync(tracked, "utf8").replace("2", "1"));
  const untracked = join(temporaryRoot, "nested", "unexpected.js");
  writeFileSync(untracked, "export const unexpected = true;\n");
  const added = checkGeneratedFiles(temporaryRoot);
  assert.equal(added.status, 1);
  assert.match(added.output, /nested\/unexpected\.js/);
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}

console.log("3 generated JavaScript drift checks passed");

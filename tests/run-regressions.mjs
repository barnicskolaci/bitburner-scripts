import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function runRegressionSuite({ testFiles, includeDarknetSelfTest = true, quiet = false } = {}) {
  const files = testFiles ?? readdirSync(resolve(projectRoot, "tests"))
    .filter((file) => file.endsWith(".tests.js") && file !== "darknet-worker.tests.js")
    .sort()
    .map((file) => `tests/${file}`);
  const failures = [];

  for (const file of files) {
    const moduleMode = file.endsWith(".tests.js")
      ? ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON"]
      : [];
    if (runNode([...moduleMode, resolve(projectRoot, file)], file, quiet) !== 0) failures.push(file);
  }

  if (includeDarknetSelfTest) {
    const command = "const r=require('./darknet-worker.js').runSelfTest(); console.log(JSON.stringify(r)); if(r.failures.length || r.passed!==r.total) process.exitCode=1;";
    if (runNode(["-e", command], "darknet-worker.js self-test", quiet) !== 0) {
      failures.push("darknet-worker.js self-test");
    }
  }

  return { exitCode: failures.length === 0 ? 0 : 1, failures };
}

function runNode(args, label, quiet) {
  if (!quiet) process.stdout.write(`--- ${label} ---\n`);
  const result = spawnSync(process.execPath, args, {
    cwd: projectRoot,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  if (!quiet && result.stdout) process.stdout.write(result.stdout);
  if (!quiet && result.stderr) process.stderr.write(result.stderr);
  if (!quiet && result.error) process.stderr.write(`${result.error.message}\n`);
  if (!quiet && result.status !== 0) process.stderr.write(`FAILED (${result.status ?? "spawn error"}): ${label}\n`);
  return result.status ?? 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = runRegressionSuite();
  if (result.failures.length > 0) {
    process.stderr.write(`Regression failures: ${result.failures.join(", ")}\n`);
  }
  process.exitCode = result.exitCode;
}

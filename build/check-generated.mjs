import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export function checkGeneratedFiles(repoRoot) {
  const result = spawnSync("git", ["status", "--porcelain=v1", "--untracked-files=all", "--", "*.js"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    return {
      status: result.status ?? 1,
      output: result.stderr || result.stdout || "git status failed",
    };
  }
  return { status: result.stdout.trim() ? 1 : 0, output: result.stdout.trim() };
}

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = checkGeneratedFiles(projectRoot);
  if (result.status !== 0) {
    process.stderr.write(`Generated JavaScript differs from the committed build:\n${result.output}\n`);
    process.exit(result.status);
  }
  process.stdout.write("Generated JavaScript matches the committed build.\n");
}

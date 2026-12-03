import { cp, readdir, rm, stat } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stagingRoot = resolve(projectRoot, ".tmp/tsc");
const compiler = resolve(projectRoot, "node_modules/typescript/bin/tsc");

await rm(stagingRoot, { recursive: true, force: true });
const compilation = spawnSync(
  process.execPath,
  [compiler, "--project", "tsconfig.json", "--noEmit", "false", "--outDir", stagingRoot],
  { cwd: projectRoot, encoding: "utf8" },
);

if (compilation.stdout) process.stdout.write(compilation.stdout);
if (compilation.stderr) process.stderr.write(compilation.stderr);
if (compilation.error) throw compilation.error;
if (compilation.status !== 0) process.exit(compilation.status ?? 1);

async function collectJavaScript(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectJavaScript(fullPath));
    else if (entry.isFile() && entry.name.endsWith(".js")) files.push(fullPath);
  }
  return files;
}

const emittedFiles = (await collectJavaScript(stagingRoot)).sort((left, right) => {
  const leftPath = relative(stagingRoot, left);
  const rightPath = relative(stagingRoot, right);
  return leftPath < rightPath ? -1 : leftPath > rightPath ? 1 : 0;
});
const deploymentPlan = [];
for (const emittedFile of emittedFiles) {
  const deployedRelativePath = relative(stagingRoot, emittedFile);
  if (deployedRelativePath === ".." || deployedRelativePath.startsWith(`..${sep}`)) {
    throw new Error(`Compiler output escaped the staged source directory: ${emittedFile}`);
  }
  const deployedPath = resolve(projectRoot, deployedRelativePath);
  const sourcePath = deployedPath.replace(/\.js$/, ".ts");
  try {
    await stat(sourcePath);
  } catch (error) {
    if (error?.code === "ENOENT") continue;
    throw error;
  }
  let deployedMetadata;
  try {
    deployedMetadata = await stat(deployedPath);
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(`Refusing to create a new deployment target ${deployedRelativePath}; every TypeScript sidecar must match an existing JavaScript file.`);
    }
    throw error;
  }
  if (!deployedMetadata.isFile()) {
    throw new Error(`Refusing to replace non-file deployment target ${deployedRelativePath}.`);
  }
  deploymentPlan.push({ emittedFile, deployedPath, deployedRelativePath });
}

for (const { emittedFile, deployedPath, deployedRelativePath } of deploymentPlan) {
  await cp(emittedFile, deployedPath);
  process.stdout.write(`compiled ${deployedRelativePath}\n`);
}

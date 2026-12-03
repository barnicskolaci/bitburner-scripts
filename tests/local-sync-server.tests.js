import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import http from "node:http";
import net from "node:net";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const projectRoot = resolve(import.meta.dirname, "..");
const scriptPath = resolve(projectRoot, "local-sync-server.js");

const help = spawnSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", scriptPath, "--help"], { encoding: "utf8" });
assert.equal(help.status, 0);
assert.ok(help.stdout.includes("Usage: node local-sync-server.js [options]"));

const invalidPort = spawnSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", scriptPath, "--port", "70000"], { encoding: "utf8" });
assert.notEqual(invalidPort.status, 0);
assert.ok(invalidPort.stderr.includes("Invalid --port value: 70000"));

const commandWithoutDevtools = spawnSync(
  process.execPath,
  ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", scriptPath, "--terminal-command", "run autopilot.js"],
  { encoding: "utf8" },
);
assert.notEqual(commandWithoutDevtools.status, 0);
assert.ok(commandWithoutDevtools.stderr.includes("--terminal-command requires --devtools-port"));

const port = await reservePort();
const server = spawn(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", scriptPath, "--host", "127.0.0.1", "--port", String(port)], {
  cwd: projectRoot,
  stdio: ["ignore", "pipe", "pipe"],
});
let output = "";
let errors = "";
server.stdout.setEncoding("utf8").on("data", (chunk) => { output += chunk; });
server.stderr.setEncoding("utf8").on("data", (chunk) => { errors += chunk; });

try {
  await waitFor(() => output.includes("Remote API server listening"), 5000, "server did not start");
  const response = await request(port);
  assert.equal(response.status, 426);
  assert.equal(response.body, "Bitburner Remote API expects a WebSocket upgrade.\n");
} finally {
  server.kill();
  await Promise.race([new Promise((resolveClose) => server.once("close", resolveClose)), delay(1000)]);
}

assert.equal(errors, "");
process.stdout.write("local sync server CLI and HTTP upgrade checks passed\n");

function reservePort() {
  return new Promise((resolvePort, reject) => {
    const listener = net.createServer();
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const address = listener.address();
      if (!address || typeof address === "string") {
        listener.close();
        reject(new Error("Could not reserve an ephemeral TCP port"));
        return;
      }
      listener.close((error) => error ? reject(error) : resolvePort(address.port));
    });
  });
}

function request(portNumber) {
  return new Promise((resolveResponse, reject) => {
    const requestMessage = http.get({ host: "127.0.0.1", port: portNumber, path: "/" }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { body += chunk; });
      response.on("end", () => resolveResponse({ status: response.statusCode, body }));
    });
    requestMessage.once("error", reject);
  });
}

async function waitFor(predicate, timeoutMs, message) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error(`${message}: ${output}`);
    await delay(20);
  }
}

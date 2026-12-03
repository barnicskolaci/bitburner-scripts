import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import http from "node:http";
import net from "node:net";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";

const projectRoot = resolve(import.meta.dirname, "..");
const scriptPath = process.env.LOCAL_SYNC_SERVER_PATH || resolve(projectRoot, "local-sync-server.js");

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
const sourceRoot = await mkdtemp(join(tmpdir(), "bitburner-local-sync-"));
const devtools = await startFakeDevtools();
const sourceText = "const subfolder = '';\nimport helper from './helper.js';\n";
await writeFile(join(sourceRoot, "script.js"), sourceText);
const server = spawn(process.execPath, [
  "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", scriptPath,
  "--host", "127.0.0.1", "--port", String(port),
  "--source-root", sourceRoot, "--download", "script.js", "--subfolder", "tools",
  "--devtools-host", "127.0.0.1", "--devtools-port", String(devtools.port),
  "--terminal-command", "run autopilot.js",
], {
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
  const uploaded = await pushOneFileOverWebSocket(port);
  assert.deepEqual(uploaded, {
    jsonrpc: "2.0",
    id: 1,
    method: "pushFile",
    params: {
      server: "home",
      filename: "tools/script.js",
      content: "const subfolder = 'tools/';\nimport helper from 'tools/helper.js';\n",
    },
  });
  await waitFor(() => output.includes("Upload complete. 1 file(s) pushed to home."), 3000, "upload did not complete");
  await waitFor(() => output.includes("Running terminal command through DevTools: run autopilot.js ... OK"), 3000,
    "DevTools terminal command did not complete");
  assert.equal(devtools.expressions.length, 1);
  assert.ok(devtools.expressions[0].includes("Terminal.executeCommands(command)"));
  assert.ok(devtools.expressions[0].endsWith('("run autopilot.js")'));
} finally {
  server.kill();
  await Promise.race([new Promise((resolveClose) => server.once("close", resolveClose)), delay(1000)]);
  await devtools.close();
  await rm(sourceRoot, { recursive: true, force: true });
}

assert.equal(errors, "");
process.stdout.write("local sync server CLI, HTTP, upload, subfolder rewrite, and DevTools command checks passed\n");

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

function pushOneFileOverWebSocket(portNumber) {
  return new Promise((resolveMessage, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port: portNumber });
    const key = crypto.randomBytes(16).toString("base64");
    let buffer = Buffer.alloc(0);
    let upgraded = false;
    let settled = false;
    const timeout = setTimeout(() => finish(new Error("WebSocket upload timed out")), 5000);

    function finish(error, message) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) {
        socket.destroy();
        reject(error);
      } else {
        socket.end();
        resolveMessage(message);
      }
    }

    socket.once("connect", () => {
      socket.write([
        "GET / HTTP/1.1",
        "Host: 127.0.0.1",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Key: ${key}`,
        "Sec-WebSocket-Version: 13",
        "",
        "",
      ].join("\r\n"));
    });
    socket.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!upgraded) {
        const endOfHeaders = buffer.indexOf("\r\n\r\n");
        if (endOfHeaders < 0) return;
        const headers = buffer.subarray(0, endOfHeaders).toString("utf8");
        const expectedAccept = crypto.createHash("sha1")
          .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`, "utf8")
          .digest("base64");
        if (!headers.startsWith("HTTP/1.1 101 Switching Protocols") ||
            !headers.toLowerCase().includes(`sec-websocket-accept: ${expectedAccept.toLowerCase()}`)) {
          finish(new Error(`Unexpected WebSocket handshake: ${headers}`));
          return;
        }
        buffer = buffer.subarray(endOfHeaders + 4);
        upgraded = true;
      }
      const frame = parseServerTextFrame(buffer);
      if (!frame) return;
      buffer = buffer.subarray(frame.bytes);
      try {
        const message = JSON.parse(frame.text);
        assert.equal(message.method, "pushFile");
        socket.write(encodeMaskedTextFrame(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: "OK" })));
        finish(undefined, message);
      } catch (error) {
        finish(error instanceof Error ? error : new Error(String(error)));
      }
    });
    socket.once("error", (error) => finish(error));
  });
}

function parseServerTextFrame(buffer) {
  if (buffer.length < 2) return null;
  const first = buffer[0];
  const second = buffer[1];
  if (first === undefined || second === undefined || (first & 0x0f) !== 0x1 || (second & 0x80) !== 0) {
    throw new Error("Expected an unmasked server text frame");
  }
  let payloadLength = second & 0x7f;
  let offset = 2;
  if (payloadLength === 126) {
    if (buffer.length < offset + 2) return null;
    payloadLength = buffer.readUInt16BE(offset);
    offset += 2;
  } else if (payloadLength === 127) {
    throw new Error("Test upload frame exceeded the supported fixture size");
  }
  if (buffer.length < offset + payloadLength) return null;
  return { bytes: offset + payloadLength, text: buffer.subarray(offset, offset + payloadLength).toString("utf8") };
}

function encodeMaskedTextFrame(text) {
  const payload = Buffer.from(text, "utf8");
  if (payload.length >= 126) throw new Error("Test response frame exceeded the supported fixture size");
  const mask = crypto.randomBytes(4);
  const maskedPayload = Buffer.alloc(payload.length);
  for (let index = 0; index < payload.length; index += 1) {
    maskedPayload[index] = payload[index] ^ mask[index % 4];
  }
  return Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, maskedPayload]);
}

async function startFakeDevtools() {
  const expressions = [];
  const server = http.createServer((request, response) => {
    if (request.url !== "/json/list") {
      response.writeHead(404).end();
      return;
    }
    const address = server.address();
    if (!address || typeof address === "string") {
      response.writeHead(503).end();
      return;
    }
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify([{
      type: "page",
      title: "Bitburner",
      url: "http://bitburner.local/",
      webSocketDebuggerUrl: `ws://127.0.0.1:${address.port}/devtools/page/1`,
    }]));
  });
  server.on("upgrade", (request, socket) => {
    const key = request.headers["sec-websocket-key"];
    if (typeof key !== "string") {
      socket.destroy();
      return;
    }
    const accept = crypto.createHash("sha1")
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`, "utf8")
      .digest("base64");
    socket.write([
      "HTTP/1.1 101 Switching Protocols",
      "Upgrade: websocket",
      "Connection: Upgrade",
      `Sec-WebSocket-Accept: ${accept}`,
      "",
      "",
    ].join("\r\n"));
    let buffer = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      const frame = parseClientTextFrame(buffer);
      if (!frame) return;
      buffer = buffer.subarray(frame.bytes);
      if (frame.close) {
        socket.end();
        return;
      }
      const message = JSON.parse(frame.text);
      if (message.method !== "Runtime.evaluate") {
        socket.destroy(new Error(`Unexpected DevTools method: ${message.method}`));
        return;
      }
      expressions.push(message.params.expression);
      socket.write(encodeServerTextFrame(JSON.stringify({
        id: message.id,
        result: { result: { type: "string", value: "ok" } },
      })));
    });
  });

  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Fake DevTools server did not bind to a TCP port");
  return {
    port: address.port,
    expressions,
    close: () => new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose())),
  };
}

function parseClientTextFrame(buffer) {
  if (buffer.length < 2) return null;
  const first = buffer[0];
  const second = buffer[1];
  if (first === undefined || second === undefined || (second & 0x80) === 0) throw new Error("Expected a masked DevTools frame");
  const opcode = first & 0x0f;
  let payloadLength = second & 0x7f;
  let offset = 2;
  if (payloadLength === 126) {
    if (buffer.length < offset + 2) return null;
    payloadLength = buffer.readUInt16BE(offset);
    offset += 2;
  } else if (payloadLength === 127) {
    throw new Error("Fake DevTools frame exceeded the supported fixture size");
  }
  if (buffer.length < offset + 4 + payloadLength) return null;
  const mask = buffer.subarray(offset, offset + 4);
  const payload = buffer.subarray(offset + 4, offset + 4 + payloadLength);
  const decoded = Buffer.alloc(payloadLength);
  for (let index = 0; index < payloadLength; index += 1) {
    decoded[index] = payload[index] ^ mask[index % 4];
  }
  if (opcode === 0x8) return { bytes: offset + 4 + payloadLength, close: true };
  if (opcode !== 0x1) throw new Error(`Unexpected DevTools WebSocket opcode: ${opcode}`);
  return { bytes: offset + 4 + payloadLength, text: decoded.toString("utf8") };
}

function encodeServerTextFrame(text) {
  const payload = Buffer.from(text, "utf8");
  if (payload.length < 126) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  if (payload.length < 65536) {
    const header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
    return Buffer.concat([header, payload]);
  }
  throw new Error("Fake DevTools response exceeded the supported fixture size");
}

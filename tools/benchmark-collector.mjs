#!/usr/bin/env node
// Pulls benchmark logs out of a running Bitburner (Steam build) via the Remote API, so nobody has
// to type `download ...`. It is the WebSocket *server*; in the game set Options -> Remote API to
// hostname 127.0.0.1, port 12525 (or --port) and press Connect (enable autoconnect).
//
//   node tools/benchmark-collector.mjs --out C:\Users\Laszlo\Downloads\bitburner
//
// Every --poll seconds it lists files on home and copies, when changed:
//   - every benchmark-*.txt segment that is not in --out yet,
//   - the two highest-numbered segments of each benchmark-bn<N>-<start> series (the live ones),
//   - auto-update-log.txt (which commit the game last deployed, and when).
// Then it deletes finished segments from the game once the local copy is identical (up to 20 per poll), keeping
// the active series' newest two parts. Bitburner re-serializes every file on home at each autosave: 130 kept
// 1 MB segments made a 187 MB save and multi-second freezes (2026-12-05).
// It writes collector-status.json in --out so a watcher can tell whether the game is connected.
// It also starts game-guardian.mjs (DevTools state snapshots, auto-restart, Remote API reconnect); --devtools 0 disables it.
import fs from "node:fs/promises";
import http from "node:http";
import crypto from "node:crypto";
import path from "node:path";

const opts = { host: "127.0.0.1", port: 12525, out: process.cwd(), poll: 120, server: "home", devtools: 9222, "push-json": "" };
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i].replace(/^--/, "");
  if (!(key in opts)) throw new Error(`Unknown option --${key}`);
  opts[key] = typeof opts[key] === "number" ? Number(process.argv[i + 1]) : process.argv[i + 1];
}
opts.out = path.resolve(opts.out);
const statusFile = path.join(opts.out, "collector-status.json");
const status = { pid: process.pid, startedAt: new Date().toISOString(), connected: false, lastPoll: null, lastError: null, lastCopied: [] };
const saveStatus = () => fs.writeFile(statusFile, JSON.stringify(status, null, 2)).catch(() => { });

function encodeFrame(text) {
  const body = Buffer.from(text, "utf8"), n = body.length;
  if (n < 126) return Buffer.concat([Buffer.from([0x81, n]), body]);
  if (n < 65536) { const h = Buffer.alloc(4); h[0] = 0x81; h[1] = 126; h.writeUInt16BE(n, 2); return Buffer.concat([h, body]); }
  const h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); return Buffer.concat([h, body]);
}

function frameParser(onText, onClose, onPing) {
  let buf = Buffer.alloc(0), fragments = [];
  return (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const fin = (buf[0] & 0x80) !== 0, opcode = buf[0] & 0x0f, masked = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const total = off + (masked ? 4 : 0) + len;
      if (buf.length < total) return;
      let payload = Buffer.from(buf.subarray(off + (masked ? 4 : 0), total));
      if (masked) { const m = buf.subarray(off, off + 4); for (let i = 0; i < payload.length; i++) payload[i] ^= m[i % 4]; }
      buf = buf.subarray(total);
      if (opcode === 0x8) { onClose(); return; }
      if (opcode === 0x9) { onPing(payload); continue; }
      if (opcode === 0x1 || opcode === 0x0) {
        fragments.push(payload);
        if (fin) { onText(Buffer.concat(fragments).toString("utf8")); fragments = []; }
      }
    }
  };
}

const segmentPattern = /^(benchmark-(?:bn\d+-\d+|unscoped))-(\d+)\.txt$/;
// Finished segments safe to delete in-game: every part of other series, and parts of the active series below
// the newest two. Without a readable active marker, keep the newest two parts of every series.
function pickDeletable(names, active) {
  const series = new Map();
  for (const name of names) {
    const m = name.match(segmentPattern);
    if (!m) continue;
    if (!series.has(m[1])) series.set(m[1], []);
    series.get(m[1]).push({ name, part: Number(m[2]) });
  }
  const activeSeries = active?.match(segmentPattern)?.[1] ?? null;
  const out = [];
  for (const [key, parts] of series) {
    parts.sort((a, b) => b.part - a.part);
    const keep = activeSeries && key !== activeSeries ? 0 : 2;
    out.push(...parts.slice(keep).map(p => p.name));
  }
  return out;
}

async function readLocal(file) { try { return await fs.readFile(path.join(opts.out, file), "utf8"); } catch { return null; } }

function pickFiles(names, localNames) {
  const segments = names.filter(n => /^benchmark-.*\.txt$/.test(n));
  const series = new Map();
  for (const name of segments) {
    const m = name.match(/^(benchmark-.*)-(\d+)\.txt$/);
    const key = m ? m[1] : name, part = m ? Number(m[2]) : 0;
    if (!series.has(key)) series.set(key, []);
    series.get(key).push({ name, part });
  }
  const wanted = new Set(segments.filter(n => !localNames.has(n)));
  for (const parts of series.values()) parts.sort((a, b) => b.part - a.part).slice(0, 2).forEach(p => wanted.add(p.name));
  if (names.includes("auto-update-log.txt")) wanted.add("auto-update-log.txt");
  return [...wanted];
}

function serve(socket) {
  let nextId = 1, closed = false, timer = null;
  const pending = new Map();
  const close = () => {
    if (closed) return; closed = true; clearTimeout(timer);
    for (const p of pending.values()) p.reject(new Error("connection closed"));
    pending.clear(); status.connected = false; saveStatus();
    console.log(`${new Date().toISOString()} game disconnected`);
  };
  socket.on("data", frameParser(text => {
    let msg; try { msg = JSON.parse(text); } catch { return; }
    const p = pending.get(msg.id); if (!p) return; pending.delete(msg.id);
    msg.error ? p.reject(new Error(String(msg.error))) : p.resolve(msg.result);
  }, () => { socket.end(); close(); }, payload => {
    const h = Buffer.from([0x8a, payload.length]); socket.write(Buffer.concat([h, payload]));
  }));
  socket.on("close", close); socket.on("error", close);
  const rpc = (method, params) => new Promise((resolve, reject) => {
    if (closed) return reject(new Error("connection closed"));
    const id = nextId++; pending.set(id, { resolve, reject });
    socket.write(encodeFrame(JSON.stringify({ jsonrpc: "2.0", id, method, params })));
    setTimeout(() => { if (pending.delete(id)) reject(new Error(`${method} timed out`)); }, 60000);
  });
  const poll = async () => {
    try {
      const names = await rpc("getFileNames", { server: opts.server });
      const localNames = new Set(await fs.readdir(opts.out));
      const copied = [];
      for (const name of pickFiles(names, localNames)) {
        const content = await rpc("getFile", { server: opts.server, filename: name });
        if (typeof content !== "string" || content === await readLocal(name)) continue;
        await fs.writeFile(path.join(opts.out, name), content, "utf8");
        copied.push(name);
      }
      const active = names.includes("benchmark-active-state.txt")
        ? String(await rpc("getFile", { server: opts.server, filename: "benchmark-active-state.txt" })).trim() : null;
      const deleted = [];
      for (const name of pickDeletable(names, active).slice(0, 20)) {
        const content = await rpc("getFile", { server: opts.server, filename: name });
        if (typeof content !== "string" || !content) continue;
        if (content !== await readLocal(name)) await fs.writeFile(path.join(opts.out, name), content, "utf8");
        if (content !== await readLocal(name)) continue; // never delete without an identical local copy
        await rpc("deleteFile", { server: opts.server, filename: name });
        deleted.push(name);
      }
      status.lastPoll = new Date().toISOString(); status.lastError = null;
      if (copied.length) { status.lastCopied = copied; console.log(`${status.lastPoll} copied ${copied.join(", ")}`); }
      if (deleted.length) { status.lastDeleted = deleted; console.log(`${status.lastPoll} deleted in game (local copy verified): ${deleted.join(", ")}`); }
    } catch (e) { status.lastError = String(e?.message ?? e); console.error(status.lastError); }
    saveStatus();
    if (!closed) timer = setTimeout(poll, opts.poll * 1000);
  };
  status.connected = true; status.connectedAt = new Date().toISOString(); saveStatus();
  console.log(`${status.connectedAt} game connected`);
  pushPackage(rpc).finally(poll);
}

// --push-json <file>: once per file, write a [{filename, file: JSON string}] package (e.g. SphyxOS.txt) to the game's
// home over the Remote API. A "<file>.pushed" marker next to it prevents re-pushing after a reconnect or restart.
async function pushPackage(rpc) {
  const file = opts["push-json"];
  if (!file || await fs.stat(file + ".pushed").then(() => true, () => false)) return;
  let ok = 0, failed = [];
  try {
    for (const item of JSON.parse(await fs.readFile(file, "utf8"))) {
      try { await rpc("pushFile", { server: opts.server, filename: item.filename, content: JSON.parse(item.file) }); ok++; }
      catch (e) { failed.push(`${item.filename}: ${e?.message ?? e}`); }
    }
    await fs.writeFile(file + ".pushed", JSON.stringify({ at: new Date().toISOString(), ok, failed }, null, 1));
    console.log(`${new Date().toISOString()} pushed ${ok} file(s) from ${file}; ${failed.length} failed`);
  } catch (e) { console.error(`push-json failed: ${e?.message ?? e}`); }
}

let active = null;
const server = http.createServer((_, res) => { res.writeHead(426); res.end("WebSocket only\n"); });
server.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"];
  if (typeof key !== "string") { socket.destroy(); return; }
  if (active && !active.destroyed) active.destroy(); // newest game connection wins
  active = socket;
  const accept = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  serve(socket);
});
server.on("error", e => { console.error(String(e)); process.exit(1); });
if (opts.devtools > 0) import("./game-guardian.mjs").then(m => m.startGuardian({ out: opts.out, port: opts.devtools, remoteApi: true }));
server.listen(opts.port, opts.host, () => {
  console.log(`benchmark collector on ws://${opts.host}:${opts.port}, writing to ${opts.out}`);
  saveStatus();
});

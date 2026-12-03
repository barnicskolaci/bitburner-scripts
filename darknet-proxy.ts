import type { NS } from '@ns';

const PROXY_WORKER = "dnet-proxy.js";
const PROXY_AUTH_WORKER = "dnet-proxy-auth.js";
const PROXY_OVERHEAD = 1.6;
const AUTH_EXTRA = 0.05;

let workersWritten = false;

/** Generate a proxy worker's source. The auth variant connects a session to `server` first. */
function proxyWorkerSource(auth: boolean): string {
    return `/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL")
  ${auth ? "let [server, password, func, ...args] = ns.args" : "let [func, ...args] = ns.args"}
  let fn = ns
  for (const prop of String(func).split(".")) fn = fn[prop]
  ${auth ? "try { ns.dnet.connectToSession(server, password) } catch {}" : ""}
  let result
  try {
    const r = fn(...args)
    if (r instanceof Promise) result = await r
    else if (r instanceof Object) { promiseRemoval(r); result = r }
    else result = r
  } catch {}
  ns.atExit(() => { try { ns.writePort(ns.pid, result === undefined ? null : result) } catch {} })
}
function promiseRemoval(o) {
  for (const k in o)
    if (o[k] instanceof Promise) delete o[k]
    else if (o[k] instanceof Object) promiseRemoval(o[k])
}`;
}

/** Write both proxy workers to the current server once; callers copy them when spreading. */
export function ensureProxyWorkers(ns: NS): void {
    if (workersWritten && ns.fileExists(PROXY_WORKER) && ns.fileExists(PROXY_AUTH_WORKER)) return;
    ns.write(PROXY_WORKER, proxyWorkerSource(false), "w");
    ns.write(PROXY_AUTH_WORKER, proxyWorkerSource(true), "w");
    workersWritten = true;
}

/** The worker filenames, so launchers can copy them with the darknet worker. */
export const PROXY_WORKER_FILES = [PROXY_WORKER, PROXY_AUTH_WORKER];

/** RAM-dodged stateless call on the current server. */
export async function proxyLocal(ns: NS, func: string, ...args: (string | number | boolean)[]): Promise<unknown> {
    return await runProxy(ns, PROXY_WORKER, func, [func, ...args], 0);
}

/** RAM-dodged session-bound call; the temporary worker connects before invoking the function. */
export async function proxyAuth(ns: NS, server: string, password: string, func: string, ...args: (string | number | boolean)[]): Promise<unknown> {
    return await runProxy(ns, PROXY_AUTH_WORKER, func, [server, password, func, ...args], AUTH_EXTRA);
}

async function runProxy(
    ns: NS,
    worker: string,
    func: string,
    execArgs: (string | number | boolean)[],
    extra: number,
): Promise<unknown> {
    ensureProxyWorkers(ns);
    let ramOverride: number;
    try {
        const getFunctionRamCost: unknown = Reflect.get(ns, "getFunctionRamCost");
        if (typeof getFunctionRamCost !== "function") throw new TypeError("RAM-cost API unavailable");
        const cost: unknown = Reflect.apply(getFunctionRamCost, ns, [func]);
        if (typeof cost !== "number") throw new TypeError("Invalid RAM cost");
        ramOverride = cost + PROXY_OVERHEAD + extra;
    } catch {
        ramOverride = PROXY_OVERHEAD + extra;
    }
    const host = ns.getHostname();
    const pid = ns.exec(worker, host, { threads: 1, temporary: true, ramOverride }, ...execArgs);
    if (pid === 0) throw new Error(`darknet proxy failed to exec ${worker} for ${func} on ${host} (need ${ramOverride}GB).`);
    return await readProxyResult(ns, pid);
}

/** Wait for the temporary script to write its result to the pid-keyed port. */
async function readProxyResult(ns: NS, pid: number): Promise<unknown> {
    const port = ns.getPortHandle(pid);
    while (port.empty()) {
        if (!ns.isRunning(pid)) {
            if (port.empty()) return undefined;
            break;
        }
        await port.nextWrite();
    }
    const value = port.read();
    return value === "NULL PORT DATA" ? undefined : value;
}

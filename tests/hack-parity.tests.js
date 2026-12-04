import assert from 'node:assert/strict';
import { main as baselineMain } from './fixtures/hack-baseline.mjs';
const candidatePath = process.env.HACK_PARITY_CANDIDATE ?? '../hack.js';
const { main: currentMain } = await import(candidatePath);

async function duplicateStartupTrace(main) {
    const files = new Map();
    const trace = { kills: [], messages: [] };
    const stop = new Error('stop after duplicate-daemon cleanup');
    let processes = [
        { filename: 'hack.js', pid: 10, args: ['--old-options'] },
        { filename: 'hack.js', pid: 20, args: [] },
    ];
    const ns = {
        args: [],
        pid: 20,
        flags: schema => Object.fromEntries(schema),
        getScriptName: () => 'hack.js',
        disableLog: () => {},
        print: message => {
            const text = String(message);
            if (!text.includes('Caught an error during startup')) trace.messages.push(text);
        },
        tprint: message => {
            const text = String(message);
            if (!text.includes('Caught an error during startup')) trace.messages.push(text);
        },
        toast: () => {},
        read: path => files.get(path) ?? '',
        write: (path, contents) => { files.set(path, String(contents)); },
        ps: () => processes,
        kill: pid => {
            trace.kills.push(pid);
            processes = processes.filter(process => process.pid !== pid);
        },
        exec: (_scriptPath, _host, _options, ...pids) => {
            for (const pid of pids) ns.kill(pid);
            return 23;
        },
        sleep: async () => { throw stop; },
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
    };
    await assert.rejects(main(ns), error => error === stop);
    return trace;
}

assert.deepEqual(await duplicateStartupTrace(currentMain), await duplicateStartupTrace(baselineMain),
    'the generated hack scheduler preserves duplicate-daemon cleanup and its startup trace');

console.log('Hack scheduler duplicate-startup behavior matches the preserved JavaScript baseline');

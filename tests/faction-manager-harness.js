import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

export function createNs({ flags: overrides = {}, otherPids = [] } = {}) {
    const files = new Map();
    const calls = { commands: [], logs: [], terminal: [], toasts: [] };
    return {
        calls,
        args: [],
        pid: 17,
        ui: {
            getGameInfo: () => ({ versionNumber: 44 }),
            openTail: () => {},
            windowSize: () => [1200, 800],
            resizeTail: () => {},
            moveTail: () => {},
        },
        disableLog: () => {},
        getScriptName: () => 'faction-manager.js',
        getHostname: () => 'home',
        flags: schema => ({ ...Object.fromEntries(schema), ...overrides }),
        read: path => path === 'helpers.js' ? helperSource : files.get(path) ?? '',
        async write(path, contents) { files.set(path, contents); return true; },
        run: (scriptPath, _options, ...args) => {
            const script = files.get(scriptPath);
            const resultPath = script?.match(/const f="([^"]+)"/)?.[1];
            assert.ok(resultPath, `temporary helper ${scriptPath} has a result path`);
            const result = resultPath === '/Temp/ps-other-instances.txt' ? otherPids : [];
            calls.commands.push({ resultPath, args, script });
            files.set(resultPath, JSON.stringify(result));
            return 29;
        },
        isRunning: () => false,
        sleep: async () => {},
        print: message => calls.logs.push(message),
        tprint: message => calls.terminal.push(message),
        toast: (message, style) => calls.toasts.push({ message, style }),
    };
}

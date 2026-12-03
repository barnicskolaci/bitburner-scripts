import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { main } from '../stock-controller.js';

async function runController(stocks, initialTarget = '') {
    const files = new Map([['/dnet/promote-target.txt', initialTarget]]);
    const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');
    const ns = {
        args: [],
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        print: () => {},
        read: path => path === 'helpers.js' ? helperSource : files.get(path) ?? '',
        write: async (path, contents) => { files.set(path, contents); return true; },
        disableLog: () => {},
        tprint: () => {},
        run: scriptPath => {
            const script = files.get(scriptPath);
            assert.ok(script, `temporary command ${scriptPath} was written before run`);
            const command = script.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1] ?? '';
            const resultPath = script.match(/const f="([^"]+)"/)?.[1];
            assert.ok(resultPath, 'temporary command includes its result path');
            const result = command.includes('ns.stock.hasTIXAPIAccess()') ? true
                : command.includes('ns.stock.getSymbols().map') ? stocks
                    : assert.fail(`unexpected stock controller query: ${command}`);
            files.set(resultPath, JSON.stringify(result));
            return 42;
        },
        isRunning: () => false,
        sleep: async duration => {
            assert.equal(duration, 10000, 'controller keeps its existing ten-second polling interval');
            throw new Error('stop after one decision');
        },
    };

    await assert.rejects(main(ns), /stop after one decision/);
    return files.get('/dnet/promote-target.txt');
}

const selected = await runController([
    ['AAA', [100, 0, 0, 0], 10, 0.6],
    ['BBB', [0, 0, 100, 0], 5, 0.9],
]);
assert.equal(selected, 'BBB', 'rank absolute exposure times price times forecast distance from neutral');

const unchanged = await runController([
    ['AAA', [100, 0, 0, 0], 10, 0.5],
], 'previous-target');
assert.equal(unchanged, 'previous-target', 'leave the prior target untouched when no stock has positive score');
console.log('2 stock controller selection checks passed');

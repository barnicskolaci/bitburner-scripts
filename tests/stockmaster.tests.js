import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { main, fourSigmaApiBudget } from '../stockmaster.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');
const files = new Map();
const queries = [];
const printed = [];
const ns = {
    args: ['--disable-purchase-tix-api'],
    pid: 1,
    ui: { getGameInfo: () => ({ versionNumber: 44 }) },
    getScriptName: () => 'stockmaster.js',
    getResetInfo: () => ({ currentNode: 1, lastNodeReset: 10, lastAugReset: 20 }),
    read: path => path === 'helpers.js' ? helperSource : files.get(path) ?? '',
    write: async (path, contents) => { files.set(path, contents); return true; },
    flags: schema => {
        const values = Object.assign(Object.fromEntries(schema), { _: [] });
        if (ns.args.includes('--disable-purchase-tix-api')) values['disable-purchase-tix-api'] = true;
        return values;
    },
    disableLog: () => {},
    print: message => printed.push(message),
    tprint: () => {},
    toast: () => {},
    run: scriptPath => {
        const script = files.get(scriptPath);
        assert.ok(script, `temporary command ${scriptPath} was written before run`);
        const command = script.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1] ?? '';
        queries.push(command);
        const resultPath = script.match(/const f="([^"]+)"/)?.[1];
        assert.ok(resultPath, 'temporary command includes its result path');
        const result = command.includes('ns.stock.hasTixApiAccess()') ? false
            : command.includes('ns.ps(') ? []
                : command.includes('ns.getPlayer()') ? { money: 0 }
                    : command.includes('ns.getResetInfo()') ? { currentNode: 1, lastNodeReset: 10, lastAugReset: 20 }
                        : assert.fail(`unexpected stockmaster startup query: ${command}`);
        files.set(resultPath, JSON.stringify(result));
        return 42;
    },
    isRunning: () => false,
    sleep: async () => { assert.fail('disabled stock access must return without polling'); },
};

await main(ns);

assert.equal(queries.some(command => command.includes('ns.stock.hasTixApiAccess()')), true);
assert.equal(queries.some(command => command.includes('purchaseTixApi')), false,
    'disabled access purchasing never invokes a stock API purchase');
assert.ok(printed.some(message => message.includes('--disable-purchase-tix-api is set')));
console.log('1 stockmaster no-access safety check passed');

// BN6.2 2026-12-09: corpus $34.5b, 4S cost ~$25b, fracH 0.1. faction-manager already held installs (>= 0.9x cost),
// but the old budget 0.7 x corpus = $24.2b never covered it, so the node sat 20+ min without install or 4S.
assert.ok(fourSigmaApiBudget(34.5e9, 0.8, 0.1, 0, 6) >= 25e9, 'outside BN8 the whole corpus funds 4S');
assert.ok(fourSigmaApiBudget(34.5e9, 0.8, 0.1, 10e9, 6) < 25e9, 'reserve still protected');
assert.ok(Math.abs(fourSigmaApiBudget(34.5e9, 0.8, 0.1, 0, 8) - 34.5e9 * 0.7) < 1, 'BN8 keeps the investing haircut');
assert.ok(fourSigmaApiBudget(1e15, 0, 0.1, 0, 6) < 0, 'buy-4s-budget 0 never buys 4S');
console.log('4 stockmaster 4S budget checks passed');

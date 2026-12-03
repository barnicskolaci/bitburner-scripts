import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildStockServerMap, clearStockPositions, STOCK_POSITIONS_FILE, writeStockPositions } from '../stock-coordination.js';

function makeNs(initialFiles = new Map()) {
    const files = new Map(initialFiles);
    const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');
    const ns = {
        args: [],
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        print: () => {},
        read: path => path === 'helpers.js' ? helperSource : files.get(path) ?? '',
        write: async (path, contents) => { files.set(path, contents); return true; },
        scan: host => host === 'home' ? ['foodnstuff'] : [],
        disableLog: () => {},
        tprint: () => {},
        run: scriptPath => {
            const script = files.get(scriptPath);
            assert.ok(script, `temporary command ${scriptPath} was written before run`);
            const command = script.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1] ?? '';
            const resultPath = script.match(/const f="([^"]+)"/)?.[1];
            assert.ok(resultPath, 'temporary command includes its result path');
            const result = command.includes('ns.stock.getOrganization')
                ? { AAA: 'FoodNStuff Inc', MISSING: 'No matching server' }
                : command.includes('ns.getServer(s).organizationName')
                    ? { home: null, foodnstuff: 'FoodNStuff Inc' }
                    : assert.fail(`unexpected stock coordination query: ${command}`);
            files.set(resultPath, JSON.stringify(result));
            return 42;
        },
        isRunning: () => false,
        files,
    };
    return ns;
}

const ns = makeNs();
const serverMap = await buildStockServerMap(ns, ['AAA', 'MISSING']);
assert.deepEqual(serverMap, { AAA: 'foodnstuff' });
assert.deepEqual(JSON.parse(ns.files.get('/Temp/stock-symbol-servers.txt')), serverMap,
    'persist the organization-to-host map for reuse');
assert.deepEqual(await buildStockServerMap(ns, ['IGNORED']), serverMap,
    'reuse a non-empty cached map without querying again');
assert.deepEqual(await buildStockServerMap(ns, []), {}, 'empty symbol lists do not need a scan');

await writeStockPositions(ns, [
    { sym: 'AAA', sharesLong: 10, sharesShort: 0, price: 20, prob: 0.8 },
    { sym: 'BBB', sharesLong: 4, sharesShort: 4, price: 10, prob: 0.6 },
], { AAA: 'foodnstuff' });
const snapshot = JSON.parse(ns.files.get(STOCK_POSITIONS_FILE));
assert.equal(typeof snapshot.lastUpdate, 'number');
assert.deepEqual(snapshot.positions.AAA, {
    server: 'foodnstuff', position: 'long', value: 200, shares: 10, forecast: 0.8,
});
assert.deepEqual(snapshot.positions.BBB, {
    server: null, position: 'none', value: 0, shares: 0, forecast: 0.6,
}, 'hedged positions and symbols without a server are not promoted');

await clearStockPositions(ns);
const cleared = JSON.parse(ns.files.get(STOCK_POSITIONS_FILE));
assert.deepEqual(cleared.positions, {});
assert.equal(typeof cleared.lastUpdate, 'number');
console.log('7 stock coordination mapping and telemetry checks passed');

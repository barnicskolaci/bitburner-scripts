import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const scriptUrl = process.env.GANGS_JS_PATH
    ? pathToFileURL(resolve(process.env.GANGS_JS_PATH)).href
    : new URL('../gangs.js', import.meta.url).href;
const { autocomplete, main } = await import(scriptUrl);

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

function createNs({ sourceFiles = {}, haltDuringGangWait = false, joinedAtGang = false, invalidEquipmentNames = false, fullGangScenario = false } = {}) {
    const files = new Map([['helpers.js', helperSource]]);
    const calls = { queries: [], logs: [], taskOrders: [] };
    return {
        args: [], pid: 7, files, calls,
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        gang: { getBonusTime: () => 0 },
        getScriptName: () => 'gangs.js',
        flags: (schema) => ({ ...Object.fromEntries(schema), ...(fullGangScenario ? { 'money-focus': true, 'no-auto-ascending': true } : {}) }),
        disableLog() {},
        print: (message) => calls.logs.push(String(message)),
        tprint: (message) => calls.logs.push(String(message)),
        toast() {},
        read: (path) => files.get(path) ?? '',
        write(path, contents) { files.set(path, contents); return true; },
        run(path, _options, ...runArgs) {
            const script = files.get(path);
            assert.ok(script, `temporary query ${path} was written before launch`);
            const resultPath = script.match(/const f="([^"]+)"/)?.[1];
            const query = script.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1]?.trim();
            assert.ok(resultPath && query, 'temporary query contains a command and result path');
            calls.queries.push(query);
            let result;
            if (fullGangScenario && query.includes('ns.getResetInfo()')) result = { currentNode: 1, lastNodeReset: 10 };
            else if (fullGangScenario && query.includes('ns.gang.inGang()')) result = true;
            else if (fullGangScenario && query.includes('ns.getPlayer()')) result = { money: 1_000_000 };
            else if (fullGangScenario && query.includes('ns.gang.getGangInformation()')) result = {
                faction: 'Slum Snakes', isHacking: false, moneyGainRate: 0, power: 10, respect: 100,
                respectGainRate: 0, territory: 0.1, territoryClashChance: 0, wantedLevel: 1,
                wantedLevelGainRate: 0, territoryWarfareEngaged: false, equipmentCostMult: 1,
            };
            else if (fullGangScenario && query.includes('ns.gang.getEquipmentNames()')) result = [];
            else if (fullGangScenario && query.includes('ns.gang.getTaskNames()')) result = ['Train Combat', 'Mug People', 'Vigilante Justice'];
            else if (fullGangScenario && query.includes('ns.gang.getTaskStats(o)')) result = Object.fromEntries([
                ['Train Combat', { name: 'Train Combat', baseRespect: 0, baseWanted: 0, baseMoney: 0, hackWeight: 0, strWeight: 0, defWeight: 0, dexWeight: 0, agiWeight: 0, chaWeight: 0, difficulty: 0, territory: { money: 0, respect: 0, wanted: 0 } }],
                ['Mug People', { name: 'Mug People', baseRespect: 1, baseWanted: 0.01, baseMoney: 0.2, hackWeight: 0, strWeight: 100, defWeight: 0, dexWeight: 0, agiWeight: 0, chaWeight: 0, difficulty: 0, territory: { money: 1, respect: 1, wanted: 1 } }],
                ['Vigilante Justice', { name: 'Vigilante Justice', baseRespect: 0, baseWanted: -0.5, baseMoney: 0, hackWeight: 0, strWeight: 100, defWeight: 0, dexWeight: 0, agiWeight: 0, chaWeight: 0, difficulty: 0, territory: { money: 0, respect: 0, wanted: 1 } }],
            ]);
            else if (fullGangScenario && query.includes('ns.gang.getMemberNames()')) result = ['Thug 1', 'Thug 2', 'Thug 3'];
            else if (fullGangScenario && query.includes('ns.gang.getMemberInformation(o)')) result = Object.fromEntries(['Thug 1', 'Thug 2', 'Thug 3'].map((name) => [name, {
                name, task: 'Train Combat', hack: 1, str: 100, def: 1, dex: 1, agi: 1, cha: 1, upgrades: [], augmentations: [], earnedRespect: 0,
            }]));
            else if (fullGangScenario && (query.includes('ns.gang.getEquipmentType(o)') || query.includes('ns.gang.getEquipmentStats(o)'))) result = {};
            else if (fullGangScenario && query.includes('ns.gang.getEquipmentCost(o)')) result = {};
            else if (fullGangScenario && query.includes('ns.stock.has4SDataTixApi()')) result = false;
            else if (fullGangScenario && query.includes('ns.gang.canRecruitMember()')) result = false;
            else if (fullGangScenario && query.includes('ns.gang.getAllGangInformation()')) result = {};
            else if (fullGangScenario && query.includes('ns.gang.setMemberTask(m.name, m.task)')) {
                calls.taskOrders.push(JSON.parse(runArgs[0]));
                result = true;
            }
            else if (query.includes('ns.ps(')) result = [];
            else if (query.includes('getOwnedSourceFiles()')) result = sourceFiles;
            else if (query.includes('ns.getResetInfo()')) result = { currentNode: 1, lastNodeReset: 10 };
            else if (query.includes('ns.gang.inGang()')) result = joinedAtGang;
            else if (query.includes('ns.getPlayer()')) result = { money: 1_000_000 };
            else if (query.includes('ns.gang.getGangInformation()')) result = {
                faction: 'Slum Snakes', isHacking: false, moneyGainRate: 0, power: 0, respect: 1,
                respectGainRate: 0, territory: 0, territoryClashChance: 0, wantedLevel: 0,
                wantedLevelGainRate: 0, territoryWarfareEngaged: false, equipmentCostMult: 1,
            };
            else if (query.includes('ns.gang.getEquipmentNames()')) result = invalidEquipmentNames ? 1 : [];
            else assert.fail(`Unexpected Netscript query: ${query}`);
            files.set(resultPath, JSON.stringify(result));
            return 42;
        },
        isRunning: () => false,
        async sleep(duration) {
            if (haltDuringGangWait) throw new Error('stop after first gang wait');
            if (fullGangScenario && duration === 200) throw new Error('stop after first gang cycle');
        },
    };
}

let autocompleteSchema;
assert.deepEqual(autocomplete({ flags: (schema) => { autocompleteSchema = schema; } }, []), []);
assert.deepEqual(autocompleteSchema.map(([name]) => name), [
    'training-percentage', 'no-training', 'no-auto-ascending', 'ascend-multi-threshold',
    'ascend-multi-threshold-spacing', 'min-training-ticks', 'reserve', 'augmentations-budget',
    'equipment-budget', 'money-focus', 'reputation-focus',
]);
assert.deepEqual(autocompleteSchema, [
    ['training-percentage', 0.05], ['no-training', false], ['no-auto-ascending', false],
    ['ascend-multi-threshold', 1.05], ['ascend-multi-threshold-spacing', 0.05],
    ['min-training-ticks', 10], ['reserve', null], ['augmentations-budget', null],
    ['equipment-budget', null], ['money-focus', false], ['reputation-focus', false],
]);

const locked = createNs();
await main(locked);
assert.ok(locked.calls.logs.some((message) => message.includes('no yet unlocked gangs')));
assert.equal(locked.calls.queries.some((query) => query.includes('ns.gang.')), false);

const waiting = createNs({ sourceFiles: { 2: 1 }, haltDuringGangWait: true });
await assert.rejects(main(waiting), /stop after first gang wait/);
assert.ok(waiting.calls.queries.some((query) => query.includes('ns.getResetInfo()')));
assert.ok(waiting.calls.queries.some((query) => query.includes('ns.gang.inGang()')));
assert.equal(waiting.calls.queries.some((query) => query.includes('ns.gang.getGangInformation()')), false);

const invalidGangData = createNs({ sourceFiles: { 2: 1 }, joinedAtGang: true, invalidEquipmentNames: true });
await assert.rejects(main(invalidGangData), TypeError);
assert.ok(invalidGangData.calls.queries.some((query) => query.includes('ns.gang.getGangInformation()')));
assert.ok(invalidGangData.calls.queries.some((query) => query.includes('ns.gang.getEquipmentNames()')));

const originalRandom = Math.random;
Math.random = () => 0;
try {
    const gangRun = createNs({ sourceFiles: { 2: 1 }, fullGangScenario: true });
    await assert.rejects(main(gangRun), /stop after first gang cycle/);
    assert.deepEqual(gangRun.calls.taskOrders, [[
        { name: 'Thug 1', task: 'Mug People' }, { name: 'Thug 2', task: 'Mug People' }, { name: 'Thug 3', task: 'Mug People' },
    ]]);
} finally {
    Math.random = originalRandom;
}

console.log('Gang autocomplete, SF2 gate, startup parsing, malformed-data, and crime-assignment checks passed');

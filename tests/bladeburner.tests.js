import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocomplete, main } from '../bladeburner.js';

const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');

function createNs({ sourceFiles = {}, currentNode = 0, skills = {}, flags = {}, bladeburner = null } = {}) {
    const files = new Map([['helpers.js', helperSource]]);
    const calls = { queries: [], logs: [], terminal: [], toasts: [], disabled: [] };
    const player = { skills: { strength: 0, defense: 0, dexterity: 0, agility: 0, ...skills }, factions: [] };
    return {
        args: [], pid: 11, files, calls,
        ui: { getGameInfo: () => ({ versionNumber: 44 }) },
        getScriptName: () => 'bladeburner.js',
        flags: (schema) => ({ ...Object.fromEntries(schema), ...flags }),
        disableLog: (name) => calls.disabled.push(name),
        print: (message) => calls.logs.push(String(message)),
        tprint: (message) => calls.terminal.push(String(message)),
        toast: (message, style) => calls.toasts.push({ message, style }),
        read: (path) => files.get(path) ?? '',
        write(path, contents) { files.set(path, contents); return true; },
        run(path, _options, ...args) {
            const script = files.get(path);
            assert.ok(script, `temporary query ${path} was written before launch`);
            const resultPath = script.match(/const f="([^"]+)"/)?.[1];
            const query = script.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1]?.trim();
            assert.ok(resultPath && query, 'temporary query contains a command and result path');
            calls.queries.push(query);
            let result;
            if (query.includes('ns.ps(')) result = [];
            else if (query.includes('getOwnedSourceFiles()')) result = sourceFiles;
            else if (query.includes('ns.getResetInfo()')) result = { currentNode, lastNodeReset: 0, lastAugReset: 0 };
            else if (query.includes('ns.getPlayer()')) result = player;
            else if (query.includes('ns.bladeburner.inBladeburner()')) result = bladeburner ? bladeburner('inBladeburner', []) : false;
            else if (bladeburner && query.startsWith('Object.fromEntries(')) {
                const names = JSON.parse(args[0]);
                const method = query.match(/ns\.bladeburner\.([A-Za-z]+)\(/)?.[1];
                assert.ok(method, `Bladeburner dictionary query names an API method: ${query}`);
                result = Object.fromEntries(names.map((name) => [name, bladeburner(method, query.includes('ns.args[1]') ? [args[1], name] : [name])]));
            } else if (bladeburner && query.includes('ns.bladeburner.')) {
                const method = query.match(/ns\.bladeburner\.([A-Za-z]+)\(/)?.[1];
                assert.ok(method, `Bladeburner query names an API method: ${query}`);
                result = bladeburner(method, args);
            }
            else assert.fail(`Unexpected Netscript query: ${query}`);
            files.set(resultPath, JSON.stringify(result));
            return 42;
        },
        isRunning: () => false,
        async sleep() {},
    };
}

let autocompleteSchema;
assert.deepEqual(autocomplete({ flags: (schema) => { autocompleteSchema = schema; } }, []), []);
assert.deepEqual(autocompleteSchema.map(([name]) => name), [
    'success-threshold', 'chaos-recovery-threshold', 'max-chaos', 'toast-upgrades', 'toast-operations',
    'toast-relocations', 'low-stamina-pct', 'high-stamina-pct', 'training-limit', 'update-interval',
    'ignore-busy-status', 'allow-raiding-highest-pop-city', 'reserved-action-count', 'disable-spending-hashes',
]);

const locked = createNs();
await main(locked);
assert.ok(locked.calls.terminal.some((message) => message.includes('need SF7')));
assert.equal(locked.calls.queries.some((query) => query.includes('inBladeburner()')), false);

const nodeEight = createNs({ sourceFiles: { 7: 1 }, currentNode: 8 });
await main(nodeEight);
assert.ok(nodeEight.calls.terminal.some((message) => message.includes('completely disabled in Bitnode 8')));
assert.equal(nodeEight.calls.queries.some((query) => query.includes('inBladeburner()')), false);

const belowJoinThreshold = createNs({ sourceFiles: { 7: 1 }, currentNode: 0 });
await main(belowJoinThreshold);
assert.ok(belowJoinThreshold.calls.terminal.some((message) => message.includes('physical stats must reach 100')));
assert.ok(belowJoinThreshold.calls.queries.some((query) => query.includes('inBladeburner()')));
assert.equal(belowJoinThreshold.calls.queries.some((query) => query.includes('joinBladeburnerDivision()')), false);

const actionCalls = [];
const skillUpgradeCalls = [];
let skillNames = [];
let skillPoints = 0;
const strategyApi = (method, args) => {
    if (method === 'inBladeburner') return true;
    if (method === 'joinBladeburnerFaction') return true;
    if (method === 'getSkillNames') return skillNames;
    if (method === 'getGeneralActionNames') return ['Field Analysis', 'Training', 'Diplomacy', 'Incite Violence'];
    if (method === 'getContractNames') return ['Retirement', 'Bounty Hunter', 'Tracking'];
    if (method === 'getOperationNames') return ['Investigation'];
    if (method === 'getBlackOpNames') return ['Operation Typhoon'];
    if (method === 'getBlackOpRank') return 200;
    if (method === 'getRank') return 100;
    if (method === 'getSkillPoints') return skillPoints;
    if (method === 'getSkillLevel') return 0;
    if (method === 'getSkillUpgradeCost') return args[0] === 'Reaper' ? 2 : 4;
    if (method === 'upgradeSkill') { skillUpgradeCalls.push(args[0]); skillPoints = 0; return true; }
    if (method === 'getActionCountRemaining') return ['Investigation', 'Bounty Hunter', 'Operation Typhoon'].includes(args[1]) ? 1 : 0;
    if (method === 'getCityEstimatedPopulation') return 1_000_000;
    if (method === 'getCityCommunities') return 1;
    if (method === 'getCityChaos') return 0;
    if (method === 'getCity') return 'Sector-12';
    if (method === 'getActionEstimatedSuccessChance') return args[1] === 'Bounty Hunter' ? [1, 1] : [0.99, 0.99];
    if (method === 'getActionRepGain') return 1;
    if (method === 'getActionTime') return 10_000;
    if (method === 'getStamina') return [100, 100];
    if (method === 'getCurrentAction') return null;
    if (method === 'startAction') { actionCalls.push(args); return true; }
    assert.fail(`Unexpected Bladeburner API method: ${method}`);
};
const strategy = createNs({ sourceFiles: { 7: 1 }, bladeburner: strategyApi });
strategy.sleep = async () => { throw new Error('stop after one manager iteration'); };
await assert.rejects(main(strategy), /stop after one manager iteration/);
assert.deepEqual(actionCalls, [['Contracts', 'Bounty Hunter']], 'the manager selects the highest qualifying action in its existing ordering');

skillNames = ['Overclock', 'Reaper'];
skillPoints = 3;
actionCalls.length = 0;
const skillStrategy = createNs({ sourceFiles: { 7: 1 }, bladeburner: strategyApi });
let skillSleepCalls = 0;
skillStrategy.sleep = async () => { if (++skillSleepCalls > 1) throw new Error('stop after one manager iteration'); };
await assert.rejects(main(skillStrategy), /stop after one manager iteration/);
assert.deepEqual(skillUpgradeCalls, ['Reaper'], 'skill spending preserves adjusted-cost priority when points cover only one upgrade');
assert.deepEqual(actionCalls, [['Contracts', 'Bounty Hunter']]);

console.log('Bladeburner autocomplete, startup gates, join stats, action priority, and skill spending checks passed');

import assert from 'node:assert/strict';
import { autocomplete, main } from '../analyze-hack.js';

const expectedFlags = [
    'all',
    'silent',
    'at-hack-level',
    'hack-percent',
    'include-hacknet-ram',
    'disable-formulas-api',
    'automated',
];
let autocompleteSchema;
assert.deepEqual(autocomplete({ flags: schema => { autocompleteSchema = schema; } }, []), []);
assert.deepEqual(autocompleteSchema.map(([name]) => name), expectedFlags);

function createNs(optionOverrides = {}) {
    const output = { printed: [], terminal: [], writes: [], disabledLogs: [] };
    const files = new Map();
    const serverInfo = {
        home: { hostname: 'home', hasAdminRights: true, maxRam: 64, purchasedByPlayer: true, moneyMax: 0 },
        n00dles: {
            hostname: 'n00dles', hasAdminRights: true, maxRam: 8, purchasedByPlayer: false,
            requiredHackingSkill: 1, moneyMax: 1000000, moneyAvailable: 1, minDifficulty: 1,
        },
    };
    return {
        output,
        files,
        args: [],
        flags: schema => ({ ...Object.fromEntries(schema), ...optionOverrides }),
        getScriptName: () => 'analyze-hack.js',
        read: path => files.get(path) ?? '',
        print: (...args) => output.printed.push(args.join(' ')),
        tprint: (...args) => output.terminal.push(args.join(' ')),
        disableLog: name => output.disabledLogs.push(name),
        scan: host => host === 'home' ? ['n00dles'] : ['home'],
        getServer: host => ({ ...serverInfo[host] }),
        getPlayer: () => ({ skills: { hacking: 10 } }),
        getWeakenTime: () => 4000,
        write: async (path, contents, mode) => {
            output.writes.push([path, contents, mode]);
            files.set(path, contents);
            return true;
        },
    };
}

const invalidPercent = createNs({ 'hack-percent': 100 });
await main(invalidPercent);
assert.deepEqual(invalidPercent.output.terminal, ['hack-percent out of range (0-100)']);
assert.equal(invalidPercent.output.writes.length, 0, 'invalid percentages exit before reporting results');

const fallback = createNs({ 'disable-formulas-api': true, silent: true });
await main(fallback);
const report = JSON.parse(fallback.files.get('/Temp/analyze-hack.txt'));
assert.equal(report.length, 1);
assert.equal(report[0].hostname, 'n00dles');
assert.equal(report[0].gainRate, 1000);
assert.equal(report[0].expRate, 0.0033);
assert.equal(fallback.output.terminal.length, 0, 'silent mode suppresses terminal summaries');
assert.deepEqual(fallback.output.disabledLogs, ['disableLog', 'scan', 'sleep']);

console.log('3 analyze-hack schema, argument validation, and fallback-rate checks passed');

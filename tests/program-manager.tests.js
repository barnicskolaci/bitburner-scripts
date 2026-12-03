import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { main } from '../Tasks/program-manager.js';

const programNames = ['HTTPWorm.exe', 'Formulas.exe', 'BruteSSH.exe', 'Extra.exe'];
const files = new Map([['reserve.txt', '300']]);
const purchased = [];
const printed = [];
let money = 500;
const costs = {
    'BruteSSH.exe': 100,
    'HTTPWorm.exe': 150,
    'Extra.exe': 200,
    'Formulas.exe': 50,
};
const ns = {
    args: [],
    singularity: {
        getDarkwebPrograms: () => [...programNames],
        getDarkwebProgramCost: program => costs[program],
        purchaseProgram: program => {
            purchased.push(program);
            money -= costs[program];
            return true;
        },
    },
    write: async (path, contents) => { files.set(path, contents); return true; },
    read: path => files.get(path) ?? '',
    getServerMoneyAvailable: () => money,
    getServerMaxRam: () => 1,
    fileExists: () => false,
    print: message => printed.push(message),
    toast: () => {},
    sleep: async () => { assert.fail('one-shot program manager must not sleep'); },
};

await main(ns);

assert.equal(files.get('/Temp/darkweb-program-catalog.txt'), programNames.join('\n'),
    'write the available catalog in its original API order');
assert.deepEqual(purchased, ['BruteSSH.exe', 'Formulas.exe'],
    'buy ranked programs while keeping the global reserve and skip unaffordable programs');
assert.ok(printed.some(message => message.includes('run continuously')));
assert.ok((await readFile(new URL('../Tasks/program-manager.js', import.meta.url), 'utf8'))
    .includes('INFRASTRUCTURE-ECONOMY-V1'),
    'preserve the patch marker consumed by audit-patches.js');
console.log('3 program manager ordering, catalog, and reserve checks passed');

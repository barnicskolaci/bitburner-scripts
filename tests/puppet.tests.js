import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const modulePath = process.env.PUPPET_JS_PATH
    ? pathToFileURL(resolve(process.env.PUPPET_JS_PATH)).href
    : new URL('../puppet.js', import.meta.url).href;
const { autocomplete, getGrowThreads, main } = await import(modulePath);

const serverNames = ['home', 'n00dles', 'foodnstuff'];
assert.deepEqual(autocomplete({ servers: serverNames }, ['run', 'puppet.js', '']), serverNames);

const player = { skills: { hacking: 250 }, mults: { hacking_grow: 1 } };
const host = {
    hostname: 'n00dles', moneyMax: 1000000, moneyAvailable: 0, hackDifficulty: 1,
    minDifficulty: 1, requiredHackingSkill: 1, serverGrowth: 10,
};
let formulaInput;
const calculated = getGrowThreads({
    getPlayer: () => player,
    getServer: hostname => {
        assert.equal(hostname, 'n00dles');
        return { ...host };
    },
    formulas: { hacking: { growThreads: (server, inputPlayer, targetMoney) => {
        formulaInput = { server, inputPlayer, targetMoney };
        return 17;
    } } },
}, 'n00dles', 250000, 7);
assert.equal(calculated, 17, 'use the formulas grow-thread estimate when available');
assert.equal(formulaInput.inputPlayer, player);
assert.equal(formulaInput.server.moneyAvailable, 250000, 'calculate from the supplied current money');
assert.equal(formulaInput.server.hackDifficulty, 7, 'calculate from the supplied current security');
assert.equal(formulaInput.targetMoney, 1000000, 'grow toward the server money cap');

const stopAfterDispatch = new Error('stop after first dispatch');
const dispatched = [];
let usedRam = 0;
const server = name => ({
    hostname: name, ip: '127.0.0.1', sshPortOpen: false, ftpPortOpen: false,
    smtpPortOpen: false, httpPortOpen: false, sqlPortOpen: false,
    hasAdminRights: true, cpuCores: 1, isConnectedTo: name === 'home', ramUsed: 0,
    maxRam: name === 'home' ? 64 : 0, organizationName: '', purchasedByPlayer: name === 'home',
    hackDifficulty: 1, minDifficulty: 1, moneyAvailable: 1000000, moneyMax: 1000000,
    requiredHackingSkill: 1, serverGrowth: 10,
});
const ns = {
    args: ['n00dles', 'quiet', 'nopurchase'],
    disableLog() {},
    scan: host => host === 'home' ? ['n00dles', 'foodnstuff'] : [],
    getServer: server,
    getPlayer: () => player,
    getServerMaxRam: host => host === 'home' ? 64 : 0,
    getServerUsedRam: () => usedRam,
    hasRootAccess: () => true,
    weakenAnalyze: () => 0.05,
    fileExists: () => false,
    brutessh() {}, ftpcrack() {}, relaysmtp() {}, httpworm() {}, sqlinject() {},
    nuke() {}, scp() {}, write() {},
    formulas: { hacking: {
        growThreads: () => 10,
        hackChance: () => 0.5,
        hackPercent: host => host.hostname === 'foodnstuff' ? 0.05 : 0.01,
    } },
    getBitNodeMultipliers: () => ({ ScriptHackMoney: 1 }),
    getHackTime: () => 1000,
    getGrowTime: () => 320,
    getWeakenTime: () => 4000,
    read: () => JSON.stringify({
        lastUpdate: Date.now(),
        positions: { AAA: { server: 'foodnstuff', position: 'long', shares: 100, forecast: 0.9 } },
    }),
    exec: (script, host, options, ...args) => {
        dispatched.push({ script, host, options: { ...options }, args });
        usedRam += options.threads * 1.75;
        return dispatched.length;
    },
    isRunning: () => { throw stopAfterDispatch; },
    clearLog() {},
    printf() {},
    tprintf() {},
    format: { number: value => String(value), time: value => String(value) },
    ui: { openTail() {} },
};
await assert.rejects(main(ns), error => error === stopAfterDispatch);
assert.ok(dispatched.length > 0, 'start the first worker wave for the requested target');
assert.ok(dispatched.every(call => call.host === 'home'), 'use the only server with available RAM');
assert.ok(dispatched.every(call => call.options.threads <= 18), 'keep 32 GB of 64 GB home RAM reserved');

ns.args = ['n00dles', 'quiet', 'nopurchase', 'stockmanip', 'stockmanipfrac=0.5'];
dispatched.length = 0;
usedRam = 0;
await assert.rejects(main(ns), error => error === stopAfterDispatch);
assert.ok(dispatched.some(call => call.args[2] === true), 'pass the stock price manipulation option to aligned workers');
assert.ok(dispatched.every(call => call.host === 'home'), 'keep both stock and money workers on the available host');

ns.args = ['quiet', 'nopurchase', 'stockmanip', 'stockmanipfrac=0.5'];
dispatched.length = 0;
usedRam = 0;
await assert.rejects(main(ns), error => error === stopAfterDispatch);
assert.ok(dispatched.some(call => call.script === 'puppet-grow.js' && call.args[0] === 'foodnstuff' && call.args[2] === true),
    'grow the server matching the held long position');
assert.ok(dispatched.some(call => call.script === 'puppet-grow.js' && call.args[0] === 'n00dles' && call.args[2] === 'QUIET'),
    'keep the normal money batch off the long-held stock server');

console.log('Puppet target selection, growth, RAM reserve, and stock alignment checks passed');

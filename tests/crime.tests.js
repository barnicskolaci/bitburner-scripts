import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocomplete, main } from '../crime.js';

const crimes = ["Shoplift", "Rob Store", "Mug", "Larceny", "Deal Drugs", "Bond Forgery", "Traffick Arms", "Homicide", "Grand Theft Auto", "Kidnap", "Assassination", "Heist"];
assert.deepEqual(autocomplete(), [...crimes, '--fast-crimes-only']);

async function runSpecifiedCrime(crime) {
    const helperSource = readFileSync(new URL('../helpers.js', import.meta.url), 'utf8');
    const files = new Map();
    const calls = { commands: [], sleeps: [], logs: [], terminal: [], tails: [] };
    const stop = new Error('stop after first crime');
    const ns = {
        args: crime.split(' '),
        pid: 42,
        ui: {
            getGameInfo: () => ({ versionNumber: 44 }),
            openTail: pid => calls.tails.push(['open', pid]),
            windowSize: () => [1200, 800],
            resizeTail: (...args) => calls.tails.push(['resize', ...args]),
            moveTail: (...args) => calls.tails.push(['move', ...args]),
        },
        disableLog: () => {},
        getScriptName: () => 'crime.js',
        getHostname: () => 'home',
        read: path => path === 'helpers.js' ? helperSource : files.get(path) ?? '',
        async write(path, contents) { files.set(path, contents); return true; },
        run: (scriptPath, _options, ...args) => {
            const script = files.get(scriptPath);
            const resultPath = script?.match(/const f="([^"]+)"/)?.[1];
            const expression = script?.match(/JSON\.stringify\(\s*([\s\S]*?)\s*,\s*jsonReplacer/)?.[1];
            assert.ok(resultPath && expression, 'temporary helper has a query and result path');
            const result = expression.includes('ns.ps(') ? []
                : expression.includes('ns.singularity.isBusy()') ? false
                    : expression.includes('ns.singularity.commitCrime(ns.args[0])') ? 250
                        : assert.fail(`unexpected temporary query: ${expression}`);
            calls.commands.push({ expression, args });
            files.set(resultPath, JSON.stringify(result));
            return 51;
        },
        isRunning: () => false,
        sleep: async duration => { calls.sleeps.push(duration); throw stop; },
        print: message => calls.logs.push(message),
        tprint: message => calls.terminal.push(message),
        toast: () => {},
        heart: { break: () => -12345 },
    };

    await main(ns);
    return calls;
}

const run = await runSpecifiedCrime('Grand Theft Auto');
assert.ok(run.commands.some(({ expression }) => expression.includes('ns.singularity.commitCrime(ns.args[0])')));
assert.deepEqual(run.commands.find(({ expression }) => expression.includes('commitCrime'))?.args, ['Grand Theft Auto']);
assert.deepEqual(run.sleeps, [260]);
assert.ok(run.logs.some(line => line.includes('Committing crime "Grand Theft Auto"')));
assert.ok(run.terminal.some(line => line.includes('stop after first crime')), JSON.stringify(run.terminal));

console.log('1 crime autocomplete and specified-crime loop check passed');

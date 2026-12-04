import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../work-for-factions.js', import.meta.url), 'utf8');
const start = source.indexOf('async function prepareInfiltrationLocation(');
const end = source.indexOf('\nfunction formatLocationPrepFailure', start);
const runHelper = (ns, expression, _file, args) => runInNewContext(expression, { ns: { ...ns, args } });
const prepare = runInNewContext(`${source.slice(start, end)}; prepareInfiltrationLocation`, {
    getNsDataThroughFile: runHelper,
    parallelProgressionEnabled: () => true,
    devConsoleLog: () => {},
    inspectionPauseRemaining: () => 0,
});

const expected = { companyName: 'Bachman & Associates', job: 'Business Manager' };
const company = { type: 'COMPANY', companyName: expected.companyName };
const location = "Joe's Guns";

async function verify(work, expectedWork, expectedBlocked, job = expected.job) {
    let city = 'Aevum';
    const actions = [];
    const result = await prepare({
        getPlayer: () => ({ city, jobs: { [expected.companyName]: job } }),
        singularity: {
            getCurrentWork: () => work,
            stopAction: () => actions.push('stop'),
            travelToCity: destination => { city = destination; return actions.push('travel'); },
            goToLocation: place => actions.push(place),
        },
    }, 'Sector-12', location, false, expectedWork);
    assert.equal(result.blocked, expectedBlocked);
    assert.deepEqual(actions, expectedBlocked ? [] : ['travel', location]);
}

await verify(company, expected, undefined);
await verify(null, expected, 'background-company-changed');
await verify({ ...company, companyName: 'ECorp' }, expected, 'background-company-changed');
await verify(company, expected, 'background-company-changed', 'IT Manager');
await verify({ type: 'FACTION', factionName: 'The Syndicate' }, expected, 'background-company-changed');
await verify({ type: 'GRAFTING' }, expected, 'grafting');
await verify({ type: 'CLASS', classType: 'str' }, null, undefined);

const runnerStart = source.indexOf('async function runInfiltrationRunner(');
const runnerEnd = source.lastIndexOf('/**', start);
const run = runInNewContext(`${source.slice(runnerStart, runnerEnd)}; runInfiltrationRunner`, {
    getNsDataThroughFile: runHelper,
    currentLastNodeReset: 0,
    options: {},
    recordDemand: () => null,
    getFilePath: filename => filename,
    prepareInfiltrationLocation: prepare,
    infiltrationConsoleStatus: () => {},
    enforceBackgroundCombatPlan: () => {},
    shouldTreatGraftingAsBackground: () => false,
    inspectionPauseRemaining: () => 0,
    currentBitnode: 1,
});

async function verifyLaunch(nextWork, reason) {
    let work = company;
    let runs = 0;
    const result = await run({
        getPlayer: () => ({ city: 'Sector-12', jobs: { [expected.companyName]: expected.job } }),
        rm: () => {},
        run: () => ++runs,
        read: () => '{"success":true}',
        isRunning: () => false,
        singularity: {
            getCurrentWork: () => work,
            getCompanyRep: () => 87000,
            goToLocation: () => { work = nextWork; return true; },
        },
    }, 'Sector-12', location, null, true, true, null, expected);
    assert.equal(result.reason, reason);
    assert.equal(result.launched, !reason);
    assert.equal(runs, reason ? 0 : 1);
}

await verifyLaunch(company);
await verifyLaunch({ type: 'FACTION', factionName: 'The Syndicate' }, 'background-company-changed');
await verifyLaunch({ type: 'GRAFTING' }, 'grafting-active');
console.log('10 company infiltration navigation and launch checks passed');

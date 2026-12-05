import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

const source = readFileSync(new URL('../sleeve.js', import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '');
const gameCrimeStats = {
    Shoplift: { time: 2000, karma: 0.1, difficulty: 0.05,
        dexterity_success_weight: 1, agility_success_weight: 1 },
    Mug: { time: 4000, karma: 0.25, difficulty: 0.2, strength_success_weight: 1.5,
        defense_success_weight: 0.5, dexterity_success_weight: 1.5, agility_success_weight: 0.5 },
    Homicide: { time: 3000, karma: 3, difficulty: 1, strength_success_weight: 2,
        defense_success_weight: 2, dexterity_success_weight: 0.5, agility_success_weight: 0.5 },
};

async function nextAction({
    currentNode = 10, karma = -100, nodeCrimeRate = 1, canTrain = true, sing = false,
    combat = 75, skills = {}, crimeSuccess = 1.3, sync = 100, shock = 0, override = null,
    company = null, inBladeburner = false, plan = null, cash = 1e9,
} = {}) {
    const sleeve = {
        city: 'Sector-12', hp: { current: 100 }, sync, shock, mults: { crime_success: crimeSuccess },
        skills: { strength: combat, defense: combat, dexterity: combat, agility: combat,
            hacking: 1, charisma: 1, intelligence: 100, ...skills },
    };
    const player = { factions: [], jobs: { Bachman: 'Business Manager' }, money: cash };
    const ns = {
        heart: { break: () => karma },
        enums: {
            CityName: { Sector12: 'Sector-12' },
            UniversityClassType: { algorithms: 'Algorithms', leadership: 'Leadership' },
            LocationName: { Sector12PowerhouseGym: 'Powerhouse Gym', VolhavenZBInstituteOfTechnology: 'ZB Institute' },
        },
    };
    const context = createContext({
        ns, sleeve, player, currentNode, nodeCrimeRate, canTrain, sing, override, company, inBladeburner, plan,
        getNsDataThroughFile: async (_, command, __, [crime]) => {
            assert.equal(command, 'ns.singularity.getCrimeStats(ns.args[0])');
            assert.ok(gameCrimeStats[crime], `Missing v3.0.1 fixture for ${crime}`);
            return gameCrimeStats[crime];
        },
    });
    return await runInContext(`${source}
        options = {...Object.fromEntries(argsSchema), 'shock-recovery': 0, crime: override};
        ownedSourceFiles = sing ? {2: 1, 4: 1, 10: 1} : {2: 1, 10: 1};
        cachedCrimeStats = {};
        lastSleeveHp = [];
        lastSleeveShock = [];
        playerInGang = false;
        playerInBladeburner = inBladeburner;
        bladeburnerCityChaos = 0;
        bladeburnerContractCounts = bladeburnerContractChances = {};
        bladeburnerCooldown = [];
        followPlayerSleeve = company ? 0 : null;
        bitNodeCrimeSuccess = nodeCrimeRate;
        numSleeves = 1;
        const work = company ? {type: 'COMPANY', companyName: company} : {};
        pickSleeveTask(ns, player, work, {currentNode}, 0, sleeve, canTrain, 0, plan);
    `, context);
}

test('uses sleeve crime multipliers and both intelligence terms when checking gang readiness', async () => {
    const [label, , , status] = await nextAction();
    assert.equal(label, 'commit Homicide');
    assert.match(status, /chance 53\.67%/);
});

test('uses the BitNode crime penalty when checking gang readiness', async () => {
    const [label] = await nextAction({ currentNode: 14, nodeCrimeRate: 0.4, combat: 100, crimeSuccess: 1 });
    assert.equal(label, 'train strength (Powerhouse Gym)');
});

test('chooses higher expected karma per second when gang training is unavailable', async () => {
    const [label] = await nextAction({
        canTrain: false, combat: 1, crimeSuccess: 1,
        skills: { dexterity: 30, agility: 30, intelligence: 0 },
    });
    assert.equal(label, 'commit Shoplift');
});

test('uses the same expected-rate comparison for the short Syndicate karma gate', async () => {
    const [label] = await nextAction({
        karma: -20, sing: true, combat: 1, crimeSuccess: 1,
        skills: { dexterity: 30, agility: 30, intelligence: 0 },
    });
    assert.equal(label, 'commit Shoplift');
});

test('preserves synchronization, shock recovery, and explicit crime before the gang gate', async () => {
    assert.equal((await nextAction({ sync: 99 }))[0], 'synchronize');
    assert.equal((await nextAction({ shock: 98 }))[0], 'recover from shock');
    assert.equal((await nextAction({ override: 'Mug', canTrain: false }))[0], 'commit Mug');
});

test('hands sleeves back to company work and Bladeburner when the gang karma gate is met', async () => {
    assert.equal((await nextAction({ karma: -54000, canTrain: false, company: 'Bachman' }))[0],
        "work for company 'Bachman'");
    assert.equal((await nextAction({ karma: -54000, canTrain: false, inBladeburner: true }))[0],
        'Bladeburner Infiltrate Synthoids');
});

const planner = runInContext(source + '\nchooseGangProgression;', createContext({}));
const fixture = (level=34, shock=86, sync=100) => ({
    city: 'Sector-12', shock, sync,
    skills: { strength: level, defense: level, dexterity: level, agility: level,
        hacking: 1, charisma: 1, intelligence: 76 },
    mults: { crime_success: 1 },
});
const replay = { sleeves: Array.from({length:6}, () => fixture()), karma:-7878,
    cashBudget:3e9, node:{CrimeExpGain:1,CrimeSuccessRate:1} };
test('benchmark-like weak sleeves benefit from gym work after the legacy training cap', () => {
    const p = planner(replay);
    const baseline = p.alternatives.find(a => !a.recovery && !a.training);
    assert.equal(p.route,'gym-then-crime');
    assert.ok(p.etaSeconds < baseline.etaSeconds * .9);
    assert.ok(p.actions.every(a => a.startsWith('gym:')));
    assert.ok(p.firstBlock.sleeves.every(s => s.shock < 86));
    assert.ok(p.firstBlock.sleeves.every(s => s.combat[0] > 34 && s.combat[1] > 34));
    assert.equal(p.firstBlock.karmaGain,0);
});
test('near gang threshold, farm karma rather than train or recover', () => {
    assert.equal(planner({...replay,karma:-53990}).route,'crime');
});
test('does not schedule training without the cash or when training is disabled', () => {
    for (const inputs of [{cashBudget:0},{allowTraining:false}])
        assert.ok(planner({...replay,...inputs}).actions.every(a => !a.startsWith('gym:')));
});
test('very shocked fresh sleeves may recover first when that shortens the modeled route', () => {
    const p = planner({...replay,sleeves:Array.from({length:6},()=>fixture(1,97))});
    assert.equal(p.route,'recover+gym-then-crime');
    assert.ok(p.actions.every(a => a==='recover'));
});
test('respects forced shock threshold and synchronization', () => {
    const p=planner({...replay,sleeves:[fixture(34,98),fixture(34,80,90)],
        allowRecovery:false,allowTraining:false});
    assert.deepEqual(Array.from(p.actions),['recover','sync']);
});
test('gang plan bypasses generic training cap but checks the live reserve', async () => {
    const plan={actions:['gym:strength'],route:'gym-then-crime'};
    assert.equal((await nextAction({currentNode:3,canTrain:false,plan}))[0],
        'train strength (Powerhouse Gym)');
    assert.match((await nextAction({currentNode:3,canTrain:false,plan,cash:0}))[0], /^commit /);
});

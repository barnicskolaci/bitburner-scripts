import type { NS } from '@ns';
import { devConsole, formatMoney, getFilePath } from './helpers.js'
import { readDemand, recordDemand, chooseRewardLocation, inspectionPauseRemaining } from './infiltration-reward-policy.js';
import { infiltrationCombatFloor } from './progression-investment-policy.js';
const observed: Record<string, number | undefined> = {};

const argsSchema: [string, string | number | boolean | string[]][] = [
    ['max-infiltration-difficulty', 3.2],
    ['low-money-max-infiltration-difficulty', 2.5],
    ['travel-buffer', 200000],
    ['result-file', '/Temp/money-infiltration-result.txt'],
    ['interval', 1000],
    ['retry-interval', 100],
    ['run-once', false],
    ['stop-at-money', 0],
];

const cityTravelCost = 200000;
let lastMoneyInfiltrationConsoleStatus = "";

type MoneyInfiltrationOptions = Record<string, string | number | boolean | string[]>;
type InfiltrationDetails = ReturnType<NS['infiltration']['getInfiltration']>;
type MoneyInfiltrationReward = Readonly<Record<string, number | undefined>> & {
    tradeRep: number;
    sellCash: number;
    SoARep: number;
};
type InfiltrationTarget = Omit<InfiltrationDetails, 'reward'> & {
    reward: MoneyInfiltrationReward;
    marketPlan?: { waitMs?: number; nextReward?: number };
};
type MoneyTargetSummary = { company?: string; city?: string; sellCash: number; difficulty: number };
type RunnerResult = Record<string, unknown> & {
    success: boolean;
    reason: string;
    target?: MoneyTargetSummary;
    marketObservation?: unknown;
    marketStart?: number;
    quotedRep?: number;
    quotedCash?: number;
};

/** @param {NS} ns **/
export async function main(ns: NS): Promise<boolean | undefined> {
    const options = ns.flags(argsSchema);
    ns.disableLog('sleep');
    ns.disableLog('getPlayer');
    ns.disableLog('isRunning');
    ns.write(String(options['result-file']), JSON.stringify({ success: false, reason: 'started' }), 'w');

    do {
        await runMoneyInfiltrationOnce(ns, options);
        // Preserve the existing run-once return and retry cadence: the worker above returns a boolean,
        // while this dispatcher historically treated it as an object with a success field.
        if (options['run-once']) return undefined;
        if (shouldStopFarming(ns, options)) {
            ns.print(`INFO: Money infiltration reached --stop-at-money ${formatMoney(Number(options['stop-at-money']))}. Exiting.`);
            return true;
        }
        const delay = Number(options['retry-interval']);
        await ns.sleep(Math.max(0, Number.isFinite(delay) ? delay : 1000));
    } while (true);
}

async function runMoneyInfiltrationOnce(ns: NS, options: MoneyInfiltrationOptions): Promise<boolean> {
    if (inspectionPauseRemaining() > 0) { await ns.sleep(Math.min(5000, inspectionPauseRemaining())); return finish(ns, options, { success: false, reason: 'manual-inspection-pause' }); }
    if (ns.ps('home').some(process => process.filename == getFilePath('infiltration-runner.js') || process.filename == 'infiltration-runner.js'))
        return finish(ns, options, { success: false, reason: 'runner-already-active' });

    const player = ns.getPlayer();
    if (shouldStopFarming(ns, options))
        return finish(ns, options, { success: true, reason: 'stop-money-reached' });

    const target = pickBestCashInfiltration(ns, player, options);
    if (!target)
        return finish(ns, options, { success: false, reason: 'no-feasible-target' });
    if((target.marketPlan?.waitMs ?? 0)>0)await ns.sleep(target.marketPlan?.waitMs ?? 0);
    if(shouldStopFarming(ns,options))return finish(ns,options,{success:true,reason:"stop-money-reached"});
    if(target.marketPlan?.nextReward===0)return finish(ns,options,{success:false,reason:"market-recovery"});

    moneyInfiltrationConsoleStatus(`target ${target.location.name}@${target.location.city} ${formatMoney(target.reward.sellCash)}`);
    ns.print(`INFO: Money infiltration target ${target.location.name}@${target.location.city}, expected payout ~${formatMoney(target.marketPlan?.nextReward??target.reward.sellCash)}.`);
    if (!prepareCity(ns, target)) {
        moneyInfiltrationConsoleStatus(`travel-failed ${target.location.name}@${target.location.city}`, 'error');
        return finish(ns, options, { success: false, reason: 'travel-failed', target: summarizeTarget(target) });
    }

    const resultFile = `/Temp/money-infiltration-runner-${ns.pid}.txt`;
    if (ns.read(resultFile))
        ns.rm(resultFile);
    const runner = getFilePath('infiltration-runner.js');
    const started=Date.now();
    const pid = ns.run(runner, 1,
        '--city', target.location.city,
        '--company', target.location.name,
        '--cash',
        '--result-file', resultFile);
    if (!pid) {
        moneyInfiltrationConsoleStatus(`launch-failed ${target.location.name}@${target.location.city}`, 'error');
        return finish(ns, options, { success: false, reason: 'runner-launch-failed', target: summarizeTarget(target) });
    }

    while (ns.isRunning(pid))
        await ns.sleep(1000);

    const result = parseJson(ns.read(resultFile)) || { success: false, reason: 'missing-result' };
    const key=target.location.name,elapsed=Date.now()-started;
    if(result.success)observed[key]=observed[key]?observed[key]*.6+elapsed*.4:elapsed;
    result.marketObservation=await recordDemand(ns,ns.getResetInfo().lastNodeReset,target,result);
    await healIfNeeded(ns, target);
    return finish(ns, options, { ...result, target: summarizeTarget(target) });
}

function shouldStopFarming(ns: NS, options: MoneyInfiltrationOptions): boolean {
    const stopAtMoney = Number(options['stop-at-money']);
    return Number.isFinite(stopAtMoney) && stopAtMoney > 0 && Number(ns.getPlayer().money || 0) >= stopAtMoney;
}

function pickBestCashInfiltration(ns: NS, player: ReturnType<NS['getPlayer']>, options: MoneyInfiltrationOptions): InfiltrationTarget | null {
    const locations = ns.infiltration.getPossibleLocations();
    const details = locations
        .map(location => {
            try { return ns.infiltration.getInfiltration(location.name); }
            catch { return null; }
        })
        .filter((infiltration): infiltration is InfiltrationDetails => infiltration !== null && Boolean(infiltration.location) && (infiltration.reward?.sellCash || 0) > 0)
        .filter(infiltration => canReach(infiltration, player, options))
        .filter(infiltration => canHandleDifficulty(infiltration, player, getDifficultyCap(infiltration, player, options)));
    const rewardLocations: InfiltrationTarget[] = details.map(infiltration => {
        const reward: Record<string, number | undefined> = {};
        reward['tradeRep'] = infiltration.reward.tradeRep;
        reward['sellCash'] = infiltration.reward.sellCash;
        reward['SoARep'] = infiltration.reward.SoARep;
        return { ...infiltration, reward: {
            ...reward,
            tradeRep: infiltration.reward.tradeRep,
            sellCash: infiltration.reward.sellCash,
            SoARep: infiltration.reward.SoARep,
        } };
    });
    const stop=Number(options["stop-at-money"]);
    return chooseRewardLocation(rewardLocations,{mode:"sellCash",remaining:stop>player.money?stop-player.money:Infinity,
        currentCity:player.city,floors:readDemand(ns,ns.getResetInfo().lastNodeReset),
        runtime:(i: InfiltrationTarget)=>(observed[i.location.name]??(4000*i.maxClearanceLevel+2000*i.difficulty))+Number(options['interval']||1000)});
}

function prepareCity(ns: NS, target: InfiltrationTarget): boolean {
    const city = target.location?.city;
    if (!city) return false;
    const player = ns.getPlayer();
    if (player.city == city) return true;
    const cash = Number(player.money || 0);
    if (cash < cityTravelCost)
        return false;
    const travelled = ns.singularity.travelToCity(city);
    if (travelled)
        ns.print(`INFO: Travelled to ${city} for money infiltration at ${target.location.name}.`);
    return travelled;
}

function canReach(infiltration: InfiltrationDetails, player: ReturnType<NS['getPlayer']>, options: MoneyInfiltrationOptions): boolean {
    const city = infiltration.location?.city;
    if (!city || city == player.city) return true;
    return (player.money || 0) >= cityTravelCost + Number(options['travel-buffer'] || 0);
}

function getDifficultyCap(infiltration: InfiltrationDetails, player: ReturnType<NS['getPlayer']>, options: MoneyInfiltrationOptions): number {
    const city = infiltration.location?.city;
    if (!city || city == player.city)
        return Number(options['max-infiltration-difficulty']);
    return (player.money || 0) < cityTravelCost * 2 ?
        Math.min(Number(options['max-infiltration-difficulty']), Number(options['low-money-max-infiltration-difficulty'])) :
        Number(options['max-infiltration-difficulty']);
}

function canHandleDifficulty(infiltration: InfiltrationDetails, player: ReturnType<NS['getPlayer']>, targetDifficultyCap: number): boolean {
    if ((infiltration?.difficulty ?? Number.POSITIVE_INFINITY) < targetDifficultyCap) return true;
    return infiltrationCombatFloor(player.skills,infiltration.startingSecurityLevel,targetDifficultyCap)===0;
}

function getRequiredCombatStatForInfiltration(infiltration: InfiltrationDetails, player: ReturnType<NS['getPlayer']>, targetDifficultyCap: number): number {
    const startingSecurityLevel = infiltration?.startingSecurityLevel;
    if (!Number.isFinite(startingSecurityLevel)) return 0;
    const currentCharisma = player.skills?.charisma || 0;
    const intelligenceAdj = (player.skills?.intelligence || 0) / 1600;
    const requiredTotalStats = Math.max(0, Math.ceil(Math.pow(Math.max(0, (startingSecurityLevel - targetDifficultyCap - intelligenceAdj) * 250), 1 / 0.9)));
    return Math.max(0, Math.ceil((requiredTotalStats - currentCharisma) / 4));
}

async function healIfNeeded(ns: NS, target: InfiltrationTarget): Promise<void> {
    try {
        const player = ns.getPlayer();
        const currentHp = Number(player.hp?.current || 0);
        const maxHp = Number(player.hp?.max || 0);
        const missingHp = Math.max(0, maxHp - currentHp);
        const money = Number(player.money || 0);
        const cost = money < 0 ? 0 : Math.min(money * 0.1, missingHp * 100000);
        if (missingHp <= 0 || money < 0 || cost > money) return;
        ns.singularity.hospitalize();
        ns.print(`INFO: Healed after money infiltration at ${target.location.name}; estimated cost ${formatMoney(cost)}.`);
    } catch (error) {
        ns.print(`WARNING: Failed to heal after money infiltration: ${String(error)}`);
    }
}

function summarizeTarget(target: InfiltrationTarget): MoneyTargetSummary {
    return {
        company: target.location?.name,
        city: target.location?.city,
        sellCash: target.reward?.sellCash || 0,
        difficulty: target.difficulty,
    };
}

function finish(ns: NS, options: MoneyInfiltrationOptions, result: RunnerResult): boolean {
    ns.write(String(options['result-file']), JSON.stringify(result), 'w');
    if (result.success) {
        if (result.reason == 'stop-money-reached') {
            moneyInfiltrationConsoleStatus(`stop-money-reached`);
            ns.print(`INFO: Money infiltration stop money reached.`);
        } else {
            moneyInfiltrationConsoleStatus(`done ${result.target?.company || 'unknown'}@${result.target?.city || '?'}`);
            ns.print(`SUCCESS: Money infiltration completed at ${result.target?.company || 'unknown'} for cash.`);
        }
    } else if (!['runner-already-active'].includes(result.reason)) {
        const target = result.target;
        moneyInfiltrationConsoleStatus(`failed ${target?.company || 'unknown'}@${target?.city || '?'}: ${result.reason}`, 'error');
        ns.print(`INFO: Money infiltration skipped/failed: ${result.reason}.`);
    }
    return !!result.success;
}

function moneyInfiltrationConsoleStatus(message: string, method: string = 'log'): void {
    if (message == lastMoneyInfiltrationConsoleStatus) return;
    lastMoneyInfiltrationConsoleStatus = message;
    devConsole(method, `[money-infiltration] ${message}`);
}

function parseJson(raw: string): RunnerResult | null {
    try { return JSON.parse(raw); }
    catch { return null; }
}

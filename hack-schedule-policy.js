export function getDescendingThreadOrder(firstItem, firstThreads, secondItem, secondThreads) {
    return firstThreads > secondThreads ? [firstItem, secondItem] : [secondItem, firstItem];
}
export function getHackThreadsNeeded(percentageToSteal, percentageStolenPerHackThread) {
    return Math.floor(Number((percentageToSteal / percentageStolenPerHackThread).toPrecision(14)));
}
export function getGrowThreadsNeededAfterTheft(maxMoney, growthCoefficientCycles, serverGrowthPercentage, recoveryThreadPadding) {
    return Math.max(recoveryThreadPadding > 1 ? 2 : 1, Math.ceil(Number(Math.min(maxMoney, growthCoefficientCycles / serverGrowthPercentage * recoveryThreadPadding).toPrecision(14))));
}
export function getWeakenThreadsNeededAfterTheft(hackThreads, hackThreadHardening, weakenPotency, recoveryThreadPadding) {
    return Math.max(recoveryThreadPadding > 1 ? 2 : 1, Math.ceil(Number((hackThreads * hackThreadHardening
        / weakenPotency * recoveryThreadPadding).toPrecision(14))));
}
export function getWeakenThreadsNeededAfterGrowth(growThreads, growthThreadHardening, weakenPotency, recoveryThreadPadding) {
    return Math.max(recoveryThreadPadding > 1 ? 2 : 1, Math.ceil(Number((growThreads * growthThreadHardening
        / weakenPotency * recoveryThreadPadding).toPrecision(14))));
}
export function getFullStealGrowPlan(maxMoney, adjustedGrowthRate, serverGrowthPercentage, growthThreadHardening, weakenPotency) {
    const calcThreadsForGrow = (money) => Math.ceil(Number(((Math.log(1 / (money / maxMoney()))
        / Math.log(adjustedGrowthRate())) / serverGrowthPercentage()).toPrecision(14)));
    let stepSize = Math.floor(maxMoney() / 4);
    let injectThreads = stepSize;
    let growThreads = calcThreadsForGrow(injectThreads);
    for (let i = 0; i < 100 && stepSize > 0; i++) {
        if (injectThreads + growThreads > (injectThreads + stepSize) + calcThreadsForGrow(injectThreads + stepSize))
            injectThreads += stepSize;
        else if (injectThreads + growThreads > (injectThreads - stepSize) + calcThreadsForGrow(injectThreads - stepSize))
            injectThreads -= stepSize;
        growThreads = calcThreadsForGrow(injectThreads);
        stepSize = Math.floor(stepSize / 2);
    }
    const weakenThreads = Math.ceil(Number(((injectThreads + growThreads) * growthThreadHardening / weakenPotency()).toPrecision(14)));
    return { injectThreads, growThreads, weakenThreads };
}
export function scalePrepGrowAndWeakenThreads(growThreadsScheduled, weakenForGrowthThreadsNeeded, growThreadsAllowable) {
    const subscription = (growThreadsScheduled + weakenForGrowthThreadsNeeded) / growThreadsAllowable;
    let scaleFactor;
    if (subscription > 1) {
        scaleFactor = (growThreadsScheduled + weakenForGrowthThreadsNeeded + 1) / growThreadsAllowable;
        growThreadsScheduled = Math.floor(Number((growThreadsScheduled / scaleFactor).toPrecision(14)));
        weakenForGrowthThreadsNeeded = Math.ceil(Number((weakenForGrowthThreadsNeeded / scaleFactor).toPrecision(14)));
    }
    return { growThreadsScheduled, weakenForGrowthThreadsNeeded, scaleFactor };
}
export function getXpFarmTargetsByExp(servers, selectors) {
    return servers.filter((server) => selectors.hasRootOrCanCrack(server) && selectors.canHack(server) && selectors.shouldHack(server))
        .sort((a, b) => selectors.expPerSecond(b) - selectors.expPerSecond(a));
}
export function getBestXpFarmTarget(servers, selectors) {
    return getXpFarmTargetsByExp(servers, selectors)[0];
}
export function isViableMoneyTarget(server, moneyFocus, maxStealPercentage, shouldHack, percentageStolenPerHackThread) {
    return shouldHack(server) && (!moneyFocus || percentageStolenPerHackThread(server) <= maxStealPercentage);
}
function isPerformanceSnapshotOvershot(snapshot) {
    return !snapshot.canBeScheduled || snapshot.maxCompleteCycles < snapshot.optimalPacedCycles;
}
export function getHackThreadAdjustment(input) {
    const maxHackThreads = Math.max(1, Math.floor(Number((input.maxStealPercentage / input.percentPerHackThread).toPrecision(14))));
    if (isPerformanceSnapshotOvershot(input.snapshot))
        return -input.incrementalHackThreads;
    if (input.snapshot.maxCompleteCycles > input.snapshot.optimalPacedCycles &&
        input.lastPercentageToSteal < input.maxStealPercentage) {
        const hackThreadsToAdd = Math.min(input.incrementalHackThreads, maxHackThreads - input.currentHackThreads());
        if (hackThreadsToAdd <= 0)
            return 0;
        const comparisonSnapshot = input.snapshotWithAdditionalHackThreads(hackThreadsToAdd);
        return isPerformanceSnapshotOvershot(comparisonSnapshot) ? 0 : hackThreadsToAdd;
    }
    return 0;
}
export function getOptimalPacedCycles(options) {
    const conservativePacedCycles = Math.max(1, Math.floor(Number((options.timeToWeaken / options.cycleTimingDelay).toPrecision(14))) - 1);
    const moneyFocusPacedCycles = Math.max(options.moneyFocusMinBatches, Math.ceil(conservativePacedCycles * options.moneyFocusCycleWindowMultiplier));
    return Math.min(options.maxBatches, options.hybridRolling ? conservativePacedCycles : options.moneyFocus ? moneyFocusPacedCycles : conservativePacedCycles);
}
export function getHackPerformanceSnapshot(input) {
    const weaken1Cost = input.weakenThreadsAfterTheft * input.weakenRamCost;
    const weaken2Cost = input.weakenThreadsAfterGrowth * input.weakenRamCost;
    const growCost = input.growThreadsAfterTheft * input.growRamCost;
    const hackCost = input.hackThreads * input.hackRamCost;
    const jobs = (input.hackOnly ? [hackCost] : [weaken1Cost, weaken2Cost, growCost, hackCost]).sort((a, b) => b - a);
    const simulatedRemainingRam = input.listOfServersFreeRam.slice().sort((a, b) => b - a);
    let maxScheduled = -1;
    let canScheduleAnother = true;
    while (canScheduleAnother && maxScheduled++ <= input.maxBatches) {
        for (const job of jobs) {
            const freeSlot = simulatedRemainingRam.findIndex((ram) => ram >= job);
            if (freeSlot === -1)
                canScheduleAnother = false;
            else {
                const freeRam = simulatedRemainingRam[freeSlot];
                if (freeRam === undefined)
                    canScheduleAnother = false;
                else
                    simulatedRemainingRam[freeSlot] = freeRam - job;
            }
        }
    }
    return {
        percentageToSteal: input.percentageToSteal(),
        canBeScheduled: maxScheduled > 0,
        optimalPacedCycles: getOptimalPacedCycles({
            timeToWeaken: input.timeToWeaken,
            cycleTimingDelay: input.cycleTimingDelay,
            moneyFocus: input.moneyFocus,
            moneyFocusMinBatches: input.moneyFocusMinBatches,
            moneyFocusCycleWindowMultiplier: input.moneyFocusCycleWindowMultiplier,
            maxBatches: input.maxBatches,
            ...(input.hybridRolling === undefined ? {} : { hybridRolling: input.hybridRolling }),
        }),
        maxCompleteCycles: Math.max(maxScheduled - 1, 1),
    };
}
export function buildHackBatchTiming(fromDate, durations, cycleTimingDelay, hackOnly, absoluteHackEnd = null) {
    const delayInterval = cycleTimingDelay / 4;
    const { hackTime, weakenTime, growTime } = durations;
    const slowestTool = Math.max(hackTime, weakenTime, growTime);
    const t4SecondWeakenResolvesAt = new Date((absoluteHackEnd ?? fromDate.getTime() + slowestTool) + delayInterval * 3);
    const t4FireSecondWeakenAt = new Date(t4SecondWeakenResolvesAt.getTime() - weakenTime);
    const t3GrowResolvesAt = new Date(t4SecondWeakenResolvesAt.getTime() - delayInterval);
    const t3FireGrowAt = new Date(t3GrowResolvesAt.getTime() - growTime);
    const t2FirstWeakenResolvesAt = new Date(t3GrowResolvesAt.getTime() - delayInterval);
    const t2FireFirstWeakenAt = new Date(t2FirstWeakenResolvesAt.getTime() - weakenTime);
    const t1HackResolvesAt = new Date(t2FirstWeakenResolvesAt.getTime() - delayInterval);
    const t1FireHackAt = new Date(hackOnly ? fromDate.getTime() : t1HackResolvesAt.getTime() - hackTime);
    const lastThingThatFires = new Date(Math.max(t4FireSecondWeakenAt.getTime(), t3FireGrowAt.getTime(), t2FireFirstWeakenAt.getTime(), t1FireHackAt.getTime()));
    return {
        batchStart: fromDate,
        lastFire: lastThingThatFires,
        hackStart: t1FireHackAt,
        hackEnd: t1HackResolvesAt,
        firstWeakenStart: t2FireFirstWeakenAt,
        firstWeakenEnd: t2FirstWeakenResolvesAt,
        growStart: t3FireGrowAt,
        growEnd: t3GrowResolvesAt,
        secondWeakenStart: t4FireSecondWeakenAt,
        secondWeakenEnd: t4SecondWeakenResolvesAt,
    };
}
/** hack.js writes {ts, targeting} here every minute so daemon only boosts servers that are actually hacked. */
export const hackTargetsFile = "/Temp/hack-targets.txt";
/**
 * Choose the server to spend hashes on (Increase Maximum Money / Reduce Minimum Security).
 * Only servers hack.js targeted within `windowMs` qualify, best gainRate first; null when none did.
 * A targeted server whose gainRate is below `minShareOfBest` of the best candidate is not worth boosting
 * (BN9: after an install hack.js targeted only n00dles for 30+ min while the rest prepped, and every hash
 * went to n00dles max money for ~$50/s instead of being sold for ~$440k/s); null then too.
 * Without any target report (older hack.js), fall back to the overall best gainRate.
 */
export function pickHashBoostServer(candidates, recentTargets, now, windowMs = 15 * 60 * 1000, minShareOfBest = 0.1) {
    const best = (list) => list.reduce((top, t) => !top || t.gainRate > top.gainRate ? t : top, null);
    const overall = best(candidates);
    if (!recentTargets || recentTargets.size === 0)
        return overall;
    const pick = best(candidates.filter(t => {
        const seen = recentTargets.get(t.hostname);
        return seen !== undefined && now - seen <= windowMs;
    }));
    if (!pick || !overall)
        return null;
    return pick.gainRate >= minShareOfBest * overall.gainRate ? pick : null;
}

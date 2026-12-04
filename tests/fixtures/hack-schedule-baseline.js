export function getBaselineScheduleTiming(fromDate, currentTarget, cycleTimingDelay, hackOnly) {
    const delayInterval = cycleTimingDelay / 4;
    const hackTime = currentTarget.timeToHack();
    const weakenTime = currentTarget.timeToWeaken();
    const growTime = currentTarget.timeToGrow();
    const slowestTool = Math.max(hackTime, weakenTime, growTime);
    const t4_secondWeakenResolvesAt = new Date(fromDate.getTime() + slowestTool + delayInterval * 3);
    const t4_fireSecondWeakenAt = new Date(t4_secondWeakenResolvesAt.getTime() - weakenTime);
    const t3_growResolvesAt = new Date(t4_secondWeakenResolvesAt.getTime() - delayInterval);
    const t3_fireGrowAt = new Date(t3_growResolvesAt.getTime() - growTime);
    const t2_firstWeakenResolvesAt = new Date(t3_growResolvesAt.getTime() - delayInterval);
    const t2_fireFirstWeakenAt = new Date(t2_firstWeakenResolvesAt.getTime() - weakenTime);
    const t1_hackResolvesAt = new Date(t2_firstWeakenResolvesAt.getTime() - delayInterval);
    const t1_fireHackAt = new Date(hackOnly ? fromDate.getTime() : t1_hackResolvesAt.getTime() - hackTime);
    const lastThingThatFires = new Date(Math.max(
        t4_fireSecondWeakenAt.getTime(), t3_fireGrowAt.getTime(), t2_fireFirstWeakenAt.getTime(), t1_fireHackAt.getTime(),
    ));
    return {
        batchStart: fromDate,
        lastFire: lastThingThatFires,
        hackStart: t1_fireHackAt,
        hackEnd: t1_hackResolvesAt,
        firstWeakenStart: t2_fireFirstWeakenAt,
        firstWeakenEnd: t2_firstWeakenResolvesAt,
        growStart: t3_fireGrowAt,
        growEnd: t3_growResolvesAt,
        secondWeakenStart: t4_fireSecondWeakenAt,
        secondWeakenEnd: t4_secondWeakenResolvesAt,
    };
}

export function getBaselineOptimalPacedCycles(
    timeToWeaken, cycleTimingDelay, moneyFocus, moneyFocusMinBatches, moneyFocusCycleWindowMultiplier, maxBatches,
) {
    const conservativePacedCycles = Math.max(1, Math.floor((timeToWeaken / cycleTimingDelay).toPrecision(14)) - 1);
    const moneyFocusPacedCycles = Math.max(moneyFocusMinBatches, Math.ceil(conservativePacedCycles * moneyFocusCycleWindowMultiplier));
    return Math.min(maxBatches, moneyFocus ? moneyFocusPacedCycles : conservativePacedCycles);
}

export function getBaselinePerformanceSnapshot(input) {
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
            const freeSlot = simulatedRemainingRam.findIndex(ram => ram >= job);
            if (freeSlot === -1)
                canScheduleAnother = false;
            else
                simulatedRemainingRam[freeSlot] -= job;
        }
    }
    return {
        percentageToSteal: input.percentageToSteal,
        canBeScheduled: maxScheduled > 0,
        optimalPacedCycles: getBaselineOptimalPacedCycles(
            input.timeToWeaken, input.cycleTimingDelay, input.moneyFocus, input.moneyFocusMinBatches,
            input.moneyFocusCycleWindowMultiplier, input.maxBatches,
        ),
        maxCompleteCycles: Math.max(maxScheduled - 1, 1),
    };
}

export function getBaselineHackThreadAdjustment(input, snapshotWithHackThreads) {
    const lastP2steal = input.lastPercentageToSteal;
    const percentPerHackThread = input.percentPerHackThread;
    const maxHackThreads = Math.max(1, Math.floor((input.maxStealPercentage / percentPerHackThread).toPrecision(14)));
    const isOvershot = snapshot => !snapshot.canBeScheduled || snapshot.maxCompleteCycles < snapshot.optimalPacedCycles;
    if (isOvershot(input.snapshot)) {
        return -input.incrementalHackThreads;
    } else if (input.snapshot.maxCompleteCycles > input.snapshot.optimalPacedCycles && lastP2steal < input.maxStealPercentage) {
        const hackThreadsToAdd = Math.min(input.incrementalHackThreads, maxHackThreads - input.currentHackThreads);
        if (hackThreadsToAdd <= 0)
            return 0.00;
        const comparisonSnapshot = snapshotWithHackThreads(input.currentHackThreads + hackThreadsToAdd);
        return isOvershot(comparisonSnapshot) ? 0.00 : hackThreadsToAdd;
    }
    return 0.00;
}

export function getBaselineXpFarmTargets(servers) {
    return servers.filter(server => (server.hasRoot() || server.canCrack()) && server.canHack() && server.shouldHack())
        .sort((a, b) => b.getExpPerSecond() - a.getExpPerSecond());
}

export function getBaselineBestXpFarmTarget(servers) {
    return getBaselineXpFarmTargets(servers)[0];
}

export function getBaselineMoneyTargetViability(server, moneyFocus, maxStealPercentage) {
    return server.shouldHack() && (!moneyFocus || server.percentageStolenPerHackThread() <= maxStealPercentage);
}

export function getBaselinePrepGrowRecoveryPlan(growThreadsScheduled, weakenForGrowthThreadsNeeded, growThreadsAllowable) {
  const subscription = (growThreadsScheduled + weakenForGrowthThreadsNeeded) / growThreadsAllowable;
  let scaleFactor;
  if (subscription > 1) {
    scaleFactor = (growThreadsScheduled + weakenForGrowthThreadsNeeded + 1) / growThreadsAllowable;
    growThreadsScheduled = Math.floor((growThreadsScheduled / scaleFactor).toPrecision(14));
    weakenForGrowthThreadsNeeded = Math.ceil((weakenForGrowthThreadsNeeded / scaleFactor).toPrecision(14));
  }
  return { growThreadsScheduled, weakenForGrowthThreadsNeeded, scaleFactor };
}

export function getBaselineDescendingThreadOrder(firstItem, firstThreads, secondItem, secondThreads) {
  return firstThreads > secondThreads ? [firstItem, secondItem] : [secondItem, firstItem];
}

export function getBaselineFullStealGrowPlan(maxMoney, adjustedGrowthRate, serverGrowthPercentage, growthThreadHardening, weakenPotency) {
  const calcThreadsForGrow = money => Math.ceil(((Math.log(1 / (money / maxMoney)) / Math.log(adjustedGrowthRate))
    / serverGrowthPercentage).toPrecision(14));
  let stepSize = Math.floor(maxMoney / 4);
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
  const weakenThreads = Math.ceil(((injectThreads + growThreads) * growthThreadHardening / weakenPotency).toPrecision(14));
  return { injectThreads, growThreads, weakenThreads };
}

export function getBaselineHackThreadsNeeded(percentageToSteal, percentageStolenPerHackThread) {
  return Math.floor((percentageToSteal / percentageStolenPerHackThread).toPrecision(14));
}

export function getBaselineGrowThreadsNeededAfterTheft(maxMoney, growthCoefficientCycles, serverGrowthPercentage, recoveryThreadPadding) {
  return Math.max(recoveryThreadPadding > 1 ? 2 : 1, Math.ceil(Math.min(maxMoney,
    growthCoefficientCycles / serverGrowthPercentage * recoveryThreadPadding).toPrecision(14)));
}

export function getBaselineWeakenThreadsNeededAfterTheft(hackThreads, hackThreadHardening, weakenPotency, recoveryThreadPadding) {
  return Math.max(recoveryThreadPadding > 1 ? 2 : 1, Math.ceil((hackThreads * hackThreadHardening / weakenPotency * recoveryThreadPadding).toPrecision(14)));
}

export function getBaselineWeakenThreadsNeededAfterGrowth(growThreads, growthThreadHardening, weakenPotency, recoveryThreadPadding) {
  return Math.max(recoveryThreadPadding > 1 ? 2 : 1, Math.ceil((growThreads * growthThreadHardening / weakenPotency * recoveryThreadPadding).toPrecision(14)));
}

export interface HackBatchDurations {
  hackTime: number;
  weakenTime: number;
  growTime: number;
}

export interface HackBatchTiming {
  batchStart: Date;
  lastFire: Date;
  hackStart: Date;
  hackEnd: Date;
  firstWeakenStart: Date;
  firstWeakenEnd: Date;
  growStart: Date;
  growEnd: Date;
  secondWeakenStart: Date;
  secondWeakenEnd: Date;
}

export interface HackPacingOptions {
  timeToWeaken: number;
  cycleTimingDelay: number;
  moneyFocus: boolean;
  moneyFocusMinBatches: number;
  moneyFocusCycleWindowMultiplier: number;
  maxBatches: number;
  /** Rolling hybrid batches pace conservatively, ignoring the money-focus window. */
  hybridRolling?: boolean;
}

export interface HackPerformanceSnapshotInput extends HackPacingOptions {
  weakenThreadsAfterTheft: number;
  weakenThreadsAfterGrowth: number;
  growThreadsAfterTheft: number;
  hackThreads: number;
  weakenRamCost: number;
  growRamCost: number;
  hackRamCost: number;
  listOfServersFreeRam: readonly number[];
  hackOnly: boolean;
  percentageToSteal: () => number;
}

export interface HackPerformanceSnapshot {
  percentageToSteal: number;
  canBeScheduled: boolean;
  optimalPacedCycles: number;
  maxCompleteCycles: number;
}

export interface HackThreadAdjustmentInput {
  snapshot: HackPerformanceSnapshot;
  lastPercentageToSteal: number;
  percentPerHackThread: number;
  maxStealPercentage: number;
  incrementalHackThreads: number;
  currentHackThreads: () => number;
  snapshotWithAdditionalHackThreads: (additionalHackThreads: number) => HackPerformanceSnapshot;
}

export interface XpFarmTargetSelectors<T> {
  hasRootOrCanCrack: (server: T) => boolean;
  canHack: (server: T) => boolean;
  shouldHack: (server: T) => boolean;
  expPerSecond: (server: T) => number;
}

export interface PrepGrowRecoveryPlan {
  growThreadsScheduled: number;
  weakenForGrowthThreadsNeeded: number;
  scaleFactor: number | undefined;
}

export function getDescendingThreadOrder<T>(
  firstItem: T,
  firstThreads: number,
  secondItem: T,
  secondThreads: number,
): [T, T] {
  return firstThreads > secondThreads ? [firstItem, secondItem] : [secondItem, firstItem];
}

export interface FullStealGrowPlan {
  injectThreads: number;
  growThreads: number;
  weakenThreads: number;
}

export function getHackThreadsNeeded(percentageToSteal: number, percentageStolenPerHackThread: number): number {
  return Math.floor(Number((percentageToSteal / percentageStolenPerHackThread).toPrecision(14)));
}

export function getGrowThreadsNeededAfterTheft(
  maxMoney: number,
  growthCoefficientCycles: number,
  serverGrowthPercentage: number,
  recoveryThreadPadding: number,
): number {
  return Math.max(recoveryThreadPadding > 1 ? 2 : 1, Math.ceil(Number(Math.min(maxMoney,
    growthCoefficientCycles / serverGrowthPercentage * recoveryThreadPadding).toPrecision(14))));
}

export function getWeakenThreadsNeededAfterTheft(
  hackThreads: number,
  hackThreadHardening: number,
  weakenPotency: number,
  recoveryThreadPadding: number,
): number {
  return Math.max(recoveryThreadPadding > 1 ? 2 : 1, Math.ceil(Number((hackThreads * hackThreadHardening
    / weakenPotency * recoveryThreadPadding).toPrecision(14))));
}

export function getWeakenThreadsNeededAfterGrowth(
  growThreads: number,
  growthThreadHardening: number,
  weakenPotency: number,
  recoveryThreadPadding: number,
): number {
  return Math.max(recoveryThreadPadding > 1 ? 2 : 1, Math.ceil(Number((growThreads * growthThreadHardening
    / weakenPotency * recoveryThreadPadding).toPrecision(14))));
}

export function getFullStealGrowPlan(
  maxMoney: () => number,
  adjustedGrowthRate: () => number,
  serverGrowthPercentage: () => number,
  growthThreadHardening: number,
  weakenPotency: () => number,
): FullStealGrowPlan {
  const calcThreadsForGrow = (money: number): number => Math.ceil(Number(((Math.log(1 / (money / maxMoney()))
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

export function scalePrepGrowAndWeakenThreads(
  growThreadsScheduled: number,
  weakenForGrowthThreadsNeeded: number,
  growThreadsAllowable: number,
): PrepGrowRecoveryPlan {
  const subscription = (growThreadsScheduled + weakenForGrowthThreadsNeeded) / growThreadsAllowable;
  let scaleFactor: number | undefined;
  if (subscription > 1) {
    scaleFactor = (growThreadsScheduled + weakenForGrowthThreadsNeeded + 1) / growThreadsAllowable;
    growThreadsScheduled = Math.floor(Number((growThreadsScheduled / scaleFactor).toPrecision(14)));
    weakenForGrowthThreadsNeeded = Math.ceil(Number((weakenForGrowthThreadsNeeded / scaleFactor).toPrecision(14)));
  }
  return { growThreadsScheduled, weakenForGrowthThreadsNeeded, scaleFactor };
}

export function getXpFarmTargetsByExp<T>(
  servers: readonly T[],
  selectors: XpFarmTargetSelectors<T>,
): T[] {
  return servers.filter((server) => selectors.hasRootOrCanCrack(server) && selectors.canHack(server) && selectors.shouldHack(server))
    .sort((a, b) => selectors.expPerSecond(b) - selectors.expPerSecond(a));
}

export function getBestXpFarmTarget<T>(
  servers: readonly T[],
  selectors: XpFarmTargetSelectors<T>,
): T | undefined {
  return getXpFarmTargetsByExp(servers, selectors)[0];
}

export function isViableMoneyTarget<T>(
  server: T,
  moneyFocus: boolean,
  maxStealPercentage: number,
  shouldHack: (server: T) => boolean,
  percentageStolenPerHackThread: (server: T) => number,
): boolean {
  return shouldHack(server) && (!moneyFocus || percentageStolenPerHackThread(server) <= maxStealPercentage);
}

function isPerformanceSnapshotOvershot(snapshot: HackPerformanceSnapshot): boolean {
  return !snapshot.canBeScheduled || snapshot.maxCompleteCycles < snapshot.optimalPacedCycles;
}

export function getHackThreadAdjustment(input: HackThreadAdjustmentInput): number {
  const maxHackThreads = Math.max(
    1,
    Math.floor(Number((input.maxStealPercentage / input.percentPerHackThread).toPrecision(14))),
  );
  if (isPerformanceSnapshotOvershot(input.snapshot)) return -input.incrementalHackThreads;
  if (input.snapshot.maxCompleteCycles > input.snapshot.optimalPacedCycles &&
      input.lastPercentageToSteal < input.maxStealPercentage) {
    const hackThreadsToAdd = Math.min(
      input.incrementalHackThreads,
      maxHackThreads - input.currentHackThreads(),
    );
    if (hackThreadsToAdd <= 0) return 0;
    const comparisonSnapshot = input.snapshotWithAdditionalHackThreads(hackThreadsToAdd);
    return isPerformanceSnapshotOvershot(comparisonSnapshot) ? 0 : hackThreadsToAdd;
  }
  return 0;
}

export function getOptimalPacedCycles(options: HackPacingOptions): number {
  const conservativePacedCycles = Math.max(
    1,
    Math.floor(Number((options.timeToWeaken / options.cycleTimingDelay).toPrecision(14))) - 1,
  );
  const moneyFocusPacedCycles = Math.max(
    options.moneyFocusMinBatches,
    Math.ceil(conservativePacedCycles * options.moneyFocusCycleWindowMultiplier),
  );
  return Math.min(options.maxBatches,
    options.hybridRolling ? conservativePacedCycles : options.moneyFocus ? moneyFocusPacedCycles : conservativePacedCycles);
}

export function getHackPerformanceSnapshot(input: HackPerformanceSnapshotInput): HackPerformanceSnapshot {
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
      if (freeSlot === -1) canScheduleAnother = false;
      else {
        const freeRam = simulatedRemainingRam[freeSlot];
        if (freeRam === undefined) canScheduleAnother = false;
        else simulatedRemainingRam[freeSlot] = freeRam - job;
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

export function buildHackBatchTiming(
  fromDate: Date,
  durations: HackBatchDurations,
  cycleTimingDelay: number,
  hackOnly: boolean,
  absoluteHackEnd: number | null = null,
): HackBatchTiming {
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
  const lastThingThatFires = new Date(Math.max(
    t4FireSecondWeakenAt.getTime(), t3FireGrowAt.getTime(), t2FireFirstWeakenAt.getTime(), t1FireHackAt.getTime(),
  ));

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

export interface HashBoostCandidate { hostname: string; gainRate: number; }

/**
 * Choose the server to spend hashes on (Increase Maximum Money / Reduce Minimum Security).
 * Only servers hack.js targeted within `windowMs` qualify, best gainRate first; null when none did.
 * A targeted server whose gainRate is below `minShareOfBest` of the best candidate is not worth boosting
 * (BN9: after an install hack.js targeted only n00dles for 30+ min while the rest prepped, and every hash
 * went to n00dles max money for ~$50/s instead of being sold for ~$440k/s); null then too.
 * Without any target report (older hack.js), fall back to the overall best gainRate.
 */
export function pickHashBoostServer<T extends HashBoostCandidate>(candidates: T[],
        recentTargets: ReadonlyMap<string, number> | null, now: number, windowMs = 15 * 60 * 1000,
        minShareOfBest = 0.1): T | null {
    const best = (list: T[]) => list.reduce<T | null>((top, t) => !top || t.gainRate > top.gainRate ? t : top, null);
    const overall = best(candidates);
    if (!recentTargets || recentTargets.size === 0) return overall;
    const pick = best(candidates.filter(t => {
        const seen = recentTargets.get(t.hostname);
        return seen !== undefined && now - seen <= windowMs;
    }));
    if (!pick || !overall) return null;
    return pick.gainRate >= minShareOfBest * overall.gainRate ? pick : null;
}

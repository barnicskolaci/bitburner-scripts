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

export function buildHackBatchTiming(
  fromDate: Date,
  durations: HackBatchDurations,
  cycleTimingDelay: number,
  hackOnly: boolean,
): HackBatchTiming {
  const delayInterval = cycleTimingDelay / 4;
  const { hackTime, weakenTime, growTime } = durations;
  const slowestTool = Math.max(hackTime, weakenTime, growTime);
  const t4SecondWeakenResolvesAt = new Date(fromDate.getTime() + slowestTool + delayInterval * 3);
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

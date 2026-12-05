// Faction work rep rate from the game's own formula instead of timed probes.
// In 3.0.2 FactionWork.getReputationRate() = formulas.work.factionGains(player, type, favor).reputation * focusPenalty,
// applied once per 200 ms cycle, so rep/s = 5 * that. Approach after aebabis/bitburner-os lib/aug-select.ts (Unlicense).
export const cyclesPerSecond = 5;
export const unfocusedPenalty = 0.8;

export interface FactionWorkRate { bestWork: string; bestRepRate: number }

/** focusPenalty: 1 when focused or Neuroreceptor Management Implant is installed, otherwise 0.8. */
export function focusPenaltyFor(hasFocusPenalty: boolean, focused: boolean): number {
    return hasFocusPenalty && !focused ? unfocusedPenalty : 1;
}

/** Best work type by rep/s, given factionGains(...).reputation per cycle for each offered work type. */
export function bestFactionWorkRate(perCycleRep: Record<string, unknown> | null | undefined, focusPenalty: number): FactionWorkRate | null {
    let best: FactionWorkRate | null = null;
    for (const [work, rep] of Object.entries(perCycleRep ?? {})) {
        const rate = cyclesPerSecond * Number(rep) * focusPenalty;
        if (Number.isFinite(rate) && rate > 0 && (!best || rate > best.bestRepRate)) best = { bestWork: work, bestRepRate: rate };
    }
    return best;
}

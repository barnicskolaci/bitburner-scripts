/** Launch budget for the one Joe's Guns cash infiltration that bootstraps the casino stake.
 *
 * The runner reports some failures as "retryable" (launching, started, timeout, go-to-location-failed, ...).
 * Every autopilot restart re-reads that result and relaunches, so a runner that keeps dying with a retryable
 * reason used to loop forever: autopilot handed off, the runner failed, nothing else ran, and the guardian
 * restarted autopilot into the same handoff (BN6.1 start, 2026-12-08 13:48-14:15, $1262 for 27 min).
 * Cap the launches per reset; after that, autopilot runs normal pre-casino automation instead. */

export const maxPreCasinoInfiltrationLaunches = 3;

export interface PreCasinoAttemptRecord {
    marker: string;
    launches: number;
}

export interface PreCasinoLaunchDecision {
    launch: boolean;
    record: PreCasinoAttemptRecord;
    reason: 'new-reset' | 'retryable' | 'launch-budget-exhausted' | 'ended';
}

export function parsePreCasinoAttemptRecord(raw: string): PreCasinoAttemptRecord | null {
    try {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null) return null;
        const record = parsed as Record<string, unknown>;
        if (typeof record['marker'] !== 'string') return null;
        const launches = Number(record['launches']);
        return { marker: record['marker'], launches: Number.isFinite(launches) && launches > 0 ? Math.floor(launches) : 0 };
    } catch {
        return null;
    }
}

/** Decide whether to (re)launch the pre-casino infiltration for this reset.
 * @param marker the current reset's marker (lastAugReset:Joe's Guns:cash)
 * @param storedMarker the marker last written to the pre-casino marker file
 * @param stored the launch count record for the marker, if any
 * @param retryable whether the runner's last result is retryable */
export function decidePreCasinoInfiltrationLaunch(marker: string, storedMarker: string,
    stored: PreCasinoAttemptRecord | null, retryable: boolean,
    maxLaunches = maxPreCasinoInfiltrationLaunches): PreCasinoLaunchDecision {
    const previousLaunches = stored && stored.marker === marker ? stored.launches : 0;
    if (storedMarker !== marker)
        return { launch: true, record: { marker, launches: previousLaunches + 1 }, reason: 'new-reset' };
    if (!retryable)
        return { launch: false, record: { marker, launches: previousLaunches }, reason: 'ended' };
    // A marker without a launch record means the launch predates this budget: count it as one.
    const launches = Math.max(previousLaunches, 1);
    if (launches >= maxLaunches)
        return { launch: false, record: { marker, launches }, reason: 'launch-budget-exhausted' };
    return { launch: true, record: { marker, launches: launches + 1 }, reason: 'retryable' };
}

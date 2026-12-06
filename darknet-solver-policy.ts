/**
 * Pure darknet password solvers. Each solver talks to the server only through a `probe` callback, so the
 * same code runs in game (darknet-worker.ts wraps ns.dnet.authenticate + heartbleed) and in tests (a
 * simulator of the game's checkPassword feedback, see tests/darknet-solver-policy.tests.js).
 *
 * Feedback formats follow bitburner-src src/DarkNet/effects/authentication.ts (dev branch, 2026-12).
 */

export type ProbeStatus = "success" | "fail" | "unavailable" | "error";
export interface ProbeResult {
    status: ProbeStatus;
    /** The `data` field of the server's failure response, when it could be read from the logs. */
    data?: string | undefined;
    message?: string | undefined;
}
export type Probe = (guess: string) => Promise<ProbeResult>;

/** What a solver ended with: the password, or null with a short reason. */
export interface SolveOutcome {
    password: string | null;
    attempts: number;
    reason?: string | undefined;
}

const NUMERIC = "0123456789";
const ALPHABETIC = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function charsetForFormat(format: string): string | null {
    if (format === "numeric") return NUMERIC;
    if (format === "alphabetic") return ALPHABETIC;
    if (format === "alphanumeric") return NUMERIC + ALPHABETIC;
    return null;
}

/** Wraps a probe to count attempts and stop on success/unavailable. */
class Session {
    attempts = 0;
    password: string | null = null;
    stopped: string | null = null;
    constructor(private readonly probe: Probe, private readonly maxAttempts: number) { }

    /** Returns the failure data, or null when the solver must stop (success, unavailable, budget, no feedback). */
    async ask(guess: string): Promise<ProbeResult | null> {
        if (this.password != null || this.stopped) return null;
        if (this.attempts >= this.maxAttempts) {
            this.stopped = `attempt budget ${this.maxAttempts} used`;
            return null;
        }
        this.attempts++;
        const result = await this.probe(guess);
        if (result.status === "success") {
            this.password = guess;
            return null;
        }
        if (result.status === "unavailable") {
            this.stopped = "server unavailable";
            return null;
        }
        return result;
    }

    /** Like ask(), but also stops when the failure feedback could not be read. */
    async askData(guess: string): Promise<string | null> {
        const result = await this.ask(guess);
        if (!result) return null;
        if (typeof result.data !== "string") {
            this.stopped = `no feedback for '${guess}' (status ${result.status})`;
            return null;
        }
        return result.data;
    }

    outcome(reason?: string): SolveOutcome {
        return { password: this.password, attempts: this.attempts, reason: this.password != null ? undefined : (this.stopped ?? reason) };
    }
}

// ---------------------------------------------------------------------------------------------------------------
// Static candidate helpers
// ---------------------------------------------------------------------------------------------------------------

/** Dictionary entries that can be the password, given the server's reported length/format. Falls back to all. */
export function filterDictionary(words: readonly string[], passwordLength: number, format: string): string[] {
    const filtered = words.filter(word =>
        (!(passwordLength > 0) || word.length === passwordLength) && matchesFormat(word, format));
    return filtered.length > 0 ? filtered : [...words];
}

function matchesFormat(word: string, format: string): boolean {
    if (format === "numeric") return /^\d+$/.test(word);
    if (format === "alphabetic") return /^[A-Za-z]+$/.test(word);
    if (format === "alphanumeric") return /^[0-9A-Za-z]+$/.test(word);
    return true;
}

/** Distinct permutations of `chars`, skipping leading zeros for multi-digit numbers (the game strips them). */
export function uniqueNumericPermutations(chars: string, limit = Number.POSITIVE_INFINITY): string[] {
    const sorted = [...chars].sort();
    const results: string[] = [];
    const used = Array<boolean>(sorted.length).fill(false);
    const current: string[] = [];
    const visit = (): boolean => {
        if (results.length >= limit) return false;
        if (current.length === sorted.length) {
            results.push(current.join(""));
            return true;
        }
        for (let i = 0; i < sorted.length; i++) {
            if (used[i]) continue;
            if (i > 0 && sorted[i] === sorted[i - 1] && !used[i - 1]) continue;
            if (current.length === 0 && sorted.length > 1 && sorted[i] === "0") continue;
            used[i] = true;
            current.push(sorted[i] ?? "");
            const keepGoing = visit();
            current.pop();
            used[i] = false;
            if (!keepGoing) return false;
        }
        return true;
    };
    visit();
    return results;
}

/** Inclusive range of numbers with exactly `length` digits (no leading zeros). */
export function numericRangeForLength(length: number): [number, number] {
    const digits = Math.max(1, Math.floor(length) || 1);
    return [digits === 1 ? 0 : 10 ** (digits - 1), 10 ** digits - 1];
}

// ---------------------------------------------------------------------------------------------------------------
// Binary searches: AccountsManager_4.2 ("Higher"/"Lower") and BellaCuore ranges ("PARUM BREVIS"/"ALTUS NIMIS")
// ---------------------------------------------------------------------------------------------------------------

/**
 * Binary search on an integer range. `tooHigh(data)` returns true when the feedback says the guess is above the
 * password, false when below, null when the feedback is unrecognised.
 */
export async function solveBinarySearch(probe: Probe, low: number, high: number,
    tooHigh: (data: string) => boolean | null, maxAttempts = 80): Promise<SolveOutcome> {
    const session = new Session(probe, maxAttempts);
    let lo = Math.ceil(low);
    let hi = Math.floor(high);
    while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const data = await session.askData(String(mid));
        if (data == null) return session.outcome();
        const above = tooHigh(data);
        if (above == null) return session.outcome(`unrecognised feedback '${data}'`);
        if (above) hi = mid - 1;
        else lo = mid + 1;
    }
    return session.outcome("range exhausted");
}

export function guessNumberTooHigh(data: string): boolean | null {
    const value = data.trim().toLowerCase();
    if (value === "lower") return true;
    if (value === "higher") return false;
    return null;
}

export function romanTooHigh(data: string): boolean | null {
    const value = data.trim().toUpperCase();
    if (value === "ALTUS NIMIS") return true;
    if (value === "PARUM BREVIS") return false;
    return null;
}

/** AccountsManager_4.2: password is a number with `passwordLength` digits; feedback "Higher" / "Lower". */
export async function solveGuessNumber(probe: Probe, passwordLength: number): Promise<SolveOutcome> {
    const [low, high] = numericRangeForLength(passwordLength);
    return solveBinarySearch(probe, low, high, guessNumberTooHigh);
}

// ---------------------------------------------------------------------------------------------------------------
// DeepGreen (Mastermind): data "exact,misplaced"
// ---------------------------------------------------------------------------------------------------------------

export function parseMastermindData(data: string): { exact: number; misplaced: number } | null {
    const match = data.trim().match(/^(\d+)\s*,\s*(\d+)$/);
    if (!match) return null;
    return { exact: Number(match[1]), misplaced: Number(match[2]) };
}

export async function solveMastermind(probe: Probe, passwordLength: number, charset: string, maxAttempts = 400): Promise<SolveOutcome> {
    const length = Math.max(1, Math.floor(passwordLength) || 1);
    const session = new Session(probe, maxAttempts);

    // Phase 1: how many of each symbol. Guessing c repeated gives exact = occurrences of c.
    const counts = new Map<string, number>();
    let known = 0;
    let absent: string | null = null;
    const symbols = [...charset];
    for (let index = 0; index < symbols.length && known < length; index++) {
        const symbol = symbols[index] ?? "";
        const remainingSymbols = symbols.length - index;
        if (remainingSymbols === 1) {
            counts.set(symbol, length - known);
            known = length;
            break;
        }
        const data = await session.askData(symbol.repeat(length));
        if (data == null) return session.outcome();
        const feedback = parseMastermindData(data);
        if (!feedback) return session.outcome(`unrecognised feedback '${data}'`);
        if (feedback.exact > 0) {
            counts.set(symbol, feedback.exact);
            known += feedback.exact;
        } else absent ??= symbol;
    }
    if (known !== length) return session.outcome("symbol counts do not add up");

    // Phase 2: positions. Guess "c at i, filler f everywhere else": exact = [pw[i] = c] + count(f) - [pw[i] = f],
    // so exact - count(f) is +1 when position i is c, -1 when it is the filler, 0 otherwise. The filler can be any
    // symbol: one absent from the password, or else the most frequent one.
    const remaining = new Map(counts);
    const filler = absent ?? symbols.find(symbol => !counts.has(symbol))
        ?? [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    const fillerCount = counts.get(filler) ?? 0;
    const solved: (string | null)[] = Array(length).fill(null);
    const assign = (position: number, symbol: string) => {
        solved[position] = symbol;
        remaining.set(symbol, (remaining.get(symbol) ?? 0) - 1);
    };
    const openPositions = () => solved.flatMap((value, position) => value == null ? [position] : []);
    const typesLeft = () => [...remaining.entries()].filter(([, count]) => count > 0).map(([symbol]) => symbol);
    const order = [...counts.entries()].filter(([symbol]) => symbol !== filler).sort((a, b) => b[1] - a[1]).map(([symbol]) => symbol);
    for (const symbol of order) {
        for (const position of openPositions()) {
            const left = typesLeft();
            if (left.length <= 1) break;
            const needed = remaining.get(symbol) ?? 0;
            if (needed <= 0) break;
            const laterOpen = openPositions().filter(other => other >= position);
            if (laterOpen.length === needed && left.length === 1) break;
            const guess = solved.map((_, other) => other === position ? symbol : filler).join("");
            const data = await session.askData(guess);
            if (data == null) return session.outcome();
            const feedback = parseMastermindData(data);
            if (!feedback) return session.outcome(`unrecognised feedback '${data}'`);
            const delta = feedback.exact - fillerCount;
            if (delta === 1) assign(position, symbol);
            else if (delta === -1) assign(position, filler);
        }
        if (typesLeft().length <= 1) break;
    }
    const last = typesLeft();
    if (last.length === 1) for (const position of openPositions()) assign(position, last[0] ?? "");
    if (solved.some(value => value == null)) return session.outcome("positions left unresolved");
    await session.ask(solved.join(""));
    return session.outcome("solved positions were rejected");
}


// ---------------------------------------------------------------------------------------------------------------
// PHP 5.4: hint/data = sorted digits; for passwords of 5+ digits the data adds "; RMS Deviation:x.xxx"
// ---------------------------------------------------------------------------------------------------------------

export function parseRmsDeviation(data: string): number | null {
    const match = data.match(/RMS Deviation:\s*(-?\d+(?:\.\d+)?)/i);
    return match ? Number(match[1]) : null;
}

export async function solveSortedEcho(probe: Probe, sortedDigits: string, maxAttempts = 400): Promise<SolveOutcome> {
    const session = new Session(probe, maxAttempts);
    let candidates = uniqueNumericPermutations(sortedDigits);
    while (candidates.length > 0) {
        const guess = candidates[0] ?? "";
        const result = await session.ask(guess);
        if (!result) return session.outcome();
        const rms = typeof result.data === "string" ? parseRmsDeviation(result.data) : null;
        if (rms == null) {
            // Short passwords give no deviation feedback: just walk the remaining permutations.
            candidates = candidates.slice(1);
            continue;
        }
        const n = guess.length;
        candidates = candidates.slice(1).filter(candidate => {
            let squared = 0;
            for (let i = 0; i < n; i++) squared += (Number(candidate[i]) - Number(guess[i])) ** 2;
            return Math.abs(Math.sqrt(squared / n) - rms) < 0.0015;
        });
    }
    return session.outcome("no permutation left");
}

// ---------------------------------------------------------------------------------------------------------------
// BigMo%od: guess n, data = (P % n) % (((n - 1) % 32) + 1). For n <= 32 that is simply P % n.
// ---------------------------------------------------------------------------------------------------------------

const TRIPLE_MODULI = [32, 27, 25, 7, 11, 13, 17, 19, 23, 29, 31];

export async function solveTripleModulo(probe: Probe, passwordLength: number, maxAttempts = 200): Promise<SolveOutcome> {
    const session = new Session(probe, maxAttempts);
    const [low, high] = numericRangeForLength(passwordLength);
    let residue = 0n;
    let modulus = 1n;
    for (const n of TRIPLE_MODULI) {
        if (modulus > BigInt(high)) break;
        const data = await session.askData(String(n));
        if (data == null) return session.outcome();
        const remainder = Number(data.trim());
        if (!Number.isInteger(remainder) || remainder < 0 || remainder >= n) return session.outcome(`unrecognised feedback '${data}'`);
        [residue, modulus] = combineCrt(residue, modulus, BigInt(remainder), BigInt(n));
    }
    // Every password with this residue in the length's range.
    const lowBig = BigInt(low);
    let candidate = residue + ((lowBig - residue + modulus - 1n) / modulus) * modulus;
    if (candidate < lowBig) candidate += modulus;
    for (; candidate <= BigInt(high); candidate += modulus) {
        if (!(await session.ask(candidate.toString()))) return session.outcome();
    }
    return session.outcome("no candidate matched the residues");
}

/** x ≡ r1 (mod m1), x ≡ r2 (mod m2), with coprime moduli. */
export function combineCrt(r1: bigint, m1: bigint, r2: bigint, m2: bigint): [bigint, bigint] {
    const inverse = modInverse(m1 % m2, m2);
    const k = (((r2 - r1) % m2 + m2) % m2 * inverse) % m2;
    return [r1 + m1 * k, m1 * m2];
}

function modInverse(a: bigint, m: bigint): bigint {
    if (m === 1n) return 0n;
    let [oldR, r] = [((a % m) + m) % m, m];
    let [oldS, s] = [1n, 0n];
    while (r !== 0n) {
        const q = oldR / r;
        [oldR, r] = [r, oldR - q * r];
        [oldS, s] = [s, oldS - q * s];
    }
    return ((oldS % m) + m) % m;
}

// ---------------------------------------------------------------------------------------------------------------
// KingOfTheHill: data = altitude. Hills are Gaussians h*exp(-((x-c)/w)^2) with w = 10^max(L-2,0)+1, the highest
// (10000) at the password, side hills every ~3w with heights ~10000-2600|k|. Two probes at x±δ locate the centre
// of the hill that dominates around x: c = x + w²·(ln a(x+δ) − ln a(x−δ)) / (4δ).
// ---------------------------------------------------------------------------------------------------------------

export function kingOfTheHillWidth(passwordLength: number): number {
    return 10 ** Math.max(Math.floor(passwordLength) - 2, 0) + 1;
}

export async function solveKingOfTheHill(probe: Probe, passwordLength: number, maxAttempts = 250): Promise<SolveOutcome> {
    const session = new Session(probe, maxAttempts);
    const [low, high] = numericRangeForLength(passwordLength);
    const width = kingOfTheHillWidth(passwordLength);
    const tried = new Map<number, number>();
    const clamp = (x: number) => Math.min(high, Math.max(low, Math.round(x)));
    const altitude = async (x: number): Promise<number | null> => {
        const point = clamp(x);
        const cached = tried.get(point);
        if (cached != null) return cached;
        const data = await session.askData(String(point));
        if (data == null) return null;
        const value = Number(data);
        if (!Number.isFinite(value)) {
            session.stopped = `unrecognised feedback '${data}'`;
            return null;
        }
        tried.set(point, value);
        return value;
    };

    // Small ranges: walk them.
    if (high - low <= 120) {
        for (let x = low; x <= high; x++) if ((await altitude(x)) == null) return session.outcome();
        return session.outcome("no number in range was accepted");
    }

    const delta = Math.max(1, Math.round(width / 2));
    /** Fits the dominant hill around x. Returns its centre and height, or null when altitudes are unusable. */
    const fit = async (x: number): Promise<{ centre: number; height: number } | null> => {
        const base = clamp(x);
        const left = clamp(base - delta);
        const right = clamp(base + delta);
        if (right === left) return { centre: NaN, height: 0 };
        const a1 = await altitude(left);
        if (a1 == null) return null;
        const a2 = await altitude(right);
        if (a2 == null) return null;
        if (!(a1 > 0) || !(a2 > 0)) return { centre: NaN, height: 0 };
        const centre = (left + right) / 2 + (width ** 2) * (Math.log(a2) - Math.log(a1)) / (2 * (right - left));
        const mid = (left + right) / 2;
        const height = Math.sqrt(a1 * a2) * Math.exp(((mid - centre) / width) ** 2 + ((right - left) / 2 / width) ** 2);
        return { centre, height };
    };

    /**
     * Near the password (within 3%) the altitude is exactly 10000·exp(-((x-P)/w)²), so |x - P| = w·√ln(10000/A).
     * Try both sides and keep the higher one; side hills only nudge the first estimate. Returns null when the solver
     * must stop (solved, or the probe failed), otherwise the peak it ended on.
     */
    const refineOnMainHill = async (start: number): Promise<{ x: number; altitude: number } | null> => {
        let x = clamp(start);
        let a: number | null = 0;
        for (let round = 0; round < 8; round++) {
            a = await altitude(x);
            if (a == null) return null;
            if (!(a > 0)) return { x, altitude: a };
            const distance = width * Math.sqrt(Math.max(0, Math.log(10000 / a)));
            let best = x;
            let bestAltitude = a;
            for (const candidate of [clamp(x - distance), clamp(x + distance)]) {
                const value = await altitude(candidate);
                if (value == null) return null;
                if (value > bestAltitude) {
                    best = candidate;
                    bestAltitude = value;
                }
            }
            if (best === x) {
                for (const candidate of [x - 1, x + 1]) if ((await altitude(candidate)) == null) return null;
                return { x, altitude: a };
            }
            x = best;
        }
        return { x, altitude: a ?? 0 };
    };
    const queueMainHillCandidates = (centre: number, height: number) => {
        // A side hill: the main one is about 3w per 2600 m of missing height away, on either side.
        const steps = Math.max(1, Math.round((10000 - height) / 2600));
        for (const next of [centre - 3 * width * steps, centre + 3 * width * steps]) {
            if (queued.has(clamp(next))) continue;
            queued.add(clamp(next));
            queue.unshift(next);
        }
    };

    // Seeds spread over the range; altitudes underflow to 0 far (> ~26 widths) from every hill.
    const seeds: number[] = [];
    const span = high - low;
    for (let step = 1; step <= 8; step++) seeds.push(low + span * (2 * step - 1) / 16);
    const queue: number[] = [...seeds];
    const queued = new Set<number>(seeds.map(clamp));
    let fits = 0;
    let seedRound = 1;
    while (session.password == null && !session.stopped) {
        if (queue.length === 0) {
            // Nothing found: seed again between the previous seeds (16, then 32 more points).
            if (++seedRound > 3) break;
            const parts = 8 * 2 ** seedRound;
            for (let step = 1; step <= parts; step += 2) {
                const seed = low + span * step / (2 * parts);
                if (queued.has(clamp(seed))) continue;
                queued.add(clamp(seed));
                queue.push(seed);
            }
            continue;
        }
        let x = queue.shift() ?? low;
        for (let iteration = 0; iteration < 8 && session.password == null && !session.stopped; iteration++) {
            // Cached altitudes cost no attempts, so bound the climb separately.
            if (++fits > 400) return session.outcome("hill climb did not converge");
            const hill = await fit(x);
            if (hill == null) return session.outcome();
            if (!Number.isFinite(hill.centre)) break; // flat (zero) region: try the next seed
            const centre = clamp(hill.centre);
            const converged = Math.abs(centre - x) < 0.5;
            if (hill.height > 8700) {
                // Main hill: invert its profile exactly instead of fitting. If it ends on a lower peak, the fit was
                // misled by a side hill: jump from that peak.
                const peak = await refineOnMainHill(centre);
                if (!peak) return session.outcome();
                if (peak.altitude > 0 && peak.altitude < 9900) queueMainHillCandidates(peak.x, peak.altitude);
                break;
            } else if (converged) {
                queueMainHillCandidates(centre, hill.height);
                break;
            }
            x = centre;
        }
    }
    return session.outcome("no hill led to the password");
}

// ---------------------------------------------------------------------------------------------------------------
// The Labyrinth: walk the maze. `look` reports the current cell and open directions; `move` tries a step.
// ---------------------------------------------------------------------------------------------------------------

export type Direction = "north" | "east" | "south" | "west";
export interface LabCell { x: number; y: number; open: Record<Direction, boolean> }
export interface LabMoveResult { status: "moved" | "blocked" | "success" | "unavailable" | "error"; password?: string | undefined }

const OFFSETS: Record<Direction, [number, number]> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const OPPOSITE: Record<Direction, Direction> = { north: "south", east: "west", south: "north", west: "east" };
/** The exit is in the bottom-right corner, so prefer east/south. */
const PREFERRED: Direction[] = ["east", "south", "north", "west"];

export async function solveLabyrinth(look: () => Promise<LabCell | null>, move: (direction: Direction) => Promise<LabMoveResult>,
    maxMoves = 20000): Promise<{ password: string | null; moves: number; reason?: string | undefined }> {
    const visited = new Set<string>();
    const path: Direction[] = [];
    let moves = 0;
    const step = async (direction: Direction): Promise<LabMoveResult> => {
        moves++;
        return move(direction);
    };
    while (moves < maxMoves) {
        const cell = await look();
        if (!cell) return { password: null, moves, reason: "no location report" };
        visited.add(`${cell.x},${cell.y}`);
        const next = PREFERRED.find(direction => {
            const [dx, dy] = OFFSETS[direction];
            return cell.open[direction] && !visited.has(`${cell.x + dx * 2},${cell.y + dy * 2}`);
        });
        if (next) {
            const result = await step(next);
            if (result.status === "success") return { password: result.password ?? "", moves };
            if (result.status === "moved") {
                path.push(next);
                continue;
            }
            if (result.status === "blocked") {
                const [dx, dy] = OFFSETS[next];
                visited.add(`${cell.x + dx * 2},${cell.y + dy * 2}`);
                continue;
            }
            return { password: null, moves, reason: `move ${next} ${result.status}` };
        }
        const back = path.pop();
        if (!back) return { password: null, moves, reason: "explored the whole maze without finding the exit" };
        const result = await step(OPPOSITE[back]);
        if (result.status === "success") return { password: result.password ?? "", moves };
        if (result.status !== "moved") return { password: null, moves, reason: `backtrack ${OPPOSITE[back]} ${result.status}` };
    }
    return { password: null, moves, reason: `move budget ${maxMoves} used` };
}

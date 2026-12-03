import type { AutocompleteData, Fragment, NS } from './types/NetscriptDefinitions.js';

const FragmentType = {
    HackingChance: 2,
    HackingSpeed: 3,
    HackingMoney: 4,
    HackingGrow: 5,
    Hacking: 6,
    Strength: 7,
    Defense: 8,
    Dexterity: 9,
    Agility: 10,
    Charisma: 11,
    HacknetMoney: 12,
    HacknetCost: 13,
    Rep: 14,
    WorkMoney: 15,
    Crime: 16,
    Bladeburner: 17,
    Booster: 18,
}

const FragmentId = {
    Hacking1: 0,
    Hacking2: 1,
    HackingSpeed: 5,
    HackingMoney: 6,
    HackingGrow: 7,
    Strength: 10,
    Defense: 12,
    Dexterity: 14,
    Agility: 16,
    Charisma: 18,
    HacknetMoney: 20,
    HacknetCost: 21,
    Rep: 25,
    WorkMoney: 27,
    Crime: 28,
    Bladeburner: 30,
    //Booster1: 100,
    //Booster2: 101,
    //Booster3: 102,
    //Booster4: 103,
    //Booster5: 104,
    //Booster6: 105,
    //Booster7: 106,
    //Booster8: 107,
};

type Coordinate = [number, number];
type Placement = {
    key: number;
    fragment: Fragment;
    x: number;
    y: number;
    rot: number;
    coords: Coordinate[];
    adjacent: Coordinate[];
    adjacentBoosters: number[] | Int16Array;
    adjacentStats: number[] | Int16Array;
    overlapWithBoosters: number[] | Int16Array;
    overlapWithStats: number[] | Int16Array;
};
type Plan = { stats: Placement[]; boosters: Placement[] };
type BestResult = [number, Plan];

let planStatsCount = 0;
let planBoostersCount = 0;

export function autocomplete(_data: AutocompleteData, _args: string[]): string[] {
    return [...Object.keys(FragmentType)];
}

/** @param {NS} ns */
export async function main(ns: NS): Promise<void> {
    /*
    if (ns.args.length == 0) {
        tlog(ns, "ERROR", "At least one fragment type required");
        return;
    }
    if (!ns.args.every(arg => Object.keys(FragmentType).includes(arg))) {
        tlog("ERROR", "Invalid fragment type(s): %s",
            ns.args.filter(arg => !Object.keys(FragmentType).includes(arg)));
        return;
    }*/

    // 1. Set up priority order of stat fragments to include
    const targetIds = [
        FragmentId.Rep, FragmentId.Hacking2, FragmentId.Hacking1, // Basics, always want
        FragmentId.HackingSpeed, // Priority 2, improve hack EXP gain and income?
        FragmentId.HacknetMoney, FragmentId.HacknetCost, // Priority 3, hacknet good for lots of things?
        FragmentId.HackingGrow, FragmentId.HackingMoney // Priority 4, improves growth, income for RAM from hacking?
        //etc...
    ];
    const allFragments = ns.stanek.fragmentDefinitions();
    const statFrags = allFragments.filter(frag => targetIds.includes(frag.id));
    const boosterFrags = allFragments.filter(frag => frag.type == FragmentType.Booster);

    // 2. Pick dimensions (why not pick many!)
    //const height = 6; //ns.stanek.giftHeight()
    //const width = 6; //ns.stanek.giftWidth(); // NOTE: Width is always the same, or one more than height.
    for (let height = 3; height <= 5; height++)
        for (let width = height; width <= height + 1; width++) {
            const [score, plan] = await planFragments(ns, width, height, statFrags, boosterFrags);
            ns.tprint(score);
    const strFragments: string[] = [];
            // Output the layout so you can stick it in a database
            for (const elem of [...plan.stats, ...plan.boosters])
                strFragments.push(`{"id":${elem.fragment.id},"x":${elem.x},"y":${elem.y},"rotation":${elem.rot}}`);
            ns.tprint(`\n{"height": ${height}, "width": ${width}, "fragments": [\n    ${strFragments.join(",\n    ")}\n]}`);
        }
}

function tlog(ns: NS, prefix: string, format: string, ...args: (string | number)[]): void {
    ns.tprintf(prefix + ": " + format, ...args);
}


async function planFragments(ns: NS, width: number, height: number, statFrags: Fragment[], boosterFrags: Fragment[]): Promise<BestResult> {
    const t0 = performance.now();
    const placements: Placement[] = [];
    const statPlacements: Placement[] = [];
    const boosterPlacements: Placement[] = [];
    const statFragsPlacements = new Map<number, Placement[]>();
    const boosterFragsPlacements = new Map<number, Placement[]>();
    for (const fragment of statFrags) statFragsPlacements.set(fragment.id, []);
    for (const fragment of boosterFrags) boosterFragsPlacements.set(fragment.id, []);
    /** @type {number[][][]} */
    //const overlapping = [...new Array(width)].map(() => [...new Array(height)].map(() => []));

    let statSeqn = 0, boosterSeqn = 0;
    for (let x = 0; x < width; x++) {
        await ns.sleep(0); // Don't hang the game
        for (let y = 0; y < height; y++) {
            for (let rot = 0; rot < 4; rot++) {
                for (const frag of [...statFrags, ...boosterFrags]) {
                    const coords = coverage(x, y, rot, frag)
                    if (coords.every(([x, y]) => x < width && y < height)) {
                        const key = frag.type == FragmentType.Booster ? boosterSeqn++ : statSeqn++; //`${frag.id}@${x}-${y}-${rot}`;
                        const placement = {
                            key, fragment: frag, x, y, rot,
                            coords, adjacent: adjacents(width, height, coords),
                            adjacentBoosters: [], adjacentStats: [], overlapWithBoosters: [], overlapWithStats: [],
                        };

                        placements.push(placement);
                        if (frag.type == FragmentType.Booster) {
                            boosterPlacements[key] = placement;
                            boosterFragsPlacements.get(frag.id)?.push(placement);
                        }
                        else {
                            statPlacements[key] = placement;
                            statFragsPlacements.get(frag.id)?.push(placement);
                        }

                        //coords.forEach(([x, y]) => overlapping[x][y].push(key));
                    }
                }
            }
        }
    }
    ns.tprint(`Placements: ${placements.length}`)

    // Canonise coordinate arrays so we can use equality comparisons on them
    const canonicalCoords: Coordinate[][] = Array.from({ length: width }, (_, x) =>
        Array.from({ length: height }, (_, y): Coordinate => [x, y]));
    const canonicalCoord = (x: number, y: number): Coordinate => {
        const coordinate = canonicalCoords[x]?.[y];
        if (!coordinate) throw new Error(`Coordinate outside Stanek board: ${x},${y}`);
        return coordinate;
    };
    for (const placement of placements) {
        placement.coords = placement.coords.map(([x, y]) => canonicalCoord(x, y));
        placement.adjacent = placement.adjacent.map(([x, y]) => canonicalCoord(x, y));
    }

    // Pre-compute all adjacencies
    for (const placement of placements) {
        placement.adjacentBoosters = [];
        placement.adjacentStats = [];
        placement.overlapWithBoosters = [];
        placement.overlapWithStats = [];
        const adjacentBoosters: number[] = [];
        const overlapWithBoosters: number[] = [];
        const adjacentStats: number[] = [];
        const overlapWithStats: number[] = [];
        for (const other of boosterPlacements) {
            if (placement.coords.some(coord => other.adjacent.includes(coord)))
                adjacentBoosters.push(other.key);
            if (placement.coords.some(coord => other.coords.includes(coord))) {
                overlapWithBoosters.push(other.key);
            }
        }
        for (const other of statPlacements) {
            if (placement.coords.some(coord => other.adjacent.includes(coord)))
                adjacentStats.push(other.key);
            if (placement.coords.some(coord => other.coords.includes(coord))) {
                overlapWithStats.push(other.key);
            }
        }
        placement.adjacentBoosters = adjacentBoosters;
        placement.overlapWithBoosters = overlapWithBoosters;
        placement.adjacentStats = adjacentStats;
        placement.overlapWithStats = overlapWithStats;
    }

    // Turn arrays to fixed type, now that we know their contents
    for (const placement of placements) {
        placement.adjacentBoosters = Int16Array.from(placement.adjacentBoosters);
        placement.adjacentStats = Int16Array.from(placement.adjacentStats);
        placement.overlapWithBoosters = Int16Array.from(placement.overlapWithBoosters);
        placement.overlapWithStats = Int16Array.from(placement.overlapWithStats);
    }

    // Exclude rotational symmetries from search by only using
    // - rot 0 placements if the board is square
    // - rot 0 and rot 1 placements if the board is non-square
    // of the first fragment
    // Select the stat fragment with most potential placements as the first fragment,
    // to get the biggest reduction of search space
    const statFragsKeys = statFrags.map(frag => (statFragsPlacements.get(frag.id) ?? []).map(placement => placement.key));
    const firstStatKeys = statFragsKeys[0];
    if (firstStatKeys)
        statFragsKeys[0] = firstStatKeys.filter(key => {
            const placement = statPlacements[key];
            return placement !== undefined && (width == height ? placement.rot == 0 : (placement.rot == 0 || placement.rot == 1));
        });

    /// Compute stat fragment layout that maximises potential stat-booster fragment adjacencies
    const blockedStats0 = new Uint8Array(statPlacements.length);
    const blockedBoosters0 = new Uint8Array(boosterPlacements.length);
    const boosterStatAdjacencies0 = new Uint8Array(boosterPlacements.length);
    const plan0: Plan = { stats: [], boosters: [] };
    const bestResult0: BestResult = [-Infinity, { stats: [...plan0.stats], boosters: [...plan0.boosters] }];

    planStatsCount = 0;
    planBoostersCount = 0;
    const t1 = performance.now();
    const [score, plan] = await planStats(ns, statPlacements, boosterPlacements, statFragsKeys,
        blockedStats0, plan0, bestResult0, blockedBoosters0, boosterStatAdjacencies0);
    const t2 = performance.now();

    tlog(ns, "DEBUG", "Computed Stanek plan. Prep work %.3fmsec, layout search %.3fmsec, %d planStats calls, %d planBoosters calls",
        t1 - t0, t2 - t1, planStatsCount, planBoostersCount);

    return [score, plan];
}

async function planStats(ns: NS, statPlacements: Placement[], boosterPlacements: Placement[], statFragsKeys: number[][],
    blockedStats: Uint8Array, plan: Plan, bestResult: BestResult, blockedBoosters: Uint8Array,
    boosterStatAdjacencies: Uint8Array): Promise<BestResult> {
    planStatsCount++;
    if (planStatsCount % 100000 == 0)
        await ns.sleep(0); // Don't hang the game

    let [currentBestScore, _] = bestResult;
    currentBestScore = currentBestScore || 0;

    // If at least one fragment has been placed, see what the best score is we can get by adding boosters
    if (plan.stats.length > 0) {
        // Mark boosters that are not blocked, but also not adjacent to a stat fragment as unavailable
        // and count the remaining available boosters
        let availableBoostersCount = 0;
        for (let i = 0; i < blockedBoosters.length; i++) {
            if (boosterStatAdjacencies[i] === 0) { // No adjacent stat fragments => block
                const count = blockedBoosters[i];
                if (count !== undefined) blockedBoosters[i] = count + 1;
            }
            else if (blockedBoosters[i] === 0) // Has adjacent stat fragments, and not blocked
                availableBoostersCount++;
        }

        const [boosterScore, boosterPlan] = planBoosters(plan, boosterPlacements, boosterStatAdjacencies,
            blockedBoosters, availableBoostersCount, 0, bestResult);

        // Undo changes
        for (let i = 0; i < blockedBoosters.length; i++)
            if (boosterStatAdjacencies[i] === 0) {
                const count = blockedBoosters[i];
                if (count !== undefined) blockedBoosters[i] = count - 1;
            }

        if (boosterScore || 0 > currentBestScore) {
            bestResult = [boosterScore, boosterPlan];
            currentBestScore = boosterScore;
        }
    }
    // If there are fragments left to place, recurse to see if we can improve the score by placing more
    if (statFragsKeys.length > 0) {
        for (const key of statFragsKeys[0] ?? []) {
            if (blockedStats[key] !== 0) continue;
            const placement = statPlacements[key];
            if (!placement) continue;
            const adjacentBoosters = placement.adjacentBoosters;
            const overlapWithBoosters = placement.overlapWithBoosters;
            const overlapWithStats = placement.overlapWithStats;

            // Add the fragment placement to plan and update usability in-place to account for the new blocks
            plan.stats.push(placement);
            for (const index of overlapWithStats) {
                const count = blockedStats[index];
                if (count !== undefined) blockedStats[index] = count + 1;
            }
            for (const index of overlapWithBoosters) {
                const count = blockedBoosters[index];
                if (count !== undefined) blockedBoosters[index] = count + 1;
            }
            for (const index of adjacentBoosters) {
                const count = boosterStatAdjacencies[index];
                if (count !== undefined) boosterStatAdjacencies[index] = count + 1;
            }

            // Find and score best plan that includes this fragment placement
            const [bestPlanScore, bestPlan] = await planStats(ns, statPlacements, boosterPlacements, statFragsKeys.slice(1),
                blockedStats, plan, bestResult, blockedBoosters, boosterStatAdjacencies);
            if (bestPlanScore || 0 > currentBestScore)
                bestResult = [bestPlanScore, bestPlan];

            // Undo the changes
            plan.stats.pop();
            for (const index of overlapWithStats) {
                const count = blockedStats[index];
                if (count !== undefined) blockedStats[index] = count - 1;
            }
            for (const index of overlapWithBoosters) {
                const count = blockedBoosters[index];
                if (count !== undefined) blockedBoosters[index] = count - 1;
            }
            for (const index of adjacentBoosters) {
                const count = boosterStatAdjacencies[index];
                if (count !== undefined) boosterStatAdjacencies[index] = count - 1;
            }
        }
    }

    return bestResult;
}

function planBoosters(plan: Plan, boosterPlacements: Placement[], boosterStatAdjacencies: Uint8Array,
    blockedBoosters: Uint8Array, availableCount: number, startIdx: number, bestResult: BestResult): BestResult {
    planBoostersCount++;
    if (availableCount == 0) {
        const { stats, boosters } = plan;

        let score = 0;
        for (let i = 0; i < boosters.length; i++) {
            const booster = boosters[i];
            if (booster) score += boosterStatAdjacencies[booster.key] ?? 0;
        }
        score = stats.length * (1 + 0.1 * score); // piecesPlaced*(1+0.1*numAdjacencies)

        if (score > bestResult[0])
            return [score, { stats: [...stats], boosters: [...boosters] }]; // Clone plan
        else
            return bestResult;
    }

    for (let i = startIdx; i < blockedBoosters.length; i++) {
        if (blockedBoosters[i] !== 0) continue;
        const placement = boosterPlacements[i];
        if (!placement) continue;
        const overlapWithBoosters = placement.overlapWithBoosters;

        // Add the fragment placement to plan and update usability in-place to account for the new blocks
        plan.boosters.push(placement);
        for (const index of overlapWithBoosters) {
            const count = blockedBoosters[index];
            if (count !== undefined) {
                blockedBoosters[index] = count + 1;
                if (count === 0) availableCount--; // Placement became blocked?
            }
        }

        // Find and score best plan that includes this fragment placement
        bestResult = planBoosters(plan, boosterPlacements, boosterStatAdjacencies, blockedBoosters, availableCount, i + 1, bestResult);

        // Undo the changes
        plan.boosters.pop();
        for (const index of overlapWithBoosters) {
            const count = blockedBoosters[index];
            if (count !== undefined) {
                blockedBoosters[index] = count - 1;
                if (count - 1 === 0) availableCount++; // Placement became free?
            }
        }
    }

    return bestResult;
}

function coverage(x0: number, y0: number, rotation: number, fragment: Fragment): Coordinate[] {
    let shape = fragment.shape;
    for (let i = 0; i < rotation; i++) {
        const firstRow = shape[0];
        if (!firstRow) return [];
        shape = firstRow.map((_, y) => shape.map((_, x) => shape[shape.length - 1 - x]?.[y] ?? false));
    }

    const coords: Coordinate[] = [];
    for (let y = 0; y < shape.length; y++) {
        const row = shape[y];
        if (!row) continue;
        for (let x = 0; x < row.length; x++)
            if (row[x]) coords.push([x0 + x, y0 + y]);
    }
    return coords;
}

function adjacents(width: number, height: number, coords: Coordinate[]): Coordinate[] {
    const adjacent = [...new Array(width)].map(() => [...new Array(height)].map(() => false));
    // Mark grid squares adjacent to shape member squares
    for (const [x, y] of coords) {
        const leftColumn = adjacent[x - 1];
        if (x - 1 >= 0 && leftColumn && leftColumn[y] !== undefined) leftColumn[y] = true;
        const rightColumn = adjacent[x + 1];
        if (x + 1 < width && rightColumn && rightColumn[y] !== undefined) rightColumn[y] = true;
        const column = adjacent[x];
        if (column && y - 1 >= 0) column[y - 1] = true;
        if (column && y + 1 < height) column[y + 1] = true;
    }
    // Strip out the shape squares themselves
    for (const [x, y] of coords) {
        const column = adjacent[x];
        if (column && column[y] !== undefined) column[y] = false;
    }

    const result: Coordinate[] = [];
    for (let x = 0; x < width; x++) {
        const column = adjacent[x];
        if (!column) continue;
        for (let y = 0; y < height; y++)
            if (column[y]) result.push([x, y]);
    }
    return result;
}

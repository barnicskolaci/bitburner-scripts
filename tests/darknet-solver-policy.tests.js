import assert from 'node:assert/strict';
import {
    combineCrt, filterDictionary, guessNumberTooHigh, numericRangeForLength, parseMastermindData, parseRmsDeviation,
    romanTooHigh, solveBinarySearch, solveGuessNumber, solveKingOfTheHill, solveLabyrinth, solveMastermind,
    solveSortedEcho, solveTripleModulo, uniqueNumericPermutations,
} from '../darknet-solver-policy.js';

// Deterministic RNG so failures are reproducible.
let seed = 12345;
const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
};
const randomInt = (low, high) => low + Math.floor(random() * (high - low + 1));
const randomNumericPassword = length => {
    const [low, high] = numericRangeForLength(length);
    return String(randomInt(low, high));
};

/** A probe driven by the game's checkPassword feedback for one model (bitburner-src authentication.ts). */
function simulatedProbe(password, feedback) {
    const probe = async guess => {
        probe.attempts++;
        if (guess === password) return { status: 'success' };
        return { status: 'fail', data: feedback(guess) };
    };
    probe.attempts = 0;
    return probe;
}

const mastermindFeedback = password => guess => {
    let exact = 0;
    const left = {}, right = {};
    for (let i = 0; i < guess.length; i++) {
        if (guess[i] === password[i]) exact++;
        else {
            left[guess[i]] = (left[guess[i]] ?? 0) + 1;
            right[password[i]] = (right[password[i]] ?? 0) + 1;
        }
    }
    const misplaced = Object.keys(left).reduce((sum, char) => sum + Math.min(left[char], right[char] ?? 0), 0);
    return `${exact},${misplaced}`;
};

// --- parsers ---------------------------------------------------------------------------------------------------
assert.deepEqual(parseMastermindData('2,1'), { exact: 2, misplaced: 1 });
assert.equal(parseMastermindData('nope'), null);
assert.equal(parseRmsDeviation('01234; RMS Deviation:1.414'), 1.414);
assert.equal(guessNumberTooHigh('Lower'), true);
assert.equal(guessNumberTooHigh('Higher'), false);
assert.equal(romanTooHigh('ALTUS NIMIS'), true);
assert.equal(romanTooHigh('PARUM BREVIS'), false);
assert.deepEqual(numericRangeForLength(1), [0, 9]);
assert.deepEqual(numericRangeForLength(3), [100, 999]);
assert.deepEqual(filterDictionary(['fido', 'spot', 'rover', 'max'], 5, 'alphabetic'), ['rover']);
assert.deepEqual(filterDictionary(['fido'], 9, 'alphabetic'), ['fido'], 'no match falls back to the full list');
assert.deepEqual(uniqueNumericPermutations('001'), ['100'], 'leading zeros are skipped, duplicates collapsed');
assert.deepEqual(uniqueNumericPermutations('0'), ['0']);
assert.deepEqual(combineCrt(2n, 3n, 3n, 5n), [8n, 15n]);

// --- DeepGreen (Mastermind) ---------------------------------------------------------------------------------------
for (let length = 1; length <= 10; length++) {
    for (let round = 0; round < 15; round++) {
        const password = randomNumericPassword(length);
        const probe = simulatedProbe(password, mastermindFeedback(password));
        const outcome = await solveMastermind(probe, length, '0123456789');
        assert.equal(outcome.password, password, `mastermind length ${length} password ${password}: ${outcome.reason}`);
        assert.ok(outcome.attempts <= 10 + length * 9, `mastermind length ${length} used ${outcome.attempts} attempts`);
    }
}
{
    // All ten digits present: no absent filler, falls back to consistent permutations.
    const password = '9876543210';
    const probe = simulatedProbe(password, mastermindFeedback(password));
    const outcome = await solveMastermind(probe, 10, '0123456789', 2000);
    assert.equal(outcome.password, password, `mastermind all-distinct: ${outcome.reason}`);
}
{
    const charset = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const password = 'a9Zb07';
    const probe = simulatedProbe(password, mastermindFeedback(password));
    const outcome = await solveMastermind(probe, 6, charset);
    assert.equal(outcome.password, password, `mastermind alphanumeric: ${outcome.reason}`);
}
{
    const probe = async () => ({ status: 'fail' });
    const outcome = await solveMastermind(probe, 3, '0123456789');
    assert.equal(outcome.password, null);
    assert.match(outcome.reason, /no feedback/, 'missing heartbleed feedback stops the solver');
    assert.equal(outcome.attempts, 1);
}
{
    const probe = async () => ({ status: 'unavailable' });
    const outcome = await solveMastermind(probe, 3, '0123456789');
    assert.equal(outcome.reason, 'server unavailable');
}

// --- AccountsManager_4.2 (Higher/Lower) ---------------------------------------------------------------------------
for (let length = 1; length <= 6; length++) {
    for (let round = 0; round < 20; round++) {
        const password = randomNumericPassword(length);
        const probe = simulatedProbe(password, guess => Number(guess) > Number(password) ? 'Lower' : 'Higher');
        const outcome = await solveGuessNumber(probe, length);
        assert.equal(outcome.password, password, `guess-number ${password}: ${outcome.reason}`);
        assert.ok(outcome.attempts <= Math.ceil(Math.log2(10 ** length)) + 1, `guess-number ${password} used ${outcome.attempts}`);
    }
}

// --- BellaCuore range (ALTUS NIMIS / PARUM BREVIS) ----------------------------------------------------------------
for (let round = 0; round < 30; round++) {
    const password = randomInt(0, 2000);
    const min = random() < 0.3 ? 0 : Math.floor(password * (random() * 0.2 + 0.6));
    const max = password + randomInt(10, 200);
    const probe = simulatedProbe(String(password), guess => Number(guess) > password ? 'ALTUS NIMIS' : 'PARUM BREVIS');
    const outcome = await solveBinarySearch(probe, min, max, romanTooHigh);
    assert.equal(outcome.password, String(password), `roman range ${password}: ${outcome.reason}`);
    assert.ok(outcome.attempts <= 12, `roman range used ${outcome.attempts}`);
}

// --- PHP 5.4 (sorted digits + RMS deviation for 5+ digits) --------------------------------------------------------
for (let length = 2; length <= 9; length++) {
    for (let round = 0; round < (length >= 8 ? 3 : 8); round++) {
        const password = randomNumericPassword(length);
        const sorted = [...password].sort().join('');
        const probe = simulatedProbe(password, guess => {
            if (password.length < 5 || guess.length !== password.length) return sorted;
            let squared = 0;
            for (let i = 0; i < guess.length; i++) squared += (Number(guess[i]) - Number(password[i])) ** 2;
            return `${sorted}; RMS Deviation:${Math.sqrt(squared / guess.length).toFixed(3)}`;
        });
        const outcome = await solveSortedEcho(probe, sorted);
        assert.equal(outcome.password, password, `sorted echo ${password}: ${outcome.reason}`);
        if (length >= 5) assert.ok(outcome.attempts <= 40, `sorted echo ${password} used ${outcome.attempts}`);
    }
}

// --- BigMo%od ------------------------------------------------------------------------------------------------------
for (let length = 1; length <= 15; length++) {
    for (let round = 0; round < 5; round++) {
        const password = randomNumericPassword(length);
        const value = Number(password);
        const probe = simulatedProbe(password, guess => {
            const n = Number(guess);
            return String((value % n) % (((n - 1) % 32) + 1));
        });
        const outcome = await solveTripleModulo(probe, length);
        assert.equal(outcome.password, password, `triple modulo ${password}: ${outcome.reason}`);
        assert.ok(outcome.attempts <= 25, `triple modulo ${password} used ${outcome.attempts}`);
    }
}

// --- KingOfTheHill (game altitude formula, hill layout from a seeded rng) ------------------------------------------
function kingOfTheHillAltitude(passwordText, difficulty, attempt) {
    const password = Number(passwordText);
    const x = Number(attempt);
    let hillSeed = password + 1;
    const hillRandom = () => {
        hillSeed = (hillSeed * 16807) % 2147483647;
        return hillSeed / 2147483647;
    };
    const hillCount = Math.min(Math.floor(difficulty / 8), 4) * 2 + 1;
    const passwordHillIndex = Math.floor(hillRandom() * (hillCount - 2)) + 1;
    const width = 10 ** Math.max(passwordText.length - 2, 0) + 1;
    const hill = (location, height) => height * Math.exp(((x - location) ** 2 / width ** 2) * -1);
    if (Math.abs((x - password) / password) < 0.03) return hill(password, 10000);
    let altitude = 0;
    for (let i = 0; i < hillCount; i++) {
        const locationOffset = (i - passwordHillIndex) * width * 3 * (hillRandom() * 0.2 + 0.9);
        const heightOffset = Math.abs((i - passwordHillIndex) * 2600) * (hillRandom() * 0.1 + 0.95);
        altitude += hill(password + locationOffset, 10000 - heightOffset);
    }
    return altitude;
}
for (const difficulty of [3, 10, 20, 40]) {
    const length = Math.max(1, Math.floor(Math.min(1 + difficulty / 6, 10)));
    for (let round = 0; round < 12; round++) {
        const password = randomNumericPassword(length);
        const probe = simulatedProbe(password, guess => String(kingOfTheHillAltitude(password, difficulty, guess)));
        const outcome = await solveKingOfTheHill(probe, length);
        assert.equal(outcome.password, password, `king of the hill d${difficulty} ${password}: ${outcome.reason} (${outcome.attempts})`);
        if (length >= 3) assert.ok(outcome.attempts <= 60, `king of the hill ${password} used ${outcome.attempts}`);
    }
}

// --- The Labyrinth (game maze generator) ---------------------------------------------------------------------------
function mazeMaker(setWidth, setHeight) {
    const width = setWidth % 2 === 0 ? setWidth + 1 : setWidth;
    const height = setHeight % 2 === 0 ? setHeight + 1 : setHeight;
    const maze = Array.from({ length: height }, () => Array(width).fill('#'));
    const stack = [[1, 1]];
    const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    while (stack.length > 0) {
        const [x, y] = stack.pop();
        const neighbors = directions.map(([dx, dy]) => [x + dx * 2, y + dy * 2])
            .filter(([nx, ny]) => nx > 0 && nx < width && ny > 0 && ny < height && maze[ny][nx] === '#');
        if (neighbors.length > 0) {
            stack.push([x, y]);
            const [nx, ny] = neighbors[Math.floor(random() * neighbors.length)];
            maze[(y + ny) / 2][(x + nx) / 2] = ' ';
            maze[ny][nx] = ' ';
            stack.push([nx, ny]);
        }
    }
    maze[1][1] = ' ';
    return maze;
}
function generateMaze(width, height) {
    const halfWidth = Math.ceil(width / 2), halfHeight = Math.ceil(height / 2);
    const [m1, m2, m3, m4] = [0, 1, 2, 3].map(() => mazeMaker(halfWidth, halfHeight));
    const top = m1.map((row, y) => row.slice(0, -1).concat(m2[y]));
    const bottom = m3.map((row, y) => row.slice(0, -1).concat(m4[y]));
    const maze = top.slice(0, -1).concat(bottom);
    const subWidth = m1[0].length - 1, subHeight = m1.length - 1;
    maze[Math.floor((random() * halfHeight) / 4) * 2 + 1][subWidth] = ' ';
    maze[subHeight][Math.floor((random() * halfWidth) / 4) * 2 + 1] = ' ';
    maze[maze.length - (Math.floor((random() * halfHeight) / 4) * 2 + 1) - 1][subWidth] = ' ';
    maze[subHeight][maze[0].length - (Math.floor((random() * halfWidth) / 4) * 2 + 1) - 1] = ' ';
    return maze;
}
for (const [width, height] of [[20, 14], [30, 20], [60, 40]]) {
    for (let round = 0; round < 5; round++) {
        const maze = generateMaze(width, height);
        const end = [maze[0].length - 2, maze.length - 2];
        let position = [1, 1];
        const offsets = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
        const look = async () => {
            const [x, y] = position;
            return { x, y, open: Object.fromEntries(Object.entries(offsets).map(([d, [dx, dy]]) => [d, maze[y + dy]?.[x + dx] === ' '])) };
        };
        const move = async direction => {
            const [dx, dy] = offsets[direction];
            const [x, y] = position;
            if (maze[y + dy]?.[x + dx] !== ' ') return { status: 'blocked' };
            position = [x + dx * 2, y + dy * 2];
            if (position[0] === end[0] && position[1] === end[1]) return { status: 'success', password: '!!the:masterwork:of:daedalus42!!' };
            return { status: 'moved' };
        };
        const outcome = await solveLabyrinth(look, move);
        assert.equal(outcome.password, '!!the:masterwork:of:daedalus42!!', `labyrinth ${width}x${height}: ${outcome.reason}`);
    }
}

console.log('darknet-solver-policy tests passed');

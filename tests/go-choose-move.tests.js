import assert from 'node:assert/strict';
import { chooseMove, play, toBoard, toGrid } from '../go-choose-move.js';

assert.deepEqual(toBoard([['X', '.', 'O'], ['#', 'O', '.']]), ['X.O', '#O.']);
assert.deepEqual(toGrid(['X.O', '#O.']), [['X', '.', 'O'], ['#', 'O', '.']]);

const captureGrid = toGrid(['.O.', 'OXO', '...']);
const captured = play(captureGrid, 2, 1, 'O');
assert.deepEqual(captured, { grid: [['.', 'O', '.'], ['O', '.', 'O'], ['.', 'O', '.']], captured: 1 });
assert.equal(play([['.']], 0, 0, 'X'), null, 'suicide leaves the board unchanged');

async function withSeed(seed, callback) {
  const originalRandom = Math.random;
  let state = seed >>> 0;
  Math.random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  try { return await callback(); }
  finally { Math.random = originalRandom; }
}

const board = ['...', '...', '...'];
const options = { timeMs: 5000, maxPlayouts: 40, komi: 0, sliceMs: 0 };
let pauses = 0;
const first = await withSeed(12345, () => chooseMove(board, 'X', [], false, async () => { pauses++; }, options));
let repeatedPauses = 0;
const repeated = await withSeed(12345, () => chooseMove(board, 'X', [], false, async () => { repeatedPauses++; }, options));
assert.deepEqual(first, repeated, 'a seeded search returns the same move and estimates');
assert.equal(first.playouts, 40);
assert.ok(first.type === 'move' && first.x >= 0 && first.x < 3 && first.y >= 0 && first.y < 3);
assert.ok(first.value >= 0 && first.value <= 1);
assert.ok(first.passValue >= 0 && first.passValue <= 1);
assert.ok(pauses > 0 && repeatedPauses > 0, 'search yields regularly when a pause callback is supplied');

console.log('Go board conversion, capture/suicide, deterministic search, and pause-callback checks passed');

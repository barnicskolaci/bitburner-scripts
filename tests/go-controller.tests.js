import assert from 'node:assert/strict';
import { main } from '../go.js';

const files = new Map();
const moves = [];
const messages = [];
const exit = new Error('expected game-over exit');
const stop = new Error('stop after first move');
const board = Array.from({ length: 13 }, () => '.'.repeat(13));
const controlled = Array.from({ length: 13 }, () => '?'.repeat(13));
const validMoves = Array.from({ length: 13 }, () => Array(13).fill(true));
const liberties = Array.from({ length: 13 }, () => Array(13).fill(4));
const chains = Array.from({ length: 13 }, () => Array(13).fill(null));

const ns = {
  args: ['--runOnce'],
  flags: schema => Object.fromEntries(schema.map(([key, value]) => [key, key === 'runOnce' ? true : value])),
  getScriptName: () => 'go.js',
  disableLog: () => {},
  print: message => messages.push(String(message)),
  tprint: message => messages.push(String(message)),
  printf: message => messages.push(String(message)),
  toast: () => {},
  read: path => files.get(path) ?? '',
  write: (path, contents) => { files.set(path, String(contents)); },
  run: scriptPath => {
    const script = files.get(scriptPath) ?? '';
    const resultPath = script.match(/const f="([^"]+)"/)?.[1];
    if (!resultPath) throw new Error(`Missing result path in ${scriptPath}`);

    let result;
    if (script.includes('ns.ps(')) result = [];
    else if (script.includes('getOwnedSourceFiles')) result = {};
    else if (script.includes('ns.go.getBoardState()')) result = board;
    else if (script.includes('ns.go.analysis.getControlledEmptyNodes()')) result = controlled;
    else if (script.includes('ns.go.analysis.getValidMoves()')) result = validMoves;
    else if (script.includes('ns.go.analysis.getLiberties()')) result = liberties;
    else if (script.includes('ns.go.analysis.getChains()')) result = chains;
    else throw new Error(`Unexpected Go helper query: ${script}`);

    files.set(resultPath, JSON.stringify(result));
    return 23;
  },
  sleep: async () => { throw stop; },
  exit: () => { throw exit; },
  ui: {
    getGameInfo: () => ({ versionNumber: 44 }),
    openTail: () => {},
    windowSize: () => [1200, 800],
    resizeTail: () => {},
    moveTail: () => {},
  },
  go: {
    opponentNextTurn: async () => ({ type: 'move', x: null, y: null }),
    getOpponent: () => 'Netburners',
    makeMove: async (x, y) => {
      moves.push([x, y]);
      return { type: 'gameOver', x: null, y: null };
    },
  },
};

await assert.rejects(main(ns), error => error === stop);
if (moves.length === 0) console.log(messages.join('\n'));
assert.deepEqual(moves, [[2, 2]], 'the first empty 13x13 opening uses the existing first corner approach');

console.log('Go controller empty-board opening move check passed');

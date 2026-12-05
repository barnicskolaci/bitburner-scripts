import assert from 'node:assert/strict';
import { autocomplete, main } from '../go.js';

let capturedFlags;
const data = { flags: schema => { capturedFlags = schema; } };
assert.deepEqual(autocomplete(data, ['run', 'go.js', '--logtime', '']), []);
assert.deepEqual(capturedFlags, [
  ['disable-cheats', false],
  ['cheat-chance-threshold', 0.9],
  ['logtime', false],
  ['runOnce', false],
  ['board-size', 5],
]);

{
  const files = new Map();
  const tails = [];
  const ns = {
    args: [],
    flags: schema => Object.fromEntries(schema),
    getScriptName: () => 'go.js',
    disableLog: () => {},
    print: () => {},
    tprint: () => {},
    toast: () => {},
    read: path => files.get(path) ?? '',
    write: (path, contents) => { files.set(path, String(contents)); },
    run: scriptPath => {
      const script = files.get(scriptPath) ?? '';
      const resultPath = script.match(/const f="([^"]+)"/)?.[1];
      if (resultPath) files.set(resultPath, JSON.stringify([101, 102]));
      return 23;
    },
    sleep: async () => {},
    ui: {
      getGameInfo: () => ({ versionNumber: 44 }),
      openTail: pid => tails.push(pid),
      windowSize: () => [1200, 800],
      resizeTail: () => {},
      moveTail: () => {},
    },
  };

  await main(ns);
  assert.deepEqual(tails, [101], 'a second Go instance is stopped after the duplicate-process check');
  assert.ok(![...files.values()].some(contents => contents.includes('ns.go.getBoardState()')),
    'the duplicate-process gate returns before querying the Go board');
}

console.log('Go script autocomplete schema and duplicate-startup gate checks passed');

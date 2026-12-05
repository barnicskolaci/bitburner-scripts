import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  formatDuration, formatMoney, formatNumber, formatNumberShort, formatRam,
  getConfiguration, getFilePath, jsonReplacer, jsonReviver, optionalNumberOption, parseShortNumber, pathJoin, unEscapeArrayArgs, runCommand_Custom,
} from '../helpers.js';

assert.equal(formatMoney(1234), '$1.234k');
assert.equal(formatNumberShort(1234567), '1.235m');
assert.equal(parseShortNumber('1.5k'), 1500);
assert.equal(formatNumber(12.345), '12.3');
assert.equal(formatRam(1028, false), '1.03 TB');
assert.equal(formatDuration(12345), '12.3s');
assert.equal(pathJoin('', 'Temp/', '/state.txt'), 'Temp/state.txt');
assert.equal(getFilePath('/Temp/state.txt'), '/Temp/state.txt');
assert.deepEqual(unEscapeArrayArgs(['"one"', "'two'", 'three']), ['one', 'two', 'three']);

function configurationNs(parsedOptions) {
  return {
    args: [],
    print() {},
    tprint() {},
    getScriptName: () => 'daemon.js',
    read: () => '',
    flags: () => parsedOptions,
  };
}

assert.deepEqual(
  getConfiguration(configurationNs({ 'initial-max-targets': undefined }), [['initial-max-targets', undefined]]),
  { 'initial-max-targets': undefined },
  'an omitted optional numeric flag keeps its undefined default',
);
assert.deepEqual(
  getConfiguration(configurationNs({ 'initial-max-targets': 3 }), [['initial-max-targets', undefined]]),
  { 'initial-max-targets': 3 },
  'an optional numeric flag accepts an explicit number',
);
assert.deepEqual(
  getConfiguration(configurationNs({ enabled: true, _: [42, false, 'extra'] }), [['enabled', true]]),
  { enabled: true, _: [42, false, 'extra'] },
  'positional arguments preserve numbers, booleans, and strings',
);
assert.deepEqual(
  getConfiguration(configurationNs({ reserve: '123.5', _: [] }), [optionalNumberOption('reserve')]),
  { reserve: 123.5, _: [] },
  'numeric options with null defaults accept the numeric strings returned by ns.flags',
);
assert.equal(
  getConfiguration(configurationNs({ reserve: 'invalid', _: [] }), [optionalNumberOption('reserve')]),
  null,
  'invalid optional numeric values remain rejected',
);

const value = { positiveInfinity: Infinity, negativeInfinity: -Infinity, notANumber: NaN, big: 12n, map: new Map([['a', 1]]), set: new Set(['x']) };
const roundTrip = JSON.parse(JSON.stringify(value, jsonReplacer), jsonReviver);
assert.equal(roundTrip.positiveInfinity, Infinity);
assert.equal(roundTrip.negativeInfinity, -Infinity);
assert.ok(Number.isNaN(roundTrip.notANumber));
assert.equal(roundTrip.big, 12n);
assert.deepEqual([...roundTrip.map], [['a', 1]]);
assert.deepEqual([...roundTrip.set], ['x']);
const files = new Map();
const ns = {
  print() {}, tprint() {}, disableLog() {},
  ui: { getGameInfo: () => ({ versionNumber: 44 }) },
  read: file => files.get(file) ?? '',
  write: (file, contents) => files.set(file, contents),
};
const pid = await runCommand_Custom(ns, () => 123, 'ns.getPlayer()', '/Temp/player.js');
assert.equal(pid, 123);
const generated = files.get('/Temp/player.js');
const checked = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: generated, encoding: 'utf8' });
assert.equal(checked.status, 0, `temporary script must be valid JavaScript: ${checked.stderr}`);
console.log('Helper formatting, paths, JSON transport, and argument unescaping passed');

import assert from 'node:assert/strict';
import { main } from '../graft-manager.js';

const output = [];
const files = new Map();
await main({
    args: [],
    ui: { getGameInfo: () => ({ versionNumber: 44 }) },
    flags: () => ({
        interval: 60000,
        reserve: 0,
        'min-net-worth': null,
        'max-spend-frac': 0.2,
        'max-time': 90 * 60 * 1000,
        'max-entropy': 1,
        'bn8-stock-mode': false,
        'allow-interrupt': false,
        'no-focus': false,
        'dry-run': false,
        help: true,
    }),
    getHostname: () => 'home',
    getScriptName: () => 'graft-manager.js',
    pid: 10,
    ps: () => [],
    run: scriptPath => {
        const command = files.get(scriptPath);
        const resultPath = command?.match(/const f="([^"]+)"/)?.[1];
        assert.ok(resultPath, 'instance admission query writes a result file');
        files.set(resultPath, '[]');
        return 1;
    },
    print: () => {},
    read: path => files.get(path) ?? '',
    write: async (path, content) => { files.set(path, content); return true; },
    disableLog: () => {},
    isRunning: () => false,
    sleep: async () => {},
    tprint: message => output.push(message),
});

assert.deepEqual(output, [[
    'Conservative automation for augmentation grafting.',
    'Usage: run graft-manager.js [--bn8-stock-mode] [--min-net-worth 250b] [--max-spend-frac 0.15]',
    '--min-net-worth null uses the conservative automatic threshold; 0 disables the net-worth gate.',
    'Only grafts strategic augmentations and respects reserve.txt. BN8 mode prioritizes stock/cash acceleration.',
].join('\n')]);
console.log('1 graft-manager help and admission check passed');

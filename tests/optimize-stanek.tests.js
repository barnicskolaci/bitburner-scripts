import assert from 'node:assert/strict';
import { autocomplete, main } from '../optimize-stanek.js';

const fragments = [
    { id: 25, type: 14, shape: [[true]] },
    { id: 1, type: 6, shape: [[true]] },
    { id: 104, type: 18, shape: [[true, true, true], [true, true, true], [true, true, true]] },
];
const output = [];
const searchCounts = [];
const ns = {
    stanek: { fragmentDefinitions: () => fragments },
    sleep: async () => {},
    tprint: (message) => output.push(String(message)),
    tprintf: (_format, ...args) => searchCounts.push(args.slice(-2)),
};

assert.deepEqual(autocomplete(), ['HackingChance', 'HackingSpeed', 'HackingMoney', 'HackingGrow', 'Hacking',
    'Strength', 'Defense', 'Dexterity', 'Agility', 'Charisma', 'HacknetMoney', 'HacknetCost', 'Rep', 'WorkMoney',
    'Crime', 'Bladeburner', 'Booster']);

await main(ns);
const layouts = output.filter((line) => line.includes('{"height":')).map((line) => JSON.parse(line.slice(line.indexOf('{'))));
assert.deepEqual(layouts, [
    { height: 3, width: 3, fragments: [
        { id: 25, x: 0, y: 0, rotation: 0 },
        { id: 1, x: 0, y: 1, rotation: 0 },
    ] },
    ...[3, 4, 4, 5].map((height, index) => ({ height, width: height + ((index + 1) % 2), fragments: [
        { id: 25, x: 0, y: 0, rotation: 0 },
        { id: 1, x: 0, y: 1, rotation: 0 },
        { id: 104, x: 1, y: 0, rotation: 0 },
    ] })),
    { height: 5, width: 6, fragments: [
        { id: 25, x: 2, y: 0, rotation: 0 },
        { id: 1, x: 3, y: 3, rotation: 0 },
        { id: 104, x: 0, y: 1, rotation: 0 },
        { id: 104, x: 3, y: 0, rotation: 0 },
    ] },
]);
assert.deepEqual(output.filter((line) => /^\d+(\.\d+)?$/.test(line)), ['2', '2.4', '2.4', '2.4', '2.4', '2.8']);
assert.deepEqual(searchCounts, [[298, 297], [1081, 1512], [977, 3760], [3081, 21848], [2426, 28633], [7021, 173596]]);

console.log('Stanek optimizer autocomplete, layout scores, booster placements, and search counts passed');

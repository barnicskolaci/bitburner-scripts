import assert from 'node:assert/strict';
import {
    checkForKickedOut,
    ensureInAevum,
    findCasinoSaveButton,
    navigateToCasino,
    openCasinoGame,
    saveCasinoGame,
} from '../casino-lib.js';

const kickedQueries = [];
assert.equal(await checkForKickedOut(async query => {
    kickedQueries.push(query);
    return query.includes('Alright cheater') ? { text: 'kicked out' } : null;
}, async () => assert.fail('a kicked-out notice needs no click')), true);
assert.equal(kickedQueries.length, 1);

const modalClicks = [];
let firstModalPass = true;
assert.equal(await checkForKickedOut(async query => {
    if (query.includes('Alright cheater')) return null;
    if (query.includes('Decide later') && firstModalPass) {
        firstModalPass = false;
        return { name: 'invitation' };
    }
    return null;
}, async element => modalClicks.push(element.name)), false);
assert.deepEqual(modalClicks, ['invitation']);

const saveButtonArgs = [];
const saveButton = { name: 'save' };
assert.equal(await findCasinoSaveButton(async (...args) => {
    saveButtonArgs.push(args);
    return saveButton;
}), saveButton);
assert.deepEqual(saveButtonArgs, [[
    "//button[@aria-label = 'save game']",
    100,
    'Sorry, couldn\'t find the Overview Save (💾) button. Is your "Overview" panel collapsed or modded?',
    true,
]]);

const saveEvents = [];
await saveCasinoGame({ sleep: async ms => saveEvents.push(['sleep', ms]) },
    async button => saveEvents.push(['click', button]), saveButton, 7);
assert.deepEqual(saveEvents, [['sleep', 7], ['click', saveButton], ['sleep', 7]]);

const player = { city: 'Aevum', money: 0 };
const navigationEvents = [];
const click = async element => navigationEvents.push(['click', element]);
const find = async (...args) => {
    navigationEvents.push(['find', ...args]);
    return { xpath: args[0] };
};
await ensureInAevum({ getPlayer: () => player }, click, find);
assert.deepEqual(navigationEvents, [], 'already being in Aevum skips travel UI');

player.city = 'Sector-12';
await assert.rejects(() => ensureInAevum({ getPlayer: () => player }, click, find), /at least 200k/);
player.money = 500000;
await ensureInAevum({ getPlayer: () => player }, click, find, async () => {
    player.city = 'Aevum';
    return true;
});
assert.deepEqual(navigationEvents, [], 'successful direct travel skips fallback UI');

const casinoEvents = [];
await navigateToCasino({}, async element => casinoEvents.push(['click', element]), async (...args) => {
    casinoEvents.push(['find', ...args]);
    return args[0];
}, async () => true);
assert.deepEqual(casinoEvents, [], 'successful direct casino navigation skips menu UI');
await navigateToCasino({}, async element => casinoEvents.push(['click', element]), async (...args) => {
    casinoEvents.push(['find', ...args]);
    return args[0];
});
assert.deepEqual(casinoEvents.map(([kind, value]) => [kind, value]), [
    ['find', "//div[(@role = 'button') and (contains(., 'City'))]"],
    ['click', "//div[(@role = 'button') and (contains(., 'City'))]"],
    ['find', "//span[@aria-label = 'Iker Molina Casino']"],
    ['click', "//span[@aria-label = 'Iker Molina Casino']"],
]);

const gameEvents = [];
const gameButton = { game: 'blackjack' };
await openCasinoGame(async element => gameEvents.push(['click', element]), async (...args) => {
    gameEvents.push(['find', ...args]);
    return gameButton;
}, 'blackjack', 23);
assert.deepEqual(gameEvents, [
    ['find', "//button[contains(text(), 'blackjack')]", 23],
    ['click', gameButton],
]);

console.log('7 casino helper navigation, modal, save, and game-opening checks passed');

import assert from 'node:assert/strict';
import { main } from '../hud.js';

function makeReact() {
    return {
        createElement(type, props, ...children) {
            return { type, props: { ...props, children }, key: null };
        },
    };
}

function collectText(node, output = []) {
    if (typeof node === 'string' || typeof node === 'number') output.push(String(node));
    else if (Array.isArray(node)) node.forEach(child => collectText(child, output));
    else if (node && typeof node === 'object') collectText(node.props?.children, output);
    return output.join('');
}

const previousReact = globalThis.React;
const tailCalls = [];
const rendered = [];
globalThis.React = makeReact();

try {
    const stopLoop = new Error('stop after first render');
    const ns = {
        disableLog: value => tailCalls.push(['disableLog', value]),
        ui: {
            openTail: () => tailCalls.push(['openTail']),
            resizeTail: (...args) => tailCalls.push(['resizeTail', ...args]),
            moveTail: (...args) => tailCalls.push(['moveTail', ...args]),
            getTheme: () => ({
                primary: '#111', secondary: '#222', hack: '#333', combat: '#444',
                cha: '#555', money: '#666', success: '#777', info: '#888',
                warning: '#999', rep: '#aaa',
            }),
        },
        read: file => file === '/Temp/bitNode-multipliers.txt' ? '{}' : '',
        getPlayer: () => ({
            money: 1234567,
            numPeopleKilled: 2,
            mults: { hacking: 1.25, hacking_exp: 1.1, hacking_money: 1.2, hacking_speed: 1.3, hacking_chance: 1.4, strength: 1, defense: 1, dexterity: 1, agility: 1, charisma: 1, faction_rep: 1 },
            skills: { hacking: 42, strength: 10, defense: 11, dexterity: 12, agility: 13, intelligence: 0, charisma: 14 },
        }),
        ps: () => [],
        heart: { break: () => -12345 },
        singularity: { getCurrentWork: () => null },
        getServerMaxRam: () => 64,
        clearLog: () => {},
        printRaw: value => rendered.push(value),
        sleep: async ms => {
            assert.equal(ms, 2000);
            throw stopLoop;
        },
    };

    await assert.rejects(main(ns), error => error === stopLoop);
    assert.deepEqual(tailCalls, [
        ['disableLog', 'ALL'],
        ['openTail'],
        ['resizeTail', 660, 530],
        ['moveTail', 1600, 460],
    ]);
    assert.equal(rendered.length, 1);
    const text = collectText(rendered[0]);
    assert.ok(text.includes('BN?'));
    assert.ok(text.includes('Cash: $1.23M'));
    assert.ok(text.includes('karma -12,345  kills 2'));
    assert.ok(text.includes('Home: 64GB'));
    assert.ok(text.includes('autopilot✗'));
    console.log('8 HUD layout, live-value, and render checks passed');
} finally {
    if (previousReact === undefined) delete globalThis.React;
    else globalThis.React = previousReact;
}

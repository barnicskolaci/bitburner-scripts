import assert from 'node:assert/strict';
import { main } from '../auto-augments.js';

let pageTitle = 'Overview';
let factionName = '';
const factions = ['CyberSec', 'NiteSec'];
const cardClicks = [];
const reports = [];
const tailTitles = [];
const ownedAugs = new Set();
let money = 2000000;
let options = { 'dry-run': true, reserve: 100000, 'max-purchases': 5, 'scan-delay': 350, 'no-soa': true, help: false };
const cardsByFaction = {
    CyberSec: [
        ['Combat Rib II', '$500k', '1m rep'],
        ['Combat Rib I', '$100k', '500k rep'],
        ['NeuroFlux Governor', '$10k', '100 rep'],
    ],
    NiteSec: [
        ['Combat Rib I', '$100k', '500k rep'],
        ['Combat Rib II', '$500k', '1m rep'],
    ],
};

const headingNode = textContent => ({ textContent });
function makeCard([name, cost, rep]) {
    const button = {
        get textContent() { return ownedAugs.has(name) ? 'Owned' : 'Buy'; },
        disabled: false,
        closest: () => paper,
        parentElement: { querySelector: () => headingNode(name) },
        click: () => {
            cardClicks.push(name);
            ownedAugs.add(name);
            money -= name === 'Combat Rib I' ? 100000 : 500000;
        },
    };
    const paper = { querySelectorAll: selector => selector === 'p' ? [headingNode(name), headingNode(cost), headingNode(rep)] : [] };
    return button;
}

const cards = () => cardsByFaction[factionName].map(makeCard);
const factionRows = factions.map(name => ({
    querySelectorAll(selector) {
        if (selector === 'h6') return [headingNode(name)];
        if (selector === 'p') return [headingNode('2m rep')];
        if (selector === 'button') return [{ textContent: 'Augments', click: () => { factionName = name; pageTitle = `Faction Augmentations - ${name}`; } }];
        return [];
    },
}));
const sidebarItems = ['Character', 'Factions', 'Augmentations'].map(label => ({
    querySelectorAll: selector => selector === '.MuiListItemText-root' ? [headingNode(label)] : [],
    click: () => { pageTitle = label; },
}));

globalThis.document = {
    querySelectorAll(selector) {
        if (selector === 'h4') return [headingNode(pageTitle)];
        if (selector === '.MuiListItem-root') return sidebarItems;
        if (selector === '.factions-joined .MuiPaper-root') return factionRows;
        if (selector === 'button') return pageTitle.startsWith('Faction Augmentations - ') ? cards() : [];
        if (selector === 'h5' || selector === '.MuiModal-root') return [];
        return [];
    },
};

const ns = {
    flags: () => options,
    disableLog: () => {},
    ui: {
        openTail: () => {},
        setTailTitle: title => tailTitles.push(title),
        resizeTail: () => {},
    },
    print: () => {},
    format: { number: value => value.toLocaleString('en') },
    getPlayer: () => ({ factions, get money() { return money; } }),
    async sleep() {},
    async write(path, contents) { reports.push({ path, contents }); },
};

try {
    await main(ns);
    assert.ok(reports.length >= 1);
    const report = reports.at(-1).contents;
    assert.match(report, /\[PLAN\] 2 purchases, estimated spend \$1,050,000/);
    assert.match(report, /01\.\s+\$100,000 \| Combat Rib I \| CyberSec/);
    assert.match(report, /02\.\s+\$950,000 \| Combat Rib II \| CyberSec/);
    assert.match(report, /NeuroFlux Governor excluded/);
    assert.match(report, /DRY RUN COMPLETE: NO PURCHASES MADE/);
    assert.equal(cardClicks.length, 0);
    assert.equal(reports.at(-1).path, 'aug-buy-report.txt');
    assert.ok(tailTitles.at(-1).includes('DRY RUN'));

    options = { ...options, 'dry-run': false };
    await main(ns);
    assert.deepEqual(cardClicks, ['Combat Rib I', 'Combat Rib II']);
    assert.equal(ownedAugs.size, 2);
    assert.ok(tailTitles.at(-1).includes('2 BOUGHT'));
    assert.match(reports.at(-1).contents, /Verified 2\/2 purchases/);
    console.log('14 dry-run planning, live price, prerequisite, verification, and no-reset checks passed');
} finally {
    delete globalThis.document;
}

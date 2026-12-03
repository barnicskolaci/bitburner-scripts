import assert from 'node:assert/strict';
import { autocomplete, main } from '../scan.js';

const completion = { flags: () => {}, scripts: ['scan.js'] };
assert.deepEqual(autocomplete(completion, []), []);

function createUi() {
  const events = { inserted: [], changed: [], keys: [], removed: [], focus: 0, style: [], removedCss: 0 };
  const childNodes = (...nodes) => Object.assign(nodes, { item: (index) => nodes[index] ?? null });
  const input = {
    value: '',
    handler: {
      onChange: (event) => events.changed.push(event.target.value),
      onKeyDown: async (event) => { events.keys.push(event.key); event.preventDefault(); },
    },
    focus() { events.focus++; },
  };
  const terminal = { insertAdjacentHTML: (position, html) => events.inserted.push({ position, html }) };
  const entries = ['home', 'n1', 'n2'].map((name) => ({
    childNodes: childNodes({ nodeValue: name }),
    addEventListener: (event, callback) => events.removed.push({ name, event, callback }),
  }));
  const backdoor = {
    parentNode: { childNodes: childNodes({ childNodes: childNodes({ nodeValue: 'n2' }) }) },
    addEventListener: (event, callback) => events.removed.push({ name: 'n2-backdoor', event, callback }),
  };
  const ui = {
    events,
    document: {
      getElementById(id) {
        if (id === 'terminal-input') return input;
        if (id === 'terminal') return terminal;
        if (id === 'scanCSS') return { remove: () => { events.removedCss++; } };
        return null;
      },
      head: { insertAdjacentHTML: (position, html) => events.style.push({ position, html }) },
      querySelectorAll(selector) {
        if (selector === '.serverscan.new .server') return entries;
        if (selector === '.serverscan.new .backdoor') return [backdoor];
        return [];
      },
      querySelector: () => ({ classList: { remove: (name) => events.removed.push({ name: `class:${name}` }) } }),
    },
    input,
  };
  return ui;
}

const ui = createUi();
const originalDocument = globalThis.document;
globalThis.document = ui.document;
try {
  await main({
    args: [],
    flags: () => ({ 'hide-stats': false }),
    print: () => {},
    getScriptName: () => 'scan.js',
    read: () => '',
    getHackingLevel: () => 50,
    scan: (host) => ({ home: ['n1'], n1: ['home', 'n2'], n2: ['n1'] })[host] ?? [],
    getServer: (host) => ({
      hostname: host,
      purchasedByPlayer: host === 'home',
      requiredHackingSkill: host === 'n2' ? 20 : 1,
      hasAdminRights: true,
      backdoorInstalled: host !== 'n2',
      moneyMax: 1_000_000,
      moneyAvailable: 500_000,
      hackDifficulty: 10,
      minDifficulty: 1,
      maxRam: 8,
      ramUsed: 4,
    }),
    ls: (host) => host === 'n2' ? ['n2.cct'] : [],
    getServerRequiredHackingLevel: () => 1,
    hasRootAccess: () => true,
    getServerMaxMoney: () => 1_000_000,
    getServerMoneyAvailable: () => 500_000,
    getServerSecurityLevel: () => 10,
    getServerMinSecurityLevel: () => 1,
    getServerMaxRam: () => 8,
    getServerUsedRam: () => 4,
  });
} finally {
  globalThis.document = originalDocument;
}

const html = ui.events.inserted[0]?.html ?? '';
assert.equal(ui.events.inserted[0]?.position, 'beforeend');
assert.ok(html.includes('class="server rooted">home</a>'));
assert.ok(html.includes('class="server rooted">n1</a>'));
assert.ok(html.includes('class="server rooted">n2</a>'));
assert.ok(html.includes('class="backdoor">[<a>backdoor</a>]</span>'));
assert.ok(html.includes('n2.cct'), 'contract files are visible beside their server');
assert.equal(ui.events.removedCss, 1);
assert.ok(ui.events.style[0].html.includes('scanCSS'));
assert.ok(ui.events.removed.some(({ name }) => name === 'class:new'));

const n2Navigation = ui.events.removed.find(({ name }) => name === 'n2' && name !== 'n2-backdoor');
assert.ok(n2Navigation);
await n2Navigation.callback();
assert.equal(ui.input.value, 'connect n1;connect n2');
assert.deepEqual(ui.events.changed, ['connect n1;connect n2']);
assert.deepEqual(ui.events.keys, ['Enter']);
assert.equal(ui.events.focus, 1);

const backdoorNavigation = ui.events.removed.find(({ name }) => name === 'n2-backdoor');
assert.ok(backdoorNavigation);
await backdoorNavigation.callback();
assert.equal(ui.input.value, 'connect n1;connect n2;backdoor');

const missingTerminal = { args: [], flags: () => ({ 'hide-stats': false }), print: () => {}, getScriptName: () => 'scan.js', read: () => '' };
const previous = globalThis.document;
globalThis.document = { getElementById: () => null };
try {
  assert.throws(() => main(missingTerminal), /terminal is visible/);
} finally {
  globalThis.document = previous;
}

console.log('scan server map, contracts, backdoor actions, styling, and missing-terminal checks passed');

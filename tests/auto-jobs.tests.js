import assert from 'node:assert/strict';

const previousDocument = globalThis.document;
const previousWindow = globalThis.window;
const previousHTMLElement = globalThis.HTMLElement;
globalThis.HTMLElement = class HTMLElement {};
const asHTMLElement = element => Object.setPrototypeOf(element, globalThis.HTMLElement.prototype);
let sidebarNames = [];
let buttons = [];
let companyLinks = [];
let headings = [];
globalThis.document = {
    querySelectorAll(selector) {
        if (selector === '.MuiDrawer-root .MuiListItem-root') return sidebarNames;
        if (selector === 'button') return buttons;
        if (selector === 'span[aria-label]') return companyLinks;
        if (selector === 'h4') return headings;
        return [];
    },
};
globalThis.window = { getComputedStyle: () => ({ cursor: 'pointer' }) };

try {
    const { main } = await import('../auto-jobs.js');
    const baseNs = (args = ['--once']) => {
        const output = { prints: [], terminal: [], sleeps: [] };
        const player = { city: 'Sector-12', money: 1000000, jobs: {}, skills: {} };
        output.player = player;
        return {
            output,
            args,
            enums: { CompanyName: {}, CityName: {} },
            disableLog: () => {},
            print: message => output.prints.push(message),
            tprint: message => output.terminal.push(message),
            getPlayer: () => player,
            async sleep(ms) { output.sleeps.push(ms); },
        };
    };

    sidebarNames = [];
    buttons = [{ textContent: 'Do something else simultaneously' }];
    const focused = baseNs();
    await main(focused);
    assert.ok(focused.output.prints.includes('Focused work detected. Scan postponed.'));
    assert.deepEqual(focused.output.sleeps, []);
    assert.equal(focused.output.terminal.length, 1);

    buttons = [];
    const missingNavigation = baseNs();
    await main(missingNavigation);
    assert.equal(missingNavigation.output.sleeps.length, 2);
    assert.deepEqual(missingNavigation.output.sleeps, [150, 150]);
    assert.ok(missingNavigation.output.prints.includes('Navigation missing: City'));
    assert.ok(missingNavigation.output.prints.includes('Navigation missing: Terminal'));

    const clicked = [];
    sidebarNames = ['City', 'Terminal'].map(name => asHTMLElement({
        textContent: name,
        click() { clicked.push(name); },
    }));
    const availableNavigation = baseNs();
    await main(availableNavigation);
    assert.deepEqual(clicked, ['City', 'Terminal']);
    assert.deepEqual(availableNavigation.output.sleeps, [180, 180]);
    assert.ok(availableNavigation.output.prints.some(message => message.startsWith('Scan finished. Employed at 0')));

    let currentCompany = '';
    const chosenJobs = [];
    sidebarNames = ['City', 'Terminal'].map(name => asHTMLElement({
        textContent: name,
        click() { if (name === 'City') currentCompany = ''; },
    }));
    companyLinks = [asHTMLElement({
        textContent: 'MegaCorp',
        getAttribute: name => name === 'aria-label' ? 'MegaCorp' : null,
        click() { currentCompany = 'MegaCorp'; },
    })];
    headings = [{ get textContent() { return currentCompany; } }];
    const companyJobs = baseNs();
    companyJobs.enums.CompanyName = { MegaCorp: 'MegaCorp' };
    buttons = [
        { textContent: 'Apply for Security Agent', disabled: false, click() { chosenJobs.push('Security Agent'); companyJobs.output.player.jobs.MegaCorp = 'Security Agent'; } },
        { textContent: 'Apply for Software Engineer', disabled: false, click() { chosenJobs.push('Software Engineer'); companyJobs.output.player.jobs.MegaCorp = 'Software Engineer'; } },
    ].map(asHTMLElement);
    await main(companyJobs);
    assert.deepEqual(chosenJobs, ['Software Engineer']);
    assert.ok(companyJobs.output.terminal.some(message => message.startsWith('HIRED: MegaCorp | Software Engineer')));
    console.log('5 auto-jobs focus, navigation, and one-shot checks passed');
} finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousHTMLElement === undefined) delete globalThis.HTMLElement;
    else globalThis.HTMLElement = previousHTMLElement;
}

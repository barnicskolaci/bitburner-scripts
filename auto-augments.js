/**
 * aug-buy-descending.js | Bitburner v3.0.1 | NO SINGULARITY
 *
 * Buys unowned, faction-reputation-qualified augmentations across ALL joined
 * factions, choosing the MOST EXPENSIVE currently eligible one first.
 * Prerequisites are respected, so those few purchases can be out of price order.
 * Prices and affordability are rechecked in the LIVE game UI before EVERY buy.
 * SoA augments use their own 7x money / 1.3x rep scaling.
 * NeuroFlux Governor is deliberately excluded because it is repeatable.
 * Does not install augmentations or trigger an augmentation reset.
 *
 * Preview (NO PURCHASES):
 *   run aug-buy-descending.js --dry-run
 *   run aug-buy-descending.js --dry-run --reserve 1e12
 *
 * Execute purchases:
 *   run aug-buy-descending.js --reserve 1e12
 *   run aug-buy-descending.js --max-purchases 5
 *
 * You MUST pause any other script that navigates the game UI while this runs,
 * including infiltration/company-job DOM scripts.
 */
function errorMessage(error) {
    if (error instanceof Error)
        return error.message;
    if (typeof error === 'object' && error !== null && 'message' in error) {
        const message = Reflect.get(error, 'message');
        return message === undefined || message === null ? '' : String(message);
    }
    return '';
}
/** @param {NS} ns */
export async function main(ns) {
    const rawOptions = ns.flags([
        ['dry-run', false], ['reserve', 0], ['max-purchases', 200],
        ['scan-delay', 350], ['no-soa', false], ['help', false],
    ]);
    const opt = {
        dryRun: Boolean(rawOptions['dry-run']),
        reserve: Number(rawOptions['reserve']),
        maxPurchases: Number(rawOptions['max-purchases']),
        scanDelay: Number(rawOptions['scan-delay']),
        noSoa: Boolean(rawOptions['no-soa']),
        help: Boolean(rawOptions['help']),
    };
    ns.disableLog('ALL');
    ns.ui.openTail();
    ns.ui.setTailTitle(`AUG BUY | ${opt.dryRun ? 'DRY RUN' : 'LIVE'}`);
    ns.ui.resizeTail(930, 690);
    const log = (message) => ns.print(message);
    const sleep = (ms) => ns.sleep(ms);
    const tidy = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
    const delay = Math.max(180, Number(opt.scanDelay) || 350);
    const reserve = Math.max(0, Number(opt.reserve) || 0);
    const maxPurchases = Math.max(0, Math.floor(Number(opt.maxPurchases) || 0));
    const dry = opt.dryRun;
    const moneyFmt = (amount) => '$' + ns.format.number(amount, 3);
    const doc = eval('document');
    if (opt.help) {
        log('run aug-buy-descending.js --dry-run');
        log('run aug-buy-descending.js --dry-run --reserve 1e12');
        log('run aug-buy-descending.js --reserve 1e12');
        log('run aug-buy-descending.js --max-purchases 5');
        log('run aug-buy-descending.js --no-soa');
        return;
    }
    const report = [];
    function say(message) { log(message); report.push(message); }
    const exactButton = (root, label) => Array.from(root.querySelectorAll('button'))
        .find(b => tidy(b.textContent) === label);
    const heading = (title) => Array.from(doc.querySelectorAll('h4'))
        .some(h => tidy(h.textContent) === title);
    const clickElement = (element) => {
        const click = Reflect.get(element, 'click');
        if (typeof click !== 'function')
            throw new TypeError('Navigation element cannot be clicked');
        Reflect.apply(click, element, []);
    };
    // Explicit suffix map: q and Q, s and S are DIFFERENT scales.
    function parseNum(s) {
        const txt = String(s ?? '').replaceAll(',', '').replace(/\s/g, '');
        const m = txt.match(/[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?[kmbtqQsSon]?/);
        if (!m)
            return NaN;
        const raw = m[0];
        const match = raw.match(/^([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)([kmbtqQsSon]?)$/);
        if (!match)
            return NaN;
        const numberText = match[1];
        if (numberText === undefined)
            return NaN;
        const suffix = match[2] ?? '';
        const p = ['', 'k', 'm', 'b', 't', 'q', 'Q', 's', 'S', 'o', 'n'].indexOf(suffix);
        return Number(numberText) * Math.pow(1000, Math.max(0, p));
    }
    const sidebarItems = () => Array.from(doc.querySelectorAll('.MuiListItem-root'));
    const sidebarItem = (label) => sidebarItems().find(el => {
        if (Array.from(el.querySelectorAll('.MuiListItemText-root'))
            .some(n => tidy(n.textContent) === label))
            return true;
        return Array.from(el.querySelectorAll('[aria-label],[title]')).some(n => tidy(n.getAttribute('aria-label')) === label || tidy(n.getAttribute('title')) === label);
    });
    async function waitForPage(label, ms = 3800) {
        const end = Date.now() + ms;
        while (Date.now() < end) {
            if (heading(label))
                return true;
            await sleep(100);
        }
        return heading(label);
    }
    async function goSidebar(label) {
        if (heading(label))
            return;
        let node = sidebarItem(label);
        if (!node && (label === 'Factions' || label === 'Augmentations')) {
            const character = sidebarItem('Character');
            if (character) {
                clickElement(character);
                await sleep(600);
                node = sidebarItem(label);
            }
        }
        if (!node) {
            const found = sidebarItems().map(x => tidy(x.querySelector('.MuiListItemText-root')?.textContent))
                .filter(Boolean);
            throw Error(`Cannot find sidebar '${label}'. Visible DOM labels: ${found.join(' / ') || '(none)'}.`);
        }
        clickElement(node);
        if (!(await waitForPage(label))) {
            throw Error(`Clicked '${label}', but its page did not open. Stop other DOM automation.`);
        }
    }
    const factionRow = (name) => Array.from(doc.querySelectorAll('.factions-joined .MuiPaper-root'))
        .find(p => exactButton(p, 'Augments') && Array.from(p.querySelectorAll('h6'))
        .some(h => tidy(h.textContent).startsWith(name)));
    async function goFactionAugs(faction) {
        await goSidebar('Factions');
        const row = factionRow(faction);
        if (!row)
            throw Error(`No joined-faction entry for ${faction}`);
        const btn = exactButton(row, 'Augments');
        if (!btn)
            throw Error(`No Augments button for ${faction}`);
        btn.click();
        const title = `Faction Augmentations - ${faction}`;
        if (!(await waitForPage(title)))
            throw Error(`Cannot open augmentations for ${faction}`);
        await sleep(delay);
    }
    function augCards() {
        const result = [];
        for (const btn of Array.from(doc.querySelectorAll('button'))) {
            const buttonLabel = tidy(btn.textContent);
            if (buttonLabel !== 'Buy' && buttonLabel !== 'Owned')
                continue;
            const paper = btn.closest('.MuiPaper-root');
            if (!paper)
                continue;
            const title = btn.parentElement?.querySelector('p');
            const name = tidy(title?.textContent).replace(/ - Level \d+$/, '');
            if (!name)
                continue;
            const texts = Array.from(paper.querySelectorAll('p')).map(p => tidy(p.textContent));
            const costText = texts.find(x => x.startsWith('$') && /\d/.test(x));
            const repText = texts.find(x => /\brep$/.test(x) && /\d/.test(x));
            result.push({ name, btn, owned: buttonLabel === 'Owned',
                cost: parseNum(costText), repReq: parseNum(repText) });
        }
        return result;
    }
    async function closePurchaseNotices(name) {
        // Purchase via the UI may open a secondary information dialog.
        for (let retry = 0; retry < 5; retry++) {
            const modal = Array.from(doc.querySelectorAll('.MuiModal-root')).find(el => el.getClientRects().length && tidy(el.textContent).includes(`You purchased ${name}`));
            if (modal) {
                const close = modal.querySelector('button.MuiIconButton-root');
                if (close)
                    clickElement(close);
                await sleep(120);
            }
            else if (retry < 2) {
                await sleep(110);
            }
            else
                break;
        }
    }
    // All prerequisite relationships from v3.0.1 for ordinary faction augs.
    const prereq = new Map();
    function chain(...names) {
        for (let i = 1; i < names.length; i++) {
            const name = names[i];
            const parent = names[i - 1];
            if (name !== undefined && parent !== undefined)
                prereq.set(name, [parent]);
        }
    }
    chain('Combat Rib I', 'Combat Rib II', 'Combat Rib III');
    chain('Augmented Targeting I', 'Augmented Targeting II', 'Augmented Targeting III');
    chain('Cranial Signal Processors - Gen I', 'Cranial Signal Processors - Gen II', 'Cranial Signal Processors - Gen III', 'Cranial Signal Processors - Gen IV', 'Cranial Signal Processors - Gen V');
    chain('Embedded Netburner Module', 'Embedded Netburner Module Core Implant', 'Embedded Netburner Module Core V2 Upgrade', 'Embedded Netburner Module Core V3 Upgrade');
    chain('LuminCloaking-V1 Skin Implant', 'LuminCloaking-V2 Skin Implant');
    chain('Hyperion Plasma Cannon V1', 'Hyperion Plasma Cannon V2');
    chain('Vangelis Virus', 'Vangelis Virus 3.0');
    chain("Stanek's Gift - Genesis", "Stanek's Gift - Awakening", "Stanek's Gift - Serenity");
    chain('The W1ngs of Icarus', 'The B00ts of Perseus', 'The H4mmer of Daedalus', 'The St4ff of Asclepius', 'The L4w of Bayes', 'The B1ade of Solomonoff');
    chain('BLADE-51b Tesla Armor', 'BLADE-51b Tesla Armor: Unibeam Upgrade', 'BLADE-51b Tesla Armor: Omnibeam Upgrade');
    for (const n of ['BLADE-51b Tesla Armor: Energy Shielding Upgrade',
        'BLADE-51b Tesla Armor: IPU Upgrade', 'BLADE-51b Tesla Armor: Power Cells Upgrade'])
        prereq.set(n, ['BLADE-51b Tesla Armor']);
    for (const n of ['Embedded Netburner Module Analyze Engine',
        'Embedded Netburner Module Direct Memory Access Upgrade'])
        prereq.set(n, ['Embedded Netburner Module']);
    for (const n of ['PC Direct-Neural Interface NeuroNet Injector',
        'PC Direct-Neural Interface Optimization Submodule'])
        prereq.set(n, ['PC Direct-Neural Interface']);
    const graphenePrerequisites = [['Graphene Bionic Arms Upgrade', 'Bionic Arms'],
        ['Graphene Bionic Legs Upgrade', 'Bionic Legs'],
        ['Graphene Bionic Spine Upgrade', 'Bionic Spine'],
        ['Graphene BrachiBlades Upgrade', 'BrachiBlades']];
    for (const [child, parent] of graphenePrerequisites)
        prereq.set(child, [parent]);
    // Read installed + queued augmentations before scanning faction pages.
    // Missing the Augmentations page is nonfatal: faction-page Owned buttons
    // still identify duplicates, but prerequisites may be conservatively skipped.
    const owned = new Set();
    try {
        await goSidebar('Augmentations');
        const installed = Array.from(doc.querySelectorAll('h5'))
            .find(h => tidy(h.textContent) === 'Installed Augmentations');
        const installedList = installed?.closest('.MuiPaper-root')?.nextElementSibling;
        for (const p of Array.from(installedList?.querySelectorAll('li p') ?? [])) {
            const name = tidy(p.textContent);
            if (name)
                owned.add(name);
        }
        const purchased = Array.from(doc.querySelectorAll('h5'))
            .find(h => tidy(h.textContent) === 'Purchased Augmentations');
        const purchasedList = purchased?.closest('.MuiPaper-root')?.nextElementSibling;
        for (const p of Array.from(purchasedList?.querySelectorAll('.MuiListItemText-primary') ?? [])) {
            const name = tidy(p.textContent).replace(/ - Level \d+$/, '');
            if (name)
                owned.add(name);
        }
        say(`[OWNED] Detected ${owned.size} installed/queued augmentations.`);
    }
    catch (e) {
        say('[WARN] Owned-augmentation scan unavailable: ' + errorMessage(e));
    }
    const factions = Array.from(ns.getPlayer().factions);
    const items = new Map();
    try {
        await goSidebar('Factions');
        say(`[SCAN] ${factions.length} joined factions; current money ${moneyFmt(ns.getPlayer().money)}`);
        for (const fac of factions) {
            const row = factionRow(fac);
            if (!row) {
                say(`[SKIP] ${fac}: joined faction row not found`);
                continue;
            }
            const repText = Array.from(row.querySelectorAll('p')).map(n => tidy(n.textContent))
                .find(x => /\brep$/.test(x));
            const rep = parseNum(repText);
            if (!Number.isFinite(rep)) {
                say(`[SKIP] ${fac}: cannot parse faction reputation: '${repText}'`);
                continue;
            }
            await goFactionAugs(fac);
            const cards = augCards();
            let valid = 0;
            for (const c of cards) {
                if (c.owned) {
                    owned.add(c.name);
                    continue;
                }
                if (c.name === 'NeuroFlux Governor')
                    continue; // infinite/repeatable
                if (opt.noSoa && c.name.startsWith('SoA - '))
                    continue;
                if (!Number.isFinite(c.cost) || !Number.isFinite(c.repReq))
                    continue;
                valid++;
                let a = items.get(c.name);
                if (!a) {
                    a = { name: c.name, price: c.cost, repReq: c.repReq,
                        soa: c.name.startsWith('SoA - '), sellers: [] };
                    items.set(c.name, a);
                }
                a.sellers.push({ fac, rep });
            }
            say(`[SCAN] ${fac}: ${valid} unowned priced augmentations`);
            await goSidebar('Factions');
        }
    }
    catch (e) {
        say('[ERROR] Scan aborted: ' + errorMessage(e));
        ns.ui.setTailTitle('AUG BUY | SCAN ERROR');
        await ns.write('aug-buy-report.txt', report.join('\n') + '\n', 'w');
        return;
    }
    for (const name of owned)
        items.delete(name);
    const available = [...items.values()];
    for (const a of available) {
        a.sellers.sort((x, y) => y.rep - x.rep);
        const seller = a.sellers.find(x => x.rep + 0.0001 >= a.repReq);
        if (seller)
            a.seller = seller.fac;
        else
            delete a.seller;
    }
    const hasRep = available.filter(a => a.seller !== undefined);
    const noRep = available.filter(a => a.seller === undefined);
    say(`[READY] ${hasRep.length} distinct rep-qualified augmentations; ${noRep.length} require additional faction rep.`);
    say('[INFO] Most expensive eligible first, except mandatory prerequisites. NeuroFlux Governor excluded.');
    say(`[INFO] ${dry ? 'DRY RUN. NO PURCHASES.' : 'LIVE BUY MODE.'} Reserve ${moneyFmt(reserve)}.`);
    if (hasRep.length === 0) {
        ns.ui.setTailTitle('AUG BUY | NOTHING QUALIFIED');
        await ns.write('aug-buy-report.txt', report.join('\n') + '\n', 'w');
        return;
    }
    // Simulate from DISPLAYED starting prices. The actual buyer will check the
    // CURRENT, in-game price and button state every time before committing.
    // The global multiplier (1.9 in BN1) is already included in scanned prices.
    const simulatedOwned = new Set(owned);
    const remaining = new Map(hasRep.map((item) => [item.name, item]));
    const plan = [];
    let budgetMoney = ns.getPlayer().money;
    let genericBought = 0, soaBought = 0;
    while (plan.length < maxPurchases && remaining.size) {
        const candidates = [...remaining.values()].filter(a => {
            if (!(prereq.get(a.name) ?? []).every(x => simulatedOwned.has(x)))
                return false;
            const required = a.repReq * (a.soa ? Math.pow(1.3, soaBought) : 1);
            if (!a.sellers.some(s => s.rep >= required * 0.999995))
                return false;
            const cost = a.price * (a.soa ? Math.pow(7, soaBought) : Math.pow(1.9, genericBought));
            return cost >= 0 && cost <= Math.max(0, budgetMoney - reserve) / 1.002;
        });
        candidates.sort((a, b) => {
            const pa = a.price * (a.soa ? Math.pow(7, soaBought) : Math.pow(1.9, genericBought));
            const pb = b.price * (b.soa ? Math.pow(7, soaBought) : Math.pow(1.9, genericBought));
            return pb - pa || a.name.localeCompare(b.name);
        });
        if (candidates.length === 0)
            break;
        const item = candidates[0];
        if (!item)
            break;
        const cost = item.price * (item.soa ? Math.pow(7, soaBought) : Math.pow(1.9, genericBought));
        const requiredRep = item.repReq * (item.soa ? Math.pow(1.3, soaBought) : 1);
        const chosenSeller = item.sellers.find(s => s.rep >= requiredRep * 0.999995);
        if (!chosenSeller)
            break;
        plan.push({ ...item, estimatedCost: cost, from: chosenSeller.fac });
        budgetMoney -= cost;
        simulatedOwned.add(item.name);
        remaining.delete(item.name);
        if (item.soa)
            soaBought++;
        else
            genericBought++;
    }
    say(`\n[PLAN] ${plan.length} purchases, estimated spend ${moneyFmt(ns.getPlayer().money - budgetMoney)}.`);
    for (let i = 0; i < plan.length; i++) {
        const a = plan[i];
        if (!a)
            continue;
        say(`${String(i + 1).padStart(2, '0')}. ${moneyFmt(a.estimatedCost).padStart(14)} | ${a.name} | ${a.from}`);
    }
    const reasonCounts = { funds: 0, prereq: 0, rep: 0 };
    for (const a of remaining.values()) {
        if (!(prereq.get(a.name) ?? []).every(x => simulatedOwned.has(x)))
            reasonCounts.prereq++;
        else if (!a.sellers.some(s => s.rep >= a.repReq * (a.soa ? Math.pow(1.3, soaBought) : 1)))
            reasonCounts.rep++;
        else
            reasonCounts.funds++;
    }
    say(`[DEFERRED] ${remaining.size} (budget ${reasonCounts.funds}, prerequisites ${reasonCounts.prereq}, rep ${reasonCounts.rep}); ` +
        `${noRep.length} lacked rep at initial scan.`);
    if (!dry && !plan.length)
        say('[DONE] Nothing to purchase within your spending limit.');
    await ns.write('aug-buy-report.txt', report.join('\n') + '\n', 'w');
    if (dry) {
        ns.ui.setTailTitle(`AUG BUY | DRY RUN | ${plan.length} PLANNED`);
        say('\nDRY RUN COMPLETE: NO PURCHASES MADE. Remove --dry-run to buy.');
        await ns.write('aug-buy-report.txt', report.join('\n') + '\n', 'w');
        return;
    }
    // Live buy: verify each item against the CURRENT card and balance.
    let bought = 0, failed = 0;
    for (const item of plan) {
        try {
            await closePurchaseNotices(item.name);
            await goFactionAugs(item.from);
            const card = augCards().find(c => c.name === item.name);
            if (!card || card.owned) {
                say(`[SKIP] ${item.name}: card missing or already owned.`);
                continue;
            }
            if (!Number.isFinite(card.cost) || !Number.isFinite(card.repReq)) {
                say(`[SKIP] ${item.name}: invalid live price/rep requirement.`);
                continue;
            }
            const cash = ns.getPlayer().money;
            // UI prices are rounded, reserve a 0.2% safety margin.
            if (card.cost > Math.max(0, cash - reserve) / 1.002) {
                say(`[SKIP] ${item.name}: ${moneyFmt(card.cost)} exceeds spendable cash ${moneyFmt(cash - reserve)}.`);
                continue;
            }
            if (card.btn.disabled) {
                say(`[SKIP] ${item.name}: game says unavailable (rep/prerequisites/money).`);
                continue;
            }
            card.btn.click();
            await sleep(260);
            // If confirmations are enabled, this opens a modal with a Purchase button.
            const confirm = Array.from(doc.querySelectorAll('.MuiModal-root')).find(m => m.getClientRects().length > 0 &&
                Array.from(m.querySelectorAll('h4')).some(h => tidy(h.textContent) === item.name) &&
                exactButton(m, 'Purchase'));
            if (confirm) {
                // Recheck cash and the live amount before committing.
                if (ns.getPlayer().money - reserve < card.cost * 1.002) {
                    const close = confirm.querySelector('button.MuiIconButton-root');
                    if (close)
                        clickElement(close);
                    say(`[SKIP] ${item.name}: cash changed during confirmation.`);
                    continue;
                }
                const purchaseButton = exactButton(confirm, 'Purchase');
                if (!purchaseButton)
                    throw new Error('Purchase confirmation button disappeared');
                purchaseButton.click();
            }
            // Must observe 'Owned' in the UI: never infer purchase from cash movement.
            let success = false;
            for (let i = 0; i < 22; i++) {
                await sleep(150);
                const now = augCards().find(c => c.name === item.name);
                if (now?.owned) {
                    success = true;
                    break;
                }
            }
            if (!success) {
                say(`[ERROR] ${item.name}: purchase not verified. Stopping to avoid accidental repeat purchases.`);
                failed++;
                break;
            }
            bought++;
            say(`[BOUGHT ${bought}/${plan.length}] ${item.name} | live price ~${moneyFmt(card.cost)} | remaining ${moneyFmt(ns.getPlayer().money)}`);
            await closePurchaseNotices(item.name);
            await ns.write('aug-buy-report.txt', report.join('\n') + '\n', 'w');
            await goSidebar('Factions');
        }
        catch (e) {
            failed++;
            say(`[ERROR] ${item.name}: ${errorMessage(e)}. Stopping to protect your balance.`);
            break;
        }
    }
    ns.ui.setTailTitle(`AUG BUY | ${bought} BOUGHT${failed ? ' | STOPPED' : ''}`);
    say(`\n[DONE] Verified ${bought}/${plan.length} purchases; failures ${failed}; cash ${moneyFmt(ns.getPlayer().money)}.`);
    say('Augmentations are QUEUED ONLY. This script will NOT install/reset.');
    await ns.write('aug-buy-report.txt', report.join('\n') + '\n', 'w');
}

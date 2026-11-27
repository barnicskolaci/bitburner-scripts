/**
 * company-rep-55k-coop-fixed.js | Bitburner v3.0.1 | No Singularity
 * One-pass company reputation + concurrent infiltration cash/rep farming.
 * Requires auto-infiltrate-coop-money.js for --money or
 * auto-infiltrate-coop.js for legacy faction-rep mode.
 * Infiltrations run while company work continues unfocused (80% rep without
 * Neuroreceptor Management Implant). UI handoffs only between missions.
 *
 * run company-rep-55k-coop-fixed.js                         (faction-rep coop)
 * run company-rep-55k-coop-fixed.js --money                 (money coop)
 * run company-rep-55k-coop-fixed.js --target 55000 --reserve 1000000
 * run company-rep-55k-coop-fixed.js --check-interval 30000
 * run company-rep-55k-coop-fixed.js --no-promotions          (skip promotion checks)
 * run company-rep-55k-coop-fixed.js --no-farm                (company-only fallback)
 *
 * Opens native tail (STOP pauses the manager, not the game itself).
 * Do not start your OLD infiltration farmer or other DOM navigation scripts.
 * The manager launches and coordinates the cooperative infiltration farm.
 *
 * Important: After opening the Work screen it MUST click the RIGHT button
 * "Do something else simultaneously"; otherwise the game stays focused on
 * the Work screen and blocks the infiltration UI. The LEFT button stops work.
 * v3.0.1 company Work uses a trusted-click requirement; we invoke its
 * React handler directly, as in the existing UI infiltration farmer.
 */

/** @param {NS} ns */
export async function main(ns) {
  const opts = ns.flags([
    ['target', 55000],
    ['reserve', 1000000],
    ['interval', 2000],
    ['no-promotions', false],
    ['check-interval', 30000],
    ['no-farm', false],
    ['money', false], // Use cooperative infiltration cash farm rather than faction reputation.
  ]);
  const TARGET = Number(opts.target) > 0 ? Number(opts.target) : 55000;
  const RESERVE = Math.max(0, Number(opts.reserve) || 0);
  const INTERVAL = Math.max(1000, Number(opts.interval) || 2000);
  const PROMOTION_STEP = 10000;
  const CHECK_INTERVAL = Math.max(5000, Number(opts['check-interval']) || 30000);
  // The new cooperative companion supports both --money and faction-rep mode.
  // Keep the original companion available for existing users in rep mode.
  const FARM_SCRIPT = opts.money || ns.fileExists('auto-infiltrate-coop-money.js', 'home')
    ? 'auto-infiltrate-coop-money.js' : 'auto-infiltrate-coop.js';
  const wnd = eval('window');
  const doc = wnd['document'];

  // Corporate faction rumours shown in the user's Factions screen.
  // Note: Fulcrum Secret Technologies is the FACTION; employment is at Fulcrum Technologies.
  const EMPLOYERS = [
    { city: 'Aevum', name: 'ECorp' },
    { city: 'Aevum', name: 'Bachman & Associates' },
    { city: 'Aevum', name: 'Clarke Incorporated' },
    { city: 'Aevum', name: 'Fulcrum Technologies' },
    { city: 'Sector-12', name: 'MegaCorp' },
    { city: 'Sector-12', name: 'Four Sigma' },
    { city: 'Sector-12', name: 'Blade Industries' },
    { city: 'Volhaven', name: 'NWO' },
    { city: 'Volhaven', name: 'OmniTek Incorporated' },
    { city: 'Chongqing', name: 'KuaiGong International' },
  ];

  ns.disableLog('ALL');
  ns.ui.openTail();
  ns.ui.setTailTitle(`COMPANY REP + INF FARM ${ns.format.number(TARGET)} | STARTING`);
  ns.ui.resizeTail(640, 430);
  const say = (s) => ns.print(`[COMPANY] ${s}`);
  const warn = (s) => { ns.print(`[COMPANY] ${s}`); ns.tprint(`[COMPANY] ${s}`); };

  // Other UI drivers cannot safely operate with the cooperative pair.
  const conflicts = new Set([
    'auto-infiltrate.js', 'autoinfiltrate.js', 'auto-jobs.js',
    'jobs-dom.js', 'infiltrate-sweep.js', 'auto-backdoor.js',
    'auto-infiltrate-coop.js', 'auto-infiltrate-coop-money.js',
    'autoinfiltrate-money.js', 'auto-infiltrate-money.js',
  ]);
  const busy = ns.ps('home').filter(p => p.pid !== ns.pid && conflicts.has(p.filename));
  if (busy.length) {
    warn('Stop other UI automation first: ' + busy.map(p => p.filename).join(', '));
    ns.ui.setTailTitle('COMPANY REP | BLOCKED');
    return;
  }

  // Shared in-process coordination. No ports or Singularity required.
  // The farm acknowledges a pause ONLY at a mission boundary.
  const lock = { active: true, ownerPid: ns.pid, pauseRequested: true,
    paused: false, pauseAck: 0, farmPid: 0 };
  if (wnd.__companyRep55k?.active) {
    warn('Another company manager is already running.');
    return;
  }
  wnd.__companyRep55k = lock;
  ns.atExit(() => {
    if (wnd.__companyRep55k === lock) {
      lock.active = false;
      lock.pauseRequested = false;
      delete wnd.__companyRep55k;
    }
  });
  let farmHadRun = false;
  let farmEndedReported = false;
  function farmAlive() {
    return !!lock.farmPid && ns.ps('home').some(p => p.pid === lock.farmPid);
  }
  async function pauseFarm() {
    lock.pauseRequested = true;
    if (!farmAlive()) return;
    const start = Date.now();
    let lastNote = start;
    while (!lock.paused) {
      if (!farmAlive()) return;
      if (Date.now() - start > 310000)
        throw Error('Infiltration farm did not release UI after 310s. Inspect its tail.');
      if (Date.now() - lastNote > 30000) {
        say('Waiting for current infiltration to FINISH before changing employer...');
        lastNote = Date.now();
      }
      await ns.sleep(250);
    }
    // Acknowledge then let any pending React updates settle.
    await ns.sleep(150);
  }
  function resumeFarm() { lock.pauseRequested = false; }
  async function ensureFarm() {
    if (opts['no-farm']) { say('Infiltration farm disabled by --no-farm.'); return; }
    if (!ns.fileExists(FARM_SCRIPT, 'home'))
      throw Error(`Missing ${FARM_SCRIPT} on home. Install the companion script first.`);
    const farmArgs = opts.money ? ['--company-coop', '--money'] : ['--company-coop'];
    lock.farmPid = ns.run(FARM_SCRIPT, 1, ...farmArgs);
    if (!lock.farmPid)
      throw Error(`Cannot start ${FARM_SCRIPT}; check available home RAM.`);
    farmHadRun = true;
    say(`Started ${opts.money ? 'CASH' : 'REP'} cooperative infiltration farmer (${FARM_SCRIPT}), PID ${lock.farmPid}.`);
    await pauseFarm(); // Initial handshake before ANY company UI navigation.
    if (!farmAlive()) warn('Infiltration farm exited during startup. See its log.');
  }
  function checkFarmStatus() {
    if (farmHadRun && !farmAlive() && !farmEndedReported) {
      farmEndedReported = true;
      say('Infiltration farm finished or stopped; company work will continue.');
    }
  }

  const uiText = e => (e?.innerText ?? e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const button = (label, root = doc) =>
    [...root.querySelectorAll('button')].find(b => !b.disabled && uiText(b) === label);
  const clickable = name =>
    [...doc.querySelectorAll('span[aria-label]')].find(e => e.getAttribute('aria-label') === name) ||
    [...doc.querySelectorAll('button')].find(b => uiText(b) === name);
  const parseNum = s => {
    const m = String(s).replace(/,/g, '').trim()
      .match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*([kmbtqQsSon]?)/);
    if (!m) return NaN;
    const pow = ['', 'k', 'm', 'b', 't', 'q', 'Q', 's', 'S', 'o', 'n'].indexOf(m[2]);
    return pow >= 0 ? Number(m[1]) * 1000 ** pow : NaN;
  };
  const rateFromRow = (root, label) => {
    const row = [...root.querySelectorAll('tr')].find(r =>
      uiText(r.querySelector('td') || r).toLowerCase().startsWith(label.toLowerCase()));
    if (!row) return NaN;
    const cells = [...row.querySelectorAll('td')];
    return cells.length >= 2 ? parseNum(uiText(cells[cells.length - 1])) : NaN;
  };
  const currentCompanyRep = () => rateFromRow(doc, 'Total reputation:');
  const currentJobRate = () => {
    // Exclude the tooltip's job previews, which also contain a Reputation row.
    const rows = [...doc.querySelectorAll('tr')]
      .filter(r => !r.closest('[role="tooltip"]'));
    const row = rows.find(r =>
      uiText(r.querySelector('td') || r).toLowerCase() === 'reputation:');
    const cells = row ? [...row.querySelectorAll('td')] : [];
    return cells.length > 1 ? parseNum(uiText(cells[cells.length - 1])) : NaN;
  };
  const workPageRep = () => {
    // WorkInProgressRoot displays: "Current Company Reputation: 12.345k"
    const el = [...doc.querySelectorAll('p')]
      .find(p => uiText(p).startsWith('Current Company Reputation:'));
    if (!el) return NaN;
    return parseNum(uiText(el).slice('Current Company Reputation:'.length));
  };

  function sidebar(name) {
    return [...doc.querySelectorAll('.MuiDrawer-root .MuiListItem-root')]
      .find(e => uiText(e) === name);
  }
  async function openSidebar(name) {
    let item = sidebar(name);
    if (!item) {
      sidebar(name === 'City' || name === 'Travel' ? 'World' : 'Character')?.click();
      await ns.sleep(160);
      item = sidebar(name);
    }
    if (!item) throw Error('Sidebar entry missing: ' + name);
    item.click();
    await ns.sleep(300);
  }
  async function waitFor(test, ms = 2300) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (test()) return true;
      await ns.sleep(110);
    }
    return !!test();
  }
  async function dismissJobAlerts() {
    // v3.0.1 job applications open an AlertManager modal. Don't touch other modals.
    for (let i = 0; i < 3; ++i) {
      const modal = [...doc.querySelectorAll('.MuiModal-root')].find(e =>
        /congratulations|now employed|unfortunately|qualify for this position|no promotion available/i.test(uiText(e)));
      if (!modal) return;
      const close = modal.querySelector('[data-testid="CloseIcon"]')?.closest('button') ||
        modal.querySelector('button');
      if (!close) return;
      close.click();
      await ns.sleep(130);
    }
  }
  async function travelTo(city) {
    if (ns.getPlayer().city === city) return;
    if (ns.getServerMoneyAvailable('home') < RESERVE + 200000)
      throw Error(`Need $200k travel fare above $${ns.format.number(RESERVE)} reserve`);
    await openSidebar('Travel');
    let el = button('Travel to ' + city);
    if (!el) {
      // ASCII world map: each city is a single clickable first letter.
      el = [...doc.querySelectorAll('span')].find(e =>
        uiText(e) === city[0] && !e.closest('.MuiDrawer-root') &&
        wnd.getComputedStyle(e).cursor === 'pointer');
    }
    if (!el) throw Error(`Cannot locate travel control for ${city}`);
    el.click();
    await ns.sleep(180);
    const confirm = [...doc.querySelectorAll('.MuiModal-root')]
      .find(e => uiText(e).includes('Would you like to travel to ' + city));
    if (confirm) {
      const confirmButton = button('Travel', confirm);
      if (!confirmButton) throw Error('Travel confirmation missing');
      confirmButton.click();
    }
    if (!(await waitFor(() => ns.getPlayer().city === city)))
      throw Error('Could not travel to ' + city);
    // Optional travel notification can obscure subsequent company screens.
    const notification = [...doc.querySelectorAll('.MuiModal-root')]
      .find(e => /You are now in /.test(uiText(e)));
    notification?.querySelector('[data-testid="CloseIcon"]')?.closest('button')?.click();
    say('Travelled to ' + city);
  }
  async function visitCompany(company) {
    await travelTo(company.city);
    await openSidebar('City');
    const link = clickable(company.name);
    if (!link) throw Error(company.name + ' not on city map');
    link.click();
    if (!(await waitFor(() => ns.getPlayer().location === company.name &&
      !!button('Return to World'))))
      throw Error('Company page not ready: ' + company.name);
    await dismissJobAlerts();
  }
  function jobButtons() {
    return [...doc.querySelectorAll('button')].filter(b =>
      !b.disabled && /^Apply for .+ Job$/.test(uiText(b)));
  }
  async function readTooltipRate(b) {
    // MUI Tooltip opens on React's mouseover, and contains JobSummary's rep/sec.
    b.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true }));
    await ns.sleep(310);
    const tooltips = [...doc.querySelectorAll('[role="tooltip"]')]
      .filter(e => uiText(e).includes('Reputation:'));
    const descriptionId = b.getAttribute('aria-describedby');
    const exact = descriptionId && tooltips.find(t => t.id === descriptionId);
    const shown = exact || tooltips[tooltips.length - 1];
    const result = shown ? rateFromRow(shown, 'Reputation:') : NaN;
    b.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, cancelable: true,
      relatedTarget: doc.body }));
    await ns.sleep(90);
    return result;
  }
  async function applyButton(company, label) {
    const b = jobButtons().find(e => uiText(e) === label);
    if (!b) return false;
    const before = ns.getPlayer().jobs[company.name];
    b.click(); // Job applications don't require isTrusted in v3.0.1.
    await waitFor(() => ns.getPlayer().jobs[company.name] !== before, 1200);
    await ns.sleep(420); // CompanyLocation re-renders on a game cycle.
    await dismissJobAlerts();
    return !!ns.getPlayer().jobs[company.name];
  }
  async function chooseBestJob(company) {
    const oldJob = ns.getPlayer().jobs[company.name] || null;
    const oldRate = oldJob ? currentJobRate() : -Infinity;
    const candidates = jobButtons().map(b => ({ label: uiText(b), node: b }));
    let best = { label: null, rate: Number.isFinite(oldRate) ? oldRate : -Infinity };
    let fallback = false;
    for (const entry of candidates) {
      const rate = await readTooltipRate(entry.node);
      if (!Number.isFinite(rate)) { fallback = true; break; }
      if (rate > best.rate + 0.005) best = { label: entry.label, rate };
    }
    if (!fallback) {
      if (best.label) {
        if (!await applyButton(company, best.label))
          throw Error('Job application failed: ' + best.label);
      }
    } else {
      // Tooltip timing varies with MUI settings. Reliable fallback: apply
      // each qualified job, read its real summary rate, then restore the best.
      say(company.name + ': tooltip rates unavailable; testing eligible roles directly.');
      let bestActual = { label: null, title: oldJob, rate: Number.isFinite(oldRate) ? oldRate : -Infinity };
      for (const entry of candidates) {
        if (!await applyButton(company, entry.label)) continue;
        const rate = currentJobRate();
        const title = ns.getPlayer().jobs[company.name];
        if (Number.isFinite(rate) && rate > bestActual.rate + 0.005)
          bestActual = { label: entry.label, title, rate };
      }
      best = bestActual;
      if (best.title && ns.getPlayer().jobs[company.name] !== best.title) {
        // Restore the highest-rep role, including the ORIGINAL role if all
        // sampled positions were worse. Do not leave the weakest job active.
        const restore = best.label || jobButtons().map(uiText)
          .find(label => label === `Apply for ${best.title} Job`);
        if (!restore || !await applyButton(company, restore))
          throw Error(`Cannot restore optimal job: ${best.title}`);
      }
    }
    const newJob = ns.getPlayer().jobs[company.name] || null;
    if (!newJob) return { ok: false, changed: false, title: 'not employed', rate: NaN };
    const rate = currentJobRate();
    return { ok: true, changed: newJob !== oldJob,
      title: newJob, rate: Number.isFinite(rate) ? rate : best.rate };
  }
  function trustedClick(btn) {
    const key = Object.keys(btn).find(k => k.startsWith('__reactProps$'));
    const fn = key && btn[key]?.onClick;
    if (typeof fn !== 'function') return false;
    fn({ isTrusted: true, currentTarget: btn, target: btn,
      preventDefault() {}, stopPropagation() {} });
    return true;
  }
  // Enter the focused Work screen for this employer.
  // IMPORTANT: Starting Work is not enough; the right-hand button must be
  // clicked to let the companion farm control the UI concurrently.
  async function focusCompanyWork(company) {
    const work = button('Work');
    if (!work || !trustedClick(work))
      throw Error('Could not activate trusted Work handler at ' + company.name);
    if (!(await waitFor(() => [...doc.querySelectorAll('h6')].some(h =>
      uiText(h).includes('You are currently working as a') &&
      uiText(h).includes(company.name)) &&
      !!button('Do something else simultaneously'), 3000))) {
      throw Error('Focused Work page did not start at ' + company.name);
    }
  }
  async function startWorking(company) {
    await focusCompanyWork(company);
    const background = button('Do something else simultaneously');
    if (!background) throw Error('Background-work button missing at ' + company.name);
    background.click(); // RIGHT button. Do NOT use "Stop working" here.
    if (!(await waitFor(() => !button('Do something else simultaneously'), 3000)))
      throw Error('Could not leave focused Work screen at ' + company.name);
    say(`${company.name}: "Do something else simultaneously" clicked; company work continues unfocused.`);
    await ns.sleep(170);
  }
  async function stopWorking(company) {
    // A completed employer really should be stopped, but ONLY after the 55k
    // target has been confirmed. Re-focus just to expose the left-hand button.
    await focusCompanyWork(company);
    const stop = button('Stop working');
    if (!stop) throw Error('Stop working button missing at ' + company.name);
    stop.click();
    if (!(await waitFor(() => !button('Stop working'), 3000)))
      throw Error('Could not stop completed job at ' + company.name);
    say(`${company.name}: stopped company job after reaching the target.`);
  }

  let successes = 0, skipped = 0, failed = 0;
  const currentCity = ns.getPlayer().city;
  const cityOrder = [currentCity, ...new Set(EMPLOYERS.map(x => x.city))]
    .filter((v, i, a) => a.indexOf(v) === i);
  const queue = cityOrder.flatMap(city => EMPLOYERS.filter(x => x.city === city));
  say(`${queue.length} employers, target ${ns.format.number(TARGET)} company reputation each.`);
  say('Selecting the best qualified job by REPUTATION/SEC, not salary.');
  say(`Company work continues while the ${opts.money ? 'cash' : 'faction-rep'} farmer uses the game UI.`);
  say('Using RIGHT "Do something else simultaneously" after every job start.');
  try {
    await ensureFarm();
    // Initial pause is active; manager owns the UI at this point.
    // Recover from an OLD manager run that left the game stuck on a focused
    // Company Work screen (as in the reported screenshot). Clicking RIGHT
    // lets us navigate without cancelling the work already in progress.
    const oldWorkPage = [...doc.querySelectorAll('h6')].some(h =>
      uiText(h).includes('You are currently working as a'));
    const oldBackgroundButton = button('Do something else simultaneously');
    if (oldWorkPage && oldBackgroundButton) {
      oldBackgroundButton.click();
      if (!(await waitFor(() => !button('Do something else simultaneously'), 3000)))
        throw Error('Could not release the existing focused Work screen');
      say('Recovered existing job: clicked RIGHT "Do something else simultaneously".');
    }
    for (let i = 0; i < queue.length; ++i) {
      const comp = queue[i];
      ns.ui.setTailTitle(`COMPANY+INF | ${i+1}/${queue.length} | ${comp.name}`);
      try {
        await pauseFarm();
        say(`[${i + 1}/${queue.length}] ${comp.name} (${comp.city})`);
        await visitCompany(comp);
        let rep = currentCompanyRep();
        if (Number.isFinite(rep) && rep >= TARGET) {
          say(`${comp.name}: already ${ns.format.number(rep)} rep. Skipping.`);
          skipped++;
          continue;
        }
        let job = await chooseBestJob(comp);
        if (!job.ok) {
          warn(`${comp.name}: no eligible job. Skipping.`);
          failed++;
          continue;
        }
        rep = currentCompanyRep();
        if (!Number.isFinite(rep))
          throw Error('Cannot read company reputation at ' + comp.name);
        if (rep >= TARGET) {
          say(`${comp.name}: already ${ns.format.number(rep)}. Skipping.`);
          skipped++;
          continue;
        }
        let nextPromotion = Math.min(TARGET,
          Math.max(10000, (Math.floor(rep / PROMOTION_STEP) + 1) * PROMOTION_STEP));
        say(`Working as ${job.title} (${ns.format.number(job.rate)} focused rep/s).`);
        await startWorking(comp);
        // startWorking clicked RIGHT "Do something else simultaneously".
        // This keeps the job running, at the unfocused rate, while the farmer navigates.
        resumeFarm();
        let lastPrint = 0;
        let lastRep = rep;
        let stallCount = 0;
        while (rep < TARGET) {
          await ns.sleep(CHECK_INTERVAL);
          await pauseFarm(); // If infiltrating, finish mission before UI handoff.
          checkFarmStatus();
          await visitCompany(comp);
          rep = currentCompanyRep();
          if (!Number.isFinite(rep))
            throw Error('Cannot read company reputation at ' + comp.name);
          if (rep >= TARGET) {
            say(`DONE ${comp.name}: ${ns.format.number(rep)} / ${ns.format.number(TARGET)} rep.`);
            // Stop this employer ONLY after reaching the target.
            await stopWorking(comp);
            successes++;
            break;
          }
          if (rep <= lastRep + 1) {
            stallCount++;
            if (stallCount >= 3)
              throw Error(`${comp.name} reputation is not increasing. Is the job still active?`);
          } else { stallCount = 0; }
          lastRep = rep;
          if (Date.now() - lastPrint > 10000) {
            say(`${comp.name}: ${ns.format.number(rep)} / ${ns.format.number(TARGET)} company rep.`);
            lastPrint = Date.now();
          }
          if (!opts['no-promotions'] && rep >= nextPromotion && nextPromotion < TARGET) {
            const previous = job.title;
            job = await chooseBestJob(comp);
            if (!job.ok) throw Error('Lost company employment during promotion check');
            if (job.title !== previous)
              say(`PROMOTED: ${previous} -> ${job.title} (${ns.format.number(job.rate)} rep/s)`);
            nextPromotion = Math.min(TARGET,
              (Math.floor(rep / PROMOTION_STEP) + 1) * PROMOTION_STEP);
          }
          await startWorking(comp);
          resumeFarm();
        }
      } catch (err) {
        failed++;
        warn(`${comp.name}: ${String(err)}.`);
        // If a UI error left us stuck on Work, release it without stopping the
        // job. Otherwise later employer checks and the farmer cannot navigate.
        const background = button('Do something else simultaneously');
        if (background) {
          background.click();
          await ns.sleep(250);
          say(`${comp.name}: recovered from focused Work screen via RIGHT button.`);
        }
        // Continue with next company, but ensure the farm is paused first.
      }
    }
  } catch (err) {
    failed++;
    warn('Manager stopped: ' + String(err));
  } finally {
    // Never strand the farmer on a paused wait, even if manager exits early.
    resumeFarm();
    lock.active = false;
    if (wnd.__companyRep55k === lock) delete wnd.__companyRep55k;
    checkFarmStatus();
  }
  say(`FINISHED: ${successes} reached target, ${skipped} already done, ${failed} skipped/errors.`);
  if (farmAlive()) say(`${opts.money ? 'Cash' : 'Faction-reputation'} farm remains running in its own tail window.`);
  ns.ui.setTailTitle(`COMPANY REP | DONE (${successes + skipped}/${queue.length})`);
}
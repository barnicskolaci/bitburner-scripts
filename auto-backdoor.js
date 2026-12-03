/**
 * backdoor-ui.js | Bitburner 3.x | No Singularity needed
 *
 * Auto-root and backdoor every eligible normal server by entering
 * terminal commands through Bitburner's React terminal input.
 *
 * IMPORTANT: Keep the TERMINAL tab visible and do not type in it
 * while this script runs. This uses unsupported UI internals.
 *
 * run backdoor-ui.js             Continuous scanning every 60 seconds
 * run backdoor-ui.js --once      One complete pass
 * run backdoor-ui.js --dry-run   Show eligible hosts and routes; no changes
 *
 * Excludes w0r1d_d43m0n (backdooring it ends a BitNode).
 */
const CFG = {
    scanEveryMs: 60000,
    commandSettleMs: 100,
    keySettleMs: 50,
    commandTimeoutMs: 4000,
    terminalPollMs: 250,
    backdoorPollMs: 200,
    backdoorBufferMs: 20000,
    retryFailedMs: 120000,
};
const IMPORTANT = [
    'CSEC', 'avmnite-02h', 'I.I.I.I', 'run4theh111z',
    'fulcrumassets', 'The-Cave',
];
const EXCLUDE = new Set(['home', 'darkweb', 'w0r1d_d43m0n']);
function buildNetwork(ns) {
    const parents = new Map([['home', null]]);
    const nodes = ['home'];
    for (let i = 0; i < nodes.length; i++) {
        const host = nodes[i];
        if (host === undefined)
            continue;
        for (const next of ns.scan(host)) {
            if (!parents.has(next)) {
                parents.set(next, host);
                nodes.push(next);
            }
        }
    }
    return { nodes, parents };
}
function routeTo(parents, host) {
    const route = [];
    let here = host;
    while (here !== 'home') {
        if (!parents.has(here))
            return null;
        route.unshift(here);
        const parent = parents.get(here);
        if (parent == null)
            return null;
        here = parent;
    }
    return route;
}
function tryRoot(ns, host) {
    if (ns.hasRootAccess(host))
        return true;
    const methods = [
        ['BruteSSH.exe', h => ns.brutessh(h)],
        ['FTPCrack.exe', h => ns.ftpcrack(h)],
        ['relaySMTP.exe', h => ns.relaysmtp(h)],
        ['HTTPWorm.exe', h => ns.httpworm(h)],
        ['SQLInject.exe', h => ns.sqlinject(h)],
    ];
    const ready = methods.filter(([program]) => ns.fileExists(program, 'home'));
    try {
        if (ready.length < ns.getServerNumPortsRequired(host))
            return false;
        for (const [, open] of ready) {
            try {
                open(host);
            }
            catch { /* already open or unsuitable */ }
        }
        ns.nuke(host);
    }
    catch { /* a server may not support normal rooting */ }
    return ns.hasRootAccess(host);
}
function candidates(ns, graph, dryRun) {
    const list = [];
    for (const host of graph.nodes) {
        if (EXCLUDE.has(host) || host.startsWith('hacknet-'))
            continue;
        let server;
        try {
            server = ns.getServer(host);
        }
        catch {
            continue;
        }
        if (server.purchasedByPlayer || server.backdoorInstalled)
            continue;
        const level = server.requiredHackingSkill;
        if (level !== undefined && level > ns.getHackingLevel())
            continue;
        // Only rooted machines can be backdoored. In normal mode, try
        // the same port-opening programs used by controller-v4.
        if (dryRun ? !ns.hasRootAccess(host) : !tryRoot(ns, host))
            continue;
        const route = routeTo(graph.parents, host);
        if (!route)
            continue;
        list.push({ host, route, level });
    }
    list.sort((a, b) => {
        const pa = IMPORTANT.indexOf(a.host);
        const pb = IMPORTANT.indexOf(b.host);
        const rankA = pa < 0 ? 999 : pa;
        const rankB = pb < 0 ? 999 : pb;
        return rankA - rankB || (a.level ?? Number.NaN) - (b.level ?? Number.NaN) || a.host.localeCompare(b.host);
    });
    return list;
}
function promptHost(input) {
    const label = input?.previousElementSibling?.textContent || '';
    const match = label.match(/\[([^\]\s]+)\s+\//);
    return match?.[1] ?? null;
}
function isRecord(value) {
    return typeof value === 'object' && value !== null;
}
function isTerminalInput(input) {
    return input !== null && 'value' in input && typeof input['value'] === 'string' &&
        'disabled' in input && typeof input['disabled'] === 'boolean';
}
function isTerminalHandlers(value) {
    if (!isRecord(value))
        return false;
    return typeof value['onChange'] === 'function' && typeof value['onKeyDown'] === 'function';
}
function propsFor(input) {
    const key = Object.keys(input).find(k => k.startsWith('__reactProps'));
    const handlers = key ? Reflect.get(input, key) : undefined;
    if (!isTerminalHandlers(handlers)) {
        throw new Error('Terminal React input handlers not found. Game UI may have changed.');
    }
    return handlers;
}
/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog('ALL');
    if (ns.getHostname() !== 'home') {
        ns.tprint('ERROR: Run backdoor-ui.js on home.');
        return;
    }
    if (ns.ps('home').filter(p => p.filename === ns.getScriptName()).length > 1) {
        ns.tprint('ERROR: Another backdoor-ui.js is already running.');
        return;
    }
    const dryRun = ns.args.includes('--dry-run');
    const once = dryRun || ns.args.includes('--once');
    const doc = eval('document'); // Unofficial Bitburner UI access
    const failedUntil = new Map();
    let completed = 0;
    let scanned = 0;
    let warned = false;
    function terminalInput() {
        const input = doc.getElementById('terminal-input');
        return isTerminalInput(input) ? input : null;
    }
    async function waitForTerminal() {
        let previousWarning = 0;
        while (true) {
            const input = terminalInput();
            if (input && !input.disabled)
                return input;
            if (Date.now() - previousWarning > 10000) {
                ns.tprint('WAIT: Keep the Terminal tab open; any active terminal action must finish.');
                previousWarning = Date.now();
            }
            await ns.sleep(CFG.terminalPollMs);
        }
    }
    async function send(command, expectedHost = null) {
        let input = await waitForTerminal();
        if (input.value.trim() !== '') {
            throw new Error('Terminal contains an unfinished command. Clear it before running.');
        }
        // Inject the text through React's own handler. Give React one
        // render to update its internal state BEFORE pressing Enter.
        input.value = command;
        propsFor(input).onChange({ target: input });
        await ns.sleep(CFG.keySettleMs);
        const refreshedInput = terminalInput();
        if (!refreshedInput || refreshedInput.disabled) {
            throw new Error('Terminal disappeared or is busy while sending: ' + command);
        }
        input = refreshedInput;
        propsFor(input).onKeyDown({
            key: 'Enter', target: input, currentTarget: input,
            preventDefault() { }, stopPropagation() { },
            ctrlKey: false, altKey: false, shiftKey: false,
        });
        if (expectedHost) {
            const deadline = Date.now() + CFG.commandTimeoutMs;
            while (Date.now() < deadline) {
                await ns.sleep(CFG.commandSettleMs);
                const now = terminalInput();
                if (now && promptHost(now) === expectedHost)
                    return;
            }
            const actual = promptHost(terminalInput());
            throw new Error(`Terminal navigation failed: expected ${expectedHost}, saw ${actual ?? 'unknown'}`);
        }
        await ns.sleep(CFG.commandSettleMs);
    }
    async function install(host, route) {
        await send('home', 'home');
        for (const hop of route)
            await send('connect ' + hop, hop);
        if (promptHost(terminalInput()) !== host) {
            throw new Error('Not connected to ' + host);
        }
        ns.print('BACKDOOR: ' + host + ' (route: home -> ' + route.join(' -> ') + ')');
        await send('backdoor');
        // Game terminal backdoor takes approximately hackTime/4.
        // Poll the real installed flag rather than assuming success.
        const deadline = Date.now() + Math.max(15000, ns.getHackTime(host) / 4 + CFG.backdoorBufferMs);
        while (Date.now() < deadline) {
            if (ns.getServer(host).backdoorInstalled) {
                // Don't inject the next command while a timed action is active.
                await waitForTerminal();
                return true;
            }
            const input = terminalInput();
            // If the terminal is idle again and no backdoor was installed,
            // the command failed (for example if the game rejected it).
            if (input && !input.disabled && Date.now() + 1000 < deadline) {
                await ns.sleep(400);
                if (!ns.getServer(host).backdoorInstalled && !terminalInput()?.disabled) {
                    throw new Error('Backdoor command ended without installing on ' + host);
                }
            }
            await ns.sleep(CFG.backdoorPollMs);
        }
        throw new Error('Timed out backdooring ' + host + '; check the Terminal.');
    }
    ns.tprint('BACKDOOR UI AUTO: ' + (dryRun ? 'DRY RUN' : once ? 'ONE PASS' : 'WATCH MODE') +
        ' | No Singularity | World Daemon excluded');
    ns.print('Keep the Terminal tab visible. Do not type into it while running.');
    while (true) {
        const graph = buildNetwork(ns);
        const jobs = candidates(ns, graph, dryRun);
        scanned++;
        ns.print(`SCAN #${scanned}: ${graph.nodes.length} discovered, ${jobs.length} currently eligible.`);
        if (dryRun) {
            for (const job of jobs)
                ns.tprint(job.host + ': home; ' +
                    job.route.map(h => 'connect ' + h).join('; ') + '; backdoor');
            ns.tprint(`DRY RUN: ${jobs.length} eligible servers. No changes made.`);
            return;
        }
        for (const job of jobs) {
            if (Date.now() < (failedUntil.get(job.host) || 0))
                continue;
            if (ns.getServer(job.host).backdoorInstalled)
                continue;
            try {
                await install(job.host, job.route);
                completed++;
                ns.tprint(`BACKDOORED: ${job.host} (${completed} this run)`);
                failedUntil.delete(job.host);
            }
            catch (error) {
                ns.tprint(`BACKDOOR ERROR [${job.host}]: ${String(error)}`);
                // Navigation failures indicate UI compatibility trouble.
                // Stop rather than sending more commands to a wrong server.
                if (/Terminal|navigation|connected|React|unfinished command/i.test(String(error))) {
                    ns.tprint('STOPPED: Terminal interface needs attention.');
                    return;
                }
                failedUntil.set(job.host, Date.now() + CFG.retryFailedMs);
            }
        }
        // Leave the user's terminal on home after each pass.
        const currentInput = terminalInput();
        if (currentInput && !currentInput.disabled && promptHost(currentInput) !== 'home') {
            try {
                await send('home', 'home');
            }
            catch (e) {
                ns.tprint('Could not return terminal to home: ' + String(e));
            }
        }
        if (once) {
            ns.tprint(`BACKDOOR UI finished: ${completed} installed this run.`);
            return;
        }
        if (!warned && completed === 0 && jobs.length === 0) {
            ns.print('Nothing eligible right now. Watching for new hacking levels or servers.');
            warned = true;
        }
        await ns.sleep(CFG.scanEveryMs);
    }
}

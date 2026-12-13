const supportedGames = ['blackjack', 'roulette'];
export function autocomplete(_data, args) {
    const lastFlag = args.length > 1 ? args[args.length - 2] : null;
    if (lastFlag === '--game')
        return supportedGames;
    return [];
}
function getSelectedGame(rawArgs) {
    for (let i = 0; i < rawArgs.length; i++) {
        if (rawArgs[i] !== '--game')
            continue;
        const value = rawArgs[i + 1];
        return typeof value === 'string' ? value : 'roulette';
    }
    return 'roulette';
}
function removeGameArg(rawArgs) {
    const forwardedArgs = [];
    for (let i = 0; i < rawArgs.length; i++) {
        if (rawArgs[i] === '--game') {
            i++;
            continue;
        }
        const arg = rawArgs[i];
        if (arg === '--bootstrap-seed')
            continue;
        if (arg !== undefined)
            forwardedArgs.push(arg);
    }
    return forwardedArgs;
}
function filterArgsForGame(game, rawArgs) {
    const allowedFlags = game === 'roulette' ? new Set([
        '--click-sleep-time',
        '--find-sleep-time',
        '--enable-logging',
        '--training-bet',
        '--disable-gym-training',
        '--disable-darknet',
        '--kill-all-scripts',
        '--no-deleting-remote-files',
        '--on-completion-script',
        '--on-completion-script-args',
    ]) : null;
    const forwardedArgs = removeGameArg(rawArgs);
    if (!allowedFlags)
        return forwardedArgs;
    const filteredArgs = [];
    for (let i = 0; i < forwardedArgs.length; i++) {
        const arg = forwardedArgs[i];
        if (arg === undefined)
            continue;
        if (typeof arg !== 'string' || !arg.startsWith('--')) {
            filteredArgs.push(arg);
            continue;
        }
        if (!allowedFlags.has(arg)) {
            i++;
            continue;
        }
        filteredArgs.push(arg);
        const nextArg = forwardedArgs[i + 1];
        if (i + 1 < forwardedArgs.length && !(typeof nextArg === 'string' && nextArg.startsWith('--'))) {
            i++;
            if (nextArg !== undefined)
                filteredArgs.push(nextArg);
        }
    }
    return filteredArgs;
}
/** Raise travel money without infiltration. The game's crime work repeats automatically. */
async function fundCasinoSeed(ns) {
    if (ns.getPlayer().money >= 300000)
        return;
    const doc = eval("document");
    const findButton = (prefix) => Array.from(doc.querySelectorAll("button")).find(button => button.textContent?.trim().startsWith(prefix));
    const click = (element) => {
        const key = Object.keys(element).find(k => k.startsWith("__reactProps$"));
        const handler = key ? Reflect.get(Reflect.get(element, key), "onClick") : null;
        if (typeof handler === "function")
            Reflect.apply(handler, undefined, [{ isTrusted: true }]);
        else
            element.click();
    };
    ns.print("INFO: Earning $300k casino seed money by shoplifting.");
    while (ns.getPlayer().money < 300000) {
        const dismiss = findButton("Decide later");
        if (dismiss)
            click(dismiss);
        else if (!findButton("Stop committing crime")) {
            const shoplift = findButton("Shoplift (");
            const stop = findButton("Stop ");
            const slums = doc.querySelector('[aria-label="The Slums"]');
            const city = Array.from(doc.querySelectorAll('[role="button"]')).find(element => element.textContent?.trim() === "City");
            if (shoplift)
                click(shoplift);
            else if (stop)
                click(stop);
            else if (slums)
                click(slums);
            else if (city)
                click(city);
        }
        await ns.sleep(500);
    }
    const stop = findButton("Stop committing crime");
    if (stop)
        click(stop);
}
/** @param {NS} ns **/
export async function main(ns) {
    const game = getSelectedGame(ns.args);
    const gameScript = game === 'blackjack' ? 'casino-blackjack.js' :
        game === 'roulette' ? 'casino-roulette.js' : null;
    if (gameScript) {
        if (ns.args.includes('--bootstrap-seed'))
            await fundCasinoSeed(ns);
        ns.spawn(gameScript, {
            threads: 1,
            spawnDelay: 100,
        }, ...filterArgsForGame(game, ns.args));
        return;
    }
    ns.tprint(`ERROR: Unsupported casino game "${game}". Supported values: ${supportedGames.join(', ')}`);
}

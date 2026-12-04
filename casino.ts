const supportedGames = ['blackjack', 'roulette'];
import type { NS } from './types/NetscriptDefinitions.js';

export function autocomplete(_data: unknown, args: string[]): string[] {
    const lastFlag = args.length > 1 ? args[args.length - 2] : null;
    if (lastFlag === '--game')
        return supportedGames;
    return [];
}

function getSelectedGame(rawArgs: (string | number | boolean)[]): string {
    for (let i = 0; i < rawArgs.length; i++) {
        if (rawArgs[i] !== '--game')
            continue;
        const value = rawArgs[i + 1];
        return typeof value === 'string' ? value : 'roulette';
    }
    return 'roulette';
}

function removeGameArg(rawArgs: (string | number | boolean)[]): (string | number | boolean)[] {
    const forwardedArgs: (string | number | boolean)[] = [];
    for (let i = 0; i < rawArgs.length; i++) {
        if (rawArgs[i] === '--game') {
            i++;
            continue;
        }
        const arg = rawArgs[i];
        if (arg !== undefined) forwardedArgs.push(arg);
    }
    return forwardedArgs;
}

function filterArgsForGame(game: string, rawArgs: (string | number | boolean)[]): (string | number | boolean)[] {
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
    const filteredArgs: (string | number | boolean)[] = [];
    for (let i = 0; i < forwardedArgs.length; i++) {
        const arg = forwardedArgs[i];
        if (arg === undefined) continue;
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
            if (nextArg !== undefined) filteredArgs.push(nextArg);
        }
    }
    return filteredArgs;
}

/** @param {NS} ns **/
export async function main(ns: NS): Promise<void> {
    const game = getSelectedGame(ns.args);
    const gameScript = game === 'blackjack' ? 'casino-blackjack.js' :
        game === 'roulette' ? 'casino-roulette.js' : null;
    if (gameScript) {
        ns.spawn(gameScript, {
            threads: 1,
            spawnDelay: 100,
        }, ...filterArgsForGame(game, ns.args));
        return;
    }

    ns.tprint(`ERROR: Unsupported casino game "${game}". Supported values: ${supportedGames.join(', ')}`);
}


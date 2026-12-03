import type { NS } from '@ns';
import { getConfiguration, formatRam, formatMoney, formatNumber } from './helpers.js'

const argsSchema = [
    ['hide-stats', false], // Set to false to hide detailed server statistics (RAM, max money, etc...)
] as const;

export function autocomplete(data: { flags(schema: [string, string | number | boolean | string[]][]): unknown }, _args: string[]): string[] {
    Reflect.apply(data.flags, data, [argsSchema]);
    return [];
}

/**
 * @param {NS} ns
 * @returns interactive server map
 */
export function main(ns: NS): void {
    const options = getConfiguration(ns, argsSchema);
    if (!options) return;
    const showStats = !options['hide-stats'];
    const factionServers = ["CSEC", "avmnite-02h", "I.I.I.I", "run4theh111z", "w0r1d_d43m0n", "fulcrumassets"];
    const css = `    <style id="scanCSS">
        .serverscan {white-space:pre; color:#ccc; font:14px consolas,monospace; line-height: 16px; }
        .serverscan .server {color:#080; cursor:pointer; text-decoration:underline;}
        .serverscan .faction {color:#088;}
        .serverscan .rooted {color:#6f3;}
        .serverscan .rooted.faction {color:#0ff;}
        .serverscan .rooted::before {color:#6f3;}
        .serverscan .hack {display:inline-block;}
        .serverscan .red {color:red;}
        .serverscan .green {color:green;}
        .serverscan .backdoor {color:#6f3;}
        .serverscan .backdoor.faction {color:#0ff;}
        .serverscan .backdoor > a {cursor:pointer; text-decoration:underline;}
        .serverscan .cct {color:#0ff;}
        .serverscan .serverStats {color:#8AA;}
    </style>`;
    const doc = eval("document");
    const terminalInput = doc.getElementById("terminal-input");
    if (!terminalInput) throw new Error("This script must be run while the terminal is visible.");
    const terminalEventHandlerKey = Object.keys(terminalInput)[1];
    if (terminalEventHandlerKey === undefined) throw new Error("Terminal input event handler was not found.");
    const terminalEventHandler = terminalInput[terminalEventHandlerKey];

    function terminalInsert(html: string): void {
        const term = doc.getElementById("terminal");
        if (!term) throw new Error("This script must be run while the terminal is visible.");
        term.insertAdjacentHTML('beforeend', `<li>${html}</li>`);
    }
    async function setNavCommand(inputValue: string): Promise<void> {
        terminalInput.value = inputValue
        terminalEventHandler.onChange({ target: terminalInput })
        terminalInput.focus()
        await terminalEventHandler.onKeyDown({ key: 'Enter', preventDefault: () => 0 })
    }

    const myHackLevel = ns.getHackingLevel();

    function getServerInfo(serverName: string) {
        const server = ns.getServer(serverName) ?? {};
        const purchasedByPlayer = server.purchasedByPlayer ?? (serverName === "home" || serverName.startsWith("daemon") || serverName.startsWith("hacknet-server-"));
        type NumericServerField = 'requiredHackingSkill' | 'moneyMax' | 'moneyAvailable' | 'hackDifficulty' | 'minDifficulty' | 'maxRam' | 'ramUsed';
        function fallback(field: NumericServerField, getter: () => number, defaultValue: number): number;
        function fallback(field: 'hasAdminRights', getter: () => boolean, defaultValue: boolean): boolean;
        function fallback(field: NumericServerField | 'hasAdminRights', getter: () => number | boolean, defaultValue: number | boolean): number | boolean {
            if (server[field] != null) return server[field];
            try {
                return getter();
            } catch {
                return defaultValue;
            }
        };
        return {
            ...server,
            requiredHackingSkill: fallback("requiredHackingSkill", () => purchasedByPlayer ? 0 : ns.getServerRequiredHackingLevel(serverName), 0),
            hasAdminRights: fallback("hasAdminRights", () => ns.hasRootAccess(serverName), false),
            purchasedByPlayer,
            backdoorInstalled: server.backdoorInstalled ?? false,
            moneyMax: fallback("moneyMax", () => ns.getServerMaxMoney(serverName), 0),
            moneyAvailable: fallback("moneyAvailable", () => ns.getServerMoneyAvailable(serverName), 0),
            hackDifficulty: fallback("hackDifficulty", () => ns.getServerSecurityLevel(serverName), 0),
            minDifficulty: fallback("minDifficulty", () => ns.getServerMinSecurityLevel(serverName), 0),
            maxRam: fallback("maxRam", () => ns.getServerMaxRam(serverName), 0),
            ramUsed: fallback("ramUsed", () => ns.getServerUsedRam(serverName), 0),
        };
    }
    function createServerEntry(serverName: string): string {
        const server = getServerInfo(serverName);
        const requiredHackLevel = server.requiredHackingSkill;
        const rooted = server.hasAdminRights;
        const canHack = requiredHackLevel <= myHackLevel;
        const shouldBackdoor = !server.backdoorInstalled && canHack && serverName != 'home' && rooted && !server.purchasedByPlayer;
        const contracts = ns.ls(serverName, ".cct");
        return `<span id="${serverName}">`
            + `<a class="server${factionServers.includes(serverName) ? " faction" : ""}`
            + `${rooted ? " rooted" : ""}">${serverName}</a>`
            + (server.purchasedByPlayer ? '' : ` <span class="hack ${(canHack ? 'green' : 'red')}">(${requiredHackLevel})</span>`)
            + `${(shouldBackdoor ? ` <span class="${factionServers.includes(serverName) ? "faction " : ""}backdoor">[<a>backdoor</a>]</span>` : '')}`
            + ` ${contracts.map(c => `<span class="cct" title="${c}">@</span>`).join('')}`
            + (showStats ? ` <span class="serverStats">... ` +
                `Money: ` + ((server.moneyMax ?? 0 > 0 ? `${formatMoney(server.moneyAvailable ?? 0, 4, 1).padStart(7)} / ` : '') +
                    `${formatMoney(server.moneyMax ?? 0, 4, 1).padStart(7)} `).padEnd(18) +
                `Sec: ${formatNumber(server.hackDifficulty ?? 0, 0, 0).padStart(3)}/${formatNumber(server.minDifficulty ?? 0, 0, 0)} `.padEnd(13) +
                `RAM: ${formatRam(server.maxRam ?? 0).replace(' ', '').padStart(6)}` + (
                    server.maxRam ?? 0 > 0 ? ` (${formatNumber(server.ramUsed * 100.0 / server.maxRam, 0, 1)}% used)` : '') +
                `</span>` : '')
            + "</span>"
    }
    function buildOutput(parent = "home", prefix: string[] = ["\n"]): string {
        let output = prefix.join("") + createServerEntry(parent);
        if (showStats) { // Roughly right-align server stats if enabled
            const expectedLength = parent.length + (2 * prefix.length) + (output.includes('backdoor') ? 11 : 0) +
                (output.match(/@/g) || []).length + (((output.match(/\(\d+\)/g) || [{ length: -1 }])[0].length) + 1);
            output = output.replace('...', '.'.repeat(Math.max(1, 60 - expectedLength)));
        }
        for (let i = 0; i < servers.length; i++) {
            const parentIndex = parentByIndex[i];
            if (parentIndex !== parent) continue;
            const newPrefix = prefix.slice();
            const appearsAgain = parentByIndex.slice(i + 1).includes(parentIndex);
            const lastElementIndex = newPrefix.length - 1;

            newPrefix.push(appearsAgain ? "├╴" : "└╴");
            const lastPrefix = newPrefix[lastElementIndex];
            if (lastPrefix !== undefined) newPrefix[lastElementIndex] = lastPrefix.replace("├╴", "│ ").replace("└╴", "  ");
            output += buildOutput(servers[i], newPrefix);
        }
        return output;
    }
    function ordering(serverA: string, serverB: string): number {
        // Sort servers with a smaller sub-tree to the top. Hack: This is O(N^2) but it's easier to
        // re-compute the entire subtree here than to figure out what the heck is going on in buildOutput above.
        let orderNumber = (treeDepth[serverA] ?? 0) - (treeDepth[serverB] ?? 0);
        // Sort servers with fewer connections towards the top.
        if (orderNumber == 0) orderNumber = ns.scan(serverA).length - ns.scan(serverB).length;
        // Purchased servers to the very top
        if (orderNumber == 0)
            orderNumber = Number(getServerInfo(serverB).purchasedByPlayer) - Number(getServerInfo(serverA).purchasedByPlayer);
        // Hack: compare just the first 2 chars to keep purchased servers in order purchased
        if (orderNumber == 0)
            orderNumber = serverA.slice(0, 2).toLowerCase().localeCompare(serverB.slice(0, 2).toLowerCase());
        return orderNumber;
    }

    // refresh css (in case it changed)
    doc.getElementById("scanCSS")?.remove();
    doc.head.insertAdjacentHTML('beforeend', css);

    // Scan once to determine big the subtree of each node is (purely for sorting purposes)
    let treeDepth: Record<string, number> = {};
    function getTreeDepth(server: string, stack: string[] = []): number {
        stack.push(server);
        const connectedServers = ns.scan(server).filter(s => !stack.includes(s));
        if (connectedServers.length == 0)
            return treeDepth[server] = 0;
        const maxSubTreeDepth = 1 + Math.max(...connectedServers.map(s => getTreeDepth(s, stack)));
        return treeDepth[server] = maxSubTreeDepth;
    }
    getTreeDepth("home");

    // Loop over the servers connected to home in the desired sort order to collect display info
    let servers: string[] = ["home"];
    let parentByIndex: string[] = [""];
    let routes: Record<string, string> = { home: "home" }; // Command to connect to this server
    for (let server of servers)
        for (let oneScanResult of ns.scan(server).sort(ordering))
            if (!servers.includes(oneScanResult)) {
                const backdoored = getServerInfo(oneScanResult)?.backdoorInstalled;
                servers.push(oneScanResult);
                parentByIndex.push(server);
                const parentRoute = routes[server];
                if (parentRoute === undefined) continue;
                routes[oneScanResult] = backdoored ? "connect " + oneScanResult : parentRoute + ";connect " + oneScanResult;
            }

    // Build the output and insert it into the terminal
    terminalInsert(`<div class="serverscan new">${buildOutput()}</div>`);
    doc.querySelectorAll(".serverscan.new .server").forEach((serverEntry: HTMLElement) => {
        const serverName = serverEntry.childNodes.item(0)?.nodeValue;
        if (serverName === null || serverName === undefined) return;
        const route = routes[serverName];
        if (route !== undefined) serverEntry.addEventListener('click', setNavCommand.bind(null, route));
    });
    doc.querySelectorAll(".serverscan.new .backdoor").forEach((backdoorButton: HTMLElement) => {
        const serverName = backdoorButton.parentNode?.childNodes.item(0)?.childNodes.item(0)?.nodeValue;
        if (serverName === null || serverName === undefined) return;
        const route = routes[serverName];
        if (route !== undefined) backdoorButton.addEventListener('click', setNavCommand.bind(null, route + ";backdoor"));
    });
    doc.querySelector(".serverscan.new").classList.remove("new");
}

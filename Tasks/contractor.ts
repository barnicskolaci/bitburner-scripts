import type { NS } from '../types/NetscriptDefinitions.js';
import { instanceCount, getFilePath, getNsDataThroughFile, disableLogs, log } from '../helpers.js'

interface ContractInfo {
    contract: string;
    hostname: string;
    type?: string;
    dataJson?: string;
}

interface DarknetTopology {
    parents?: Record<string, unknown>;
    children?: Record<string, string[]>;
}
const scriptSolver = getFilePath("/Tasks/contractor.js.solver.js");
const darknetTopologyFile = "/Temp/darknet-topology.txt";
const darknetPasswordsFile = "/Temp/darknet-passwords.txt";

/** @param {NS} ns **/
export async function main(ns: NS): Promise<void | string> {
    // Prevent multiple instances of this script from being started
    if (await instanceCount(ns, "home", false, false) > 1)
        return log(ns, 'Another instance is already running. Shutting down...');

    disableLogs(ns, ["scan"]);
    ns.print("Getting server list...");
    const normalServers = await getNsDataThroughFile(ns, 'scanAllServers(ns)', null, [], false, 5, 50, false, (value: unknown): string[] => {
        if (!Array.isArray(value) || !value.every((entry: unknown) => typeof entry === 'string'))
            throw new TypeError('Network scan did not return server names.');
        return value;
    });
    const darknetServers: string[] = await getKnownDarknetServers(ns);
    const servers = [...new Set([...normalServers, ...darknetServers])];
    ns.print(`Got ${normalServers.length} normal and ${darknetServers.length} known Darknet servers. ` +
        `Searching ${servers.length} servers for contracts...`);
    // Retrieve all contracts and convert them to objects with the required information to solve
    const darknetServerSet = new Set(darknetServers);
    const contractsDb: ContractInfo[] = [];
    for (const hostname of servers) {
        let contractHost = hostname;
        let contracts: string[] | undefined;
        try {
            contracts = ns.ls(contractHost, '.cct');
        } catch (error) {
            if (darknetServerSet.has(hostname)) {
                const ip = getDarknetServerIp(ns, hostname);
                if (ip) {
                    try {
                        contracts = ns.ls(ip, '.cct');
                        contractHost = ip;
                        ns.print(`INFO: Accessing Darknet server '${hostname}' by IP ${ip}.`);
                    } catch {
                        // Report the original hostname error below; it is more useful for diagnosing a stale cache.
                    }
                }
            }
            if (!contracts) {
                ns.print(`WARN: Skipping inaccessible cached server '${hostname}': ${error instanceof Error ? error.message : error}`);
                continue;
            }
        }
        for (const contract of contracts) contractsDb.push({ contract, hostname: contractHost });
    }
    if (contractsDb.length == 0)
        return ns.print("Found no contracts to solve.");

    // Spawn temporary scripts to gather the remainder of contract data required for solving
    ns.print(`Found ${contractsDb.length} contracts to solve. Gathering contract data via separate scripts..."`);
    const serializedContractDb = JSON.stringify(contractsDb);
    const contractsCommand = async (command: string, tempName: string): Promise<unknown> => await getNsDataThroughFile(ns,
        `JSON.parse(ns.args[0]).map(c => ${command})`, tempName, [serializedContractDb]);
    const contractTypes = requireStringArray(await contractsCommand('ns.codingcontract.getContractType(c.contract, c.hostname)', '/Temp/contract-types-by-host-v2.txt'), 'contract types');
    const contractDataStrings = requireStringArray(await contractsCommand('JSON.stringify(ns.codingcontract.getData(c.contract, c.hostname), jsonReplacer)', '/Temp/contract-data-stringified-by-host-v2.txt'), 'contract data');
    contractsDb.forEach((c, i) => { if (contractTypes[i] !== undefined) c.type = contractTypes[i]; });
    contractsDb.forEach((c, i) => { if (contractDataStrings[i] !== undefined) c.dataJson = contractDataStrings[i]; });

    // Let this script die to free up ram, and start up a new script (after a delay) that will solve all these contracts using the minimum ram footprint of 11.6 GB
    ns.run(getFilePath('/Tasks/run-with-delay.js'), { temporary: true }, scriptSolver, 1, JSON.stringify(contractsDb));
}

/** @param {NS} ns */
async function getKnownDarknetServers(ns: NS): Promise<string[]> {
    const cacheFiles = [darknetTopologyFile, darknetPasswordsFile];
    const host = ns.getHostname();
    if (host !== "home") {
        for (const file of cacheFiles)
            if (ns.fileExists(file, "home")) await ns.scp(file, host, "home");
    }

    const servers = new Set<string>();
    const topologyData = readJson(ns, darknetTopologyFile);
    const topology = isDarknetTopology(topologyData) ? topologyData : null;
    if (topology) {
        for (const server of Object.keys(topology.parents ?? {})) servers.add(server);
        for (const [server, neighbors] of Object.entries(topology.children ?? {})) {
            servers.add(server);
            if (Array.isArray(neighbors)) for (const neighbor of neighbors) servers.add(neighbor);
        }
    }

    const passwordsData = readJson(ns, darknetPasswordsFile);
    const passwords = isRecord(passwordsData) ? passwordsData : null;
    if (passwords) for (const server of Object.keys(passwords)) servers.add(server);
    if (topology || passwords) servers.add("darkweb");
    servers.delete("home");
    return [...servers].filter(server => Boolean(server)).sort();
}

/** @param {NS} ns */
function readJson(ns: NS, file: string): unknown | null {
    try {
        const contents = ns.read(file);
        return contents ? JSON.parse(contents) : null;
    } catch (error) {
        ns.print(`WARN: Ignoring invalid Darknet cache ${file}: ${error instanceof Error ? error.message : error}`);
        return null;
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isDarknetTopology(value: unknown): value is DarknetTopology {
    if (!isRecord(value)) return false;
    const parentsAreValid = value['parents'] === undefined || isRecord(value['parents']);
    const childrenAreValid = value['children'] === undefined || (isRecord(value['children']) &&
        Object.values(value['children']).every(neighbors => Array.isArray(neighbors) && neighbors.every(neighbor => typeof neighbor === 'string')));
    return parentsAreValid && childrenAreValid;
}

function requireStringArray(value: unknown, label: string): string[] {
    if (!Array.isArray(value)) throw new Error(`Expected ${label} data to be an array.`);
    const strings: string[] = [];
    for (const item of value) {
        if (typeof item !== 'string') throw new Error(`Expected ${label} entries to be strings.`);
        strings.push(item);
    }
    return strings;
}

/** @param {NS} ns */
function getDarknetServerIp(ns: NS, hostname: string): string | null {
    try {
        const darknetApi: unknown = ns.dnet;
        if (!isRecord(darknetApi)) return null;
        const getServerDetails = darknetApi['getServerDetails'];
        const getServer = darknetApi['getServer'];
        const getServerAuthDetails = darknetApi['getServerAuthDetails'];
        let details: unknown;
        if (typeof getServerDetails === 'function') details = Reflect.apply(getServerDetails, darknetApi, [hostname]);
        else if (typeof getServer === 'function') details = Reflect.apply(getServer, darknetApi, [hostname]);
        else if (typeof getServerAuthDetails === 'function') details = Reflect.apply(getServerAuthDetails, darknetApi, [hostname]);
        return isRecord(details) && typeof details['ip'] === 'string' && details['ip'] ? details['ip'] : null;
    } catch {
        return null;
    }
}

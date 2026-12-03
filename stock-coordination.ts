import type { NS } from './types/NetscriptDefinitions.js';
import { getNsDataThroughFile, scanAllServers } from './helpers.js';

export const STOCK_POSITIONS_FILE = '/Temp/stock-positions.txt';
const STOCK_SERVER_MAP_FILE = '/Temp/stock-symbol-servers.txt';
export const STOCK_POSITIONS_MAX_AGE_MS = 30000;

interface StockPositionSource {
    sym: string;
    sharesLong: number;
    sharesShort: number;
    price: number;
    prob: number;
}

interface StockPositionSnapshot {
    server: string | null;
    position: 'long' | 'short' | 'none';
    value: number;
    shares: number;
    forecast: number;
}

function isStringMap(value: unknown): value is Record<string, string> {
    return value !== null && typeof value === 'object' && !Array.isArray(value) &&
        Object.values(value).every(item => typeof item === 'string');
}

function isOrganizationMap(value: unknown): value is Record<string, string | null> {
    return value !== null && typeof value === 'object' && !Array.isArray(value) &&
        Object.values(value).every(item => item === null || typeof item === 'string');
}

/** Build a map of stock symbol to the server hostname owned by that symbol's organization.
 * Built once via RAM-dodged temp scripts and cached to a file for reuse across restarts. */
export async function buildStockServerMap(ns: NS, symbols: string[]): Promise<Record<string, string>> {
    if (!symbols || symbols.length === 0) return {};
    const cached = ns.read(STOCK_SERVER_MAP_FILE);
    if (cached) {
        try {
            const map: unknown = JSON.parse(cached);
            if (isStringMap(map) && Object.keys(map).length > 0) return map;
        } catch { /* fall through and rebuild */ }
    }
    const servers = scanAllServers(ns);
    // ns.stock.getOrganization may be unavailable in older API versions; guard per symbol.
    const rawSymbolOrganizations: unknown = await getNsDataThroughFile(ns,
        `Object.fromEntries(ns.args.map(s => { try { return [s, ns.stock.getOrganization(s)]; } catch { return [s, null]; } }))`,
        '/Temp/stock-sym-org.txt', symbols);
    const rawServerOrganizations: unknown = await getNsDataThroughFile(ns,
        `Object.fromEntries(ns.args.map(s => [s, ns.getServer(s).organizationName]))`,
        '/Temp/server-org.txt', servers);
    if (!isOrganizationMap(rawSymbolOrganizations) || !isOrganizationMap(rawServerOrganizations)) return {};
    const orgToServer: Record<string, string> = {};
    for (const [server, org] of Object.entries(rawServerOrganizations))
        if (org) orgToServer[org] = server;
    const map: Record<string, string> = {};
    for (const [symbol, org] of Object.entries(rawSymbolOrganizations)) {
        const server = org ? orgToServer[org] : null;
        if (server) map[symbol] = server;
    }
    await ns.write(STOCK_SERVER_MAP_FILE, JSON.stringify(map), 'w');
    return map;
}

/** Serialize stock positions so manipulation consumers know which symbols and servers are held long or short. */
export async function writeStockPositions(
    ns: NS,
    allStocks: StockPositionSource[],
    serverMap: Record<string, string>,
): Promise<void> {
    const positions: Record<string, StockPositionSnapshot> = {};
    for (const stock of allStocks) {
        const server = serverMap[stock.sym];
        // Keep unmapped holdings for Darknet volatility promotion; never influence a hedged symbol.
        const position = stock.sharesLong > 0 && stock.sharesShort > 0 ? 'none' :
            stock.sharesLong > 0 ? 'long' : stock.sharesShort > 0 ? 'short' : 'none';
        const shares = position === 'long' ? stock.sharesLong : position === 'short' ? stock.sharesShort : 0;
        positions[stock.sym] = {
            server: server ?? null,
            position,
            value: (position === 'long' ? stock.sharesLong : position === 'short' ? stock.sharesShort : 0) * Number(stock.price || 0),
            shares,
            forecast: stock.prob,
        };
    }
    await ns.write(STOCK_POSITIONS_FILE, JSON.stringify({ lastUpdate: Date.now(), positions }), 'w');
}

/** Write an empty positions snapshot so consumers immediately stop manipulating, such as after liquidation. */
export async function clearStockPositions(ns: NS): Promise<void> {
    await ns.write(STOCK_POSITIONS_FILE, JSON.stringify({ lastUpdate: Date.now(), positions: {} }), 'w');
}

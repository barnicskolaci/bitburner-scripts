import { getNsDataThroughFile } from './helpers.js';
const TARGET_FILE = "/dnet/promote-target.txt";
function isStockSnapshot(value) {
    return Array.isArray(value) && value.length === 4 && typeof value[0] === 'string' &&
        Array.isArray(value[1]) && value[1].length === 4 && value[1].every(item => typeof item === 'number') &&
        typeof value[2] === 'number' && typeof value[3] === 'number';
}
function isStockSnapshots(value) {
    return Array.isArray(value) && value.every(isStockSnapshot);
}
export async function main(ns) {
    if (!await getNsDataThroughFile(ns, 'ns.stock.hasTIXAPIAccess()'))
        return;
    while (true) {
        const result = await getNsDataThroughFile(ns, `ns.stock.getSymbols().map(s => [s, ns.stock.getPosition(s), ns.stock.getPrice(s), ns.stock.getForecast(s)])`);
        if (!isStockSnapshots(result))
            throw new TypeError('Stock data query returned an invalid snapshot.');
        const stocks = result;
        let best = null, bestScore = 0;
        for (const [sym, [shares, , short], price, forecast] of stocks) {
            const score = (shares + short) * price * Math.abs(forecast - 0.5);
            if (score > bestScore) {
                bestScore = score;
                best = sym;
            }
        }
        if (best)
            ns.write(TARGET_FILE, best, "w");
        await ns.sleep(10000);
    }
}

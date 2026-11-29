import {stockPositionFile,darknetStockStatusFile,parseStockPositions,choosePromotion} from './stock-influence-policy.js';

/** @param {NS} ns */
export async function main(ns) {
    const options = ns.flags([
        ["origin", "home"],
        ["interval", 60000],
        ["promote-stock", ""],
        ["verbose-terminal", false],
        ["help", false],
    ]);
    if (options.help) {
        ns.tprint(`Usage: run ${ns.getScriptName()} [--origin home] [--interval 60000] [--promote-stock SYM[,SYM...]] [--verbose-terminal]`);
        return;
    }
    if (!ns.dnet) return;
    ns.disableLog("sleep");

    const interval = Math.max(1000, Number(options.interval) || 60000);
    let nextSymbolIndex=0,attempts=0,successes=0;
    const threads=ns.getRunningScript()?.threads??1;
    const explicit=parseStockSymbols(options["promote-stock"]);
    while(true){
        let symbol=null,position=null,forecast=null,value=null,reason="no-aligned-holdings";
        try{
            let positions=[];
            if(explicit.length)symbol=explicit[nextSymbolIndex++%explicit.length];
            else{
                const copied=ns.getHostname()==="home"||await ns.scp(stockPositionFile,ns.getHostname(),"home");
                if(copied)positions=parseStockPositions(ns.read(stockPositionFile));
                const selected=choosePromotion(positions);
                if(selected){({symbol,position,forecast,value}=selected);}
            }
            if(symbol){
                attempts++;
                const result=await ns.dnet.promoteStock(symbol);
                if(result.success){successes++;reason="promoted-volatility";terminalLog(ns,options["verbose-terminal"],"INFO: Promoted volatility for "+symbol+" ("+(position??"explicit")+").");}
                else reason="promotion-rejected: "+String(result.message??result.code??"unknown");
            }
        }catch(e){reason="error: "+formatError(e);}
        try{
            await ns.write(darknetStockStatusFile,JSON.stringify({ts:Date.now(),pid:ns.pid,host:ns.getHostname(),symbol,position,forecast,value,reason,attempts,successes,threads}),"w");
            if(ns.getHostname()!=="home")await ns.scp(darknetStockStatusFile,"home",ns.getHostname());
        }catch{}
        await ns.sleep(interval);
    }
}

function parseStockSymbols(value) {
    const text = String(value ?? "").trim();
    if (!text) return [];
    try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) return unique(parsed.map(symbol => String(symbol).trim()).filter(Boolean));
    } catch {
        // Fall back to a simple CLI/cache text parser.
    }
    return unique(text.split(/[\s,]+/).map(symbol => symbol.trim()).filter(Boolean));
}

function unique(values) {
    return [...new Set(values.filter(value => value != null).map(value => String(value)))];
}

function terminalLog(ns, verboseTerminal, message) {
    if (verboseTerminal) ns.tprint(message);
    else ns.print(message);
}

function formatError(error) {
    if (typeof error === "string") return error;
    return error?.message ?? JSON.stringify(error);
}

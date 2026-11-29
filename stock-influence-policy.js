// Position-driven, not prediction-only, influence. No additional stock API calls in the scheduler.
export const stockPositionFile="/Temp/stock-positions.txt";
export const darknetStockStatusFile="/Temp/darknet-stock-status.txt";
export function parseStockPositions(raw,now=Date.now(),maxAge=30000){
    try{
        const s=typeof raw==="string"?JSON.parse(raw):raw;
        if(!s||!Number.isFinite(s.lastUpdate)||s.lastUpdate>now||now-s.lastUpdate>maxAge||s.paused)return [];
        return Object.entries(s.positions??{}).flatMap(([symbol,p])=>
            p&&["long","short"].includes(p.position)&&Number.isFinite(p.shares)&&p.shares>0&&
            Number.isFinite(p.value)&&p.value>0?[{...p,symbol}]:[]);
    }catch{return [];}
}
export function stockDirection(positions,target,tool){
    const matches=positions.filter(p=>p.server===target);
    if(matches.length!==1)return false;
    const p=matches[0];
    if(Number.isFinite(p.forecast)&&((p.position==="long"&&p.forecast<.5)||(p.position==="short"&&p.forecast>.5)))return false;
    return (tool==="grow"&&p.position==="long")||(tool==="hack"&&p.position==="short");
}
export function stockTargetBoost(positions,target){
    const total=positions.reduce((s,p)=>s+p.value,0);
    if(!(total>0))return 1;
    const value=positions.filter(p=>p.server===target&&(stockDirection(positions,target,"grow")||stockDirection(positions,target,"hack"))).reduce((s,p)=>s+p.value,0);
    return 1+.25*Math.min(1,value/total);
}
export function choosePromotion(positions){
    return positions.filter(p=>Number.isFinite(p.forecast)&&
        (p.position==="long"?p.forecast>=.65:p.forecast<=.35))
        .map(p=>({...p,score:p.value*Math.abs(p.forecast-.5)}))
        .sort((a,b)=>b.score-a.score||a.symbol.localeCompare(b.symbol))[0]??null;
}

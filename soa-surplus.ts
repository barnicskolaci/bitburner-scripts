import { writeBenchmark } from './benchmark-policy.js';
import { liquidateAugmentationStocks } from './helpers.js';
import { chooseSoaOffer, surplusSoaBudget, type SoaOffer } from './soa-policy.js';
import { usesDaedalusVictoryPriority } from './victory-policy.js';

import type { NS } from '@ns';

export interface StockSettlement {
    ok: boolean;
    reason: string;
}

export type SettleAugmentationStocks = (ns: NS, deadline: number) => Promise<StockSettlement>;

const faction = "Shadows of Anarchy", pill = "The Red Pill";
export async function main(ns: NS, settleStocks: SettleAugmentationStocks = liquidateAugmentationStocks): Promise<void> {
    const [nodeStart,augStart,donationReserve=Number.NaN,externalReserve=Number.NaN,requestedDeadline=Number.NaN] = ns.args.map(Number);
    const reset=ns.getResetInfo(), deadline=Math.min(requestedDeadline,Date.now()+20000), player=ns.getPlayer();
    const reject=async (reason: string): Promise<void>=>{
        const result={event:"soa_surplus_purchase",nodeStart:reset.lastNodeReset,augStart:reset.lastAugReset,reason,completed:false,bought:[],estimatedIntelligenceXp:0};
        await ns.write("/Temp/soa-surplus-result.txt",JSON.stringify(result),"w");
        writeBenchmark(ns,result,"soa-surplus",reset);
    };
    if(!usesDaedalusVictoryPriority(reset.currentNode))return reject("specialized-route");
    if(reset.lastNodeReset!==nodeStart||reset.lastAugReset!==augStart)return reject("reset-mismatch");
    if(!Number.isFinite(deadline)||Date.now()>=deadline)return reject("expired-deadline");
    if(!player.factions.includes(faction)||!player.factions.includes("Daedalus"))return reject("faction-not-joined");
    if(!(reset.currentNode===5||player.skills.intelligence>0))return reject("intelligence-locked");
    const bought: SoaOffer[] = [], failures: string[] = [];
    let initialBudget=Math.floor(player.money*0.10), liquidation=null;
    let spent=0, reason="no-ready-surplus-offer";
    try {
        while(Date.now()<deadline&&bought.length<8){
            const owned=ns.singularity.getOwnedAugmentations(true);
            if(owned.includes(pill)){reason="pill-secured";break;}
            const cash=ns.getPlayer().money;
            const budget=surplusSoaBudget({cash,pillPrice:ns.singularity.getAugmentationPrice(pill),
                donationReserve,externalReserve:Math.max(externalReserve,Number(ns.read("reserve.txt")||0)),spent,initialBudget});
            const rep=ns.singularity.getFactionRep(faction);
            const offers=ns.singularity.getAugmentationsFromFaction(faction).filter(name=>!owned.includes(name)).map(name=>({
                name,rep,price:ns.singularity.getAugmentationPrice(name),
                requiredRep:ns.singularity.getAugmentationRepReq(name),prereqs:ns.singularity.getAugmentationPrereq(name)}));
            const candidate=chooseSoaOffer({offers,owned,budget});
            if(!candidate||Date.now()>=deadline)break;
            if(!liquidation){
                // Do not liquidate merely to look for opportunities; first prove a ready cash-funded offer.
                liquidation=await settleStocks(ns,deadline-1000);
                if(!liquidation.ok){reason="stock-"+liquidation.reason;break;}
                initialBudget=Math.floor(ns.getPlayer().money*.10);
                continue; // Recheck cash, price, prerequisites and rep after the sale.
            }
            if(!ns.singularity.purchaseAugmentation(faction,candidate.name)){failures.push(candidate.name);reason="purchase-failed";break;}
            bought.push(candidate);spent+=candidate.price;
            await ns.sleep(0);
        }
    } catch(e){reason="error: "+String(e);}
    const result={event:"soa_surplus_purchase",nodeStart,augStart,reason,completed:!reason.startsWith("error:")&&!reason.startsWith("stock-")&&reason!=="purchase-failed",bought,failures,spent,initialBudget,liquidation,estimatedIntelligenceXp:15*bought.length};
    await ns.write("/Temp/soa-surplus-result.txt",JSON.stringify(result),"w");
    writeBenchmark(ns,result,"soa-surplus",reset);
}

import { writeBenchmark } from './benchmark-policy.js';
import { chooseSoaOffer, surplusSoaBudget } from './soa-policy.js';
import { usesDaedalusVictoryPriority } from './victory-policy.js';
const faction = "Shadows of Anarchy", pill = "The Red Pill";
export async function main(ns) {
    const [nodeStart,augStart,donationReserve,externalReserve,requestedDeadline] = ns.args.map(Number);
    const reset=ns.getResetInfo(), deadline=Math.min(requestedDeadline,Date.now()+5000), player=ns.getPlayer();
    if(!usesDaedalusVictoryPriority(reset.currentNode)||reset.lastNodeReset!==nodeStart||reset.lastAugReset!==augStart||
        !Number.isFinite(deadline)||Date.now()>=deadline||!player.factions.includes(faction)||!player.factions.includes("Daedalus")||
        !(reset.currentNode===5||player.skills.intelligence>0))return;
    const bought=[], failures=[];
    const initialBudget=Math.floor(player.money*0.10);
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
            if(!ns.singularity.purchaseAugmentation(faction,candidate.name)){failures.push(candidate.name);reason="purchase-failed";break;}
            bought.push(candidate);spent+=candidate.price;
            await ns.sleep(0);
        }
    } catch(e){reason="error: "+String(e);}
    const result={event:"soa_surplus_purchase",nodeStart,augStart,reason,bought,failures,spent,initialBudget,estimatedIntelligenceXp:15*bought.length};
    writeBenchmark(ns,result,"soa-surplus",reset);
    await ns.write("/Temp/soa-surplus-result.txt",JSON.stringify(result),"w");
}

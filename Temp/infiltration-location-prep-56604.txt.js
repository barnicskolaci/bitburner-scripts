import { jsonReplacer } from 'helpers.js'
export async function main(ns) { let r;try{r=JSON.stringify(
    (() => {
        const city = ns.args[0];
        const company = ns.args[1];
        const allowGraftingBackground = ns.args[2];
        const beforePlayer = ns.getPlayer();
        const beforeWork = ns.singularity.getCurrentWork();
        const result = {
            requestedCity: city,
            company,
            beforeCity: beforePlayer.city,
            beforeWork,
            stopped: false,
            travelAttempted: false,
            travelResult: null,
            cityAfterTravel: beforePlayer.city,
            opened: false,
            afterCity: beforePlayer.city,
            afterWork: beforeWork,
        };
        if (beforeWork?.type == "GRAFTING" && !allowGraftingBackground)
            return { ...result, blocked: "grafting" };
        if (beforeWork?.type && beforeWork.type != "CLASS" && beforeWork.type != "GRAFTING") {
            result.stopped = ns.singularity.stopAction();
        }
        if (ns.getPlayer().city != city) {
            result.travelAttempted = true;
            result.travelResult = ns.singularity.travelToCity(city);
            result.cityAfterTravel = ns.getPlayer().city;
        }
        if (ns.getPlayer().city == city)
            result.opened = ns.singularity.goToLocation(company);
        result.afterCity = ns.getPlayer().city;
        result.afterWork = ns.singularity.getCurrentWork();
        return result;
    })()
, jsonReplacer);}catch(e){r="ERROR: "+(typeof e=='string'?e:e?.message??JSON.stringify(e));}
const f="/Temp/infiltration-location-prep-56604.txt"; if(ns.read(f)!==r) ns.write(f,r,'w') }
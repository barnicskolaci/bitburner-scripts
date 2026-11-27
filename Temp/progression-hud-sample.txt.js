import { jsonReplacer } from 'helpers.js'
export async function main(ns) { let r;try{r=JSON.stringify(
    ({work: ns.singularity.getCurrentWork(), rep: ns.args[0] ? ns.singularity.getFactionRep(ns.args[0]) : null})
, jsonReplacer);}catch(e){r="ERROR: "+(typeof e=='string'?e:e?.message??JSON.stringify(e));}
const f="/Temp/progression-hud-sample.txt"; if(ns.read(f)!==r) ns.write(f,r,'w') }
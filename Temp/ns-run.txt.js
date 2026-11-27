import { jsonReplacer } from 'helpers.js'
export async function main(ns) { let r;try{r=JSON.stringify(
    ns.run(ns.args[0], 1, ...JSON.parse(ns.args[1]))
, jsonReplacer);}catch(e){r="ERROR: "+(typeof e=='string'?e:e?.message??JSON.stringify(e));}
const f="/Temp/ns-run.txt"; if(ns.read(f)!==r) ns.write(f,r,'w') }
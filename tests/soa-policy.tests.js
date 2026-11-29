import { soaNames, surplusSoaBudget, chooseSoaOffer, wireCutsFromLabels } from "../soa-policy.js";
let count=0;
function eq(n,a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(n+": "+JSON.stringify(a)+" != "+JSON.stringify(b));count++;}
eq("cash cap",surplusSoaBudget({cash:391e9,pillPrice:0,donationReserve:0,externalReserve:0,initialBudget:39.1e9}),39.1e9);
eq("red pill reserve",surplusSoaBudget({cash:150e9,pillPrice:10e9,donationReserve:30e9,externalReserve:0,initialBudget:15e9}),10e9);
eq("external reserve",surplusSoaBudget({cash:150e9,pillPrice:0,donationReserve:0,externalReserve:149e9,initialBudget:15e9}),1e9);
eq("spent cap",surplusSoaBudget({cash:500e9,pillPrice:0,donationReserve:0,externalReserve:0,initialBudget:50e9,spent:45e9}),5e9);
eq("unknown quote",surplusSoaBudget({cash:500e9,pillPrice:NaN,donationReserve:0,externalReserve:0}),0);
const row=(name,price=7e6,requiredRep=13000)=>({name,price,requiredRep,rep:20000,prereqs:[]});
eq("valid offer",chooseSoaOffer({offers:[row(soaNames[0])],owned:[],budget:7e6}).name,soaNames[0]);
eq("scaled rep",chooseSoaOffer({offers:[row(soaNames[0],49e6,21970)],owned:[],budget:100e6}),null);
eq("scaled price",chooseSoaOffer({offers:[row(soaNames[0],49e6)],owned:[],budget:7e6}),null);
eq("not ordinary",chooseSoaOffer({offers:[row("The Red Pill",0)],owned:[],budget:1}),null);
eq("already owned",chooseSoaOffer({offers:[row(soaNames[0])],owned:[soaNames[0]],budget:1e9}),null);
const colors=["RED","YELLOW","BLUE","WHITE"];
for(const a of colors)for(const b of colors){
    const labels=[a+b,"WHITE","BLUE","RED"];
    const cells=Array.from({length:11},(_,i)=>labels.map(l=>"|"+l[i%l.length]+"|")).flat();
    for(const color of colors){
        const expected=[...new Set([2,...labels.flatMap((l,i)=>l.includes(color)?[i+1]:[])])];
        eq("wire "+a+b+color,wireCutsFromLabels(["Cut wire number 2.","Cut all wires colored "+color+"."],["1","2","3","4"],cells),expected);
    }
}
eq("malformed grid",wireCutsFromLabels(["Cut wire number 1."],["1"],["|R|"]),null);
console.log(count+" SoA policy and wire tests passed");

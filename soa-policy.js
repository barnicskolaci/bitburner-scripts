export const soaNames = [
  "SoA - Beauty of Aphrodite",
  "SoA - Might of Ares",
  "SoA - Wisdom of Athena",
  "SoA - Trickery of Hermes",
  "SoA - Chaos of Dionysus",
  "SoA - Flood of Poseidon",
  "SoA - Hunt of Artemis",
  "SoA - Knowledge of Apollo"
];

export function surplusSoaBudget({cash,pillPrice,donationReserve,externalReserve,spent=0,initialBudget=Infinity}) {
    if(![cash,pillPrice,donationReserve,externalReserve,spent].every(v=>Number.isFinite(v)&&v>=0))return 0;
    return Math.max(0,Math.min(cash-Math.max(externalReserve,100e9+pillPrice+donationReserve),initialBudget-spent));
}

export function chooseSoaOffer({offers,owned,budget}) {
    if(!Number.isFinite(budget)||budget<0)return null;
    return offers.filter(o=>soaNames.includes(o.name)&&!owned.includes(o.name)&&Number.isFinite(o.price)&&o.price>=0&&o.price<=budget&&Number.isFinite(o.rep)&&Number.isFinite(o.requiredRep)&&o.rep>=o.requiredRep&&o.prereqs.every(p=>owned.includes(p)))
        .sort((a,b)=>a.price-b.price||soaNames.indexOf(a.name)-soaNames.indexOf(b.name))[0]||null;
}

export function wireCutsFromLabels(instructions,headers,cells) {
    const n=headers.length;
    if(n<1||n>9||headers.some((h,i)=>String(h).trim()!==String(i+1))||cells.length!==11*n)return null;
    const colors=["red","yellow","blue","white"];
    const wireColors=Array.from({length:n},(_,j)=>{
        let label="";
        for(let i=0;i<11;i++){const m=String(cells[i*n+j]).trim().match(/^\|([A-Z])\|$/i);if(!m)return null;label+=m[1].toLowerCase();}
        const matches=colors.filter(c=>label.includes(c));
        return matches.length?matches:null;
    });
    if(wireColors.some(c=>!c))return null;
    const result=new Set();
    for(const instruction of instructions){
        const s=String(instruction).trim().toLowerCase();
        const num=s.match(/^cut wire number\s+(\d+)\.?$/);
        const color=s.match(/^cut all wires colored\s+(red|yellow|blue|white)\.?$/);
        if(num){const v=Number(num[1]);if(v<1||v>n)return null;result.add(v);}
        else if(color)wireColors.forEach((c,i)=>{if(c.includes(color[1]))result.add(i+1);});
        else if(s.startsWith("cut "))return null;
    }
    return result.size?[...result]:null;
}

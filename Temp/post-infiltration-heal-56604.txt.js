import { jsonReplacer } from 'helpers.js'
export async function main(ns) { let r;try{r=JSON.stringify(
    (() => {
        const player = ns.getPlayer();
        const currentHp = Number(player.hp?.current || 0);
        const maxHp = Number(player.hp?.max || 0);
        const missingHp = Math.max(0, maxHp - currentHp);
        const money = Number(player.money || 0);
        const cost = money < 0 ? 0 : Math.min(money * 0.1, missingHp * 100000);
        if (missingHp <= 0)
            return { healed: false, reason: "full-hp", currentHp, maxHp, money, cost };
        if (money < 0 || cost > money)
            return { healed: false, reason: "insufficient-money", currentHp, maxHp, money, cost };
        ns.singularity.hospitalize();
        const after = ns.getPlayer();
        return {
            healed: true,
            reason: "hospitalized",
            currentHp,
            maxHp,
            afterHp: after.hp,
            moneyBefore: money,
            moneyAfter: after.money,
            cost,
        };
    })()
, jsonReplacer);}catch(e){r="ERROR: "+(typeof e=='string'?e:e?.message??JSON.stringify(e));}
const f="/Temp/post-infiltration-heal-56604.txt"; if(ns.read(f)!==r) ns.write(f,r,'w') }
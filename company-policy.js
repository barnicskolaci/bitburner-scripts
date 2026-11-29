// Company work formula from game v3.0.1 (3162fd2), IT/software tracks only.
// Estimates hold current skills fixed and include promotions as rep accumulates.
export function companyPromotionCandidates(jobs, skills, rep, offset, backdoored) {
    return jobs.flatMap(job => job.reqRep.map((req,tier) => {
        const minHack = job.reqHck[tier] ? job.reqHck[tier]+offset : 0;
        const minCha = job.reqCha[tier] ? job.reqCha[tier]+offset : 0;
        const minRep = req*(backdoored?0.75:1);
        const chaWeight = job.chaWeight[tier];
        const performance = (job.repMult[tier]*(skills.hacking*(1-chaWeight)+skills.charisma*chaWeight)
            + (skills.intelligence||0))/975;
        return {role:job.name,tier,minHack,minCha,minRep,performance};
    })).filter(j=>skills.hacking>=j.minHack && skills.charisma>=j.minCha && rep>=j.minRep)
      .sort((a,b)=>b.performance-a.performance || b.tier-a.tier || (a.role==="Software"?-1:1));
}
export function estimateCompanyUnlock({jobs,skills,rep,favor,offset=0,backdoored,companyRepMult,nodeRepMult,focusMult=1,target}) {
    const end = target ?? (backdoored?300000:400000);
    const rateFactor=5*companyRepMult*nodeRepMult*focusMult*(1+favor/100);
    if (!Number.isFinite(rateFactor)||rateFactor<=0||!Number.isFinite(rep)) return null;
    let cursor=Math.max(0,rep), seconds=0, firstRate=null;
    const milestones=[...new Set(jobs.flatMap(j=>j.reqRep.map(r=>r*(backdoored?0.75:1)))
        .filter(r=>r>cursor&&r<end))].sort((a,b)=>a-b).concat(end);
    for(const next of milestones) {
        if(next<=cursor) continue;
        const best=companyPromotionCandidates(jobs,skills,cursor,offset,backdoored)[0];
        const rate=(best?.performance||0)*rateFactor;
        if(!(rate>0)) return null;
        if(firstRate===null)firstRate=rate;
        seconds+=(next-cursor)/rate;cursor=next;
    }
    return {etaMs:seconds*1000,initialRate:firstRate,target:end};
}
export function companyFavorAfterReset(favor,rep) {
    return Math.min(35331,Math.log1p(Math.expm1(0.019802627296179712*favor)+rep/25000)/0.019802627296179712);
}
export function rankCompanyUnlocks(rows) {
    // Discount duplicated access, but retain it as a fallback. No fictitious dollar values.
    return rows.filter(r=>Number.isFinite(r.etaMs)&&r.etaMs>=0)
        .map(r=>({...r,score:(r.exclusive+0.2*r.shared)/Math.max(60000,r.etaMs)}))
        .sort((a,b)=>b.score-a.score||a.etaMs-b.etaMs||a.order-b.order);
}

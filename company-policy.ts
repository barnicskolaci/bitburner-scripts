// Entry positions and skill weights from v3.0.1 JobTracks and CompanyPositionsMetadata.
// Singularity exposes live requirements and wages, but not the reputation weights.
type CompanySkill = "hacking" | "charisma" | "strength" | "defense" | "dexterity" | "agility" | "intelligence";

export type CompanySkills = Partial<Record<CompanySkill, number>> & Record<string, number | undefined>;

export interface CompanyPosition {
    name: string;
    field: string;
    nextPosition: string | null;
    salary: number;
    requiredReputation: number;
    requiredSkills: Readonly<Record<string, number>>;
}

export interface CompanyJobTrack {
    name: string;
    reqRep: readonly number[];
    reqHck: readonly number[];
    reqCha: readonly number[];
    repMult: readonly number[];
    chaWeight: readonly number[];
}

export interface CompanyPromotionCandidate {
    role: string;
    tier: number;
    minHack: number;
    minCha: number;
    minRep: number;
    performance: number;
}

export interface CompanyUnlockEstimate {
    etaMs: number;
    initialRate: number | null;
    target: number;
}

export interface CompanyUnlockRow {
    etaMs: number | null;
    exclusive: number;
    shared: number;
    order: number;
}

export type RankedCompanyUnlock<T extends CompanyUnlockRow> = Omit<T, "etaMs"> & { etaMs: number; score: number };

const jobTrackEntries: Readonly<Record<string, string>> = {
    Software: "Software Engineering Intern",
    "Software Consultant": "Software Consultant",
    IT: "IT Intern",
    "Security Engineer": "Security Engineer",
    "Network Engineer": "Network Engineer",
    Business: "Business Intern",
    "Business Consultant": "Business Consultant",
    Security: "Security Guard",
    Agent: "Field Agent",
    Employee: "Employee",
    "Part-time Employee": "Part-time Employee",
    Waiter: "Waiter",
    "Part-time Waiter": "Part-time Waiter",
};
const jobWeights: Readonly<Record<string, readonly number[]>> = {
    "Software Engineering Intern": [0.9, 85, 15],
    "Junior Software Engineer": [1.1, 85, 15],
    "Senior Software Engineer": [1.3, 80, 20],
    "Lead Software Developer": [1.5, 75, 25],
    "Head of Software": [1.6, 75, 25],
    "Head of Engineering": [1.6, 75, 25],
    "Vice President of Technology": [1.75, 70, 30],
    "Chief Technology Officer": [2, 65, 35],
    "IT Intern": [0.9, 90, 10],
    "IT Analyst": [1.1, 85, 15],
    "IT Manager": [1.3, 80, 20],
    "Systems Administrator": [1.4, 80, 20],
    "Security Engineer": [1.2, 85, 15],
    "Network Engineer": [1.2, 85, 15],
    "Network Administrator": [1.3, 80, 20],
    "Business Intern": [0.9, 10, 90],
    "Business Analyst": [1.1, 15, 85],
    "Business Manager": [1.3, 15, 85],
    "Operations Manager": [1.5, 15, 85],
    "Chief Financial Officer": [1.6, 10, 90],
    "Chief Executive Officer": [1.75, 10, 90],
    "Security Guard": [1, 5, 15, 20, 20, 20, 20],
    "Security Officer": [1.1, 10, 10, 20, 20, 20, 20],
    "Security Supervisor": [1.25, 10, 30, 15, 15, 15, 15],
    "Head of Security": [1.4, 10, 30, 15, 15, 15, 15],
    "Field Agent": [1, 10, 20, 15, 15, 20, 20],
    "Secret Agent": [1.25, 15, 15, 15, 15, 20, 20],
    "Special Operative": [1.5, 15, 15, 15, 15, 20, 20],
    Waiter: [1, 0, 70, 10, 0, 10, 10],
    Employee: [1, 0, 70, 10, 0, 10, 10],
    "Software Consultant": [1, 80, 20],
    "Senior Software Consultant": [1.2, 75, 25],
    "Business Consultant": [1, 20, 80],
    "Senior Business Consultant": [1.2, 15, 85],
    "Part-time Waiter": [1, 0, 70, 10, 0, 10, 10],
    "Part-time Employee": [1, 0, 70, 10, 0, 10, 10],
};
const jobSkills: readonly CompanySkill[] = ["hacking", "charisma", "strength", "defense", "dexterity", "agility"];

export function selectCompanyJob({ positions, skills, rep, currentName }: {
    positions: readonly CompanyPosition[];
    skills: CompanySkills;
    rep: number;
    currentName: string | null;
}): { position: CompanyPosition | undefined; applyField: string | null; next: CompanyPosition | null } {
    const byName = new Map(positions.map((position): [string, CompanyPosition] => [position.name, position]));
    const qualifies = (position: CompanyPosition | undefined): position is CompanyPosition => !!position && rep >= position.requiredReputation &&
        Object.entries(position.requiredSkills).every(([skill, level]) => (skills[skill] ?? 0) >= level);
    // Intelligence and the player's company rep multipliers are common to all jobs here.
    const score = (position: CompanyPosition | undefined): number => {
        const [multiplier, ...weights] = position ? jobWeights[position.name] ?? [] : [];
        return (multiplier ?? Number.NaN) * weights.reduce((sum: number, weight: number, index: number) => {
            const skill = jobSkills[index];
            return sum + weight * (skill ? skills[skill] ?? 0 : 0);
        }, 0);
    };
    let position = currentName ? byName.get(currentName) : undefined, applyField: string | null = null;
    if (currentName && !Number.isFinite(score(position))) return { position, applyField, next: null };
    for (const [field, entry] of Object.entries(jobTrackEntries)) {
        let offer = byName.get(entry);
        if (!qualifies(offer)) continue;
        // applyToCompany starts at the entry position and walks the available, qualified promotions.
        let nextPosition = offer.nextPosition;
        while (nextPosition !== null) {
            const promotion = byName.get(nextPosition);
            if (!qualifies(promotion)) break;
            offer = promotion;
            nextPosition = offer.nextPosition;
        }
        const delta = score(offer) - score(position);
        if (Number.isFinite(score(offer)) && (!position || delta > 1e-9 ||
            (Math.abs(delta) <= 1e-9 && offer.salary > position.salary))) {
            position = offer;
            applyField = field;
        }
    }
    const nextPosition = position?.nextPosition;
    return { position, applyField, next: nextPosition !== null && nextPosition !== undefined ? byName.get(nextPosition) ?? null : null };
}

// Legacy IT/software estimates used for ranking company invitation targets.
// Estimates hold current skills fixed and include promotions as rep accumulates.
export function companyPromotionCandidates(jobs: readonly CompanyJobTrack[], skills: { hacking: number; charisma: number; intelligence?: number }, rep: number, offset: number, backdoored: boolean): CompanyPromotionCandidate[] {
    return jobs.flatMap(job => job.reqRep.map((req,tier) => {
        const reqHck = job.reqHck[tier];
        const reqCha = job.reqCha[tier];
        const minHack = reqHck ? reqHck+offset : 0;
        const minCha = reqCha ? reqCha+offset : 0;
        const minRep = req*(backdoored?0.75:1);
        const chaWeight = job.chaWeight[tier] ?? Number.NaN;
        const repMult = job.repMult[tier] ?? Number.NaN;
        const performance = (repMult*(skills.hacking*(1-chaWeight)+skills.charisma*chaWeight)
            + (skills.intelligence||0))/975;
        return {role:job.name,tier,minHack,minCha,minRep,performance};
    })).filter(j=>skills.hacking>=j.minHack && skills.charisma>=j.minCha && rep>=j.minRep)
      .sort((a,b)=>b.performance-a.performance || b.tier-a.tier || (a.role==="Software"?-1:1));
}
export function estimateCompanyUnlock({jobs,skills,rep,favor,offset=0,backdoored,companyRepMult,nodeRepMult,focusMult=1,target}: {
    jobs: readonly CompanyJobTrack[];
    skills: { hacking: number; charisma: number; intelligence?: number };
    rep: number;
    favor: number;
    offset?: number;
    backdoored: boolean;
    companyRepMult: number;
    nodeRepMult: number;
    focusMult?: number;
    target?: number;
}): CompanyUnlockEstimate | null {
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
export function companyFavorAfterReset(favor: number, rep: number): number {
    return Math.min(35331,Math.log1p(Math.expm1(0.019802627296179712*favor)+rep/25000)/0.019802627296179712);
}
export function rankCompanyUnlocks<T extends CompanyUnlockRow>(rows: readonly T[]): RankedCompanyUnlock<T>[] {
    // Discount duplicated access, but retain it as a fallback. No fictitious dollar values.
    return rows.filter((r): r is T & { etaMs: number } => typeof r.etaMs === "number" && Number.isFinite(r.etaMs)&&r.etaMs>=0)
        .map(r=>({...r,score:(r.exclusive+0.2*r.shared)/Math.max(60000,r.etaMs)}))
        .sort((a,b)=>b.score-a.score||a.etaMs-b.etaMs||a.order-b.order);
}

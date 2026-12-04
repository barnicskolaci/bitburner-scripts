export function companyInviteHackRequirement(factionName, jobs, companyConfigs) {
    const itJob = jobs.find((job) => job.name === "IT");
    const companyConfig = companyConfigs.find((config) => config.name === factionName);
    return (itJob?.reqHck?.[0] || 0) + (companyConfig?.statModifier || 0);
}
export function shouldDeferSilhouette(player, noCompanyWork, jobs, companyConfigs, deferralMargin) {
    if (player.factions.includes("Silhouette"))
        return false;
    if (noCompanyWork)
        return true;
    const maxCompanyStatModifier = Math.max(...companyConfigs.map((config) => config.statModifier || 0));
    const requiredHack = Math.max(...jobs.flatMap((job) => job.reqHck ?? []).filter((requirement) => requirement > 0)) +
        maxCompanyStatModifier;
    const requiredCharisma = Math.max(...jobs.flatMap((job) => job.reqCha ?? []).filter((requirement) => requirement > 0)) +
        maxCompanyStatModifier;
    return player.skills.hacking < requiredHack - deferralMargin ||
        player.skills.charisma < requiredCharisma - deferralMargin;
}
export function shouldDeferNetburners(player, requiredHack) {
    if (player.factions.includes("Netburners"))
        return false;
    return player.skills.hacking < requiredHack;
}
export function shouldDeferCompanyFaction(player, factionName, requiredHack, noCompanyWork, daedalusVictoryPriority, fulcrumHackRequirement) {
    if (player.factions.includes(factionName))
        return false;
    if (noCompanyWork)
        return true;
    return player.skills.hacking < requiredHack ||
        (daedalusVictoryPriority && factionName === "Fulcrum Secret Technologies" &&
            player.skills.hacking < fulcrumHackRequirement);
}

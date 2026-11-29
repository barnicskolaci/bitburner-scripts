// Timed non-NeuroFlux batch floors for ordinary early augmentation cycles.
export function evaluateEarlyCycle({eligible, installedUnique, pendingUnique, ageMs, nearTarget=false}) {
    const minute=60000;
    if (!eligible || !Number.isInteger(installedUnique) || installedUnique<0 || installedUnique>=12 ||
        !Number.isInteger(pendingUnique) || pendingUnique<0 || !Number.isFinite(ageMs) || ageMs<0)
        return {decision:"normal",minUnique:null,graceUntilMs:null};
    const tiers=[[10,4],[20,3],[35,2]];
    const due=tiers.filter(([mins,count])=>ageMs>=mins*minute&&pendingUnique>=count);
    if (!due.length) return {decision:"normal",minUnique:null,graceUntilMs:null};
    const minUnique=due[due.length-1][1];
    const graceUntilMs=(due[0][0]+5)*minute;
    return {decision:nearTarget&&ageMs<graceUntilMs?"wait":"install",minUnique,graceUntilMs};
}

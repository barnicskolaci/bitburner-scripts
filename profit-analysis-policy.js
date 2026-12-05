export const profitAnalysisIntervalMs = 10_000;
const lastAnalysisFile = "/Temp/analyze-hack-automated-at.txt";

export function automatedProfitReportFile(includeHacknetRam = false) {
    return includeHacknetRam ? "/Temp/analyze-hack-automated-hacknet.txt" : "/Temp/analyze-hack-automated.txt";
}

export function claimAutomatedProfitAnalysis(ns, now = Date.now()) {
    const last = Number(ns.read(lastAnalysisFile));
    if (last > 0 && now >= last && now - last < profitAnalysisIntervalMs) return false;
    ns.write(lastAnalysisFile, String(now), "w");
    return true;
}

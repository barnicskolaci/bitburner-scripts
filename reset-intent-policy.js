function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isResetIntent(value, cycle) {
    if (!isRecord(value))
        return false;
    const minimumNeuroFlux = value["minimumNeuroFlux"];
    return value["nodeStart"] === cycle.lastNodeReset && value["augStart"] === cycle.lastAugReset &&
        typeof value["requestedAt"] === "number" && Number.isFinite(value["requestedAt"]) &&
        typeof value["attempts"] === "number" && Number.isFinite(value["attempts"]) &&
        (minimumNeuroFlux == null ||
            (Number.isSafeInteger(minimumNeuroFlux) && typeof minimumNeuroFlux === "number" && minimumNeuroFlux >= 0));
}
export function parseResetIntent(raw, cycle) {
    try {
        const value = JSON.parse(raw || "null");
        return isResetIntent(value, cycle) ? value : null;
    }
    catch {
        return null;
    }
}

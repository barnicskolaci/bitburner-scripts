// Position-driven, not prediction-only, influence. No additional stock API calls in the scheduler.
export const stockPositionFile = "/Temp/stock-positions.txt";
export const darknetStockStatusFile = "/Temp/darknet-stock-status.txt";
export const darknetStockLauncherFile = "/Temp/darknet-stock-launcher.txt";
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
}
function isStockPosition(value) {
    return isRecord(value) && (value["position"] === "long" || value["position"] === "short") &&
        isFiniteNumber(value["shares"]) && value["shares"] > 0 && isFiniteNumber(value["value"]) && value["value"] > 0;
}
export function parseStockPositions(raw, now = Date.now(), maxAge = 30000) {
    try {
        const snapshot = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (!isRecord(snapshot) || !isFiniteNumber(snapshot["lastUpdate"]) || snapshot["lastUpdate"] > now ||
            now - snapshot["lastUpdate"] > maxAge || snapshot["paused"])
            return [];
        const rawPositions = snapshot["positions"] ?? {};
        const entries = Array.isArray(rawPositions)
            ? rawPositions.map((position, index) => [String(index), position])
            : isRecord(rawPositions) ? Object.entries(rawPositions) : [];
        return entries.flatMap(([symbol, position]) => isStockPosition(position) ? [{ ...position, symbol }] : []);
    }
    catch {
        return [];
    }
}
export function stockDirection(positions, target, tool) {
    const matches = positions.filter((position) => position.server === target);
    if (matches.length !== 1)
        return false;
    const position = matches[0];
    if (!position)
        return false;
    if (isFiniteNumber(position.forecast) &&
        ((position.position === "long" && position.forecast < 0.5) || (position.position === "short" && position.forecast > 0.5))) {
        return false;
    }
    return (tool === "grow" && position.position === "long") || (tool === "hack" && position.position === "short");
}
export function stockTargetBoost(positions, target) {
    const total = positions.reduce((sum, position) => sum + position.value, 0);
    if (!(total > 0))
        return 1;
    const value = positions
        .filter((position) => position.server === target &&
        (stockDirection(positions, target, "grow") || stockDirection(positions, target, "hack")))
        .reduce((sum, position) => sum + position.value, 0);
    return 1 + 0.25 * Math.min(1, value / total);
}
export function choosePromotion(positions) {
    return positions
        .filter((position) => isFiniteNumber(position.forecast) &&
        (position.position === "long" ? position.forecast >= 0.65 : position.forecast <= 0.35))
        .map((position) => ({ ...position, score: position.value * Math.abs(position.forecast - 0.5) }))
        .sort((a, b) => b.score - a.score || a.symbol.localeCompare(b.symbol))[0] ?? null;
}
export function inspectPromotionInputs(raw, now = Date.now()) {
    if (!raw)
        return { reason: "positions-missing", positions: [] };
    let data;
    try {
        data = typeof raw === "string" ? JSON.parse(raw) : raw;
    }
    catch {
        return { reason: "positions-invalid", positions: [] };
    }
    if (!isRecord(data) || !isFiniteNumber(data["lastUpdate"]))
        return { reason: "positions-invalid", positions: [] };
    if (data["lastUpdate"] > now || now - data["lastUpdate"] > 30000)
        return { reason: "positions-stale", positions: [] };
    if (data["paused"])
        return { reason: "positions-paused", positions: [] };
    const positions = parseStockPositions(data, now);
    return { reason: positions.length > 0 ? "no-aligned-holdings" : "no-held-positions", positions };
}
function isPromotionStatus(value) {
    return isRecord(value) && typeof value["pid"] === "number" && isFiniteNumber(value["ts"]);
}
export function freshPromotionStatus(raw, pid, now = Date.now(), maxAge = 180000) {
    try {
        const status = typeof raw === "string" ? JSON.parse(raw) : raw;
        return isPromotionStatus(status) && status.pid === pid && status.ts <= now && now - status.ts <= maxAge
            ? status
            : null;
    }
    catch {
        return null;
    }
}

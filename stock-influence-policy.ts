// Position-driven, not prediction-only, influence. No additional stock API calls in the scheduler.
export const stockPositionFile = "/Temp/stock-positions.txt";
export const darknetStockStatusFile = "/Temp/darknet-stock-status.txt";
export const darknetStockLauncherFile = "/Temp/darknet-stock-launcher.txt";

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export interface StockPosition {
  server?: unknown;
  position: "long" | "short";
  shares: number;
  value: number;
  forecast?: unknown;
  symbol?: string;
}

export interface ParsedStockPosition extends StockPosition {
  symbol: string;
}

function isStockPosition(value: unknown): value is StockPosition {
  return isRecord(value) && (value["position"] === "long" || value["position"] === "short") &&
    isFiniteNumber(value["shares"]) && value["shares"] > 0 && isFiniteNumber(value["value"]) && value["value"] > 0;
}

export function parseStockPositions(raw: unknown, now = Date.now(), maxAge = 30000): ParsedStockPosition[] {
  try {
    const snapshot: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!isRecord(snapshot) || !isFiniteNumber(snapshot["lastUpdate"]) || snapshot["lastUpdate"] > now ||
      now - snapshot["lastUpdate"] > maxAge || snapshot["paused"]) return [];
    const rawPositions = snapshot["positions"] ?? {};
    const entries: [string, unknown][] = Array.isArray(rawPositions)
      ? rawPositions.map((position, index): [string, unknown] => [String(index), position])
      : isRecord(rawPositions) ? Object.entries(rawPositions) : [];
    return entries.flatMap(([symbol, position]) => isStockPosition(position) ? [{ ...position, symbol }] : []);
  } catch {
    return [];
  }
}

export type StockDirectionTool = "grow" | "hack";

export function stockDirection(positions: readonly StockPosition[], target: string, tool: StockDirectionTool): boolean {
  const matches = positions.filter((position) => position.server === target);
  if (matches.length !== 1) return false;
  const position = matches[0];
  if (!position) return false;
  if (isFiniteNumber(position.forecast) &&
    ((position.position === "long" && position.forecast < 0.5) || (position.position === "short" && position.forecast > 0.5))) {
    return false;
  }
  return (tool === "grow" && position.position === "long") || (tool === "hack" && position.position === "short");
}

export function stockTargetBoost(positions: readonly StockPosition[], target: string): number {
  const total = positions.reduce((sum, position) => sum + position.value, 0);
  if (!(total > 0)) return 1;
  const value = positions
    .filter((position) => position.server === target &&
      (stockDirection(positions, target, "grow") || stockDirection(positions, target, "hack")))
    .reduce((sum, position) => sum + position.value, 0);
  return 1 + 0.25 * Math.min(1, value / total);
}

export interface StockPromotion extends StockPosition {
  symbol: string;
  score: number;
}

export function choosePromotion(positions: readonly ParsedStockPosition[]): StockPromotion | null {
  return positions
    .filter((position): position is ParsedStockPosition & { forecast: number } => isFiniteNumber(position.forecast) &&
      (position.position === "long" ? position.forecast >= 0.65 : position.forecast <= 0.35))
    .map((position) => ({ ...position, score: position.value * Math.abs(position.forecast - 0.5) }))
    .sort((a, b) => b.score - a.score || a.symbol.localeCompare(b.symbol))[0] ?? null;
}

export type PromotionInputReason =
  | "positions-missing"
  | "positions-invalid"
  | "positions-stale"
  | "positions-paused"
  | "no-aligned-holdings"
  | "no-held-positions";

export interface PromotionInputs {
  reason: PromotionInputReason;
  positions: ParsedStockPosition[];
}

export function inspectPromotionInputs(raw: unknown, now = Date.now()): PromotionInputs {
  if (!raw) return { reason: "positions-missing", positions: [] };
  let data: unknown;
  try {
    data = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return { reason: "positions-invalid", positions: [] };
  }
  if (!isRecord(data) || !isFiniteNumber(data["lastUpdate"])) return { reason: "positions-invalid", positions: [] };
  if (data["lastUpdate"] > now || now - data["lastUpdate"] > 30000) return { reason: "positions-stale", positions: [] };
  if (data["paused"]) return { reason: "positions-paused", positions: [] };
  const positions = parseStockPositions(data, now);
  return { reason: positions.length > 0 ? "no-aligned-holdings" : "no-held-positions", positions };
}

export interface PromotionStatus extends UnknownRecord {
  pid: number;
  ts: number;
}

function isPromotionStatus(value: unknown): value is PromotionStatus {
  return isRecord(value) && typeof value["pid"] === "number" && isFiniteNumber(value["ts"]);
}

export function freshPromotionStatus(
  raw: unknown,
  pid: number,
  now = Date.now(),
  maxAge = 180000,
): PromotionStatus | null {
  try {
    const status: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    return isPromotionStatus(status) && status.pid === pid && status.ts <= now && now - status.ts <= maxAge
      ? status
      : null;
  } catch {
    return null;
  }
}

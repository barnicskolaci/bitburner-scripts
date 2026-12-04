export interface ResetIntentCycle {
  lastNodeReset: number | null;
  lastAugReset: number | null;
}

export interface ResetIntent extends Record<string, unknown> {
  nodeStart: number | null;
  augStart: number | null;
  requestedAt: number;
  attempts: number;
  minimumNeuroFlux?: number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isResetIntent(value: unknown, cycle: ResetIntentCycle): value is ResetIntent {
  if (!isRecord(value)) return false;
  const minimumNeuroFlux = value["minimumNeuroFlux"];
  return value["nodeStart"] === cycle.lastNodeReset && value["augStart"] === cycle.lastAugReset &&
    typeof value["requestedAt"] === "number" && Number.isFinite(value["requestedAt"]) &&
    typeof value["attempts"] === "number" && Number.isFinite(value["attempts"]) &&
    (minimumNeuroFlux == null ||
      (Number.isSafeInteger(minimumNeuroFlux) && typeof minimumNeuroFlux === "number" && minimumNeuroFlux >= 0));
}

export function parseResetIntent(raw: string, cycle: ResetIntentCycle): ResetIntent | null {
  try {
    const value: unknown = JSON.parse(raw || "null");
    return isResetIntent(value, cycle) ? value : null;
  } catch {
    return null;
  }
}

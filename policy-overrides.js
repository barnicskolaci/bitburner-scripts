// Manual policy overrides set from dashboard.js and read by the automation.
// One small JSON file on home; ns.read/ns.write cost no RAM, so every consumer can check it each loop.
export const policyOverridesFile = "policy-overrides.txt";
export const defaultPolicyOverrides = Object.freeze({
    disabledScripts: [],
    holdInstalls: false,
    disableStockInfluence: false,
    hideDashboard: false,
});
export function scriptBaseName(script) {
    return String(script ?? "").split("/").pop() ?? "";
}
/** Parses the overrides file; anything missing or malformed falls back to "no override". */
export function parsePolicyOverrides(text) {
    let raw = null;
    try {
        raw = JSON.parse(text || "null");
    }
    catch {
        raw = null;
    }
    const record = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? raw : {};
    const disabled = Array.isArray(record["disabledScripts"]) ? record["disabledScripts"] : [];
    return {
        disabledScripts: [...new Set(disabled.filter((s) => typeof s === "string" && s.length > 0).map(scriptBaseName))],
        holdInstalls: record["holdInstalls"] === true,
        disableStockInfluence: record["disableStockInfluence"] === true,
        hideDashboard: record["hideDashboard"] === true,
    };
}
export function serializePolicyOverrides(overrides) {
    return JSON.stringify(parsePolicyOverrides(JSON.stringify(overrides)));
}
export function isScriptDisabledByOverrides(overrides, script) {
    const base = scriptBaseName(script);
    return overrides.disabledScripts.some(name => name === base);
}
/** Returns a copy with the script enabled or disabled. */
export function withScriptDisabled(overrides, script, disabled) {
    const base = scriptBaseName(script);
    const rest = overrides.disabledScripts.filter(name => name !== base);
    return { ...overrides, disabledScripts: disabled ? [...rest, base] : rest };
}
export function readPolicyOverrides(ns) {
    return parsePolicyOverrides(ns.read(policyOverridesFile));
}

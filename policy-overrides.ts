// Manual policy overrides set from dashboard.js and read by the automation.
// One small JSON file on home; ns.read/ns.write cost no RAM, so every consumer can check it each loop.
export const policyOverridesFile = "policy-overrides.txt";

export interface PolicyOverrides {
    /** Script names (base names) the daemon must not launch. */
    disabledScripts: string[];
    /** faction-manager will not hand off to ascend.js while set. */
    holdInstalls: boolean;
    /** hack.js will not push stock prices toward our positions while set. */
    disableStockInfluence: boolean;
    /** autopilot will not reopen dashboard.js while set (the panel's Hide button); running dashboard.js clears it. */
    hideDashboard: boolean;
}

export const defaultPolicyOverrides: Readonly<PolicyOverrides> = Object.freeze({
    disabledScripts: [],
    holdInstalls: false,
    disableStockInfluence: false,
    hideDashboard: false,
});

export function scriptBaseName(script: unknown): string {
    return String(script ?? "").split("/").pop() ?? "";
}

/** Parses the overrides file; anything missing or malformed falls back to "no override". */
export function parsePolicyOverrides(text: string | null | undefined): PolicyOverrides {
    let raw: unknown = null;
    try { raw = JSON.parse(text || "null"); } catch { raw = null; }
    const record = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
    const disabled = Array.isArray(record["disabledScripts"]) ? record["disabledScripts"] : [];
    return {
        disabledScripts: [...new Set(disabled.filter((s): s is string => typeof s === "string" && s.length > 0).map(scriptBaseName))],
        holdInstalls: record["holdInstalls"] === true,
        disableStockInfluence: record["disableStockInfluence"] === true,
        hideDashboard: record["hideDashboard"] === true,
    };
}

export function serializePolicyOverrides(overrides: PolicyOverrides): string {
    return JSON.stringify(parsePolicyOverrides(JSON.stringify(overrides)));
}

export function isScriptDisabledByOverrides(overrides: PolicyOverrides, script: string): boolean {
    const base = scriptBaseName(script);
    return overrides.disabledScripts.some(name => name === base);
}

/** Returns a copy with the script enabled or disabled. */
export function withScriptDisabled(overrides: PolicyOverrides, script: string, disabled: boolean): PolicyOverrides {
    const base = scriptBaseName(script);
    const rest = overrides.disabledScripts.filter(name => name !== base);
    return { ...overrides, disabledScripts: disabled ? [...rest, base] : rest };
}

export function readPolicyOverrides(ns: { read(file: string): string }): PolicyOverrides {
    return parsePolicyOverrides(ns.read(policyOverridesFile));
}

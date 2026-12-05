import assert from 'node:assert/strict';
import { parsePolicyOverrides, serializePolicyOverrides, isScriptDisabledByOverrides, withScriptDisabled } from '../policy-overrides.js';

// Missing or malformed files mean "no override".
assert.deepEqual(parsePolicyOverrides(""), { disabledScripts: [], holdInstalls: false, disableStockInfluence: false, hideDashboard: false });
assert.deepEqual(parsePolicyOverrides("{not json"), { disabledScripts: [], holdInstalls: false, disableStockInfluence: false, hideDashboard: false });
assert.deepEqual(parsePolicyOverrides("[1,2]"), { disabledScripts: [], holdInstalls: false, disableStockInfluence: false, hideDashboard: false });

// Only literal true switches a policy; script names are normalized to base names and de-duplicated.
const parsed = parsePolicyOverrides(JSON.stringify({ disabledScripts: ["Tasks/darknet-manager.js", "darknet-manager.js", 5, ""], holdInstalls: "yes", disableStockInfluence: true, hideDashboard: true }));
assert.deepEqual(parsed, { disabledScripts: ["darknet-manager.js"], holdInstalls: false, disableStockInfluence: true, hideDashboard: true });

// Disabled check matches by base name either way round.
assert.equal(isScriptDisabledByOverrides(parsed, "Tasks/darknet-manager.js"), true);
assert.equal(isScriptDisabledByOverrides(parsed, "go.js"), false);

// Toggling round-trips.
const off = withScriptDisabled(parsed, "/go.js", true);
assert.equal(isScriptDisabledByOverrides(off, "go.js"), true);
const on = withScriptDisabled(off, "go.js", false);
assert.equal(isScriptDisabledByOverrides(on, "go.js"), false);
assert.deepEqual(parsePolicyOverrides(serializePolicyOverrides(off)), off);
console.log("policy-overrides tests passed");

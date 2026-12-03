import { benchmarkRevision } from "../../benchmark-policy.js";
import { smokeLabel } from "./compile-smoke-helper.js";
import { legacyLabel } from "./legacy-javascript.js";
export async function main(ns) {
    ns.print(`${smokeLabel} ${benchmarkRevision} ${legacyLabel}`);
}

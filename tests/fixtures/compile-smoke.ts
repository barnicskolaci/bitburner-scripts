import type { NS } from "@ns";
import { benchmarkRevision } from "../../benchmark-policy.js";
import { smokeLabel } from "./compile-smoke-helper.js";
import { legacyLabel } from "./legacy-javascript.js";

export async function main(ns: NS): Promise<void> {
  ns.print(`${smokeLabel} ${benchmarkRevision} ${legacyLabel}`);
}

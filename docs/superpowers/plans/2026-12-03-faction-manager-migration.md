# Faction Manager TypeScript Migration Plan

> **For agentic workers:** Native execution is authorized by the project brief. Keep this plan and `MIGRATION.md` current.

**Goal:** Add strictly checked TypeScript source for `faction-manager.js` while preserving its purchase, donation, reset, and wire-file behavior.

**Architecture:** Keep the existing manager and helper boundaries. Use a `.ts` sidecar that emits the current `.js` deployment path; retain the existing policy modules and avoid gameplay refactoring.

**Tech Stack:** TypeScript strict mode, pinned Bitburner 3.0.1 declarations, Node regression harness.

**Spec:** `C:\Users\Laszlo\.codex\attachments\abda70cd-1ab7-4b37-8860-0ce153bded9d\pasted-text-1.txt`

## Global Constraints

- Preserve current algorithms, priorities, spending policies, thresholds and gameplay behaviour.
- Preserve existing script filenames and paths in deployed JavaScript.
- Preserve command-line arguments, configuration files, temporary files, imports and inter-script communication.
- Preserve Netscript RAM requirements, including dynamic API calls, RAM dodging, RAM overrides and temporary helper scripts.
- Do not introduce additional runtime dependencies, unnecessary background processes or polling.
- Do not use widespread `any`, `@ts-ignore`, `@ts-nocheck`, unsafe assertions or disabled compiler checks to manufacture a successful build.

## Review Focus

- BN3 Daedalus and Red Pill gating must preserve purchase and reset order.
- BN8 must continue excluding NeuroFlux purchases and honor fast-install rules.
- Donation decisions must preserve the Red Pill-only exception and reserve behavior.
- Prerequisite normalization and purchase affordability must preserve order and prevent partial invalid orders.
- `/Temp/affordable-augs.txt`, faction-work signals, and reset handoff arguments must keep their existing shapes.

---

### Task 1: Characterize manager admission

**Files:**
- Create: `tests/faction-manager.tests.js`
- Test: duplicate-instance admission and terminal early-exit behavior against the existing JavaScript.

- [x] Write the test and run it against the existing `.js` implementation; duplicate-instance and invalid purchase-profile checks pass.

### Task 2: Add strict sidecar source

**Files:**
- Create: `faction-manager.ts`
- Generated: `faction-manager.js`

- [ ] Type the Netscript entry points, argument schema, manager state, data records, and helper results without weakening compiler settings.
- [ ] Two sidecar trials produced 824 and 793 strict diagnostics (the second imported `NS`); both were removed. Define the shared domain types and characterize purchase, donation, and reset behavior before retrying.
- [ ] Compile and run the focused regression against generated JavaScript after the full typing is complete.

### Task 3: Full verification and record

**Files:**
- Modify: `MIGRATION.md`

- [ ] Run the full regression suite and generated output checks after the full typing is complete.
- [ ] Check API usage and generated deployment path; record live-game and RAM validation as outstanding if not available.
- [ ] Commit this migration unit on `typescript-migration` only.

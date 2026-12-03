# TypeScript migration status

## Current state

- Branch: `typescript-migration`
- Starting commit: `41b153003b3a336c152f5d072438e08415527193` (`origin/main` when the worktree was created)
- Target runtime: Bitburner 3.0.1, build `3162fd2`, Steam desktop
- Phase 0: foundation implemented, offline checks passed, and independent review passed; Phase 2 is in progress
- Live Bitburner behavior: not yet retested during this migration. Current checks are offline Node/TypeScript checks, not live game validation.

At the starting commit, the checkout contained 137 tracked files, including 95 `main(ns)` entry points and 17 existing `*.tests.js` files. The foundation review checkpoint contained 160 files; later Phase 1 commits added sidecar sources and characterization tests. Sixteen test files were self-running at baseline; `darknet-worker.tests.js` exports test cases for the worker and is covered by the worker's separate `runSelfTest()` path. The existing `start` alias is `run autopilot.js`. `git-pull.js` fetches `.js`, `.ns`, `.txt`, and `.script` files, so `.ts` source files remain local while generated `.js` retains the deployed paths.

The untouched JavaScript baseline passed all 16 runnable regression files and the separate Darknet worker self-test (26/26). New characterization tests cover the migrated policies, including 33 benchmark, 11 company policy, 8 company job selection, 17 company reset, and 4034 stock/core checks, plus the existing spending, reset, faction, infrastructure, UI, and progression suites. `tests/darknet-worker.tests.js` is a helper module, not a standalone suite.

The development environment exposes Node.js 24 but not a standalone `npm` command. The npm 10 CLI was invoked through the available `pnpm dlx` shim to generate the lockfile and run `npm ci` and npm scripts. GitHub Actions uses the standard npm CLI.

## Foundation decisions

- TypeScript source lives in `.ts` sidecars next to the `.js` files it generates. This lets TypeScript resolve neighboring legacy JavaScript through the same relative import used by the game.
- TypeScript compiles as ESM into ignored `.tmp/tsc`; the build validates every output first, then copies only outputs with a matching `.ts` sidecar to an existing regular JavaScript file. It refuses new deployment paths without partially updating valid outputs.
- Type-only Netscript API imports are erased. Runtime imports keep their `.js` specifiers; no bundling or runtime package is introduced.
- Strict compiler settings are enabled for TypeScript, including `strict`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes`. `allowJs` lets TypeScript resolve unmigrated JavaScript imports; `checkJs` stays off until each module is migrated.
- `types/NetscriptDefinitions.d.ts` is pinned to official game source commit `3162fd2590e221eadd0c0fbd46151913f7c4c41c`, SHA-256 `BFABB0F495CC89133BA042420F5D6D514C7F068502565E3BC5F90DA5E60242ED`.
- Regression execution is offline and does not claim live Bitburner validation.

## Completed modules

| Module | Status | Evidence |
| --- | --- | --- |
| TypeScript compiler and v3.0.1 API types | Complete | `npm run typecheck` passed; an invalid assignment correctly failed with TS2322 |
| Sidecar ESM staging build | Complete | Two builds generated identical files, retained both legacy JS and TypeScript imports, left legacy JS unchanged, and rejected a missing deployment target without partial output changes |
| JavaScript regression baseline | Complete | Current `npm test` passes all 50 self-running suites, build/runner checks, and Darknet worker self-test (26/26) |
| GitHub Actions checks | Complete | Workflow YAML parsed; CI runs clean install, typecheck, build, generated-JavaScript drift check, and regression commands |
| Independent Phase 0 review | Complete | Reviewer reproduced the protected source, deployment path, partial-write, generated-output drift, and test-cleanup cases in a temporary copy; no blockers remain |
| `victory-policy.ts` | Complete | Strict typecheck/build passed; 70 characterization cases passed against both the original and generated JavaScript; full regression suite passed |
| `parallel-policy.ts` | Complete | Strict typecheck/build passed; 19 characterization cases passed against both the original and generated JavaScript; full regression suite passed |
| `early-cycle-policy.ts` | Complete | Strict typecheck/build passed; all 18 existing tier and grace-window tests passed; full regression suite passed |
| `daedalus-eligibility-policy.ts` | Complete | Strict typecheck/build passed; all 27 eligibility, count-crossing, and XP-hold cases passed; full regression suite passed |
| `favor-policy.ts` | Complete | Strict typecheck/build passed; 29 formula, reset-choice, and observation-rate cases passed against original and generated JavaScript |
| `soa-policy.ts` | Complete | Strict typecheck/build passed; all 75 Source-File-Only budget, eligibility, ordering, and wire-solver assertions passed |
| `infiltration-reward-policy.ts` | Complete | Strict typecheck/build passed; all 47 quote, demand telemetry, reward-ranking, location, and spare XP checks passed |
| `neuroflux-policy.ts` | Complete | Strict typecheck/build passed; queue inference, price/reputation quotes, reset decisions, and ascend handoff checks passed |
| `progression-investment-policy.ts` | Complete | Strict typecheck/build passed; all 33 combat, harvest, bounded training, and background-stop tests passed |
| `ui-idle.ts` | Complete | Strict typecheck/build passed; 66 safe-notification and terminal handoff checks passed |
| `stock-influence-policy.ts` | Complete | Strict typecheck/build passed; 4034 stock/core assertions and 20 Darknet promotion diagnostics passed |
| `company-policy.ts` | Complete | Strict typecheck/build passed; 11 direct estimate, promotion, favor, and ranking checks plus all 8 existing company job-selection cases passed against baseline and generated JavaScript |
| `company-reset-policy.ts` | Complete | Strict typecheck/build passed; 17 hold, deadline, eligibility, favor, and reset-reason checks passed against baseline and generated JavaScript |
| `benchmark-policy.ts` | Complete | Strict typecheck/build passed; all 33 schema, gate, suppression, profiling, and write-failure checks passed against the existing behavior and generated JavaScript |
| `infrastructure-policy.ts` | Complete | Strict typecheck/build passed; infrastructure ROI, cloud-spending ledger/budget, home RAM/core, Hacknet, purchase lease, and spending regressions passed |
| `soa-surplus.ts` | Complete | Strict typecheck/build passed; all 11 worker scenarios passed for reserve limits, reset/eligibility guards, stock settlement, and purchase failures |
| `hacknet-upgrade-manager.ts` | Complete | Strict typecheck/build passed; four calibrated purchase-path checks passed for payback limits, reserves, benchmarks, and purchase failure; existing Hacknet policy formula tests passed |
| `Tasks/ram-manager.ts` | Complete | Strict typecheck/build passed; full regression suite passed, including infrastructure ROI, reset home RAM, and stock/core assertions |
| `host-manager.ts` | Complete | Strict typecheck/build passed; the disabled-purchasing early exit passed against both original and generated JavaScript; full regression suite passed |
| `stock-controller.ts` | Complete | Strict typecheck/build passed; two target-ranking and no-positive-score checks passed against original and generated JavaScript |
| `stock-coordination.ts` | Complete | Strict typecheck/build passed; seven map-cache, organization mapping, hedging, and telemetry wire-format checks passed against original and generated JavaScript |
| `stockmaster.ts` | Complete | Strict typecheck/build passed; the no-access/no-purchase guard passed against original and generated JavaScript; full regression suite passed |
| `ascend.ts` | Complete | Strict typecheck/build passed; the SF4 access guard passed against original and generated JavaScript; full regression suite passed |
| `reserve.ts` | Complete | Strict typecheck/build passed; compact-number parsing, file write value, and terminal output passed against original and generated JavaScript |
| `Tasks/program-manager.ts` | Complete | Strict typecheck/build passed; catalog order, purchase priority, reserve enforcement, and runtime audit marker passed against original and generated JavaScript |
| `cleanup.ts` | Complete | Strict typecheck/build passed; Temp listing, removal attempts, and success/failure output passed against original and generated JavaScript |
| `pathing.ts` | Complete | Strict typecheck/build passed; reachable, missing, and default target paths passed against original and generated JavaScript |
| `stasis.ts` | Complete | Strict typecheck/build passed; default, false, and invalid arguments passed against original and generated JavaScript |
| `promote.ts` | Complete | Strict typecheck/build passed; target trimming, stock promotion, and empty-target polling passed against original and generated JavaScript |
| `Remote/share.ts` | Complete | Strict typecheck/build passed; single share call passed against original and generated JavaScript |
| `Remote/grow-target.ts` | Complete | Strict typecheck/build passed; timing alignment, misfire warnings, stock options, and looping behavior passed against original and generated JavaScript |
| `Remote/weak-target.ts` | Complete | Strict typecheck/build passed; timing alignment, batch no-op warning suppression, and looping behavior passed against original and generated JavaScript |
| `Remote/hack-target.ts` | Complete | Strict typecheck/build passed; timing alignment, misfire warnings, stock options, and XP-loop suppression passed against original and generated JavaScript |
| `Remote/manualhack-target.ts` | Complete | Strict typecheck/build passed; start delay, warning control, and fast-loop behavior passed against original and generated JavaScript |
| `share-home-worker.ts` | Complete | Strict typecheck/build passed; ordinary share mode, missing lease exit, and valid renewable lease passed against original and generated JavaScript |
| `Tasks/tor-manager.ts` | Complete | Strict typecheck/build passed; one-shot purchase, already-owned exit, and continuous retry behavior passed against original and generated JavaScript |
| `Tasks/run-with-delay.ts` | Complete | Strict typecheck/build passed; default delay, forwarded arguments, temporary launch, and failed-spawn output passed against original and generated JavaScript |
| `stasisLink.ts` | Complete | Strict typecheck/build passed; home, already-linked, capacity, RAM, and eligible-server checks passed against original and generated JavaScript |
| `Tasks/crack-host.ts` | Complete | Strict typecheck/build passed; all five port opener attempts and NUKE attempt continue in order despite individual failures |
| `Tasks/write-file.ts` | Complete | Strict typecheck/build passed; missing arguments, default overwrite mode, numeric data, and explicit append mode passed against original and generated JavaScript |
| `money.ts` | Complete | Strict typecheck/build passed; exact process matching, launch order, and argument forwarding passed against original and generated JavaScript |
| `induceServerMigration.ts` | Complete | Strict typecheck/build passed; random threshold, target selection, empty-neighbor guard, and caught migration failures passed against original and generated JavaScript |
| `Tasks/backdoor-all-servers.js.backdoor-one.ts` | Complete | Strict typecheck/build passed; deployed filename, success toast, intended-target error, and rethrow behavior passed against original and generated JavaScript |
| `contractors.ts` | Complete | Strict typecheck/build passed; help, duplicate-instance admission, minimum interval, launch options, and failure output passed against original and generated JavaScript |
| `spawn-handoff.ts` | Complete | Strict typecheck/build passed; RAM override, delay, spawn options, typed args, and malformed JSON failure passed against original and generated JavaScript |
| `auto-backdoor.ts` | Complete | Strict typecheck/build passed; dry-run route ordering, world-daemon exclusion, and home-only guard passed against original and generated JavaScript; interactive terminal behavior remains game-unverified |

## Remaining modules

| Phase | Modules |
| --- | --- |
| 1: shared policies and telemetry | Telemetry types |
| 2: economic and infrastructure managers | Bootstrap home RAM and CPU paths, and utilities |
| 3: UI and supporting automation | Overview/HUD, task popup, infiltration, Darknet helpers, and support scripts |
| 4: progression managers | Factions/work, augmentation purchase/install, donations, companies, and resets |
| 5: central orchestration | `autopilot.js`, `daemon.js`, launchers, and helpers |
| 6: scheduler and remaining scripts | `hack.js`, remote workers, timing-sensitive and remaining active scripts |

`victory-policy.ts`, `parallel-policy.ts`, `early-cycle-policy.ts`, `daedalus-eligibility-policy.ts`, `favor-policy.ts`, `soa-policy.ts`, `infiltration-reward-policy.ts`, `neuroflux-policy.ts`, `progression-investment-policy.ts`, `ui-idle.ts`, `stock-influence-policy.ts`, `company-policy.ts`, `company-reset-policy.ts`, `benchmark-policy.ts`, `infrastructure-policy.ts`, `soa-surplus.ts`, `hacknet-upgrade-manager.ts`, `Tasks/ram-manager.ts`, `host-manager.ts`, `stock-controller.ts`, `stock-coordination.ts`, `stockmaster.ts`, `ascend.ts`, `reserve.ts`, `Tasks/program-manager.ts`, `cleanup.ts`, `pathing.ts`, `stasis.ts`, `promote.ts`, `Remote/share.ts`, `Remote/grow-target.ts`, `Remote/weak-target.ts`, `Remote/hack-target.ts`, `Remote/manualhack-target.ts`, and `share-home-worker.ts` are the migrated policies, support workers, managers, and utilities. The victory policy keeps the same node exclusions, joined-faction requirement, and Red Pill gate. Parallel progression keeps the same victory-first, shortest-reputation-gap, and input-order priority; company continuation and safe interruption rules are unchanged. Early-cycle installation keeps the same 10/20/35 minute tiers, pending augmentation floors, and near-target grace behavior. Daedalus eligibility keeps its augmentation count, skill, cash, stock-worth, and one-time XP-hold decisions. Favor decisions keep the v3.0.1 reputation formula and compare the same grind and reset estimates; cycle observations keep the same wealth and reputation rate windows. SoA purchasing keeps its cash/reserve caps, eligibility order, and wire-label parsing behavior. The SoA surplus worker keeps its eligibility guards, cash and reserve floors, stock settlement-before-purchase ordering, and stop-on-failure behavior. Infiltration reward ranking retains the same unsaturated quote parsing, demand decay and file telemetry, reward ranking, and spare XP limits. NeuroFlux retains queued-level inference, price/reputation scaling, reset payback, and install-count policy. Progression investments keep the same infiltration combat floor, augmentation harvesting order, bounded gym targets, and background-work stop conditions. UI helpers preserve the safe modal filters and explicit terminal handoff, without adding DOM listeners or polling. Stock influence keeps the current-position filters, forecast alignment, target boost cap, and Darknet promotion selection. The stock controller retains its ten-second update interval, exposure/price/forecast-distance ranking, and previous target when no positive-scoring position exists. Stock coordination retains its cached symbol-to-server mapping, organization lookup fallbacks, wire-compatible position snapshots, and hedged-position suppression. Stockmaster retains its liquidity, reserve, forecast, cycle inversion, API/RAM-dodging, trade, and liquidation logic; per-stock data now has explicit initial defaults so TypeScript can model the state without unsafe assertions. Ascension retains the same reset admission, stock and hash liquidation, augmentation purchase ordering, home RAM/core upgrade gates, faction join, install handoff, and recovery restart behavior. Reserve editing retains compact-number parsing and writes the parsed numeric value to the same `reserve.txt` file. Program management preserves the API catalog order, ranked purchase priority, reserve enforcement, one-shot/continuous loop behavior, and the patch marker read by `audit-patches.js`. TOR management preserves its one-shot purchase attempt, `-c` retry loop, two-second interval, and already-owned message. Delayed launching retains the 100 ms default, temporary `ns.run` option, forwarded arguments, and failure message. The crack helper preserves the ordered, best-effort calls to each port opener followed by NUKE. The backdoor child retains its original nested deployment path, installs the backdoor on the current server, emits the same success toast, and rethrows installation errors after reporting them. The write-file adapter preserves its dynamic argument forwarding, default overwrite mode, and return value through `Reflect.apply`; no live RAM comparison is available. Temp cleanup preserves the `home` listing filter, removal order, and per-file success/failure output. Pathing preserves breadth-first route selection, the default `The-Cave` target, and terminal output for reachable or missing hosts. The stasis-link helper preserves its non-home, not-linked, available-slot, and 256 GB RAM eligibility checks. The money launcher retains exact filename/argument matching, target order, and single-thread starts. Server migration retains its 20% selection gate and ignores unsupported migration attempts. The contractor watchdog preserves help output, older-instance checks, the five-second minimum interval, duplicate prevention, and one-time launch-failure logging. Reset handoff preserves its 3.6 GB RAM override, 100 ms delay, one-thread spawn options, and serialized argument forwarding. Auto-backdoor dry run preserves breadth-first routes, priority ordering, and explicit exclusion of the world daemon. Interactive React terminal event behavior is type-checked but awaits live game validation. Stasis-link control preserves the default-on argument behavior, accepted boolean aliases, usage output for invalid values, and the Netscript API call. Stock promotion preserves trimmed target polling, promotion calls when a target exists, and five-second sleeps when it does not. The remote share worker retains its single share call. The grow worker retains its scheduled start offset, looping interval alignment, stock-manipulation option, and misfire warning suppression rules. The weaken worker retains its scheduled offset, looping reset, late-start warnings, and harmless batch no-op suppression. The hack worker retains its three-times duration loop offset, stock option, and `FarmXP` warning suppression. Manual hacking retains the shared argument positions, start delay, warning toggle, and loop timing formula. The home sharing worker retains ordinary continuous sharing and validates the renewable Darknet work lease before each leased share. Company job selection retains qualification rules, promotion traversal, score weights, and salary tie-breaks; invitation estimates and ranking preserve the existing promotion, favor, and tie-order formulas. Company reset holds retain the same priority ordering, 10-minute deadline, useful-unlock gate, and rebuild comparison. Benchmark handling preserves schema 1, revision labeling, event gate keys and intervals, marker caching, suppression rules, and cumulative profiling counters. Infrastructure rules preserve cumulative cloud spending identities and reset boundaries, protected reserves, productive-pressure and ROI gates, Hacknet payback ordering, home core/RAM caps, and purchase leases. The Hacknet manager retains legacy upgrade ordering and formulas, while its calibrated route keeps the same offer evaluation, spending limits, and purchase telemetry. `Tasks/ram-manager.ts` preserves the configured budget, reserve, adaptive priority, ROI-gated core/RAM ordering, purchase lease checks, and benchmark record fields. The cloud manager retains its server limit and RAM discovery, utilization and cash-reserve gates, upgrade comparisons, ROI rechecks, serialized purchase lease, cumulative spending refresh, and benchmark records. Generated JavaScript retains the same Netscript API access and deployment paths; no live RAM comparison has been made. Each additional migrated module still needs output comparisons, its regression coverage, compilation, and review of generated paths and RAM implications.

## How to continue

1. Run `npm ci`, `npm run typecheck`, `npm run build`, and `npm test` from the repository root.
2. Work only on `typescript-migration`; do not merge into or deploy from `main` during this project.
3. Before replacing a JavaScript module, add characterization tests against its current behavior. Prefer pure policies and telemetry first.
4. Add the TypeScript source as a sidecar at the module's current path, type-check it without widening types, compile it, and compare its generated JavaScript and test outputs to the baseline.
5. Preserve the deployed `.js` path, args, config/temp files, imports, dynamic Netscript API/RAM handling, and all progression/reset behavior.
6. Run the complete checks, record outcomes and any blocker or behavioral difference here, then commit one independently reviewable migration unit.
7. Verify live behavior against the installed v3.0.1 game before claiming runtime validation. Keep simulated and mocked results labeled as offline.

## Known blockers and behavioral differences

- An existing failure-log call in `ascend.js` passes the string `'true'` as a toast style when `stockmaster.js --liquidate` cannot start. The migration preserves that call; changing the invalid style is a separate behavior fix. Live in-game behavior remains unverified for this migration branch.

## RAM implications

- The compiler removes type-only declarations and does not bundle or add runtime dependencies. No game RAM comparison has been made yet; record live or game-source RAM evidence for each migrated module that changes runtime JavaScript structure.

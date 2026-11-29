# Progression benchmark (optimized-v1)

Goal: minimise elapsed wall-clock time to BitNode completion, not augmentation count. Use baseline-v3 records for the historical baseline and optimized-v1 for the new strategy. Start using the normal alias; no additional monitor is required.

`benchmark.txt` is newline-delimited JSON. Preserve it when syncing or cleaning. `benchmark-state.txt` is a small persistent observation marker, not gameplay state. Both may be archived together before a new experiment. Existing schema 1 records remain readable; baseline-v3 adds optional fields and events. Do not treat missing values as zero.

## Compare

Group by `nodeStart`, then `augStart`; compare equivalent BitNode level, Source-Files, multipliers, starting conditions and strategy flags. Use the game reset timestamps for elapsed time, not the first sample time. Offline time and manual play can confound a wall-clock comparison. Record the Git commit for each experiment externally.

| Event | Use |
| --- | --- |
| session_start | Observed first start, node reset, augmentation reset, or same-reset process restart; actual reset timestamps, configuration, source files and installed augs where available |
| sample / node_complete | Progress milestones, cash, income-source counters, skills/XP, home RAM, installed augs, time to completion condition |
| faction_snapshot / augmentation_catalog | Rep/favour opportunities, donation gates, augmentation candidates and providers |
| reset_evaluation / install_requested / daedalus_favor_reset_requested | Reset intent, waits, cost, planned batch, favour milestone; confirm an actual reset using subsequent reset timestamps |
| donation_batch | Requested and attempted donations, success, confirmed spend |
| augmentation_purchase_batch | Actual successful/failed purchases, prices and prerequisites, NeuroFlux vs non-NF counts |
| faction_work_target / faction_method_comparison / donation_evaluation | Target progression, ETA, measured direct rate, expected infiltration rate and donation alternatives |
| faction_idle / faction_invite_deferred / focus_transition | Observed idle reason, invite gate and focus changes; not a continuous activity trace |
| company_snapshot / company_work | Company rep, favour, promotions, work rates and home cores |
| infiltration_attempt | Attempt duration, result and expected payout; success is reward-click success, not an independently verified payout |
| hack_scheduler / spending_snapshot / cloud_evaluation / cloud_server_purchase / home_ram_evaluation / home_ram_upgrade / home_core_upgrade | Network capacity, allocation, budget, purchase gates and infrastructure investment |

Derive income/XP/rep per second from same-reset sample deltas and elapsed timestamps. Track actual purchase outcomes rather than counting planned orders. Estimate faction work duration from contiguous target observations; gaps are unknown. Some older infrastructure events lack reset identifiers; assign by timestamp only if the interval is unambiguous. A node_complete record indicates autopilot detected its win condition, not proof the next node was entered. Do not infer causal upgrade ROI from a before/after sample alone; compare matched runs.

Telemetry uses existing data and bounded sampling; no new monitor or Singularity polling. Optional records can be missing if RAM or helpers are unavailable. Do not delete or clear the baseline between augmentation resets.

### Infrastructure ROI v1

`hack.js` publishes a compact current-cycle scheduler snapshot every minute. Automatic home/cloud spending in ordinary hacking nodes (not BN3/6/7/8/10 or explicit money-focus) requires two comparable pressure observations, fresh positive observed hacking income, and a conservative marginal income estimate. Home RAM below 8192 GB retains bootstrap priority. Home/cloud payback ceilings are 60/20 minutes and cost caps are 15%/10% of unreserved cash. A 120-second shared purchase observation window prevents repeated speculative expansion. Manual and pre-install leftover spending are unchanged. `infrastructure_roi_evaluation` and `cloud_evaluation.roi` record rejected/allowed decisions. These are estimated, not experimentally measured marginal returns.
The ROI gate also respects the pending install-state purchase reserve and a fresh cash requirement for the Red Pill (including donations only when unlocked). These reserves apply to infrastructure alone, not to the augmentation purchaser.

### NeuroFlux policy v1

Ordinary hacking nodes no longer count NF toward an automatic install threshold or deliberately grind rep solely for NF. An independently justified install (including an explicit ascend reset) may still purchase all affordable leftover NF after unique augmentations have been topped up. Final purchase recalculates the NF tail after concrete purchases are planned. Special BN3/6/7/8/10 policies and manual faction-manager purchases are unchanged. `neuroflux_policy` records final planned unique/NF counts and costs plus the estimated faction reputation multiplier. Installed and purchased NF levels are inferred from the game reputation requirement (base 500, 1.14 scaling), not the price or the presence of a single installed entry. Unavailable/invalid level inference is reported as null.

### Company unlock policy v1

Ordinary hacking-node company unlocks are considered after accessible priority factions. Locked megacorps are ranked by desired augmentation access per estimated unlock time, discounting augmentations also offered by joined factions. Estimates use current company reputation, favour, focus, current skills, backdoor discount and IT/software promotion stages using the v3.0.1 work formula. `company_unlock_evaluation` records estimated ETA, access counts, current and projected favour; existing `company_work` records measured rates for calibration. Company membership persists across installs; company rep converts into favour. No company-only reset or speculative passive contract income is assumed. Explicit invite priorities and special node ordering are retained.

### Infiltration solver performance v3

Deterministic text/bracket/wire/grid inputs are dispatched in batches of up to eight per existing 22 ms tick. Grid movement uses native edge wrapping, with a nearest-unmarked-mine route. Guard, compliment and code games suppress repeated inputs against unchanged UI. Native countdowns and memory/guard waiting times are unchanged. `infiltration_attempt.solverPerformance` records version, batch size, elapsed time, key count, ticks, maximum tick gap and aggregate observed phase durations/key counts; the final phase can be incomplete if the runner reads before the solver detects victory. `--single-key` on the solver or runner disables batching for diagnostics, not all v3 changes. No per-tick disk writes.

### Darknet allocation v1

Native scan excludes Darknet hosts from the ordinary scheduler. Phishing remains valuable for charisma XP and cache rewards. Managed crawlers reserve at least 16 GB or the largest pending local helper, resize allocations on meaningful capacity changes, and assign up to half of remaining RAM to sharing when a fresh direct faction-work target has at least 60 seconds remaining. Sharing rechecks its lease each native 10-second cycle and exits when the target becomes stale or changes. Existing managed no-argument phishing workers may be resized; other scripts are left alone. Per-host allocation changes are logged locally, with no central per-host benchmark writes. Existing income/XP telemetry remains the comparison baseline. Remote propagation is gradual; legacy-resource-allocation affects newly launched workers only. No normal hacking jobs are dispatched to Darknet hosts.

### Parallel progression v1

Ordinary autopilot nodes enable `--parallel-progression` on the faction worker (manual default off; specialist/crime/invite-only modes remain unchanged). Foreground company restrictions remain in place; the new opt-in permits company work only as a secondary task before infiltration. Keep one eligible, useful employer until faction membership, with promotion checks between runs, and then choose the next. A concrete profitable infiltration training target takes priority over company work. During blocking combat invitation training, try one safe infiltration per gym loop, targeting the next useful augmentation reputation threshold in a joined faction or cash if none is available. Never replace gym work with a company job in this path. No extra background scripts. The `parallel_progression` events record company selection/unlock, observed company reputation growth during infiltration, combat stat changes, and inability to schedule infiltration. Rates can include passive contract/sleeve rewards and are not causal measurements. Other blocking tasks (crime/study) are unchanged.

### Benchmark overhead and accuracy (optimized-v1)

All maintained writers use `benchmark-policy.js`. Schema remains 1; every new record has the revision, producer, PID and reset identifiers (null if unavailable). Home/cloud records now carry live reset identifiers. Session records identify a strategy-revision change separately from a real augmentation/BitNode reset. Installed NeuroFlux levels use the game's `getResetInfo().ownedAugs` map where available, with the previous inference as fallback in the faction manager. Stale focus metadata from an exited home process is excluded from samples.

Actual purchases, installation requests, completion events, infiltration outcomes and normal one-minute scheduler/player samples are not throttled. Unchanged reset/Daedalus/favour/spending/idle decisions are sampled every two minutes, unchanged RAM/cloud decisions every three minutes; changes to the compact decision signature are recorded immediately. Faction and optional company snapshots are every ten minutes, with initial snapshots per augmentation cycle. Throttle state is tiny, reset-scoped and persistent across manager relaunches; no full-log parsing. The optional HUD refreshes every ten seconds and rebuilds only when infiltration records change. `previousBenchmarkWriteMs` is the prior successful writer call's coarse synchronous elapsed time in that process, not total game-engine or telemetry overhead. Suppressed evaluations are not counted; use their timestamps as observations, not invocation counts.

The updater excludes local benchmark data, including named root-level archives. No log is automatically cleared or rotated. Archive manually after a completed node (stop writers, download the file, optionally rename it) to bound future append size. Preserve the original file for matched comparisons. These changes reduce repetitive telemetry, but actual speed and RAM impact require live measurement.

### Company unlock versus augmentation reset

An otherwise-ready ordinary automated install can defer once per augmentation cycle for an active company faction unlock, only with exclusive unowned desired augmentations and at least 80% of the live reputation requirement met. The game API supplies the actual invitation requirements (including Fulcrum's backdoor), and the native company-work formula estimates current-job reputation/second, adjusted for focus. The hold is bounded to ten minutes from first deferral, with one minute of that budget reserved for membership; no extension or chained employer holds. Resetting is credited with the exact resulting company favour plus an optimistic additional 2x reputation rate improvement; defer only if estimated rebuilding is at least twice the remaining work plus two minutes. The rate model is a heuristic, not a measured post-reset forecast. Missing formulas/requirements or work interruption fail open; a fully earned invitation can wait briefly without a rate. Priority aug installs, Daedalus membership and a batch crossing the Daedalus augmentation-count threshold take precedence. Existing specialist-node and grafting logic is unchanged. Reserve the selected augmentation budget while holding; do not buy early. Log `company_reset_evaluation` on decision change or two-minute heartbeat with current rep, favour, rate, exclusive augs, estimated wait/rebuild, deadline and reason. No new worker or continuous polling.

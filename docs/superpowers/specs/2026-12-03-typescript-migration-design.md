# Bitburner TypeScript Migration Design

## Intent

Move the automation repository from JavaScript to strictly checked TypeScript in small, reviewable steps while preserving the current v3.0.1 gameplay behavior, runtime RAM needs, script paths, and unattended `start` workflow. The purpose is to improve maintainability without changing progression strategies or the goal of minimizing real-world BitNode completion time.

## Goals

- Keep `typescript-migration` separate from production `main`.
- Introduce strict type checking and repeatable compilation before high-risk migrations.
- Keep existing JavaScript working while TypeScript is introduced.
- Continue deploying JavaScript under the same filenames and paths through the current GitHub sync flow.
- Preserve an automated regression suite and document evidence, blockers, and RAM implications in `MIGRATION.md`.
- Migrate pure policy/telemetry modules first, followed by managers, UI/support, progression, orchestration, and timing-sensitive hacking code.

## Non-goals and anti-goals

- No gameplay redesign, speculative optimization, unrelated cleanup, new runtime dependencies, or extra polling/background processes.
- No broad `any`, disabled checks, unsafe assertions, or suppression comments used to force a green build.
- No merge into `main` and no deployment to the live game as part of the migration.

## Constraints

- Target Bitburner 3.0.1, build `3162fd2`, using its matching official Netscript definitions.
- Preserve command arguments, config/temp files, imports, inter-script messages, dynamic API calls, RAM dodging/overrides, resets, benchmark compatibility, and UI automation.
- Keep synced project `sources/` read-only; work only in the dedicated repository worktree.
- Existing `git-pull.js` fetches `.js`, `.ns`, `.txt`, and `.script` files from GitHub. Existing `start` runs `autopilot.js`.

## Approaches considered

1. **Gradual TypeScript sidecars with generated JavaScript at current paths (chosen).** Keep `.ts` source beside the existing `.js` module, compile to ignored staging output, then copy emitted JavaScript back to that same path. This preserves relative imports across JavaScript/TypeScript boundaries and keeps the game-facing file tree stable. It adds generated JS review burden.
2. **Rename files in place to `.ts` and rely on game-side compilation.** This is simple in the editor but breaks the existing GitHub puller's extension filter and changes deployed filenames, so it conflicts with unattended deployment requirements.
3. **Bundle the whole project into a new layout.** This could simplify imports but changes module boundaries and can alter dynamic RAM accounting and runtime import behavior, so it is too risky for this migration.

## Design decisions

- Keep each TypeScript source beside the JavaScript file it generates. Enable JavaScript module resolution during the transition, while checking TypeScript sources strictly. Compile with ESM output and preserve relative imports; stage under ignored `.tmp/`, then copy only outputs that have matching `.ts` source files to their existing paths.
- Vendor the Netscript declaration file from the supplied Bitburner source checkout at the exact v3.0.1 commit. Record its origin and hash so type checks do not drift with upstream `dev`.
- Use TypeScript as a development-only tool. Do not add runtime packages or bundle Netscript modules.
- Keep legacy JavaScript and TypeScript modules interoperable during transition through TypeScript's `allowJs` resolution with `checkJs` disabled. Strict checking applies to TypeScript sources; migrate JavaScript modules in small units and add explicit types rather than broad `any` at seams.
- Keep characterization tests alongside existing policy tests. Compare migrated outputs with baseline behavior before replacing JavaScript implementations.
- CI will run strict type checking, deterministic compilation, and the regression suite on the migration branch.
- Treat build output and test evidence as simulated/offline unless verified in the live v3.0.1 game. No claim of live validation without runtime evidence.

## Work left to the builder

First establish the compiler, definitions, staging/copy build, baseline regression command, and CI. Then migrate modules in the ordered phases from the supplied project goal, committing each independently reviewable unit and updating `MIGRATION.md` with test results and exceptions. If a module cannot be migrated without behavior risk, keep it in JavaScript and record the blocker.

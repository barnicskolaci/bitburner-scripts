# TypeScript Migration Foundation Plan

## Scope

Establish Phase 0 only. This plan creates the toolchain and repeatable baseline; policy migration starts after the foundation commit. All work stays on `typescript-migration`.

## File map

- `package.json`, `package-lock.json`: pinned development tool and reproducible scripts; no runtime dependencies.
- `tsconfig.json`: strict TypeScript settings for v3.0.1 Netscript scripts.
- `types/NetscriptDefinitions.d.ts`: version-pinned official API definitions and provenance.
- `.ts` sidecars: TypeScript source beside generated JavaScript; initially includes compile smoke fixtures under `tests/fixtures/`.
- `build/compile.mjs`: deterministic staging compilation and copy of emitted `.js` files to existing repository paths.
- `tests/run-regressions.mjs`: runs the existing JavaScript regression scripts and documented Darknet self-test, failing on any nonzero result.
- `.github/workflows/typescript.yml`: install locked dev dependencies, type-check, compile, and run regression checks on pushes and pull requests.
- `.gitignore`: exclude `node_modules/` and `.tmp/` build output.
- `MIGRATION.md`: migration status, baseline results, continuation instructions, decisions, RAM, and verification notes.

## Task 1: Pin the compiler and game API types

- Copy the exact official `NetscriptDefinitions.d.ts` from game source commit `3162fd2590e221eadd0c0fbd46151913f7c4c41c`; record SHA-256 `BFABB0F495CC89133BA042420F5D6D514C7F068502565E3BC5F90DA5E60242ED`.
- Add a pinned TypeScript development dependency and lockfile. Keep runtime dependencies empty.
- Add strict ES module compiler configuration, minimal `tests/fixtures/compile-smoke.ts` and helper sidecars using `NS`, and ignore `node_modules/` and `.tmp/`.
- Expected: `npm ci` and `npm run typecheck` both exit 0; an intentional type error in a temporary local edit makes typecheck exit nonzero.
- Commit: `build: add strict TypeScript foundation`.

## Task 2: Prove reproducible deployed JavaScript output

- Implement `build/compile.mjs` to stage TypeScript output in `.tmp/`, then copy only emitted files with a matching `.ts` sidecar back to their existing paths.
- The smoke fixture maps to `tests/compile-smoke.js`; emitted ESM must retain `.js` import specifiers. Do not bundle modules or leave staging output tracked.
- Expected: two consecutive `npm run build` runs produce the same generated file and no additional deployed paths.
- Commit: include this in the foundation commit.

## Task 3: Make baseline regressions repeatable

- Add a regression runner for every existing `tests/*.tests.js` script and the documented `darknet-worker.js` self-test.
- The runner must report each child result and exit nonzero on any failure.
- Expected: `npm test` passes against unchanged gameplay JavaScript; a temporary failing child makes the runner exit nonzero.
- Commit: include this in the foundation commit.

## Task 4: Add continuous integration

- Add GitHub Actions workflow steps for `npm ci`, `npm run typecheck`, `npm run build`, and `npm test` on pushes and pull requests, using Node.js 24 to match the local build runtime and support clean ESM test execution.
- Preserve the existing inclusive-language workflow and do not change production `main`.
- Expected: local equivalents pass; workflow YAML parses and contains all four commands.
- Commit: include this in the foundation commit.

## Task 5: Record baseline and review the foundation

- Update `MIGRATION.md` with completed foundation work, baseline test totals, starting commit, unverified live behavior, remaining phases, and continuation instructions.
- Verify generated filenames/imports, `git diff --check`, type checking, build, full regressions, CI workflow commands, and that `README.md`'s `start` alias still targets `autopilot.js`.
- Expected: clean checks and no changes to gameplay `.js` files other than generated smoke output; no gameplay behavior changes.
- Commit remaining documentation and foundation files in the same independently reviewable foundation commit.

## Interfaces between tasks

- Task 1 produces the compiler executable, API types, and sidecar source layout consumed by Task 2.
- Task 2 produces the deterministic build command consumed by Task 4 and used to inspect emitted JavaScript in Task 5.
- Task 3 produces the regression command consumed by Task 4 and Task 5.
- Task 4 consumes the package commands from Tasks 1–3; Task 5 verifies all prior outputs.

## Review focus

- TypeScript resolves `.js` import specifiers across sidecar TypeScript and legacy JavaScript while retaining those `.js` specifiers in emitted code.
- The build copier emits only files with matching `.ts` sidecars and cannot introduce a second deployed directory tree.
- Netscript API declarations are pinned to v3.0.1, not the mutable upstream `dev` branch.
- Test runner includes the special `darknet-worker.js` self-test and propagates individual failures.
- CI triggers include migration branch pushes without requiring a merge to `main`.

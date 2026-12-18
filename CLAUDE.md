# CLAUDE.md — jev-utilities

TypeScript client for TypeSafe's Jev plus the `jev-categorize` CLI. See README.md.

- Tests: `npm test` (node:test under tsx, which strips types without checking them). Types: `npm run typecheck`, also run as `pretest`, so `npm test` fails on type errors instead of leaving them for Stryker's typescript checker. Coverage: `npm run coverage`.
- Mutation testing: `npm run test:mutation` (StrykerJS, config in `stryker.config.mjs`). Reports go to the gitignored `reports/mutation/`.

## Mutation testing

Tap runner (each test file is its own node process, so coverage is per test file), `coverageAnalysis: "perTest"`, incremental on (cache in `reports/stryker-incremental.json`; delete it for a cold run before quoting a number), `timeoutMS: 20000`.

`test/bin.test.ts` is left out of the run: it holds every subprocess test (bin/jev-categorize, install.sh, src/cli.ts as a process), which never load the instrumented sources. Keep new subprocess tests in that file.

Mutated (the full list lives in the config): `src/categorize.ts`, `src/retry.ts`, `src/pool.ts`, `src/client.ts`, `src/strip.ts`, `src/cli.ts`. The vendored `src/vendor/strip-invisible.ts` is not mutated (verbatim quarantine copy). Fenced off at the code with `// Stryker disable` comments, because mutants there measure mock fidelity: in client.ts only the default `fetch` binding, the request body line and the `fetchImpl(...)` call (method, headers); in cli.ts the real-I/O `realDeps` and the `require.main` entry. The rest of `JevClient` (constructor key check and defaults, the answer-parsing loop, usage and model fallbacks, cost) is mutated. `src/index.ts` is re-exports only.

### Baseline — 2026-12-13, cold full run (~2 min), Stryker 9.6.1

| File | Score | Killed | Timeout | Survived | No cov |
|---|---|---|---|---|---|
| src/categorize.ts | 98.95 | 94 | 0 | 1 | 0 |
| src/cli.ts | 100.00 | 55 | 0 | 0 | 0 |
| src/client.ts | 100.00 | 29 | 0 | 0 | 0 |
| src/pool.ts | 100.00 | 8 | 1 | 0 | 0 |
| src/retry.ts | 95.24 | 14 | 6 | 1 | 0 |
| src/strip.ts | 100.00 | 10 | 0 | 0 | 0 |

Composite: 99.09 (210 killed, 7 timeout, 2 survived). `src/strip.ts` joined the run with the state-stripping change; its tests live in `test/strip.test.ts`, which must stay in the config's `testFiles` list (a test file missing there leaves its mutants uncovered). The client.ts fence was narrowed from the whole `JevClient` class to the HTTP call alone on 2026-11-30 (21 → 29 killed).

All 7 timeouts were checked and are genuine infinite loops (emptied loop bodies, reversed counters in `forEachConcurrent` and `withRetry`), not hidden survivors.

Survivors (not yet fixed):
- `src/categorize.ts:62` — `QUESTION_KEY = ''` survives: tests import the constant instead of pinning `'category'`, the key sent to the API.
- `src/retry.ts:24` — `typeof err !== 'object'` → `false` survives: no test calls `isTransient(undefined)`, where the mutant throws a TypeError.

Marked equivalent at the code: `new Array(items.length)` → `new Array()` in `categorize()` (every index is assigned before return).

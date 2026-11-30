# CLAUDE.md — jev-utilities

TypeScript client for TypeSafe's Jev plus the `jev-categorize` CLI. See README.md.

- Tests: `npm test` (node:test under tsx). Types: `npm run typecheck`. Coverage: `npm run coverage`.
- Mutation testing: `npm run test:mutation` (StrykerJS, config in `stryker.config.mjs`). Reports go to the gitignored `reports/mutation/`.

## Mutation testing

Tap runner (each test file is its own node process, so coverage is per test file), `coverageAnalysis: "perTest"`, incremental on (cache in `reports/stryker-incremental.json`; delete it for a cold run before quoting a number), `timeoutMS: 20000`.

`test/bin.test.ts` is left out of the run: it holds every subprocess test (bin/jev-categorize, install.sh, src/cli.ts as a process), which never load the instrumented sources. Keep new subprocess tests in that file.

Mutated (the full list lives in the config): `src/categorize.ts`, `src/retry.ts`, `src/pool.ts`, `src/client.ts`, `src/cli.ts`. Fenced off at the code with `// Stryker disable all`: the `JevClient` HTTP adapter in client.ts and the real-I/O `realDeps` and `require.main` entry in cli.ts (mutants there measure mock fidelity). `src/index.ts` is re-exports only.

### Baseline — 2026-11-30, cold full run (7.5 min), Stryker 9.6.1

| File | Score | Killed | Timeout | Survived | No cov |
|---|---|---|---|---|---|
| src/categorize.ts | 98.95 | 94 | 0 | 1 | 0 |
| src/cli.ts | 100.00 | 55 | 0 | 0 | 0 |
| src/client.ts | 100.00 | 21 | 0 | 0 | 0 |
| src/pool.ts | 100.00 | 7 | 2 | 0 | 0 |
| src/retry.ts | 95.24 | 14 | 6 | 1 | 0 |

All 8 timeouts were checked and are genuine infinite loops (emptied loop bodies, reversed counters in `forEachConcurrent` and `withRetry`), not hidden survivors.

Survivors (not yet fixed):
- `src/categorize.ts:62` — `QUESTION_KEY = ''` survives: tests import the constant instead of pinning `'category'`, the key sent to the API.
- `src/retry.ts:24` — `typeof err !== 'object'` → `false` survives: no test calls `isTransient(undefined)`, where the mutant throws a TypeError.

Marked equivalent at the code: `new Array(items.length)` → `new Array()` in `categorize()` (every index is assigned before return).

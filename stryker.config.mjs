// StrykerJS mutation testing — the slow pass (see ~/.claude/CLAUDE.md, "Mutation
// infrastructure"). Run with `npm run test:mutation`; reports land in the
// gitignored reports/mutation/. Baseline and survivors: CLAUDE.md.

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  packageManager: 'npm',

  // The suite is node:test under tsx. The tap runner runs each test file as its
  // own node process with the TAP reporter, which gives per-test-file coverage
  // (the command runner can only re-run the whole suite for every mutant).
  testRunner: 'tap',
  tap: {
    // bin.test.ts is left out: it spawns bin/jev-categorize, install.sh and
    // src/cli.ts as subprocesses, which are slow and never load the
    // instrumented sources, so they cost time and kill nothing. The tap runner
    // doesn't honour '!' negation in testFiles, so the files are listed; add a
    // new test file here too.
    testFiles: [
      'test/categorize.test.ts',
      'test/cli.test.ts',
      'test/client.test.ts',
      'test/pool.test.ts',
      'test/retry.test.ts',
      'test/strip.test.ts',
    ],
    nodeArgs: ['--import', 'tsx', '--test-reporter=tap', '-r', '{{hookFile}}', '{{testFile}}'],
  },
  coverageAnalysis: 'perTest',

  // Pure logic only. Excluded:
  //   src/index.ts   — re-exports, nothing to mutate.
  //   JevClient in src/client.ts and realDeps / the require.main entry in
  //   src/cli.ts — fenced off with `// Stryker disable all` at the code. They are
  //   the HTTP adapter and real-I/O bindings; mutants there measure how faithful
  //   the scripted-fetch mock is, not the logic. client.ts's parsing
  //   (parseChoiceAnswer, cleanProbabilities, jevCost, isJevModel) stays in.
  // cli.ts stays in because its I/O is injected (CliDeps): argument handling,
  // exit codes, the dry-run estimate and the report are tested in-process.
  mutate: [
    'src/categorize.ts',
    'src/retry.ts',
    'src/pool.ts',
    'src/client.ts',
    'src/strip.ts',
    'src/cli.ts',
  ],

  checkers: ['typescript'],
  tsconfigFile: 'tsconfig.json',

  // Reuses results for mutants whose source and covering tests are unchanged, so
  // a full run after a small change is cheap. Cache is under reports/ (ignored).
  // Delete reports/stryker-incremental.json to force a cold run before quoting a
  // baseline number.
  incremental: true,
  incrementalFile: 'reports/stryker-incremental.json',

  // Generous on purpose: a Timeout counts as a kill, so a tight wall hides
  // survivors. The whole in-process suite runs in ~2s.
  timeoutMS: 20000,
  concurrency: 6,

  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  thresholds: { high: 90, low: 80, break: null },

  tempDirName: '.stryker-tmp',
  cleanTempDir: true,
  // No real data or databases live in this repo; keep build output, reports and
  // editor lock symlinks (.#*, which dangle and abort the sandbox copy) out.
  ignorePatterns: ['dist', 'coverage', 'reports', '.#*'],
};

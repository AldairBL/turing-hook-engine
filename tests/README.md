# `tests/` — Verification & Refutability Suite

Automated Vitest test suite (`npm test` / `npm run check`) covering formal properties, real Git trials, isolated mutation controls, cross-process OS concurrency, adapters, declarative guards, and end-to-end CLI workflows (**7 suites, 55 tests**).

## Structure

- **`core/machine.test.ts` (10 tests):** tape bounds, load-time determinism, `pre`/`post` field enforcement, `maxRequests`, `repeatDetector`, `reconcile()`, `maxConsecutiveDenies`, OCP `MachineBuilder` + `describeDefinition`/`toMermaidGraph` + `guard_refused`, and `completesCycle` refutation tests.
- **`core/git-trials.test.ts` (9 tests):** 9 end-to-end trials on temporary Git repositories (`git write-tree` / `HEAD^{tree}`, `stale_receipt`, `scopeId` mismatch, `REVIEW` escalation, concurrent `pending_attempt`).
- **`core/mutations.test.ts` (10 tests):** 10 isolated induced-defect controls (`m01`–`m10`) copied to temp directories against compiled `dist/core/*.js` to prove refutability of core invariants.
- **`config/presets-and-schema.test.ts` (6 tests):** `strict-tdd` red-green-commit + continuous cycles, `code-refactor` + `GIT_PUSH`, `db-migration`, hybrid defaults, `extend` (OCP), `refusalMessages`, and `evaluateDeclarativeGuards`.
- **`store/file-store.test.ts` (3 tests):** 8 concurrent OS processes against one state file, orphan dead-PID lock cleanup, post-persistence `onTransition`, and multi-session queries (`listActiveSessions`, `sessionsInState`, `groupSessionsByState`).
- **`adapters/adapters.test.ts` (8 tests):** tool/shell classification, command-position anchoring (`cat phpunit.xml`), non-executing flag & zero-test rejection (`phpunit --version`, `No tests executed!`), `PROTECTED_FILE`, hardened Git `--force`/`+branch`/`-C` patterns, `inferOutcome` (Codex & Claude Code), BFS `why`/`how` guidance, and Claude Code `continue: false` hard-stops.
- **`cli/cli-e2e.test.ts` (9 tests):** spawns real `bin/cli.js` across Claude Code (continuous & `--single-task`), Codex (`--strict`), Antigravity (`.agents/` CWD + multi-tab `per-session`), `db-migration`, `turing describe`, `turing sessions`, live `forbidBranches: ["main"]` guard, and `SKILL.md` auto-installation (`--no-skill`).

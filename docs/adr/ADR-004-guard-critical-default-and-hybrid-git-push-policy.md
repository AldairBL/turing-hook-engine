# ADR-004: `guard-critical` Default Mode, `per-session` Isolation, and Hybrid `git push` Policy

- **Status:** Decided (with evidence)
- **Date:** 2026-12-29

## 1. Decision

> *We proved in live sessions with OpenAI Codex, Antigravity, and Claude Code that blocking harmless exploration/dev-server commands makes agents timid and vague, that sharing a single `state.json` across tabs causes `invalid_identity` collisions, and that enabling `HEAD^{tree}`-verified `GIT_PUSH` in `guard-critical` (while keeping it disabled by default in `--strict`) balances daily fluency with strict remote containment; therefore `turing init` defaults to `guard-critical` + `store.sessionScope: "per-session"` + hybrid `enableGitPush`.*

## 2. Evidence (Cited & Reproducible)

- **Implementation:** [schema.ts](../../src/config/schema.ts) (`buildDefaultConfig`, `resolveMachineDefinition`), [code-refactor.ts](../../src/config/presets/code-refactor.ts) (`allowUnmappedShell`, `r16-push-pre`..`r20-test-after-commit`, `r19-edit-after-commit`), and [init.ts](../../src/cli/commands/init.ts) (`--strict`, `--push`, `--no-push`).
- **Live observations driving the design:**
  - Under strict deny-by-default in Codex on `Personal_Portfolio`, blocking `find | sort` and `npm run dev` degraded agent response quality; switching to `guard-critical` let Antigravity (`agy`) start `CHOKIDAR_USEPOLLING=true npm run dev`, edit themes, run tests, and commit with detailed responses.
  - With two open `agy` tabs on `Personal_Portfolio`, a shared state triggered `invalid_identity`; `per-session` (`.turing/sessions/<hash>.json`) eliminated collisions completely.
- **Reproducible automated tests (`npm test`):**
  - [presets-and-schema.test.ts](../../tests/config/presets-and-schema.test.ts): verifies `enableGitPush: true` in `guard-critical`, `false` with `{ enableGitPush: false }`, `false` in `strict-allowlist`, and `true` with `{ guardMode: 'strict-allowlist', enableGitPush: true }`.
  - [cli-e2e.test.ts](../../tests/cli/cli-e2e.test.ts): verifies `guard-critical` (allows `find | sort` and `npm run dev`, blocks `git reset --hard`, unread `Edit`, and untested `git commit`), `--strict` (blocks `find | sort` and `npm run dev`), `COMMITTED -> GIT_PUSH` flow, and two isolated concurrent tabs (`agy-conv-1`, `agy-conv-2`).

## 3. Limits (What Was NOT Proven)

- In `guard-critical`, arbitrary unlisted non-destructive shell commands (`SHELL_COMMAND`) that do not touch protected files execute without opening a `pendingAttempt` (by design; environments requiring full allowlisting must use `--strict`).
- Did not test interactive `git rebase` or `git cherry-pick` workflows between multiple commits (though any `HEAD^{tree}` change invalidates the receipt).

## 4. What This Closes

- Moves the ergonomics-vs-rigor default (`strict-allowlist` only vs `guard-critical` default + optional `--strict`) and the default `GIT_PUSH` policy (globally disabled vs hybrid with `--no-push` / `--strict --push`) from **deferred** to **decided**.

## 5. How It Dies (Refutation Condition)

> **What observation would invalidate this ADR?**
> If an agent in `guard-critical` executes a destructive command or bypasses critical gates (`EDIT_FILE`, `RUN_TESTS`, `GIT_COMMIT`, `GIT_PUSH`, `DB_MIGRATE`) via `SHELL_COMMAND`, or if hybrid defaults cause recurring unwanted remote pushes requiring a return to global `enableGitPush: false`.

## 6. What It Does NOT Decide

- Does not decide which remote branches may receive `git push` (governed by declarative guards such as `forbidBranches: ["main"]`, see [ADR-007](ADR-007-milpa-inspired-ocp-builder-guards-introspection-and-sessions.md)).
- Does not decide organization-wide shared preset registries; deferred in [decisions.md](../decisions.md).

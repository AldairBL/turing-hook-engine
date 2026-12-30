# ADR-009: Continuous Cycle Mode (`cycleMode: "continuous" | "single-task"`) and Pure `completesCycle` Primitive

- **Status:** Decided (with evidence)
- **Date:** 2026-12-30 (crystallized from [SDD-001](../sdd/SDD-001-continuous-cycle-mode.md))

## 1. Decision

> *We proved that introducing the declarative `completesCycle: true` primitive on `post` rules in the pure core (`src/core/`) — and enabling `cycleMode: "continuous"` by default in `guard-critical` for `code-refactor` and `strict-tdd`, while keeping `cycleMode: "single-task"` in `--strict` and `db-migration` — eliminates routine `turing reset` friction after verified task completion without weakening any gate or causing unbounded tape growth, false `repeat_detected` alerts, or artificial budget exhaustion; therefore we adopt `completesCycle` and the hybrid `cycleMode` policy.*

## 2. Evidence (Cited & Reproducible)

- **Pure core (0 deps, 0 I/O):** [types.ts](../../src/core/types.ts) (`PostTransitionRule.completesCycle`, `MachineSnapshot.cyclesCompleted`), [validation.ts](../../src/core/validation.ts) (rejects `completesCycle` on `pre` and requires `to === def.initialState` on `post`), [machine.ts](../../src/core/machine.ts) (after `requireObservedMatch` passes, resets tape to `[_]` with `head=0`, `receipt=null`, `requestsUsed=0`, `repeatHistory=[]`, `consecutiveDenies=0`, and increments `cyclesCompleted`).
- **Presets, config & CLI:** [code-refactor.ts](../../src/config/presets/code-refactor.ts), [strict-tdd.ts](../../src/config/presets/strict-tdd.ts), [schema.ts](../../src/config/schema.ts) (`CycleMode`), [turing.config.schema.json](../../turing.config.schema.json), [init.ts](../../src/cli/commands/init.ts) (`--continuous` / `--single-task`), [status.ts](../../src/cli/commands/status.ts) (`cyclesCompleted`).
- **Reproducible verification of all 4 refutation attempts (`npm run check && npm pack --dry-run`):**
  - `tsc --noEmit && tsc -p tsconfig.core.json --noEmit` → exit `0`.
  - `7/7` suites, **`55/55` tests passing** (including `10/10` isolated mutation controls):
    - [machine.test.ts](../../tests/core/machine.test.ts): verifies static rejection of invalid `completesCycle`, 2 consecutive cycles with identical fingerprints under `repeatPolicy='HALT'` and `maxRequests=6` (`cyclesCompleted: 2`, `head: 0`, `tape: ['_']`), immediate `out_of_order` denial on `EDIT_FILE`/`GIT_COMMIT`/`GIT_PUSH` at cycle 2 start, and `REVIEW` escalation on `observed_target_mismatch` without incrementing `cyclesCompleted`.
    - [presets-and-schema.test.ts](../../tests/config/presets-and-schema.test.ts): verifies hybrid defaults (`continuous` in `guard-critical`, `single-task` in `--strict` and `db-migration`) and 2 full `strict-tdd` cycles resetting `head >= 2` cleanly back to `head: 0` and `tape: ['_']` without false `repeat_detected`.
    - [cli-e2e.test.ts](../../tests/cli/cli-e2e.test.ts): verifies clean return to `IDLE` (`cyclesCompleted: 1`, `Edit` blocked in cycle 2) in `guard-critical`, terminal `DONE` (`continue: false`) with `--single-task`, and terminal `DONE` for `db-migration`.
  - `npm pack --dry-run` → `turing-hook-engine-0.1.0.tgz` (`146.5 kB`, 159 files).

## 3. Limits (What Was NOT Proven)

- Did not yet run multi-hour live sessions chaining 5+ consecutive cycles in Antigravity or Claude Code.
- Does not enforce a per-session cycle cap (`maxCycles`): an unattended agent in `guard-critical` could theoretically start a second task with a fresh `requestsUsed` budget (unattended/CI agents must use `--strict` / `--single-task`).
- Does not enable `continuous` by default in `db-migration`.

## 4. What This Closes

- Moves task-completion UX in daily development (requiring manual `turing reset` after every successful `git push` vs automatic clean cycle reset in `guard-critical` while keeping terminal `DONE` in `--strict` and `db-migration`) from **deferred** to **decided**.

## 5. How It Dies (Refutation Condition)

> **What observation would invalidate this ADR?**
> If an agent in `cycleMode: "continuous"` reuses a receipt or tape symbol from a previous cycle to bypass `READ_FILE`/`RUN_TESTS`, if `observed_target_mismatch` is masked by cycle reset, or if agents chain unsolicited multi-cycle work requiring a mandatory `maxCycles` limit.

## 6. What It Does NOT Decide

- Does not decide a `limits.maxCycles` cap per session; deferred in [decisions.md](../decisions.md).
- Never auto-resets safety states (`REVIEW`, `HALT_LOOP`, `HALT_MAX_REQUESTS`), which continue requiring explicit human `turing reconcile` or `turing reset`.

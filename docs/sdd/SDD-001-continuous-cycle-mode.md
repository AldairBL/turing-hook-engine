# SDD-001: Continuous Cycle Mode (`cycleMode: "continuous" | "single-task"`) and `completesCycle` Primitive

- **Status:** Crystallized into [ADR-009](../adr/ADR-009-continuous-cycle-mode-and-completes-cycle.md) (all refutation tests passed)
- **Date:** 2026-12-30

---

## Station 1 — D³ Frame (Before Writing Code)

### 1. What architectural question are we really answering? *(its answer changes the build order)*
> **Question:** When allowing multiple consecutive tasks inside the same chat (`cycleMode: "continuous"`) without forcing developers to run `turing reset` after every verified `GIT_PUSH` (or `GIT_COMMIT` without push), **is pointing the final preset rule to `to: "IDLE"` sufficient, or do we need an explicit `completesCycle: true` primitive in `src/core/` that atomically resets the tape, head, receipt, `repeatHistory`, `consecutiveDenies`, and `requestsUsed` while incrementing `cyclesCompleted`?**

**Why this changes the build order:**
- Scouting [code-refactor.ts](../../src/config/presets/code-refactor.ts) and [strict-tdd.ts](../../src/config/presets/strict-tdd.ts) revealed three bugs with a naive `to: "IDLE"` transition:
  1. `strict-tdd` moves the tape head `R` multiple times (`t6`, `t11`), so the tape would grow unbounded and `head` would never return to `0`.
  2. `repeatHistory` from cycle 1 would trigger false-positive `repeat_detected` warnings/halts in cycle 2 when repeating similar reads/tests.
  3. `requestsUsed` would accumulate across unrelated completed tasks, causing artificial `budget_exhausted` halts in long chats.
- Therefore, we must build the pure **`completesCycle` primitive in `src/core/` first** (Station 3a), wire **`cycleMode`** in presets/schema/CLI second (Station 3b), and execute refutation tests third (Station 3c).

### 2. What claim would be too big for the evidence we have?
- **Overclaim (forbidden):** *"With `cycleMode: 'continuous'`, an AI agent can never chain unauthorized follow-up work and developers will never need `turing reset` in any engineering workflow."*
- **Bounded claim:** In `guard-critical`, completing a verified cycle via `completesCycle: true` returns the machine to `IDLE` with a clean tape `[_] (head=0)`, `receipt=null`, `requestsUsed=0`, `repeatHistory=[]`, and `cyclesCompleted + 1`, enforcing the full gate sequence on the next task while `REVIEW`, `HALT_LOOP`, `HALT_MAX_REQUESTS`, and `--strict` (`single-task`) continue requiring explicit human intervention.

### 3. What is the minimal slice that could REFUTE the idea?
A test slice running **two consecutive full cycles** in the same session under `guard-critical` (`cycleMode: "continuous"`) and attempting to break it on 4 fronts:
1. Attempt `EDIT_FILE`, `GIT_COMMIT`, or `GIT_PUSH` immediately after cycle 1 closes without re-reading/re-testing → must fail with `DENY` (`out_of_order`, `receipt === null`).
2. Verify in `strict-tdd` (where `head` reaches `>= 2`) that closing cycle 1 resets the tape to exactly `[_]` with `head === 0`, and cycle 2 completes with identical fingerprints under `repeatPolicy='HALT'` without false `repeat_detected`.
3. Verify that an `observed_target_mismatch` on cycle closure does **NOT** reset the cycle, escalating to `REVIEW` without incrementing `cyclesCompleted`.
4. Verify that `--strict` / `--single-task` and `db-migration` still halt terminally in `DONE` (`HALT_ACCEPT`, `continue: false` in Claude Code).

### 4. What observable result counts as evidence?
1. `tsc --noEmit && tsc -p tsconfig.core.json --noEmit` → exit `0`.
2. `tests/core/machine.test.ts`: explicit `completesCycle` test (static rejection on `pre` or `to !== initialState`, 2 consecutive cycles with `cyclesCompleted: 2`, refutations #1 and #3).
3. `tests/core/mutations.test.ts`: `10/10` isolated mutants green.
4. `tests/config/presets-and-schema.test.ts`: hybrid `cycleMode` defaults + 2 consecutive `strict-tdd` cycles (refutation #2).
5. `tests/cli/cli-e2e.test.ts`: `guard-critical` returning to `IDLE` (`Ciclos: 1 completados`, blocking `Edit` in cycle 2), and `--single-task` / `db-migration` halting in `DONE` (refutation #4).

### 5. What is out of scope, and what are we deferring?
- **Out of scope:** auto-resetting `REVIEW` or `HALT_LOOP` (never auto-reset; always require human intervention).
- **Deferred:** `limits.maxCycles` session cap (deferred in [decisions.md](../decisions.md)), `continuous` default for `db-migration`, and multi-hour live sessions across 5+ cycles.

### D³ Sanity Check: *"Is that still the first thing I'd build?"*
**Yes.** Building `completesCycle` in `src/core/` first prevents three structural defects while preserving every 5-Tuple v2 invariant.

---

## Station 2 — Minimal Technical Design (SDD)

1. **`src/core/` (`types.ts`, `validation.ts`, `machine.ts`):** add `PostTransitionRule.completesCycle?: boolean` and `MachineSnapshot.cyclesCompleted?: number`; reject `completesCycle` on `pre` or when `to !== def.initialState`; in `evaluatePost` (after `requireObservedMatch` passes), reset `state`, `tape`, `head`, `requestsUsed`, `pendingAttempt`, `receipt`, `repeatHistory`, `consecutiveDenies` and increment `cyclesCompleted`.
2. **Presets (`code-refactor.ts`, `strict-tdd.ts`):** add `cycleMode?: 'continuous' | 'single-task'` (defaults to `'single-task'` on direct preset calls to preserve unit test compatibility).
3. **Config & CLI (`schema.ts`, `turing.config.schema.json`, `init.ts`, `status.ts`, `args.ts`, `index.ts`):** hybrid `cycleMode` default (`continuous` in `guard-critical` for `code-refactor`/`strict-tdd`; `single-task` in `--strict` and `db-migration`), `--continuous` / `--single-task` CLI flags, and `cyclesCompleted` reporting in `turing status`.

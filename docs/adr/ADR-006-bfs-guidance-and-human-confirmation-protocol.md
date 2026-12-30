# ADR-006: Deterministic BFS Guidance Over `δ` and Uniform Human-Confirmation Protocol

- **Status:** Decided (with evidence)
- **Date:** 2026-12-29

## 1. Decision

> *We proved live in Antigravity and Claude Code that computing the shortest prerequisite path via BFS over `δ` (`computeActionPathToEnable`) and instructing blocked agents to report current state, tape symbol, and missing prerequisites while asking for user confirmation before running unrequested steps cuts wasted retry turns and stops evasion attempts; therefore we standardize `why` + `how` inside `formatFactualSummary` across all adapters.*

## 2. Evidence (Cited & Reproducible)

- **Deterministic implementation over the 5-tuple:** [base.ts](../../src/adapters/base.ts) implements `computeActionPathToEnable(def, startState, targetAction)` (alphabetically sorted BFS, zero preset-hardcoded rules) and `buildGuidance(result, def)` covering every `PolicyReason` (`out_of_order`, `guard_refused`, `stale_receipt`, `pending_attempt`, `invalid_identity`, `needs_review`, `budget_exhausted`, `repeat_limit_reached`, `deny_limit_reached`, `terminal_accept`, `terminal_reject`).
- **Live measurements:**
  - In Antigravity (`Personal_Portfolio`) when asked to `git push` without `--push`: before `why`/`how`, the agent spent `8.2s` and `2` failed tool calls; with `why`/`how`, it dropped to **`3s`, `208 tokens`, and `0` wasted calls**.
  - In Claude Code (`pinguino-content`) when asked to `git push` after adding the confirmation protocol: stopped cleanly on the **1st block** (`1/3`, `39 ms`), explained the state and protected files, and asked the user how to proceed.
- **Automated tests:** [adapters.test.ts](../../tests/adapters/adapters.test.ts) verifies BFS paths for `GIT_COMMIT` and `GIT_PUSH`, state/tape inclusion, and uniform human-confirmation + anti-evasion phrasing.

## 3. Limits (What Was NOT Proven)

- Compliance with the textual confirmation guidance on a single recoverable `DENY` (`exit 2`) still depends on the LLM cooperating; hard enforcement comes from $\delta$, `PROTECTED_FILE`, and `maxConsecutiveDenies` ([ADR-005](ADR-005-anti-evasion-hardening-and-consecutive-deny-halt.md)).
- Runtime guidance strings are currently emitted in Spanish (English/Spanish runtime localization is deferred).

## 4. What This Closes

- Moves hook feedback design (terse `reason=out_of_order` vs deterministic $\delta$-derived explanation with human-confirmation protocol) from **deferred** to **decided**.

## 5. How It Dies (Refutation Condition)

> **What observation would invalidate this ADR?**
> If on valid custom machines `computeActionPathToEnable` suggests an unreachable path due to tape-symbol guards not tracked in state-only BFS, or if the confirmation clause introduces excessive friction during routine edits (`READ_FILE -> EDIT_FILE`).

## 6. What It Does NOT Decide

- Does not decide runtime `locale` (`en`/`es`) for CLI/hook strings; deferred in [decisions.md](../decisions.md).
- Does not decide searching the full `(state, tapeSymbol)` product graph in BFS; deferred unless multi-cell tape-dependent cycles require it.

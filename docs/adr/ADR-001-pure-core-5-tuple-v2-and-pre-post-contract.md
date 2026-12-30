# ADR-001: Pure 5-Tuple v2 Turing Machine Core with Strict `pre` ↔ `post` Separation

- **Status:** Decided (with evidence)
- **Date:** 2026-12-29

## 1. Decision

> *We proved that modeling agent governance as a pure 5-Tuple v2 Turing Machine `(Q, Γ, δ, q0, F)` with zero runtime dependencies, zero I/O, strict `pre` ↔ `post` separation (`PendingAttempt` + `EvidenceReceipt`), exhaustive load-time determinism validation, and pure `reconcile()` prevents out-of-order transitions, premature completion claims, and ambiguous state mutations; therefore we keep the entire evaluator isolated in `src/core/` under strict compile-time purity enforcement (`tsconfig.core.json` with `"types": []`).*

## 2. Evidence (Cited & Reproducible)

- **Pure core contract & implementation:** [types.ts](../../src/core/types.ts), [tape.ts](../../src/core/tape.ts), [validation.ts](../../src/core/validation.ts), [repeat-detector.ts](../../src/core/repeat-detector.ts), [machine.ts](../../src/core/machine.ts).
- **Compile-time purity check:** [tsconfig.core.json](../../tsconfig.core.json) compiles `src/core/**/*.ts` with `"types": []` (`npm run typecheck` → exit `0`, zero Node.js/DOM globals).
- **Unit & property tests:** [machine.test.ts](../../tests/core/machine.test.ts) verifies semi-infinite tape clamped at `0`, order-independent determinism in `transitions`, rejection of `pre` with `opensAttempt` targeting `acceptStates`, rejection of `pre`-only fields on `post` rules, `pre`-only `maxRequests` budget (`post` never blocked), `structuralAllowedActions` vs `executableActions`, `repeatDetector` separating `PERMIT|DENY|RECORD`, and safe `reconcile(mark_unknown|recover)`.
- **Mutation refutability:** [mutations.test.ts](../../tests/core/mutations.test.ts) runs `10/10` isolated induced-defect controls (`m01`–`m10`) against `dist/core/*.js`, proving each injected bug breaks its exact target invariant.

## 3. Limits (What Was NOT Proven)

- Did not test multi-tape machines or dynamically generated runtime alphabets.
- Did not benchmark exhaustive `|Q| × |Γ| × |A| × 3` load-time validation on huge definitions (>100 states or >50 tape symbols).
- Did not test in-process parallel execution (cross-process serialization lives at Level 3 in `FileStore`).

## 4. What This Closes

- Moves the formal model choice (ad-hoc prompt/regex checks vs pure 5-Tuple v2 with `pre`/`post` split) from **deferred** to **decided**.
- Promotes the validated prototype in [research/lab-v2/](../../research/lab-v2/README.md) into production `src/core/`.

## 5. How It Dies (Refutation Condition)

> **What observation would invalidate this ADR?**
> If a core requirement forces importing disk, network, or clock I/O into `src/core/` (breaking `tsconfig.core.json`), if an ambiguous transition escapes `validateDefinition()`, or if exhaustive load-time validation exceeds `50 ms` on real presets or custom definitions.

## 6. What It Does NOT Decide

- Does not decide disk persistence or cross-process locking (see [ADR-002](ADR-002-git-tree-artifact-verification-and-atomic-filestore.md)).
- Does not decide per-agent wire protocols (see [ADR-003](ADR-003-multi-agent-adapters-and-protocol-contracts.md)).

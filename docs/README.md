# Turing Hook Engine — Architecture & Philosophy

> **Core purpose:** enforce **deterministic, step-by-step, auditable control** over every critical action executed by an AI coding agent — replacing probabilistic prompt obedience with a formal **5-Tuple Turing Machine (v2)** that validates transitions before (`pre`) and confirms real external outcomes after (`post`).

---

## 1. Core Goal vs. Token Consumption Impact

Do not confuse the **primary goal** with a **secondary side effect**:

### Primary goal: step-by-step execution governance
Without deterministic enforcement, an AI agent operating on code, Git, or databases can:
- edit files before reading project context,
- declare success when a test runner actually failed or ran 0 tests,
- execute `git commit` or `git push` on a tree different from the one tested,
- run database migrations without prior inspection or dry-run,
- trigger concurrent tool calls that corrupt shared state, or
- burn thousands of tokens retrying blocked or failing operations in a loop.

**Turing Hook Engine** intercepts `PreToolUse` and `PostToolUse` hooks and decides mathematically whether each action is permitted based on:
1. current state $q \in Q$,
2. symbol under the tape head in $\Gamma$,
3. any open `pendingAttempt` or valid `EvidenceReceipt` binding verification to the real artifact (`artifactId`, `scopeId`), and
4. supervisor limits (`maxRequests`, `repeatDetector`, `maxConsecutiveDenies`) and declarative context `guards`.

### Token impact: when it saves tokens and when it doesn't
The engine was built for **control and reliability**, not primarily as a token compressor. Still, it reduces token burn in three real scenarios:
1. **Trimming prompt bloat (`AGENTS.md`):** sequence rules moved into $\delta$ no longer have to be re-sent on every turn ($O(N_{\text{turns}} \times T_{\text{rules}})$).
2. **Cutting loops early:** `repeatDetector`, `maxConsecutiveDenies` (`3`), and Claude Code's `continue: false` stop runaway retry loops before history grows quadratically ($O(N^2)$).
3. **Actionable BFS guidance on `pre` blocks:** returning compact `why`/`how` facts prevents wasted trial-and-error calls before expensive tool failures occur.

*Honest caveat:* if you keep the same long rules duplicated in `AGENTS.md`, base prompt tokens do not drop; on trivial 2-step tasks where the agent already succeeds first try, the value is **guarantees and auditability**, not token savings.

---

## 2. Three-Level Architecture

| Level | Location | Responsibility |
|---|---|---|
| **1. Work Machine (5-Tuple v2)** | [`src/core/`](../src/core/README.md) | 100% pure core (**0 runtime dependencies, 0 I/O**, enforced by `tsconfig.core.json`). Evaluates $(Q, \Gamma, \delta, q_0, F)$, tracks `PendingAttempt` and `EvidenceReceipt`, validates exhaustive determinism on load, supports OCP `MachineBuilder` + `completesCycle`, and provides pure `reconcile()`. |
| **2. Execution Supervisor** | [`src/core/repeat-detector.ts`](../src/core/README.md) + [`src/core/machine.ts`](../src/core/README.md) | Enforces `maxRequests` (`pre` only; `post` never blocked), `maxConsecutiveDenies`, `repeatDetector` separating `PERMIT \| DENY \| RECORD`, graduated `WARN \| REVIEW \| HALT` policies, and `structuralAllowedActions` vs `executableActions`. |
| **3. External Integration & CLI** | [`src/config/`](../src/config/README.md), [`src/verifiers/`](../src/verifiers/README.md), [`src/store/`](../src/store/README.md), [`src/adapters/`](../src/adapters/README.md), [`src/cli/`](../src/cli/README.md) | Loads `turing.config.json`, evaluates declarative `guards`, measures Git trees/branches read-only, persists atomically via `FileStore` (`O_CREAT\|O_EXCL` lock + `fsync` + `rename`, `onTransition`, multi-session queries), and adapts to `claude-code`, `codex`, `antigravity`, `opencode`, and `generic`. |

---

## 3. Governed Workflows Beyond Git

- **Code Refactoring (`code-refactor`):** `READ_FILE -> EDIT_FILE -> RUN_TESTS -> GIT_COMMIT -> GIT_PUSH` (with `git write-tree` / `HEAD^{tree}` verification, `RUN_CHECK`, `READ_ONLY_SHELL`, and continuous cycles in `guard-critical`).
- **Strict TDD (`strict-tdd`):** `READ_FILE -> EDIT_TEST -> RUN_TESTS(fail = RED) -> EDIT_FILE -> RUN_TESTS(ok = GREEN) -> GIT_COMMIT (-> GIT_PUSH)`.
- **Database Migrations (`db-migration`):** `DB_INSPECT -> DB_DRY_RUN -> DB_MIGRATE -> post-verify DB_INSPECT -> DONE`; failed migrations automatically escalate to `REVIEW`.
- **Anti-Evasion & Declarative Policies:** blocks `DANGEROUS_SHELL` and `PROTECTED_FILE` in every mode, rejects non-executing test flags and zero-test outputs, and evaluates custom `guards` (such as branch protection and commit message conventions).
- **Custom Open/Closed Workflows:** extend any preset via `"extend"` in `turing.config.json` or `extendMachine()` in TypeScript, and inspect via `turing describe --mermaid`.

---

## 4. Documentation Index

- **[Project README](../README.md)** — Overview, badges, value proposition, quick start, and scripts.
- **[Modes & Lifecycle](./modes-and-lifecycle.md)** — `guard-critical` vs `--strict`, hybrid push/cycle policies, when to run `turing reset`, and exit codes.
- **[`turing.config.json` Guide](./turing-config.md)** — Field-by-field reference and configuration recipes.
- **[D³ Decision Log](./decisions.md)** — Evidence-backed ADRs ([`docs/adr/`](./adr/)), SDDs ([`docs/sdd/`](./sdd/)), and deferred items.
- **[Formal Specs](./specs/README.md)** — Original vision, formal 5-Tuple v2 contract, and initial architecture blueprint.
- **[Bundled Agent Skill](../skills/turing-hook/SKILL.md)** — Skill auto-installed by `turing init --adapter <...>`.
- **Module READMEs:** [`bin/`](../bin/README.md) · [`src/`](../src/README.md) · [`src/core/`](../src/core/README.md) · [`src/config/`](../src/config/README.md) · [`src/config/presets/`](../src/config/presets/README.md) · [`src/store/`](../src/store/README.md) · [`src/verifiers/`](../src/verifiers/README.md) · [`src/adapters/`](../src/adapters/README.md) · [`src/cli/`](../src/cli/README.md) · [`src/cli/commands/`](../src/cli/commands/README.md) · [`tests/`](../tests/README.md) · [`research/`](../research/README.md).

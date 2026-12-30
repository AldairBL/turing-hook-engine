# ADR-007: Milpa-Inspired OCP Builder, Declarative Guards, Introspection, Multi-Session Queries, and `onTransition`

- **Status:** Decided (with evidence)
- **Date:** 2026-12-30

## 1. Decision

> *We proved that adapting six patterns from `milpa/state-machine` — immutable Open/Closed builder (`extendMachine`/`defineMachine` + config `extend`), domain `refusalMessage`/`refusalMessages`, fail-closed declarative context `guards` (`guard_refused`), JSON/Mermaid graph introspection (`describeDefinition`/`toMermaidGraph`/`turing describe`), multi-session queries (`listActiveSessions`/`groupSessionsByState`/`turing sessions`), and post-persistence `onTransition` callback + bundled `SKILL.md` — extends `turing-hook-engine` expressiveness while keeping `src/core/` 100% pure (0 dependencies, 0 I/O) and zero runtime dependencies.*

## 2. Evidence (Cited & Reproducible)

- **Pure core (0 deps, 0 I/O):** [builder.ts](../../src/core/builder.ts) (`MachineBuilder`, `extendMachine`, `defineMachine`, `describeDefinition`, `allowedFrom`, `toMermaidGraph`), [types.ts](../../src/core/types.ts) (`guard_refused`, `guardRefusal`, `guardMessage`, `refusalMessage`, `refusalMessages`), and [machine.ts](../../src/core/machine.ts). Verified via `tsc -p tsconfig.core.json --noEmit` → exit `0`.
- **Declarative guards & config extension:** [guards.ts](../../src/config/guards.ts) (`evaluateDeclarativeGuards`), [schema.ts](../../src/config/schema.ts) (`extend`, `guards`, `refusalMessages`), [git.ts](../../src/verifiers/git.ts) (`readGitBranch`), [runtime.ts](../../src/cli/runtime.ts), and [turing.config.schema.json](../../turing.config.schema.json).
- **Post-persistence events, CLI commands & skill:** [file-store.ts](../../src/store/file-store.ts) (`onTransition` fired outside the lock after `renameSync`, `listSessions`, `listActiveSessions`, `sessionsInState`, `groupSessionsByState`), [describe.ts](../../src/cli/commands/describe.ts), [sessions.ts](../../src/cli/commands/sessions.ts), and [skills/turing-hook/SKILL.md](../../skills/turing-hook/SKILL.md).
- **Automated + live reproducible verification:**
  - `npm run check` (`7/7` suites, `53/53` tests passing, `10/10` mutants): OCP immutability in [machine.test.ts](../../tests/core/machine.test.ts), `extend`/`refusalMessages`/`guards` in [presets-and-schema.test.ts](../../tests/config/presets-and-schema.test.ts), `onTransition`/multi-session queries in [file-store.test.ts](../../tests/store/file-store.test.ts), and `turing describe`/`turing sessions`/`forbidBranches: ["main"]` E2E in [cli-e2e.test.ts](../../tests/cli/cli-e2e.test.ts).
  - **Live validation in Antigravity (`Personal_Portfolio`) and Claude Code (`pinguino-content`):** verified `refusalMessages`, `conventional-commit` guard (`guard_refused` from `VERIFIED`), `no-direct-main-push` guard (`guard_refused` from `COMMITTED`, 9s), and `turing describe --mermaid` showing `AUDITING` (`26` transitions).

## 3. Limits (What Was NOT Proven)

- `extend` in `turing.config.json` appends states/symbols/transitions; replacing or deleting existing preset rules requires providing a full `"machine"` definition.
- `guards` supports serializable declarative predicates (Git branches and command/args regexes), not arbitrary executable code in JSON (programmatic guards belong in the ESM API).
- `onTransition` is available in the ESM API (`FileStore` / `executeHookPhase`), not yet wired to declarative HTTP/webhook sinks in `turing.config.json`.

## 4. What This Closes

- Moves adoption of proven `milpa/state-machine` patterns (OCP extensibility, fail-closed context guards, domain refusal messages, graph introspection, multi-session queries, post-persistence events, and bundled skill) from **deferred** to **decided**.

## 5. How It Dies (Refutation Condition)

> **What observation would invalidate this ADR?**
> If `extend` produces undetected load-time ambiguities, if `readGitBranch` adds measurable latency when no branch guards are configured (currently lazy), if an `onTransition` listener causes deadlocks or state corruption, or if declarative `guards` prove insufficient and force loading arbitrary code from `turing.config.json`.

## 6. What It Does NOT Decide

- Does not decide declarative HTTP/Telegram/Slack webhooks on `onTransition`; deferred in [decisions.md](../decisions.md).
- Does not decide an interactive TUI/web dashboard over `turing sessions` and `turing describe`; deferred in [decisions.md](../decisions.md).

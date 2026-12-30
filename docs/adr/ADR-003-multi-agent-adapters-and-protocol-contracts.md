# ADR-003: Isolated Multi-Agent Adapters Honoring Live Client Protocol Contracts

- **Status:** Decided (with evidence)
- **Date:** 2026-12-29

## 1. Decision

> *We proved live that each AI coding client (`Claude Code`, `OpenAI Codex`, `Antigravity`, `OpenCode`) enforces incompatible payload schemas, working directories, failure reporting, and exit-code contracts; therefore we isolate all client-specific translation behind `HookAdapter` in `src/adapters/` while keeping the core and CLI 100% agent-agnostic.*

## 2. Evidence (Cited & Reproducible)

- **Shared interface & registry:** [base.ts](../../src/adapters/base.ts) and [index.ts](../../src/adapters/index.ts) register `generic`, `claude-code`, `codex`, `antigravity`, and `opencode`.
- **Client contracts verified live and in automated tests ([adapters.test.ts](../../tests/adapters/adapters.test.ts), [cli-e2e.test.ts](../../tests/cli/cli-e2e.test.ts)):**
  - **OpenAI Codex v0.180.0** ([client-json.ts](../../src/adapters/client-json.ts), tested on `Personal_Portfolio`): uses `.codex/hooks.json` (`trusted_hash` in `~/.codex/config.toml`), rejects non-standard JSON keys on `exit 0` stdout (emitting empty stdout on silent `PERMIT`), operates shell-first (`Bash`), and **omits `exit_code`/`is_error` in `PostToolUse`**, handled via action-scoped shell failure signature inference (`inferShellOutputOutcome`).
  - **Antigravity (`agy` 1.6.5)** ([antigravity.ts](../../src/adapters/antigravity.ts), tested on `Personal_Portfolio`): executes `.agents/hooks.json` with CWD inside `.agents/` while passing the workspace path in `payload.cwd` (resolved via `resolveEffectiveCwd` in [runtime.ts](../../src/cli/runtime.ts)), and fails open on non-zero exit codes; requires **`exit 0` + strict protojson** `{"decision":"allow"|"deny","reason":"..."}` on `PreToolUse` and `{}` on `PostToolUse`. Live latency: `32–39 ms`.
  - **Claude Code v2.1.80** ([claude-code.ts](../../src/adapters/claude-code.ts), tested on `pinguino-content`): uses `.claude/settings.json` with scoped matcher (`Read|Edit|MultiEdit|Write|NotebookEdit|Bash|Grep|Glob|LS`), `PreToolUse`/`PostToolUse`/`PostToolUseFailure` events, `exit 2` + `stderr` on recoverable `DENY`, and **`exit 0` + `{"continue": false, "stopReason": "..."}`** on hard stops (`HALT_ACCEPT`, `HALT_REJECT`, `NEEDS_REVIEW`), verified live (`PreToolUse:Bash hook stopped Claude`, latency `38–45 ms`).
- **Automatic hook registration:** [init.ts](../../src/cli/commands/init.ts) generates/merges `.claude/settings.json`, `.codex/hooks.json`, or `.agents/hooks.json` according to `--adapter`.

## 3. Limits (What Was NOT Proven)

- `opencodeAdapter` is verified against synthetic payloads in [adapters.test.ts](../../tests/adapters/adapters.test.ts), but not yet against a live `opencode` binary session.
- Did not test clients that lack `PostToolUse` hooks entirely.
- Did not test native Windows/PowerShell (tested on Linux with Node.js ≥ 20).

## 4. What This Closes

- Moves the choice between a single generic hook output format vs per-client `HookAdapter` implementations from **deferred** to **decided**.

## 5. How It Dies (Refutation Condition)

> **What observation would invalidate this ADR?**
> If an update to Claude Code, Codex, or Antigravity alters its hook schema causing silent fail-open on `DENY`/`HALT`, or if agent-specific protocol logic leaks into `src/core/` or `src/store/`.

## 6. What It Does NOT Decide

- Does not decide default allowed/blocked shell policies (see [ADR-004](ADR-004-guard-critical-default-and-hybrid-git-push-policy.md) and [ADR-005](ADR-005-anti-evasion-hardening-and-consecutive-deny-halt.md)).
- Does not decide live `opencode` or Windows validation; deferred in [decisions.md](../decisions.md).

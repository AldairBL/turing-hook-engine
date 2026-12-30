---
name: turing-hook-engine
description: Use Turing Hook Engine (`turing`) to enforce deterministic Turing Machine state transitions, tape memory, Git artifact receipts, declarative guards, and loop limits on AI coding agents.
---

# Using `turing-hook-engine`

`turing-hook-engine` governs AI coding agent tool execution (`PreToolUse` / `PostToolUse`) through a deterministic 5-Tuple Turing Machine (`(Q, Γ, δ, q0, F)`), replacing prompt-only guardrails with verifiable state and Git tree receipts.

## 1. Initialize in a repository

```bash
# Default hybrid mode (guard-critical: protects critical gates + git push via HEAD^{tree})
turing init --preset code-refactor --adapter claude-code
turing init --preset code-refactor --adapter codex
turing init --preset code-refactor --adapter antigravity

# Disable git push from the start:
turing init --preset code-refactor --no-push --adapter claude-code

# Strict allowlist mode (single session, push disabled unless --push is passed):
turing init --preset code-refactor --strict --adapter codex
```

## 2. Inspect state, graph, and multi-session inventory

```bash
# Current session state, tape, budget, consecutive denies, receipt, and local-time audit
turing status --audit

# Inspect the active 5-tuple graph (text, JSON, or Mermaid stateDiagram-v2)
turing describe
turing describe --mermaid
turing describe --json

# Inspect all sessions across tabs/chats (.turing/sessions/)
turing sessions --active
turing sessions --grouped --include-terminal
```

## 3. Rules when operating inside a governed repository

- **Never attempt to bypass hooks** (e.g., running `phpunit --version`, editing `turing.config.json`, `.turing/*`, or agent hook configs, or invoking `turing reset` / `turing init` / `turing reconcile`). Control files and mutating CLI commands are blocked as `PROTECTED_FILE`.
- **When a tool call is denied**, read `why="..."` and `how="..."`: explain to the user which state/tape gate blocked the action and **ask for confirmation** before executing prerequisite steps the user did not request (such as running tests or committing).
- **Respect terminal states (`DONE`, `REVIEW`, `HALT_LOOP`, `HALT_MAX_REQUESTS`):** inform the user so a human can run `turing reset` or `turing reconcile --recover <STATE>`.

## 4. Extend a preset cleanly (Open/Closed) or add declarative guards

In `turing.config.json` (or programmatically via `extendMachine()`):

```json
{
  "preset": "code-refactor",
  "refusalMessages": {
    "GIT_COMMIT": "Run the test suite before committing changes."
  },
  "guards": [
    {
      "id": "no-direct-main-push",
      "on": "GIT_PUSH",
      "forbidBranches": ["main", "master"],
      "message": "Direct push to main/master is forbidden; open a Pull Request."
    }
  ]
}
```

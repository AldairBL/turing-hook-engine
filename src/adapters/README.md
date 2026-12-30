# `src/adapters/` — AI Coding Agent Adapters

Completely isolates client-specific input formats (`stdin` JSON or CLI flags), field names (`tool_use_id`, `call_id`, `tool_call_id`, `conversationId`), outcome inference, and exit-code/stdout contracts so the core and CLI remain 100% agent-agnostic.

## Files & Responsibilities

### [`base.ts`](./base.ts)
Shared `HookAdapter` interface and deterministic helpers:
- **`computeFingerprint(action, args)`**: canonical SHA-256 hash (key-order independent) for accurate retry detection.
- **`extractCommandText(args)` / `extractFilePath(args)`**: tolerant extraction of shell commands and file paths across client argument shapes (including `apply_patch` diffs).
- **`matchesProtectedFile(filePath, patterns?)`**: checks target paths and shell tokens against `toolMapping.protectedFilePatterns` (`turing.config.json`, `.turing/`, `.claude/settings*.json`, `.codex/hooks.json`, `.agents/hooks.json`).
- **`normalizeToolToAction(toolName, args, mapping, declaredActions?)`**: maps tool calls to `ActionSymbol` in strict risk priority (`DANGEROUS_SHELL` → `PROTECTED_FILE` → remaining `commandPatterns`), downgrades non-executing test flags (`--version`, `--help`, `--list-tests`, `--collect-only`, `--passWithNoTests`) out of `RUN_TESTS`/`RUN_CHECK`, and promotes test file edits to `EDIT_TEST` when declared (`strict-tdd`).
- **`inferOutcome(obj, flagOutcome?, action?)`**: infers `'ok' | 'fail' | 'unknown'` from explicit flags, `hook_event_name` (`PostToolUseFailure`), `is_error`, numeric `exit_code` (direct, in `metadata`, or text), interruptions (`'unknown'`), shell failure signatures for clients omitting `exit_code` (Codex), and zero-test / banner-only output rejection for `RUN_TESTS` (both string and `{ stdout, stderr }` objects).
- **`computeActionPathToEnable(def, startState, targetAction)` / `buildGuidance(result, def?)`**: deterministic BFS over $\delta$ producing uniform `why` (including state, tape symbol, custom `refusalMessages`, or `guard_refused` reason) and `how` (instructing every agent to inform the user and request confirmation before running unrequested prerequisites).
- **`formatFactualSummary(result, def?)` / `buildStructuredEnvelope(result)`**: neutral, auditable summaries separating observed facts, decision, `why`, `how`, and `executableActions`.

### [`claude-code.ts`](./claude-code.ts)
- **`claudeCodeAdapter`**: handles Claude Code `PreToolUse`, `PostToolUse`, and `PostToolUseFailure`. Emits **`exit 2` + `stderr`** on single recoverable `DENY`, and **`exit 0` + `{"continue": false, "stopReason": "...", "hookSpecificOutput": {"permissionDecision": "deny", ...}}`** on hard stops (`HALT_REJECT`, `HALT_ACCEPT`, `NEEDS_REVIEW`) to halt turns immediately without burning tokens.

### [`antigravity.ts`](./antigravity.ts)
- **`antigravityAdapter`**: native Antigravity (`agy` CLI / IDE) adapter following the strict `.agents/hooks.json` protojson contract. Parses `conversationId`, `toolCall: { id, name, args }`, and `error`, and **always exits `0`**: `{"decision":"allow"}` or `{"decision":"deny","reason":"..."}` on `PreToolUse` and `{}` on `PostToolUse`.

### [`client-json.ts`](./client-json.ts)
- **`codexAdapter`**: dedicated OpenAI Codex CLI adapter complying with Codex's strict `stdout` schema (empty `stdout` on silent `exit 0`, `{ continue: true, systemMessage }` only on warnings/review, and `exit 2` + `stderr` on block).

### [`opencode.ts`](./opencode.ts)
- **`opencodeAdapter`**: translates OpenCode payloads (`sessionId`, `callId`, `tool`, `args`, `result`) and emits structured JSON with `decision: 'allow' | 'deny' | 'review'` and `exit 2` on blocking `pre`.

### [`generic.ts`](./generic.ts)
- **`genericAdapter`**: CLI-flag / stdin adapter (`--tool`, `--action`, `--args`, `--session`, `--attempt`, `--outcome`) for CI and custom scripts.

### [`index.ts`](./index.ts)
- **`getAdapter(name?)`**: resolves a registered adapter or throws a descriptive error.

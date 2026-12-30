# `src/cli/commands/` — `turing` Subcommands

Implements every CLI operation in its own dedicated module with a uniform `AdapterOutput` (`{ exitCode, stdout?, stderr? }`) return contract.

## Files & Responsibilities

### [`init.ts`](./init.ts)
- **`runInitCommand(cwd, flags)`**: generates `turing.config.json` with the selected preset (`code-refactor`, `strict-tdd`, `db-migration`), control mode (`guard-critical` default with `enableGitPush: true` & `cycleMode: 'continuous'`; or `--strict` with `enableGitPush: false` & `cycleMode: 'single-task'`), and flags (`--push`, `--no-push`, `--continuous`, `--single-task`, `--no-skill`, `--scope`, `--no-global-read`, `--no-readonly-shell`, `--no-checks`), initializes `.turing/state.json`, registers hooks, and auto-installs `skills/turing-hook/SKILL.md` (unless `--no-skill`) for:
  - `--adapter claude-code` → `.claude/settings.json` + `.claude/skills/turing-hook/SKILL.md`
  - `--adapter antigravity` → `.agents/hooks.json` + `.agents/skills/turing-hook/SKILL.md`
  - `--adapter codex` → `.codex/hooks.json` + `.codex/skills/turing-hook/SKILL.md`

### [`step.ts`](./step.ts)
- **`runStepCommand(cwd, stdinText, flags)`**: executes `pre-tool-use` via `executeHookPhase({ phase: 'pre' })`.

### [`post.ts`](./post.ts)
- **`runPostCommand(cwd, stdinText, flags)`**: executes `post-tool-use` via `executeHookPhase({ phase: 'post' })` to confirm real outcomes, verify observed artifacts, issue/invalidate receipts, or complete continuous cycles.

### [`status.ts`](./status.ts)
- **`runStatusCommand(cwd, flags)`**: displays current state $q$, tape & head, `requestsUsed/maxRequests`, `cyclesCompleted`, `consecutiveDenies/maxConsecutiveDenies`, `pendingAttempt`, active receipt, `executableActions`, and (with `--audit`) the last 10 `.turing/audit.jsonl` entries formatted in local PC time.

### [`sessions.ts`](./sessions.ts)
- **`runSessionsCommand(cwd, flags)`**: lists or groups all persisted sessions across `.turing/sessions/` and `.turing/state.json` (`--active`, `--state <S1,S2>`, `--grouped`, `--include-terminal`, `--json`).

### [`describe.ts`](./describe.ts)
- **`runDescribeCommand(cwd, flags)`**: projects the resolved 5-tuple graph as human-readable text, JSON (`--json`), or a Mermaid `stateDiagram-v2` diagram (`--mermaid`).

### [`reset.ts`](./reset.ts)
- **`runResetCommand(cwd, flags)`**: atomically resets `.turing/state.json` (or `--session <id>`) back to $q_0$ and records a `reset` audit entry.

### [`reconcile.ts`](./reconcile.ts)
- **`runReconcileCommand(cwd, flags)`**: runs pure `reconcile()` inside an atomic `FileStore` transaction:
  - `--mark-unknown`: closes an orphaned `pendingAttempt` as uncertain (`REVIEW`).
  - `--recover <STATE>`: resumes to a safe non-terminal state after human inspection (clearing `pendingAttempt`, `receipt`, and `consecutiveDenies`, never allowing jumps to `DONE`).

# Control Modes, Policies & Session Lifecycle

Live testing with real coding agents (**OpenAI Codex**, **Antigravity**, and **Claude Code**) showed that blanket *deny-by-default* rules on harmless exploration (`find src | sort`, `npm run dev`) make agents timid and vague. **Turing Hook Engine** therefore separates daily interactive ergonomics (`guard-critical`) from strict unattended containment (`strict-allowlist`).

---

## 1. `guard-critical` (default) vs `strict-allowlist` (`--strict`)

| Category / Behavior | `guard-critical` *(default)* | `strict-allowlist` *(`--strict`)* |
|---|---|---|
| **Critical Turing Machine gates** (`EDIT_FILE`, `EDIT_TEST`, `RUN_TESTS`, `GIT_COMMIT`, `GIT_PUSH`, `DB_INSPECT`, `DB_DRY_RUN`, `DB_MIGRATE`) | **Strictly governed** by $\delta$, tape $\Gamma$, and Git artifact receipts. | **Identical** (strictly governed by $\delta$, tape, and receipts). |
| **Destructive commands (`DANGEROUS_SHELL`)**: `rm -rf`, `sudo rm`, `mkfs`, `dd if=`, `git reset --hard`, `git clean -f`, `git push --force / -f / --force-with-lease / --delete / +branch`, `DROP TABLE/DATABASE`, `TRUNCATE TABLE`, `curl/wget ... \| sh` | **ALWAYS BLOCKED** (even in daily mode). | **ALWAYS BLOCKED**. |
| **Self-tampering (`PROTECTED_FILE`)**: editing/deleting `turing.config.json`, `.turing/*`, `.claude/settings*.json`, `.codex/hooks.json`, `.agents/hooks.json` or running `turing init/reset/reconcile/step/hook` | **ALWAYS BLOCKED** (pure reads like `Read`, `cat`, `turing status` remain allowed). | **ALWAYS BLOCKED**. |
| **Declared reads & checks** (`READ_FILE`, `READ_ONLY_SHELL`, `RUN_CHECK`) | **Allowed** (respecting initial `IDLE -> READING -> CONTEXT_READ`). | **Allowed** (respecting `IDLE -> READING -> CONTEXT_READ`). |
| **Unmapped shell utilities (`SHELL_COMMAND`)**: read pipes (`find \| sort`), local dev servers (`npm run dev`, `CHOKIDAR_USEPOLLING=1 npm run dev`), non-destructive helper scripts | **Allowed** (`opensAttempt: false`, never weakens critical gates or receipts). | **BLOCKED** unless explicitly allowlisted in `toolMapping.commandPatterns`. |
| **Protected `git push` (`enableGitPush`, hybrid policy)** | **Enabled by default** (`COMMITTED -> PUSHING` verifying `HEAD^{tree}`; editing from `COMMITTED` invalidates receipt). Opt out with `--no-push`. | **Disabled by default** (remote untouchable; closes at `GIT_COMMIT`). Enable only with `--strict --push`. |
| **Cycle completion (`cycleMode`, hybrid policy)** | **`continuous` by default** (`code-refactor` / `strict-tdd`): verified push/commit clears tape, receipt, and budget and returns to `IDLE` (`cyclesCompleted + 1`). Opt out with `--single-task`. | **`single-task` by default** (also in `db-migration`): closes in terminal `DONE`, requiring human `turing reset`. |
| **Multi-tab / multi-chat isolation (`store.sessionScope`)** | **`per-session`:** isolated state per conversation in `.turing/sessions/<hash>.json`. | **`single`:** one shared session; other `session_id`s fail with `invalid_identity`. |
| **Best suited for** | **Daily interactive development** (strict safety on critical gates without degrading agent quality). | **CI, regulated repos, or unattended autonomous agents**. |

### How to switch modes
```bash
# Enable strict allowlist at initialization
turing init --preset code-refactor --strict --adapter claude-code

# Enable strict mode WITH protected git push
turing init --preset code-refactor --strict --push --adapter claude-code

# Daily guard-critical mode WITHOUT git push or WITH single-task DONE closure
turing init --preset code-refactor --no-push --single-task --adapter antigravity
```
You can also toggle `guardMode`, `enableGitPush`, or `cycleMode` directly inside `turing.config.json` (changes hot-reload on the next tool call without restarting your agent).

---

## 2. When Do You Need `turing reset` (and When Don't You)?

In the default daily mode (**`guard-critical` + `cycleMode: "continuous"` + `sessionScope: "per-session"`**), **you never need to run `turing reset` during normal happy-path work**:

- **You do NOT need `turing reset` when:**
  - **Finishing a task via `git push` (or `git commit` with `--no-push`) in `continuous` mode:** once `HEAD^{tree}` is verified, the engine increments `cyclesCompleted`, resets the tape (`_`, `head=0`), receipt (`null`), `repeatHistory`, and `requestsUsed`, and returns cleanly to `IDLE` ready for the next task in the same chat.
  - **Opening a new chat or tab:** `per-session` automatically creates a fresh `IDLE` session in `.turing/sessions/`.
  - **Making multiple local commits in one chat:** after `GIT_COMMIT`, the machine sits in `COMMITTED`, where `EDIT_FILE` transitions back to `EDITING` (invalidating the receipt and requiring fresh tests before the next commit).
- **You DO need `turing reset` (or `turing reconcile --recover <STATE>`) only when:**
  - **A safety halt triggered:** `HALT_LOOP` (`deny_limit_reached` / `repeat_limit_reached`) or `HALT_MAX_REQUESTS` (`budget_exhausted`).
  - **Human review was triggered (`REVIEW`):** caused by `observed_target_mismatch` (e.g., staging a new file inside the same command as `git commit`) or an `unknown` tool outcome. Inspect the repo, then run `turing reconcile --recover EDITING` (preserves progress) or `turing reset`.
  - **Using `--strict`, `--single-task`, or `db-migration`:** these intentionally halt in terminal `DONE` so a human explicitly authorizes the next task.

---

## 3. Hook Exit Codes & Agent Protocols

| Exit Code | Meaning |
|---|---|
| `0` | `PERMIT` on `pre`, `RECORD`/`IGNORE` on `post`, **Antigravity** (`{"decision":"allow"|"deny"}` protojson always exits `0`), or **Claude Code hard-stops** (`{"continue": false, "stopReason": "..."}` on `HALT_*`/`NEEDS_REVIEW`). |
| `2` | Deterministic blocking denial on `pre` for **Claude Code** (recoverable `DENY`), **Codex**, **OpenCode**, and **generic** CLI; writes factual summary (`why="..." | how="..."`) to `stderr`. |
| `1` | Invalid configuration or CLI invocation error. |

### Human Confirmation Protocol
On every block across all adapters, `formatFactualSummary` emits `why` (including current state and tape symbol) and `how` instructing the agent to **inform the user and ask for confirmation before running unrequested prerequisite steps**, and **never attempt to evade the block**.

### CLI Operations Reference
```bash
# Inspect current session state, tape, budget, cycles, receipt, and local-time audit
turing status --audit

# List or group all persisted sessions across tabs/chats
turing sessions --active
turing sessions --grouped --include-terminal

# Inspect the resolved 5-tuple graph (text, JSON, or Mermaid)
turing describe
turing describe --mermaid
turing describe --json

# Manual generic hook invocation (CI / custom scripts)
turing step --action READ_FILE --attempt a1
turing post --action READ_FILE --attempt a1 --outcome ok

# Recover after a client crash between pre and post, or after REVIEW
turing reconcile --mark-unknown
turing reconcile --recover EDITING

# Reset session back to q0
turing reset
```

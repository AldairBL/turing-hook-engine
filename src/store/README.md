# `src/store/` — Atomic Multi-Process Persistence

Handles durable disk persistence (`.turing/state.json`, `.turing/sessions/`), append-only audit logging (`.turing/audit.jsonl`), post-persistence transition events, and multi-session state queries across concurrent OS processes without a background daemon.

## Files

### [`file-store.ts`](./file-store.ts)
Exposes **`FileStore`**, **`TransitionEvent`**, **`SessionSummary`**, **`PersistedStateEnvelope`**, and **`AuditRecord`**:

- **`constructor(projectRoot, options?)`**: configures state directory, lock timeouts (`lockTimeoutMs`, `staleLockMs`), `sessionScope` (`'per-session' | 'single'`), and optional `onTransition` callback.
- **`read(def)`**: consistent read-only load of `PersistedStateEnvelope`, validating `MachineSnapshot` against `def`.
- **`forSession(sessionId?)`**: in `per-session` mode, returns an isolated `FileStore` under `.turing/sessions/<hash>.json` (with its own lockfile) that atomically mirrors the latest snapshot to `.turing/state.json`.
- **`reset(def, sessionId?)`**: acquires exclusive lock, resets state to $q_0$ (clearing `.turing/sessions/` on global reset), logs `reset` to `audit.jsonl`, releases lock, and invokes `onTransition` if configured.
- **`withTransaction(def, fn, defaultSessionId?)`**: atomic `read -> transform -> write` transaction:
  1. Acquires exclusive lockfile via `O_CREAT | O_EXCL` (`'wx'`) with `Atomics.wait` backoff (no busy-wait).
  2. Automatically cleans stale locks owned by dead PIDs (`process.kill(pid, 0)`) or older than `staleLockMs`.
  3. Reads/validates current snapshot, runs `fn`, validates `nextSnapshot`, and seals `sessionBound: true` on first `pre`.
  4. Writes `.tmp` + `fsyncSync` + atomic `renameSync`, appends to `audit.jsonl`, releases lock verifying token ownership, and fires `onTransition(TransitionEvent)` strictly after persistence succeeds.
- **`listSessions(def)` / `listActiveSessions(def)` / `sessionsInState(def, ...states)` / `groupSessionsByState(def, includeTerminal?)`**: multi-session queries across `.turing/sessions/*.json` and `.turing/state.json` (fail-closed on undeclared states).
- **`readAuditLog()`**: parses historical `AuditRecord[]` from `.turing/audit.jsonl`.

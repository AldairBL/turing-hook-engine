# ADR-002: Read-Only Git Tree Artifact Verification and Multi-Process Atomic `FileStore`

- **Status:** Decided (with evidence)
- **Date:** 2026-12-29

## 1. Decision

> *We proved that measuring artifact identity via read-only Git commands (`git write-tree` and `HEAD^{tree}`) and persisting state with an exclusive lockfile (`O_CREAT|O_EXCL`), stale lock cleanup, and `tmp + fsync + rename` prevents commits on out-of-band modified trees (`stale_receipt`), catches post-execution discrepancies (`REVIEW`), and serializes real concurrent OS processes without corruption; therefore we adopt `createGitArtifactVerifier` and `FileStore` as the standard Level 3 layer.*

## 2. Evidence (Cited & Reproducible)

- **Read-only verifier:** [git.ts](../../src/verifiers/git.ts) implements `readGitIndexTree` (`git write-tree`), `readGitHeadTree` (`git rev-parse --verify --quiet HEAD^{tree}`), and `readGitBranch` without mutating the index or installing `.git/hooks`.
- **9 real Git repository trials:** [git-trials.test.ts](../../tests/core/git-trials.test.ts) verifies full green flow, out-of-band edit between `RUN_TESTS` and `GIT_COMMIT` (`stale_receipt` → `EDITING`), `scopeId` change (`v1` → `v2`), commit failure, `observedTarget !== target` mismatch (`REVIEW`), concurrent attempt denial (`pending_attempt`), `reconcile` recovery, and terminal `DONE`.
- **Atomic multi-process persistence:** [file-store.ts](../../src/store/file-store.ts) implements exclusive lockfile (`wx`), dead-PID / aged stale lock recovery, `tmp + fsync + rename`, append-only `.turing/audit.jsonl`, virgin session auto-binding (`sessionBound: false`), and per-conversation isolation (`sessionScope: 'per-session'` in `.turing/sessions/<hash>.json` mirrored to `.turing/state.json`).
- **Real OS concurrency test:** [file-store.test.ts](../../tests/store/file-store.test.ts) spawns `8` concurrent Node.js processes against the same state, confirming zero JSON corruption, zero lost updates, exact `pendingAttempt` race rejection, and automatic recovery from a dead-PID orphan lockfile.

## 3. Limits (What Was NOT Proven)

- Did not test networked filesystems lacking strict POSIX `O_CREAT|O_EXCL` or atomic `rename` semantics (e.g., NFS without lockd or SMB mounts).
- Did not test non-Git repositories with an alternative filesystem-tree hash verifier (`verifier.mode: "none"` disables artifact verification).
- Did not test automatic rotation or compaction of `.turing/audit.jsonl` past tens of thousands of entries.

## 4. What This Closes

- Moves persistence strategy (plain JSON vs lockfile + `fsync + rename` + `per-session`) and external verification (trusting agent exit codes vs measuring `git write-tree`/`HEAD^{tree}`) from **deferred** to **decided**.

## 5. How It Dies (Refutation Condition)

> **What observation would invalidate this ADR?**
> If two concurrent processes on a local filesystem corrupt `state.json` or admit two simultaneous `pendingAttempt`s, if a real staged tree change passes `GIT_COMMIT` without invalidating the receipt, or if the `lock + git write-tree + fsync + rename` cycle consistently exceeds `150 ms` in medium-sized repositories.

## 6. What It Does NOT Decide

- Does not decide centralized/remote storage (SQLite/Redis/HTTP) for distributed teams; deferred in [decisions.md](../decisions.md).
- Does not decide a directory-hash verifier for non-Git projects; deferred in [decisions.md](../decisions.md).

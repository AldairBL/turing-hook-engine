# `src/verifiers/` — Read-Only External Artifact Verifier

Measures real external repository artifacts (Level 3) so receipts issued by the Turing Machine are cryptographically bound to the exact staged or committed Git tree rather than trusting agent self-reports. Never modifies the Git index or installs `.git/hooks`.

## Files

### [`git.ts`](./git.ts)
- **`readGitIndexTree(cwd)`**: runs `git write-tree` (read-only) to capture the exact SHA hash of the currently staged index tree.
- **`readGitHeadTree(cwd)`**: runs `git rev-parse --verify --quiet HEAD^{tree}` to capture the exact tree hash recorded at `HEAD`.
- **`readGitBranch(cwd)`**: runs `git rev-parse --abbrev-ref HEAD` (returning `null` on detached `HEAD`) for lazy branch guard evaluation (`forbidBranches` / `requireBranches`).
- **`createGitArtifactVerifier(cwd, config)`**: implements `ArtifactVerifier`:
  - `measurePreTarget(action)`: returns `HEAD^{tree}` for `GIT_PUSH`, `git write-tree` for `RUN_TESTS`, `GIT_COMMIT`, `DB_DRY_RUN`, and `DB_MIGRATE`, or `undefined` when `verifier.mode === 'none'`.
  - `measurePostObservedTarget(action, outcome)`: returns `null` when `outcome !== 'ok'`, `HEAD^{tree}` for `GIT_COMMIT`/`GIT_PUSH`, or `git write-tree` for verification actions.

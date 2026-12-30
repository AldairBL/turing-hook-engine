# `src/config/presets/` — Built-In v2 State Machine Presets

Ready-to-use formal 5-Tuple v2 machines compiled and validated against `validateDefinition()`. Exported publicly via `turing-hook-engine/presets`.

## Files

### [`code-refactor.ts`](./code-refactor.ts)
- **`buildCodeRefactorDefinition(overrides?)`**: standard engineering workflow:
  `IDLE -> READING -> CONTEXT_READ -> EDITING -> TESTING -> VERIFIED -> COMMITTING (-> COMMITTED -> PUSHING) -> IDLE | DONE`
  Supports `allowGlobalRead`, `allowReadOnlyShell`, `allowChecks`, `allowUnmappedShell` (`guard-critical`), `enableGitPush` (with `r19-edit-after-commit` allowing continued edits from `COMMITTED`), and `cycleMode: 'continuous' | 'single-task'`.

### [`strict-tdd.ts`](./strict-tdd.ts)
- **`buildStrictTddDefinition(overrides?)`**: enforces strict Red-Green-Commit TDD:
  `IDLE -> READING -> CONTEXT_READ -> WRITING_TEST -> TEST_WRITTEN -> VERIFYING_RED (must fail) -> RED_CONFIRMED -> IMPLEMENTING -> VERIFYING_GREEN (must pass) -> GREEN_VERIFIED -> COMMITTING (-> COMMITTED -> PUSHING) -> IDLE | DONE`
  Supports `enableGitPush` and `cycleMode: 'continuous' | 'single-task'`.

### [`db-migration.ts`](./db-migration.ts)
- **`buildDbMigrationDefinition(overrides?)`**: protects database schema migrations:
  `IDLE -> INSPECTING -> INSPECTED -> DRY_RUNNING -> DRY_RUN_OK -> MIGRATING -> MIGRATED -> VERIFYING_POST -> DONE`
  Failed migrations automatically escalate to `REVIEW` (`humanReviewRequired: true`) and always close terminally in `DONE`.

### [`index.ts`](./index.ts)
- **`PRESET_NAMES` / `resolvePreset(preset, overrides?)`**: registry and resolver for all built-in presets.

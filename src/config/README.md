# `src/config/` — Configuration, Guards & Tool Classification

Translates a repository's declarative `turing.config.json` into a validated 5-Tuple definition, declarative context guards, and a risk-ordered tool/shell classifier.

> For user-facing documentation and recipes, see [`docs/turing-config.md`](../../docs/turing-config.md).

## Subfolders

- [`presets/`](./presets/README.md): built-in v2 state machine presets (`code-refactor`, `strict-tdd`, `db-migration`).

## Files

### [`guards.ts`](./guards.ts)
- **`DeclarativeGuardRule` / `evaluateDeclarativeGuards(guards, ctx)`**: fail-closed evaluator for context guards declared in `turing.config.json` (`forbidBranches`, `requireBranches`, `requireCommandMatch`, `forbidCommandMatch`, `requireArgMatch`, `forbidArgMatch`) with lazy Git branch lookup, returning `{ guardId, message }` (`guard_refused`) on the first failed guard.

### [`schema.ts`](./schema.ts)
Zero-dependency runtime validator synced with [`turing.config.schema.json`](../../turing.config.schema.json):
- **`DEFAULT_CONFIG_FILENAME`**: `"turing.config.json"`.
- **`DEFAULT_TOOL_MAPPING`**: base mapping across agent tools (`Read`, `Edit`, `Write`, `Bash`, `run_command`, `apply_patch`, etc.), `protectedFilePatterns` (`turing.config.json`, `.turing/`, `.claude/settings*.json`, `.codex/hooks.json`, `.agents/hooks.json`), and risk-ordered `commandPatterns` (`DANGEROUS_SHELL` including all `git push --force`/`+branch`/`-C` variants → `PROTECTED_FILE` for mutating `turing` CLI calls → `GIT_PUSH` → `GIT_COMMIT` → `DB_MIGRATE` → `DB_DRY_RUN` → `DB_INSPECT` → command-position-anchored `RUN_TESTS` & `RUN_CHECK` → `EDIT_FILE` for `git add` → `READ_FILE` → `READ_ONLY_SHELL`).
- **`buildDefaultConfig(preset, options)`**: generates initial configuration using hybrid defaults (`guardMode: 'guard-critical'`, `enableGitPush: true`, `cycleMode: 'continuous'`, `sessionScope: 'per-session'`, `maxConsecutiveDenies: 3`; or `--strict` lockdown defaults).
- **`parseTuringConfig(raw)`**: strictly validates all fields, regexes, `extend`, `guards`, `refusalMessages`, `cycleMode`, and verifies the resulting machine via `resolveMachineDefinition`.
- **`resolveMachineDefinition(config)`**: merges preset or custom `machine`, `limits`, `guardMode`, `cycleMode`, `enableGitPush`, `extend` (via `extendMachine`), and `refusalMessages`.
- **`loadTuringConfig(projectRoot, configPath?)`**: loads, parses, and validates `turing.config.json` from disk.

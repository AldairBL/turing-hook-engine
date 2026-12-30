# `src/cli/` — Command-Line Interface

Wires together the argument parser, project config, declarative guards, Git verifier, `FileStore`, pure core, and adapters into a fast, zero-dependency CLI.

## Subfolders

- [`commands/`](./commands/README.md): one dedicated file per subcommand (`init`, `step`, `post`, `status`, `sessions`, `describe`, `reset`, `reconcile`).

## Files & Responsibilities

### [`args.ts`](./args.ts)
- **`parseCliArgs(argv)`**: zero-dependency parser splitting command, positionals, `--flag value`, `--flag=value`, and boolean flags (`--json`, `--strict`, `--push`, `--no-push`, `--continuous`, `--single-task`, `--no-skill`, `--mermaid`, `--active`, `--grouped`, `--include-terminal`, `--audit`, `--force`, `--mark-unknown`).

### [`runtime.ts`](./runtime.ts)
- **`executeHookPhase(ctx)`**: shared executor for `turing step` (`pre`) and `turing post` (`post`). Resolves effective workspace CWD (e.g. Antigravity running from `.agents/`), loads `turing.config.json`, evaluates declarative `guards` (with lazy `readGitBranch`), auto-binds virgin sessions (`sessionBound: false`), checks optional `pendingTimeoutMs`, runs `step()` inside an atomic `FileStore.withTransaction()` (supporting optional `onTransition`), appends to `audit.jsonl`, and formats adapter output.

### [`index.ts`](./index.ts)
- **`CLI_VERSION`**: version printed by `turing --version`.
- **`runCli(argv, options?)`**: injectable dispatcher (accepts `cwd` and `stdinText` without calling `process.exit`) for clean in-memory and E2E testing.
- **`main()`**: entrypoint called by [`bin/cli.js`](../../bin/cli.js); reads `stdin` only when required by the command/adapter and sets `process.exitCode`.

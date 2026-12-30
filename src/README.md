# `src/` — Source Code & Public ESM API

Organizes the engine into strictly layered modules so the pure Turing Machine core stays completely isolated from configuration, disk I/O, Git verification, agent protocols, and CLI routing.

## Subfolders

- [`core/`](./core/README.md): pure 5-Tuple v2 Turing Machine core (**0 runtime dependencies, 0 I/O**).
- [`config/`](./config/README.md): `turing.config.json` validation, declarative `guards`, tool mapping, and built-in [`presets/`](./config/presets/README.md).
- [`store/`](./store/README.md): atomic multi-process `FileStore`, `onTransition` events, multi-session queries, and `audit.jsonl`.
- [`verifiers/`](./verifiers/README.md): read-only Git artifact and branch verifier.
- [`adapters/`](./adapters/README.md): client-specific adapters (`claude-code`, `codex`, `antigravity`, `opencode`, `generic`).
- [`cli/`](./cli/README.md): zero-dependency argument parser, ephemeral hook runtime, router, and [`commands/`](./cli/commands/README.md).

## Files

### [`index.ts`](./index.ts)
- **Purpose:** Public library barrel exported as `turing-hook-engine` (re-exporting core, guards, presets, schema, store, verifiers, adapters, and `runCli`).

# `bin/` — Executable CLI Entrypoint

Contains the executable wrapper published as the `turing` and `turing-hook` binaries in `package.json`.

## Files

### [`cli.js`](./cli.js)
- **Purpose:** Minimal Node.js ESM script (`#!/usr/bin/env node`) that imports and invokes `main()` from `../dist/cli/index.js`.
- Keeps zero logic of its own so cold-start latency stays low (~35–45 ms per hook call) while all implementation lives type-checked in `src/cli/`.

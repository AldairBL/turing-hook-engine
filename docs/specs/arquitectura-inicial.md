# Initial Technical Architecture: Turing Hook Engine (`turing-hook-engine`)

> Historical blueprint that guided the initial folder structure (evolved into the v2 5-Tuple contract documented in [`docs/README.md`](../README.md) and [`docs/decisions.md`](../decisions.md)).

## 1. Vision & Design Constraints

**Goal:** Build a deterministic Turing Machine Hook Engine (packaged as a TypeScript/ESM npm CLI) integrating into `pre-tool-use` / `post-tool-use` hooks of AI coding agents (Claude Code, OpenCode, Codex, Antigravity) to replace probabilistic prompt rules with strict state transitions, persistent tape memory, and automatic loop detection.

**Core technical constraints:**
- **Zero dependencies in `src/core/`:** No disk I/O, network, or `process.exit`. 100% pure and testable with Vitest.
- **Low latency (target < 30–50 ms per call):** Ephemeral lifecycle (`read state -> evaluate -> write state -> exit`), no resident daemon.
- **Atomic writes:** Temp file + `fsync` + `rename` with lockfile in `FileStore` to prevent corruption under parallel tool execution.
- **Agent-agnostic:** Input/output wire formats (`stdin`, flags, `stdout`, `stderr`, exit codes) live isolated in `src/adapters/`.

---

## 2. Target Folder Structure

```text
turing-hook-engine/
├── bin/
│   └── cli.js                  # Executable entrypoint (#!/usr/bin/env node)
├── src/
│   ├── core/                   # Pure Turing Machine logic (0 deps, 0 I/O)
│   │   ├── types.ts            # 5-Tuple (Q, Γ, δ, q0, F) types & results
│   │   ├── machine.ts          # Deterministic δ(q, s) evaluator & reconcile()
│   │   ├── tape.ts             # Immutable semi-infinite tape operations
│   │   ├── validation.ts       # Exhaustive load-time determinism checks
│   │   ├── repeat-detector.ts  # Graduated loop detection (WARN / REVIEW / HALT)
│   │   └── builder.ts          # Immutable OCP builder & graph introspection
│   ├── config/
│   │   ├── schema.ts           # Zero-dep validator for turing.config.json
│   │   ├── guards.ts           # Fail-closed declarative context guards
│   │   └── presets/            # code-refactor.ts, strict-tdd.ts, db-migration.ts
│   ├── store/
│   │   └── file-store.ts       # Atomic multi-process .turing/ persistence
│   ├── verifiers/
│   │   └── git.ts              # Read-only Git tree & branch verifier
│   ├── adapters/               # Client-specific I/O adapters
│   │   ├── base.ts             # HookAdapter interface & BFS guidance
│   │   ├── claude-code.ts      # Claude Code PreToolUse/PostToolUse protocol
│   │   ├── antigravity.ts      # Antigravity protojson protocol
│   │   ├── client-json.ts      # OpenAI Codex CLI protocol
│   │   ├── opencode.ts         # OpenCode payload & exit codes
│   │   └── generic.ts          # CLI flags (--tool, --args, --action)
│   ├── cli/
│   │   ├── index.ts            # CLI router
│   │   ├── args.ts             # Zero-dep flag parser
│   │   ├── runtime.ts          # Ephemeral hook execution cycle
│   │   └── commands/           # init.ts, step.ts, post.ts, status.ts,
│   │                           # sessions.ts, describe.ts, reset.ts, reconcile.ts
│   └── index.ts                # Public ESM library exports
├── skills/
│   └── turing-hook/SKILL.md    # Bundled agent skill
├── tests/                      # Unit, Git trials, 10 mutants, concurrency, E2E
├── docs/                       # User guides, D³ Decision Log, ADRs, SDDs, specs
├── turing.config.schema.json   # Official JSON Schema
├── package.json
└── tsconfig.json               # + tsconfig.build.json & tsconfig.core.json
```

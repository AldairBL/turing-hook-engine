# Turing Hook Engine (`turing-hook-engine`)

[![CI](https://github.com/AldairBL/turing-hook-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/AldairBL/turing-hook-engine/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/turing-hook-engine?color=cb3837&logo=npm)](https://www.npmjs.com/package/turing-hook-engine)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20.0.0-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript ESM](https://img.shields.io/badge/TypeScript-ESM-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Zero Runtime Dependencies](https://img.shields.io/badge/dependencies-0-2ea44f)](./package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Agents](https://img.shields.io/badge/agents-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity%20%7C%20OpenCode-6f42c1)](#quick-start)

> **Stop asking an LLM "please" to follow your engineering workflow. Enforce it mathematically.**

**Turing Hook Engine** is a deterministic hook engine based on a formal **5-Tuple Turing Machine (v2)** packaged as a zero-dependency npm CLI (`turing` / `turing-hook`). It plugs into the `PreToolUse` / `PostToolUse` lifecycle of AI coding agents (**Claude Code**, **OpenAI Codex**, **Antigravity**, **OpenCode**, or custom scripts) to replace probabilistic prompt rules (`AGENTS.md`) with **strict, auditable state control in ~40 ms per step**.

---

## Why Turing Hook Engine?

| Without Turing Hook Engine *(prompt-only guardrails)* | With Turing Hook Engine *(deterministic Turing Machine)* |
|---|---|
| Agents forget to run tests and still execute `git commit` or `git push`. | **Strict state & tape ($\Gamma$) gates:** cannot edit before reading context, cannot commit without valid test evidence, cannot migrate DBs without dry-run. |
| Out-of-band edits leave prior test results stale without the agent noticing. | **Cryptographic artifact receipts:** verifies `git write-tree` and `HEAD^{tree}` across `pre` and `post`; any mismatch invalidates the receipt (`stale_receipt`) or escalates to `REVIEW`. |
| Stubborn agents try shortcuts (`phpunit --version`, editing config, spawning subagents) and burn thousands of tokens. | **Anti-evasion & loop halts:** protects `turing.config.json`/`.turing/`/`hooks.json`, rejects zero-test runs, enforces `maxConsecutiveDenies` (`3`), and hard-stops Claude Code turns (`continue: false`). |
| Blanket deny-by-default rules make agents timid and vague. | **Fluid daily mode (`guard-critical`) & strict lockdown (`--strict`):** allows harmless exploration/dev servers and continuous cycles while requiring human confirmation on every real block. |

- **Pure core (`0` runtime dependencies, `0` I/O in `src/core/`):** enforced at compile time via [`tsconfig.core.json`](./tsconfig.core.json) (`"types": []`).
- **Milpa-inspired ergonomics:** Open/Closed preset extension (`extendMachine()` / `"extend"`), fail-closed declarative context guards (`forbidBranches`, `requireCommandMatch`), custom `refusalMessages`, Mermaid graph export (`turing describe --mermaid`), multi-session queries (`turing sessions`), post-persistence `onTransition` events, and bundled agent skill (`SKILL.md`).
- **Built with D³ (Decision-Driven Development):** every proven architectural decision is recorded with reproducible evidence, limits, and refutation conditions in [`docs/decisions.md`](./docs/decisions.md).

---

## Quick Start

Requires **Node.js >= 20** (and Git, unless `verifier.mode` is set to `"none"`).

```bash
# Install globally (or run with npx)
npm install -g turing-hook-engine

# Initialize in your repository (auto-registers hooks + installs agent SKILL.md)
turing init --preset code-refactor --adapter claude-code
turing init --preset code-refactor --adapter antigravity
turing init --preset code-refactor --adapter codex

# Strict allowlist mode (single session, push disabled unless --push, closes in DONE)
turing init --preset code-refactor --strict --adapter claude-code

# Other built-in presets
turing init --preset strict-tdd --adapter claude-code
turing init --preset db-migration --adapter claude-code

# Inspect live state, multi-session inventory, or formal state graph
turing status --audit
turing sessions --active
turing describe --mermaid
```

---

## Programmatic Usage (ESM Library)

```ts
import {
  buildCodeRefactorDefinition,
  createInitialSnapshot,
  extendMachine,
  step,
} from 'turing-hook-engine';

const def = extendMachine(buildCodeRefactorDefinition({ enableGitPush: true }))
  .refusalMessage('GIT_COMMIT', 'Run the test suite before committing.')
  .build();

const snapshot = createInitialSnapshot(def, 'session-1');
const pre = step(def, snapshot, {
  phase: 'pre',
  sessionId: 'session-1',
  attemptId: 'att-1',
  action: 'READ_FILE',
  fingerprint: 'READ_FILE:README.md',
});

console.log(pre.disposition, pre.nextState, pre.executableActions);
```

Sub-exports: `turing-hook-engine/core` (pure 0-I/O engine) and `turing-hook-engine/presets`.

---

## Documentation

| Guide | What it covers |
|---|---|
| **[Modes, Push Policy & Lifecycle](./docs/modes-and-lifecycle.md)** | `guard-critical` vs `--strict`, hybrid `enableGitPush` & `cycleMode`, when to run `turing reset`, and hook exit codes. |
| **[`turing.config.json` Guide](./docs/turing-config.md)** | Full field reference, `extend` (OCP), declarative `guards`, `refusalMessages`, `protectedFilePatterns`, and custom tool recipes. |
| **[Architecture & Philosophy](./docs/README.md)** | Execution control vs token impact, 3-level architecture, non-Git use cases (TDD, DB migrations), and full module map. |
| **[D³ Decision Log & ADRs](./docs/decisions.md)** | Evidence-backed ADRs ([`docs/adr/`](./docs/adr/)), SDDs ([`docs/sdd/`](./docs/sdd/)), and deferred decisions. |
| **[Specs & Research Archive](./docs/specs/README.md)** | Original vision, formal 5-Tuple v2 contract, and historical [`research/`](./research/README.md) artifacts (excluded from npm). |
| **[Bundled Agent Skill](./skills/turing-hook/SKILL.md)** | Agent-facing skill auto-installed by `turing init --adapter <...>`. |

### Module READMEs
[`bin/`](./bin/README.md) · [`src/`](./src/README.md) · [`src/core/`](./src/core/README.md) · [`src/config/`](./src/config/README.md) · [`src/config/presets/`](./src/config/presets/README.md) · [`src/store/`](./src/store/README.md) · [`src/verifiers/`](./src/verifiers/README.md) · [`src/adapters/`](./src/adapters/README.md) · [`src/cli/`](./src/cli/README.md) · [`src/cli/commands/`](./src/cli/commands/README.md) · [`tests/`](./tests/README.md)

---

## Development Scripts

| Command | Description |
|---|---|
| `npm run typecheck` | Strict TypeScript across the project + pure core check (`tsconfig.core.json`, `"types": []`) |
| `npm run build` | Compiles ESM + `.d.ts` + sourcemaps into `dist/` |
| `npm test` | Runs all 55 Vitest tests (core, 9 Git trials, 10 mutants, OS concurrency, adapters, CLI E2E) |
| `npm run test:mutations` | Runs the 10 isolated mutation controls against `dist/core/` |
| `npm run check` | `typecheck` + `build` + `test` (runs automatically on `prepublishOnly`) |

---

## License

[MIT](./LICENSE)

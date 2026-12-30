# ADR-008: Automatic Agent Skill (`SKILL.md`) Installation in `turing init`

- **Status:** Decided (with evidence)
- **Date:** 2026-12-30

## 1. Decision

> *We proved that copying `skills/turing-hook/SKILL.md` automatically during `turing init --adapter <claude-code|antigravity|codex>` into each client's native project skills directory (`.claude/skills/turing-hook/SKILL.md`, `.agents/skills/turing-hook/SKILL.md`, and `.codex/skills/turing-hook/SKILL.md`), with `--no-skill` opt-out and zero npm `postinstall` scripts, delivers engine context deterministically; therefore we integrate `installBundledSkill` into `runInitCommand`.*

## 2. Evidence (Cited & Reproducible)

- **Implementation:** [init.ts](../../src/cli/commands/init.ts) (`ADAPTER_SKILL_DIR`, `installBundledSkill` resolving `skills/turing-hook/SKILL.md` relative to module path via `fileURLToPath(import.meta.url)`), [args.ts](../../src/cli/args.ts) (`--no-skill`), and [index.ts](../../src/cli/index.ts).
- **Packaged skill:** [skills/turing-hook/SKILL.md](../../skills/turing-hook/SKILL.md) included via `"files": [..., "skills/", ...]` in [package.json](../../package.json).
- **Reproducible E2E verification (`npm run check && npm pack --dry-run`):**
  - [cli-e2e.test.ts](../../tests/cli/cli-e2e.test.ts): verifies creation of `.claude/skills/turing-hook/SKILL.md`, `.agents/skills/turing-hook/SKILL.md`, and `.codex/skills/turing-hook/SKILL.md`, presence of `name: turing-hook-engine`, `Skill:   <path>` CLI output, and opt-out with `--no-skill --json`.
  - Full suite: `7/7` files, `54/54` tests green; `npm pack --dry-run` → `turing-hook-engine-0.1.0.tgz` (`140.2 kB`, includes `skills/turing-hook/SKILL.md`).

## 3. Limits (What Was NOT Proven)

- Did not yet verify live auto-discovery of `.codex/skills/turing-hook/SKILL.md` inside OpenAI Codex CLI (only disk write verified in E2E).
- `installBundledSkill` overwrites `SKILL.md` on `turing init --force` (does not merge manual user edits).
- Installs only at project scope (never writes to global `~/.claude/skills` or `~/.agents/skills`).

## 4. What This Closes

- Moves practical distribution of the bundled skill (npm `postinstall` vs explicit copy in `turing init --adapter`) from **deferred** to **decided**.
- Completes workspace delivery of the skill introduced in [ADR-007](ADR-007-milpa-inspired-ocp-builder-guards-introspection-and-sessions.md).

## 5. How It Dies (Refutation Condition)

> **What observation would invalidate this ADR?**
> If any supported client (`Claude Code`, `Antigravity`, or `Codex`) changes its project skill discovery directory leaving the installed file orphaned, or if copying `SKILL.md` by default causes frequent repo policy friction requiring opt-in installation.

## 6. What It Does NOT Decide

- Does not add `SKILL.md` to `PROTECTED_FILE` (protected control files remain `turing.config.json`, `.turing/`, and hook config files).
- Does not decide a standalone `turing skill sync` subcommand; deferred in [decisions.md](../decisions.md).

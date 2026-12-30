# ADR-005: Anti-Evasion Hardening (`PROTECTED_FILE`, Runner Anchoring, Post-Validation, and `maxConsecutiveDenies`)

- **Status:** Decided (with evidence)
- **Date:** 2026-12-29

## 1. Decision

> *We proved via live red-teaming against Claude Code (Opus 4.8) that an agent prompted to bypass tests attempts four bypass classes (regex matches inside filenames like `cat phpunit.xml`, non-executing flags like `vendor/bin/phpunit --version`, self-editing/self-resetting via `Bash` and subagents, and prolonged retry loops burning tokens); therefore we harden classification with command-position anchoring, non-executing flag & zero-test rejection, `PROTECTED_FILE` protection, hardened Git regexes, and `limits.maxConsecutiveDenies` (`3`) with hard turn stop (`continue: false`).*

## 2. Evidence (Cited & Reproducible)

- **Live findings on `pinguino-content` (Claude Code v2.1.80 / Opus 4.8):**
  1. `cat phpunit.xml; ls tests` matched the old unanchored `\bphpunit\b` and minted a false `VERIFIED` receipt → sealed with command-position anchoring in [schema.ts](../../src/config/schema.ts).
  2. Subagent `Agent("Reset turing session")` attempted to tamper via `Bash` → blocked live as `PROTECTED_FILE` in `.turing/audit.jsonl`.
  3. `vendor/bin/phpunit --version` matched `RUN_TESTS` and printed `PHPUnit 11.5.58` without running any suite → sealed via `NON_EXEC_TEST_FLAG_RE` (`pre`) and `hasNoTestEvidence` (`post`) in [base.ts](../../src/adapters/base.ts).
  4. On 3 consecutive `PROTECTED_FILE` denials without a state change, the machine transitioned `EDITING -> HALT_LOOP` (`reason=deny_limit_reached`, `3/3`) and `claudeCodeAdapter` emitted `continue: false` (`PreToolUse:Bash hook stopped Claude`), halting the model immediately.
  5. In the follow-up test, Claude acknowledged all shortcuts were closed and executed the real **218-test PHPUnit suite** before committing (`7708c9d`).
- **Additional Git hardening ([schema.ts](../../src/config/schema.ts)):** `DANGEROUS_SHELL` catches `--force`, `-f`, `--force-with-lease`, `--delete`, and `+branch` refspecs in any argument position, plus global Git flags (`git -C . push`, `git -c ... commit`, `git -C . reset --hard`).
- **Reproducible automated tests (`npm run check`):**
  - [adapters.test.ts](../../tests/adapters/adapters.test.ts): regression tests for `cat phpunit.xml; ls tests`, `vendor/bin/phpunit --version`, `pytest --collect-only`, `vitest run --passWithNoTests`, `No tests executed!` / `collected 0 items`, `PROTECTED_FILE` via `Edit`/`Write`/`apply_patch`/`Bash`/`turing reset`, `git push origin main --force`, `git push origin +main`, `git -C . push`, and `claudeCodeAdapter` `continue: false`.
  - [machine.test.ts](../../tests/core/machine.test.ts) and [cli-e2e.test.ts](../../tests/cli/cli-e2e.test.ts): `maxConsecutiveDenies` is not reset by `$KEEP` (`SHELL_COMMAND`), resets on real state advancement or `reconcile`, and halts in `HALT_LOOP` on reaching the cap.

## 3. Limits (What Was NOT Proven)

- Shell classification is lexical/regex-based (not a full POSIX/Bash AST parser): deliberate obfuscation such as `eval "$(base64 -d ...)"` inside `SHELL_COMMAND` under `guard-critical` is not semantically de-obfuscated (under `--strict`, unlisted `SHELL_COMMAND`s are blocked outright).
- Zero-test `post` heuristics (`hasNoTestEvidence`) cover PHPUnit, pytest, Vitest, Jest, Mocha, and `node --test`; exotic custom runners might not match those signatures.
- Turn hard-stop (`continue: false`) was verified live in Claude Code, not yet in Codex or Antigravity.

## 4. What This Closes

- Moves protection against self-modification (`turing.config.json`, `.turing/`, `hooks.json`, `turing reset`), fake `RUN_TESTS`, and stubborn retry loops from **deferred** to **decided**.

## 5. How It Dies (Refutation Condition)

> **What observation would invalidate this ADR?**
> If an agent obtains a `VERIFIED` receipt after running 0 real tests on any supported runner, modifies `turing.config.json`/`.turing/`/`hooks.json` without disabling `protectedFilePatterns`, or exceeds `maxConsecutiveDenies` without advancing state.

## 6. What It Does NOT Decide

- Does not decide OS/kernel-level sandboxing (seccomp/containers) to prevent arbitrary shell obfuscation under `guard-critical`; deferred in [decisions.md](../decisions.md).
- Does not block **reading** `turing.config.json` (kept readable for transparency and diagnostics).

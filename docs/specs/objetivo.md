# Turing Hook Engine: Project Goal

## Overview

**Description:** A deterministic Turing Machine–based hook engine for terminal and code AI agents.
**Purpose:** Replace fragile prompt-based rules with strict state transitions, persistent tape memory, and automatic loop detection before each tool executes.

---

## Primary Goal

Build a **deterministic Turing Machine Hook Engine** (packaged as an npm CLI) that plugs into external AI coding agents (such as Claude Code, Codex, Antigravity, or OpenCode) to **replace probabilistic prompt control with strict, auditable state enforcement**.

Instead of writing ever-longer instructions in `AGENTS.md` or a system prompt asking an LLM *"don't forget to run tests before committing"* or *"don't get stuck in loops"*, this engine intercepts each agent action and mathematically validates whether it is allowed given the current state and working tape memory.

---

## Concrete Problems It Solves

### 1. Degradation and cost of long prompts (*Prompt Bloat*)
- **Problem:** As workflow and safety rules accumulate in a prompt, the LLM loses attention (*lost in the middle*), per-turn token cost rises, and rules can still be ignored.
- **Solution:** Workflow rules leave natural language and become a **transition function ($\delta$)**. Prompts stay short and focused on *how* to solve the task, while the Hook Engine enforces *what order* is allowed.

### 2. Out-of-order tool execution
- **Problem:** An agent can edit code before reading context, execute `git push` without running tests, or apply database migrations without inspecting DB state.
- **Solution:** Each phase is a formal state ($q \in Q$). If the agent attempts a `tool_use` without a valid transition from the current state, the hook blocks execution and returns a deterministic explanation listing **only the valid actions** to advance.

### 3. Infinite retry loops and runaway token burn
- **Problem:** When a test or command fails repeatedly, agents often loop on identical retries, burning time and quota.
- **Solution:** The engine persists local tape state (`.turing/state.json`) and tracks configurations $(q, \text{action}, \text{args/outcome})$. When repeated retries or step limits are reached, it transitions to a halt/review state and stops the agent.

### 4. Lack of portability across agents
- **Problem:** Each AI CLI or IDE has its own prompt conventions and behaviors.
- **Solution:** Operating as a lightweight CLI binary with standard commands (`init`, `step`, `post`, `status`, `reset`) hooked into `pre-tool-use` / `post-tool-use`, the same state machine governs workflows across any agent supporting tool hooks.

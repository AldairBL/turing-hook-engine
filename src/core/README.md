# `src/core/` — Pure Deterministic Core (5-Tuple v2)

Implements **Levels 1 and 2** of the 5-Tuple v2 Contract: the work machine $(Q, \Gamma, \delta, q_0, F)$ plus the execution supervisor (budget, repeat detector, consecutive-deny halt, cycle completion, and pure reconciliation).

> **Purity guarantee:** no file in this folder imports Node.js APIs, disk, clock, network, or external dependencies. Enforced at compile time by [`tsconfig.core.json`](../../tsconfig.core.json) (`"types": []`).

---

## Modules & Responsibilities

### [`types.ts`](./types.ts)
Discriminated TypeScript types that make invalid events and rules unrepresentable at compile time:
- **Constants:** `BLANK_SYMBOL` (`"_"`), `WILDCARD_SYMBOL` (`"*"`), `KEEP_STATE` (`"$KEEP"`).
- **Inputs & rules:** `PreHookEvent` / `PostHookEvent` (including `guardRefusal`), `PreTransitionRule` / `PostTransitionRule` (including `completesCycle`, `refusalMessage`), `ArtifactTarget`, `TuringMachineDefinition`.
- **State & outputs:** `MachineSnapshot` (including `consecutiveDenies`, `cyclesCompleted`), `PendingAttempt`, `StepResult`, `Disposition`, `PolicyReason`, `StepWarning`, `ReconcileRequest`, `ReconcileResult`.
- **`CoreValidationError`:** typed error codes (`INVALID_DEFINITION`, `AMBIGUOUS_TRANSITION`, `INVALID_SNAPSHOT`, `INVALID_EVENT`, `INVALID_RECONCILE`).

### [`tape.ts`](./tape.ts)
Manages the immutable semi-infinite symbolic tape (`head >= 0`):
- **`createInitialTape()`**: creates the initial single-cell blank tape `[{ symbol: "_" }]`.
- **`readTapeSymbol(tape, head)`**: reads the symbol under `head` with bounds validation.
- **`applyTapeMutation(tape, head, write, move)`**: returns a fresh tape copy after optional write and head shift (`L` clamped at `0`, `S` stay, `R` auto-expanding with `"_"`).

### [`validation.ts`](./validation.ts)
Enforces order-independent load-time determinism and restored snapshot integrity:
- **`isTerminalState(def, state)`**: checks membership in $F = F_{\text{accept}} \cup F_{\text{reject}} \cup F_{\text{review}}$.
- **`targetsMatch(a, b)`**: exact equality of `(artifactId, scopeId)`.
- **`ruleMatches` / `ruleDominates` / `selectRule`**: resolves the unique winning rule (exact `read` beats `*`; strict dominance on `(from, outcome)`), throwing `AMBIGUOUS_TRANSITION` on incomparable ties.
- **`validateDefinition(def)`**: validates disjoint terminal sets, reserved tokens, valid limits, forbids `pre` with `opensAttempt` targeting `acceptStates`, rejects `pre`-only fields on `post` (and vice versa, including `completesCycle` rules), and exhaustively verifies determinism.
- **`validateSnapshot(def, snapshot)`**: validates restored state against `def` (`definitionId`, `head`, tape alphabet, `receipt`, `pendingAttempt`, `consecutiveDenies`, `cyclesCompleted`).

### [`repeat-detector.ts`](./repeat-detector.ts)
Graduated loop control without false positives from mixing approvals and denials:
- **`buildRepeatKey(dispositionClass, snapshot, event)`**: deterministic key including `PERMIT | DENY | RECORD`, state, head, tape, action, `outcome`, and `fingerprint`.
- **`applyRepeatDetector(...)`**: tracks history, honors `exemptFromRepeatDetector`, and enforces `WARN`, `REVIEW`, or `HALT` at `repeatThreshold`.

### [`machine.ts`](./machine.ts)
Step-by-step evaluation and pure reconciliation:
- **`createInitialSnapshot(def, sessionId)`**: creates a fresh configuration at $q_0$ with clean tape and zero counters.
- **`computeStructuralAllowedActions` / `computeExecutableActions`**: separates rules structurally allowed by $\delta$ from actions invocable right now (empty on terminal states, open `pendingAttempt`, or exhausted `maxRequests`).
- **`step(def, snapshot, event)`**: dispatches to `evaluatePre` (budget, concurrency, identity, `guard_refused`, receipt validity, transition, repeat detector, and `maxConsecutiveDenies` → `deny_limit_reached`) or `evaluatePost` (strict `pendingAttempt` correlation, `unknown` handling, `observedTarget` match, receipt issuance/invalidation, and `completesCycle` clean reset; never blocked by `maxRequests`).
- **`reconcile(def, snapshot, request)`**: out-of-band pure recovery (`mode: 'mark_unknown'` → `REVIEW`, or `mode: 'recover'` to a safe non-terminal state, never allowing jumps to `DONE`).

### [`builder.ts`](./builder.ts)
Immutable Open/Closed builder and graph introspection (inspired by `milpa/state-machine`):
- **`MachineBuilder` / `extendMachine(base)` / `defineMachine(init)`**: fluent immutable chaining (`.state()`, `.terminalAccept()`, `.terminalReject()`, `.reviewState()`, `.tapeSymbol()`, `.transition()`, `.refusalMessage()`, `.limits()`, `.haltStates()`, `.build()`).
- **`allowedFrom(def, state)`**: lists declared `pre` actions from an active state.
- **`describeDefinition(def)`**: JSON-serializable summary of the resolved 5-tuple graph.
- **`toMermaidGraph(def)`**: deterministic Mermaid `stateDiagram-v2` projection.

### [`index.ts`](./index.ts)
Public barrel for the pure core (`turing-hook-engine/core`).

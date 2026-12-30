# Contrato de la 5-Tupla: Turing Hook Engine

Este documento define el contrato formal y de tipos del núcleo determinista (`src/core/`) de **Turing Hook Engine**, modelado como una Máquina de Turing reactiva a eventos de herramientas (`pre-tool-use` / `post-tool-use`).

> **Restricción del núcleo:** Todo lo definido en este contrato opera en `src/core/` con **cero dependencias externas y cero I/O** (funciones puras).

---

## 1. Definición Formal: $(Q, \Gamma, \delta, q_0, F)$

### 1.1 $Q$ — Conjunto finito de estados de control
Representa las fases válidas del flujo de trabajo del agente (ej. `IDLE`, `CONTEXT_READ`, `EDITING`, `TESTING`, `VERIFIED`, `DONE`, `HALT_LOOP`, `HALT_MAX_STEPS`).

- Cada estado se identifica por un `StateId` (string no vacío).
- $Q$ debe ser no vacío y contener a $q_0$ y a todos los estados de $F$.

### 1.2 $\Gamma$ — Alfabeto de cinta
Conjunto finito de símbolos que pueden escribirse o leerse en las celdas de la cinta.

- Debe incluir explícitamente el símbolo blanco: `BLANK_SYMBOL = "_"`.
- Ejemplos de símbolos de trabajo: `CONTEXT_LOADED`, `DIRTY`, `TEST_PASS`, `TEST_FAIL`, `COMMITTED`.
- Cada celda de la cinta (`TapeCell`) almacena el símbolo formal $\gamma \in \Gamma$ y metadatos opcionales de auditoría (`action`, `fingerprint`, `step`) que **no alteran el determinismo** de $\delta$.

### 1.3 $\Sigma_{\text{hook}}$ — Eventos de entrada normalizados
Las llamadas a herramientas de cada agente (`Claude Code`, `OpenCode`, `Codex`, `Antigravity`) se normalizan en los adaptadores (`src/adapters/`) antes de llegar al núcleo en un `HookEvent`:

- `phase`: `'pre' | 'post'`
- `action`: `ActionSymbol` (ej. `READ_FILE`, `EDIT_FILE`, `RUN_TESTS`, `GIT_COMMIT`)
- `outcome`: `'ok' | 'fail'` (solo presente cuando `phase === 'post'`)
- `fingerprint`: hash determinista de los argumentos/comando normalizados (usado por el `halt-detector`)

### 1.4 $\delta$ — Función de transición determinista

$$\delta: Q \times \Sigma_{\text{hook}} \times (\Gamma \cup \{*\}) \;\rightharpoonup\; Q \times (\Gamma \cup \{\text{KEEP}\}) \times \{L, R, S\}$$

- **Determinista:** para una misma clave `(from, phase, on, outcome, read)` puede existir **a lo sumo una** regla. Si la configuración define duplicados, se rechaza en tiempo de validación.
- **Precedencia de lectura (`read`):** una regla con símbolo exacto (`read: "TEST_PASS"`) tiene prioridad determinista sobre una regla comodín (`read: "*"`).
- **Escritura opcional (`write`):** si `write` se omite (`KEEP`), el símbolo en `tape[head]` se conserva intacto.
- **Movimiento del cabezal (`move`):**
  - `'L'`: mover a la izquierda (`head - 1`).
  - `'R'`: mover a la derecha (`head + 1`).
  - `'S'`: permanecer en la misma celda (`head`).

### 1.5 $q_0$ — Estado inicial
- $q_0 \in Q$.
- Configuración inicial de la máquina:
  ```ts
  {
    state: q0,
    tape: [{ symbol: BLANK_SYMBOL }],
    head: 0,
    stepCount: 0,
    configHistory: []
  }
  ```

### 1.6 $F$ — Estados de parada ($F = F_{\text{accept}} \cup F_{\text{reject}}$)
Partición en dos conjuntos disjuntos:

- $F_{\text{accept}} \subseteq Q$: estados terminales de éxito (ej. `DONE`).
- $F_{\text{reject}} \subseteq Q$: estados terminales de parada forzada / rechazo (ej. `HALT_LOOP`, `HALT_MAX_STEPS`).
- **Invariante:** $F_{\text{accept}} \cap F_{\text{reject}} = \emptyset$.

---

## 2. Invariantes de Validación de la Máquina

Al construir o validar una `TuringMachineDefinition`, deben cumplirse todas las siguientes reglas (fallo rápido si cualquiera se viola):

1. $Q$ no vacío y sin duplicados.
2. `BLANK_SYMBOL` $\in \Gamma$ y $\Gamma$ sin duplicados.
3. $q_0 \in Q$ y $q_0 \notin F_{\text{reject}}$.
4. $F_{\text{accept}} \subseteq Q$, $F_{\text{reject}} \subseteq Q$ y $F_{\text{accept}} \cap F_{\text{reject}} = \emptyset$.
5. En cada regla $r \in \delta$:
   - `r.from` $\in Q$ (o `'*'` si se habilita comodín de estado no terminal) y `r.from` $\notin F$.
   - `r.to` $\in Q$.
   - `r.read` $\in \Gamma$ o `r.read === '*'`.
   - Si `r.write` está definido, `r.write` $\in \Gamma$.
   - Si `r.phase === 'pre'`, `r.outcome` debe ser `undefined`.
6. **Unicidad determinista:** no existen dos reglas con la misma tupla `(from, phase, on, outcome ?? '*', read)`.
7. `limits.maxSteps >= 1` y `limits.maxRepeatConfig >= 1`.

---

## 3. Semántica de Evaluación

### 3.1 Cinta semi-infinita (`head >= 0`)
- La cinta se indexa desde `0` hacia la derecha (`0..N`).
- Al mover `'R'` más allá del último índice, se agrega automáticamente una celda `{ symbol: BLANK_SYMBOL }`.
- Al intentar mover `'L'` estando en `head === 0`, el cabezal permanece en `0` (clamp seguro, sin índices negativos).

### 3.2 Ciclo `pre-tool-use` vs `post-tool-use`
1. **Verificación de estado terminal:**
   - Si `snapshot.state` $\in F_{\text{reject}}$: retorna `HALT_REJECT` inmediatamente y bloquea cualquier herramienta hasta `turing reset`.
   - Si `snapshot.state` $\in F_{\text{accept}}$: retorna `HALT_ACCEPT` (ver decisión abierta §6.2).
2. **Verificación de `maxSteps`:**
   - Si `snapshot.stepCount >= limits.maxSteps`: transiciona al estado de rechazo configurado (ej. `HALT_MAX_STEPS`) y retorna `HALT_REJECT`.
3. **Búsqueda en $\delta$:**
   - Se busca coincidencia por `(state, event.phase, event.action, event.outcome, tape[head].symbol)` aplicando precedencia de reglas exactas sobre comodines (`*`).
4. **Si existe transición:**
   - Se aplica `write` (si existe), `move`, `nextState = rule.to`, `stepCount + 1`.
   - Se calcula el hash de configuración y se evalúa el `halt-detector`. Si las repeticiones alcanzan `limits.maxRepeatConfig`, se fuerza la transición a `HALT_REJECT`.
   - Si `nextState` $\in F_{\text{accept}}$ $\rightarrow$ `HALT_ACCEPT`; si $\in F_{\text{reject}}$ $\rightarrow$ `HALT_REJECT`; en caso contrario $\rightarrow$ `ALLOW`.
5. **Si NO existe transición:**
   - En `phase === 'pre'`:
     - Retorna **`DENY`**.
     - No altera `state`, `tape` ni `head`.
     - Registra el intento bloqueado en `configHistory` e incrementa `stepCount` (para frenar reintentos infinitos si el agente insiste en la misma acción ilegal).
     - Calcula automáticamente `allowedActions`: conjunto único y ordenado de `rule.on` válidos para `(state, 'pre', tape[head].symbol)`.
   - En `phase === 'post'`:
     - Retorna **`ALLOW`** (*no-op* seguro), conservando estado y cinta, ya que la herramienta ya se ejecutó.

### 3.3 Detección de bucles (`halt-detector`)
Una configuración instantánea se resume mediante un hash determinista de:

$$\text{configHash} = H(\text{state},\; \text{head},\; \text{tapeSymbols},\; \text{event.phase},\; \text{event.action},\; \text{event.outcome},\; \text{event.fingerprint})$$

- Si `configHash` aparece `>= limits.maxRepeatConfig` veces en `configHistory`, la máquina fuerza la transición a `HALT_REJECT` indicando el ciclo detectado.

---

## 4. Contrato de Tipos TypeScript (`src/core/types.ts`)

```ts
export type StateId = string;
export type TapeSymbol = string;
export type ActionSymbol = string;

export const BLANK_SYMBOL: TapeSymbol = '_';
export const WILDCARD_SYMBOL = '*' as const;

export type HeadMove = 'L' | 'R' | 'S';
export type HookPhase = 'pre' | 'post';
export type ToolOutcome = 'ok' | 'fail';

/** Evento normalizado producido por un adapter y consumido por el core */
export interface HookEvent {
  readonly phase: HookPhase;
  readonly action: ActionSymbol;
  /** Solo presente cuando phase === 'post' */
  readonly outcome?: ToolOutcome;
  /** Hash determinista de argumentos/comando para detección de bucles */
  readonly fingerprint: string;
}

/** Celda individual de la cinta */
export interface TapeCell {
  readonly symbol: TapeSymbol;
  readonly meta?: {
    readonly action?: ActionSymbol;
    readonly fingerprint?: string;
    readonly step?: number;
  };
}

/** Regla individual de la función de transición δ */
export interface TransitionRule {
  readonly from: StateId | typeof WILDCARD_SYMBOL;
  readonly phase: HookPhase;
  readonly on: ActionSymbol;
  /** Solo aplica cuando phase === 'post'; omitido = aplica a 'ok' y 'fail' */
  readonly outcome?: ToolOutcome;
  /** Símbolo esperado bajo el cabezal o '*' para cualquiera */
  readonly read: TapeSymbol | typeof WILDCARD_SYMBOL;

  /** Efecto de la transición */
  readonly to: StateId;
  /** Si se omite, conserva el símbolo actual en tape[head] */
  readonly write?: TapeSymbol;
  readonly move: HeadMove;
  readonly description?: string;
}

/** Definición formal de la 5-tupla (Q, Γ, δ, q0, F) */
export interface TuringMachineDefinition {
  readonly states: readonly StateId[];             // Q
  readonly tapeAlphabet: readonly TapeSymbol[];    // Γ (incluye BLANK_SYMBOL)
  readonly transitions: readonly TransitionRule[]; // δ
  readonly initialState: StateId;                  // q0 ∈ Q
  readonly acceptStates: readonly StateId[];       // F_accept ⊆ Q
  readonly rejectStates: readonly StateId[];       // F_reject ⊆ Q
  readonly haltStates: {
    readonly onLoop: StateId;                      // ∈ F_reject
    readonly onMaxSteps: StateId;                  // ∈ F_reject
  };
  readonly limits: {
    readonly maxSteps: number;
    readonly maxRepeatConfig: number;
  };
}

/** Configuración instantánea persistida en .turing/state.json */
export interface MachineSnapshot {
  readonly state: StateId;
  readonly tape: readonly TapeCell[];
  readonly head: number;
  readonly stepCount: number;
  readonly configHistory: readonly string[];
}

/** Decisión determinista devuelta al CLI/adapter */
export type Decision = 'ALLOW' | 'DENY' | 'HALT_ACCEPT' | 'HALT_REJECT';

export interface StepResult {
  readonly decision: Decision;
  readonly previousState: StateId;
  readonly nextState: StateId;
  readonly snapshot: MachineSnapshot;
  readonly reason: string;
  /** Acciones válidas desde (state, tape[head]) cuando decision === 'DENY' */
  readonly allowedActions: readonly ActionSymbol[];
}
```

---

## 5. Ejemplo de Flujo Mínimo (`code-refactor`)

- **$Q$:** `["IDLE", "CONTEXT_READ", "EDITING", "TESTING", "VERIFIED", "DONE", "HALT_LOOP", "HALT_MAX_STEPS"]`
- **$\Gamma$:** `["_", "CTX_OK", "DIRTY", "TEST_PASS", "TEST_FAIL"]`
- **$q_0$:** `"IDLE"`
- **$F_{\text{accept}}$:** `["DONE"]`
- **$F_{\text{reject}}$:** `["HALT_LOOP", "HALT_MAX_STEPS"]`

Extracto de $\delta$:

| `from` | `phase` | `on` | `outcome` | `read` | `to` | `write` | `move` |
|---|---|---|---|---|---|---|---|
| `IDLE` | `pre` | `READ_FILE` | — | `*` | `CONTEXT_READ` | `CTX_OK` | `S` |
| `CONTEXT_READ` | `pre` | `EDIT_FILE` | — | `CTX_OK` | `EDITING` | `DIRTY` | `R` |
| `EDITING` | `pre` | `EDIT_FILE` | — | `*` | `EDITING` | `DIRTY` | `S` |
| `EDITING` | `pre` | `RUN_TESTS` | — | `*` | `TESTING` | *(keep)* | `S` |
| `TESTING` | `post` | `RUN_TESTS` | `ok` | `*` | `VERIFIED` | `TEST_PASS` | `S` |
| `TESTING` | `post` | `RUN_TESTS` | `fail` | `*` | `EDITING` | `TEST_FAIL` | `S` |
| `VERIFIED` | `pre` | `GIT_COMMIT` | — | `TEST_PASS` | `DONE` | *(keep)* | `S` |

- Si en `EDITING` el agente intenta `GIT_COMMIT`, no existe transición $\rightarrow$ `DENY` con `allowedActions: ["EDIT_FILE", "RUN_TESTS"]`.
- Si `RUN_TESTS` falla repetidamente con el mismo estado/cinta/fingerprint `maxRepeatConfig` veces $\rightarrow$ `HALT_LOOP` (`HALT_REJECT`).

---

## 6. Decisiones de Diseño por Confirmar

Las siguientes políticas están fijadas con un valor por defecto recomendado en este documento y pueden ajustarse antes de implementar `src/core/`:

1. **Acciones de solo lectura (`READ_FILE`, `GREP`, `LS`):**
   - *Por defecto:* se expresan dentro de $\delta$ usando `from: '*'` (cualquier estado no terminal) para mantener un único mecanismo formal, con `to` igual al estado actual (auto-transición) o política `keepState`.
   - *Alternativa:* agregar `passthroughActions: ActionSymbol[]` fuera de $\delta$.
2. **Comportamiento al alcanzar $F_{\text{accept}}$:**
   - *Por defecto:* bloquea acciones mutantes hasta ejecutar `turing reset` (estado terminal estricto).
   - *Alternativa:* reiniciar automáticamente a $q_0$ al iniciar una nueva tarea.
3. **Conteo de intentos `DENY` en `halt-detector`:**
   - *Por defecto:* sí cuentan en `stepCount` y `configHistory`, de modo que insistir en una acción prohibida dispara `HALT_LOOP`.
4. **Cinta semi-infinita vs bidireccional:**
   - *Por defecto:* semi-infinita (`head >= 0`) con clamp en `0`.

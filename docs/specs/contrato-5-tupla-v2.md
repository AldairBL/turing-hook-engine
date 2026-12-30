# Contrato de la 5-Tupla v2: Turing Hook Engine

**Versión:** 2.0 (revisada tras la auditoría de [Dictamen.md](../../research/estudio-2026-12-28/contrato/Dictamen.md) y [Estudio.md](../../research/estudio-2026-12-28/Estudio.md))  
**Ámbito:** Núcleo determinista puro (`src/core/`) de **Turing Hook Engine**.

> **Restricción del núcleo:** Todo lo especificado en este contrato opera en `src/core/` con **cero dependencias externas y cero I/O** (funciones puras deterministas). La medición de artefactos reales (ej. `git write-tree`), la correlación de llamadas con el cliente y la persistencia atómica viven fuera del núcleo.

---

## 1. Arquitectura en Tres Niveles

La versión 1 mezclaba en una sola función el avance de la máquina de trabajo, el control de presupuesto/bucles y la suposición de que autorizar una herramienta equivalía a que el efecto ocurrió en el mundo. La versión 2 separa explícitamente **tres niveles**:

| Nivel | Responsabilidad | Qué gobierna la decisión |
|---|---|---|
| **1. Máquina de trabajo** | 5-tupla $(Q, \Gamma, \delta, q_0, F)$ parametrizada por $\Sigma_{\text{hook}}$ + registros de intento/recibo | Fase actual, símbolo bajo el cabezal, intento pendiente y vigencia del recibo. |
| **2. Supervisor de ejecución** | Presupuesto de solicitudes nuevas, detección de repeticiones y menú ejecutable | `requestsUsed / maxRequests`, historial de repeticiones separado por disposición y política `WARN \| REVIEW \| HALT`. |
| **3. Correspondencia con el mundo** *(fuera de `src/core/`)* | Medición independiente del candidato y asociación fiable `pre` ↔ `post` | `sessionId`, `attemptId`, `target` (`artifactId`, `scopeId`), desenlace observado (`ok \| fail \| unknown`) y conciliación ante caídas. |

---

## 2. Definición Formal: $(Q, \Gamma, \delta, q_0, F)$ + Registros de Evidencia

### 2.1 $Q$ — Conjunto finito de estados de control
Estados finitos que distinguen explícitamente entre estados **estables** (ej. `IDLE`, `CONTEXT_READ`, `EDITING`, `VERIFIED`), estados **en curso** con un intento pendiente (ej. `READING`, `TESTING`, `COMMITTING`) y estados de **parada o revisión** ($F$).

- Cada estado es un `StateId` (string no vacío, sin espacios en los extremos).
- **Tokens reservados prohibidos en $Q$:** `'*'` y `'$KEEP'`.

### 2.2 $\Gamma$ — Alfabeto de cinta
Conjunto finito de símbolos simbólicos que la máquina puede leer y escribir sobre la cinta semi-infinita (`head >= 0`).

- Debe incluir explícitamente `BLANK_SYMBOL = "_"`.
- **Tokens reservados prohibidos en $\Gamma$:** `'*'` y `'$KEEP'`.
- **Rol acotado de la cinta:** la cinta conserva memoria simbólica de trabajo (ej. `CTX_OK`, `DIRTY`, `TEST_PASS`, `TEST_FAIL`) útil para guardas de transición y para diferenciar configuraciones en el detector de repeticiones. La identidad verificable del artefacto (`artifactId`, `scopeId`) **no** se codifica como strings arbitrarios en $\Gamma$, sino en el registro tipado `EvidenceReceipt`. El historial de auditoría se persiste aparte del estado operativo.

### 2.3 $\Sigma_{\text{hook}}$ — Eventos discriminados (`PreHookEvent` | `PostHookEvent`)
El alfabeto de eventos entra al núcleo como parámetro tipado mediante **uniones discriminadas**:

- **`PreHookEvent`** (`phase: 'pre'`):
  - `sessionId`, `attemptId`: identifican de forma inequívoca la sesión y la llamada.
  - `action`: `ActionSymbol` normalizado por el adaptador (ej. `READ_FILE`, `EDIT_FILE`, `RUN_TESTS`, `GIT_COMMIT`).
  - `target?`: `ArtifactTarget` medido por el verificador externo antes de ejecutar (ej. `{ artifactId: gitWriteTreeHash, scopeId: suiteId }`).
  - `fingerprint`: huella determinista de argumentos normalizados.
  - **No admite `outcome`.**
- **`PostHookEvent`** (`phase: 'post'`):
  - `sessionId`, `attemptId`, `action`, `fingerprint`.
  - `outcome`: `'ok' | 'fail' | 'unknown'` (obligatorio; `'unknown'` representa resultado incierto, timeout o fallo de observación).
  - `observedTarget?`: `ArtifactTarget | null` medido independientemente tras ejecutarse la herramienta (ej. árbol realmente registrado en `HEAD` tras `GIT_COMMIT`, o árbol realmente probado en `RUN_TESTS`).

### 2.4 $\delta$ — Función de transición determinista

$$\delta: Q \times \Sigma_{\text{hook}} \times (\Gamma \cup \{*\}) \;\rightharpoonup\; (Q \cup \{\text{\$KEEP}\}) \times (\Gamma \cup \{\text{KEEP}\}) \times \{L, R, S\} \times \text{Effects}$$

Cada regla es una unión discriminada por fase (`PreTransitionRule` | `PostTransitionRule`):

- **Regla `pre`:**
  - Nunca lleva `outcome`.
  - Puede exigir `requireValidReceipt: true` (el recibo vigente debe existir y coincidir exactamente con `event.target`).
  - Puede declarar `opensAttempt: true` (valor por defecto: `true`) para registrar el intento en `snapshot.pendingAttempt` y bloquear nuevas solicitudes concurrentes hasta recibir su `post`.
  - Puede declarar `invalidatesReceipt: true` (ej. al iniciar una edición).
  - **Regla de oro:** una transición `pre` **no puede** declarar un estado en $F_{\text{accept}}$ para acciones con efecto externo; el cierre exitoso ocurre únicamente en `post` tras confirmar el efecto.
- **Regla `post`:**
  - Aplica **solo** cuando el evento coincide con `snapshot.pendingAttempt` (`sessionId`, `attemptId`, `action`). Si no coincide, el núcleo retorna `IGNORE` sin modificar estado ni cinta.
  - `outcome?: 'ok' | 'fail' | 'unknown'` (si se omite, cubre los tres desenlaces).
  - Puede exigir `requireObservedMatch: true` (comprueba `observedTarget === pendingAttempt.target`; si no coincide cuando `outcome === 'ok'`, deriva a `haltStates.onUncertainOutcome` o a una rama explícita de fallo/revisión).
  - Puede declarar `producesReceipt: true` (guarda `receipt = pendingAttempt.target` solo si `outcome === 'ok'` y el objeto observado coincide) o `invalidatesReceipt: true`.
- **Auto-transición con comodín:** `to` acepta `'$KEEP'` para conservar el estado actual cuando `from: '*'`.

### 2.5 $q_0$ — Estado inicial
- $q_0 \in Q$.
- Por defecto $q_0 \notin F$ (solo puede pertenecer a $F_{\text{accept}}$ si la definición declara explícitamente `allowTerminalInitialState: true`).
- Configuración inicial:
  ```ts
  {
    definitionId,
    sessionId,
    state: q0,
    tape: [{ symbol: BLANK_SYMBOL }],
    head: 0,
    requestsUsed: 0,
    pendingAttempt: null,
    receipt: null,
    repeatHistory: []
  }
  ```

### 2.6 $F$ — Estados terminales y de conciliación ($F = F_{\text{accept}} \cup F_{\text{reject}} \cup F_{\text{review}}$)
Partición en **tres conjuntos disjuntos dos a dos** (todos subconjuntos de $Q$):

- **$F_{\text{accept}}$:** cierre exitoso confirmado tras observar el efecto real (ej. `DONE`). Bloquea nuevas mutaciones hasta iniciar una nueva sesión (`turing reset`).
- **$F_{\text{reject}}$:** parada dura por violación o agotamiento de presupuesto / bucle configurado como bloqueo (ej. `HALT_MAX_REQUESTS`, `HALT_LOOP`).
- **$F_{\text{review}}$:** pausa segura para conciliación humana (ej. `REVIEW`) cuando un `post` reporta `outcome: 'unknown'`, el efecto observado no coincide con el candidato aprobado, o una política de repetición solicita revisión humana.

---

## 3. Precedencia y Validación Determinista en Tiempo de Carga

Para eliminar cualquier ambigüedad sintáctica o dependencia del orden del arreglo `transitions`, `validateDefinition(def)` ejecuta las siguientes comprobaciones **al cargar la máquina** (fallo rápido):

1. **Conjuntos válidos y sin tokens reservados:**
   - $Q$ no vacío, sin duplicados; ningún elemento es `'*'` ni `'$KEEP'`.
   - $\Gamma$ contiene `BLANK_SYMBOL`, sin duplicados; ningún elemento es `'*'` ni `'$KEEP'`.
   - $F_{\text{accept}}$, $F_{\text{reject}}$ y $F_{\text{review}}$ son subconjuntos de $Q$, sin duplicados y **disjuntos dos a dos**.
   - $q_0 \in Q$, $q_0 \notin F_{\text{reject}}$, $q_0 \notin F_{\text{review}}$ (y $q_0 \notin F_{\text{accept}}$ salvo `allowTerminalInitialState === true`).
   - `haltStates.onLoop` $\in F_{\text{reject}} \cup F_{\text{review}}$, `haltStates.onMaxRequests` $\in F_{\text{reject}}$, `haltStates.onUncertainOutcome` $\in F_{\text{review}}$.
2. **Límites bien formados:**
   - `limits.maxRequests` es entero seguro finito $\ge 1$.
   - `limits.repeatThreshold` es entero seguro finito $\ge 2$ (número total de ocurrencias idénticas necesarias para activar `limits.repeatPolicy`, eliminando la ambigüedad de `1`).
   - `limits.repeatPolicy` $\in \{\text{'WARN'}, \text{'REVIEW'}, \text{'HALT'}\}$.
3. **Validez de cada regla $r \in \delta$:**
   - `r.from` $\in Q \cup \{\text{'*'}\}$ y `r.from` $\notin F$.
   - `r.to` $\in Q \cup \{\text{'\$KEEP'}\}$. Si `r.from === '*'` y se desea conservar fase, usar `to: '$KEEP'`.
   - `r.read` $\in \Gamma \cup \{\text{'*'}\}$; si `r.write` está definido, `r.write` $\in \Gamma$.
   - Si `r.phase === 'pre'`, no puede tener `outcome`, `requireObservedMatch` ni `producesReceipt`.
   - Si `r.phase === 'pre'` y `r.opensAttempt !== false`, `r.to` **no puede** pertenecer a $F_{\text{accept}}$.
   - Unicidad de clave sintáctica `(from, phase, on, outcome ?? '*', read)`.
4. **Resolución y detección de empates (sin depender del orden):**
   Para cada estado no terminal $q \in Q \setminus F$, cada símbolo $\gamma \in \Gamma$, cada acción declarada $a$, y cada forma de evento (`pre` y `post` con `ok | fail | unknown`):
   - Se filtran las reglas aplicables.
   - **Prioridad 1 (`read`):** si alguna regla coincide con `read === γ` (exacto), se descartan las de `read === '*'`.
   - **Prioridad 2 (especificidad estricta):** entre las restantes, $r_1$ domina a $r_2$ si cubre un subconjunto estricto de los casos de $r_2$ en `(from, outcome)` (es decir, $r_1$ es al menos igual de específica en ambas dimensiones y estrictamente más específica en al menos una).
   - **Rechazo de incomparables:** si sobreviven $\ge 2$ reglas máximas incomparables (ej. `(from: 'TESTING', outcome: undefined)` vs `(from: '*', outcome: 'ok')`), **`validateDefinition` lanza un error de ambigüedad** indicando `(state, phase, action, outcome, readSymbol, ruleIds)`.
5. **Validación del estado restaurado (`validateSnapshot`):**
   - Comprueba `definitionId` coincidente, `sessionId` no vacío, `state` $\in Q$, `tape.length >= 1`, `0 <= head < tape.length`, todos los símbolos de `tape` en $\Gamma$, `requestsUsed >= 0` entero seguro, y consistencia de `pendingAttempt` (si existe, su `sessionId === snapshot.sessionId`).

---

## 4. Semántica de Evaluación

### 4.1 Cinta semi-infinita (`head >= 0`)
- Al mover `'R'` en `head === tape.length - 1`, se añade `{ symbol: BLANK_SYMBOL }`.
- Al mover `'L'` en `head === 0`, el cabezal permanece en `0`.

### 4.2 Evaluación de `PreHookEvent` (autorizar o denegar)
1. **Estado terminal o en revisión:**
   - Si `state` $\in F_{\text{reject}}$ $\rightarrow$ `HALT_REJECT` (`policyReason: 'terminal_reject'`).
   - Si `state` $\in F_{\text{accept}}$ $\rightarrow$ `HALT_ACCEPT` (`policyReason: 'terminal_accept'`).
   - Si `state` $\in F_{\text{review}}$ $\rightarrow$ `NEEDS_REVIEW` (`policyReason: 'needs_review'`).
2. **Presupuesto de solicitudes nuevas (`maxRequests`):**
   - Si `requestsUsed >= limits.maxRequests` $\rightarrow$ transiciona a `haltStates.onMaxRequests` y retorna `HALT_REJECT` (`policyReason: 'budget_exhausted'`, `executableActions: []`).
3. **Verificación de intento pendiente e identidad:**
   - Si `pendingAttempt !== null` $\rightarrow$ `DENY` (`policyReason: 'pending_attempt'`, `executableActions: []`), incrementa `requestsUsed`.
   - Si `event.sessionId !== snapshot.sessionId` o `event.attemptId` está vacío $\rightarrow$ `DENY` (`policyReason: 'invalid_identity'`), incrementa `requestsUsed`.
4. **Búsqueda en $\delta$:**
   - Si no existe regla $\rightarrow$ `DENY` (`policyReason: 'out_of_order'`), incrementa `requestsUsed`, conserva `state`/`tape`/`head` y evalúa el detector de repeticiones con etiqueta `'DENY'`.
   - Si la regla tiene `requireValidReceipt: true`:
     - Comprueba que `event.target` exista, que `snapshot.receipt` exista y que `receipt.artifactId === target.artifactId && receipt.scopeId === target.scopeId`.
     - Si **no** coincide $\rightarrow$ `DENY` (`policyReason: 'stale_receipt'`), incrementa `requestsUsed`, invalida `receipt = null` y (si la regla define `onStaleReceiptState`) vuelve a ese estado (ej. `EDITING`).
5. **Aplicación de la regla `pre`:**
   - Incrementa `requestsUsed` en `1`.
   - Aplica `write`, `move`, `nextState = rule.to === '$KEEP' ? snapshot.state : rule.to`.
   - Si `rule.invalidatesReceipt` $\rightarrow$ `receipt = null`.
   - Si `rule.opensAttempt !== false` $\rightarrow$ `pendingAttempt = { sessionId, attemptId, action, target, fingerprint }`.
   - Evalúa el detector de repeticiones con etiqueta `'PERMIT'`.

### 4.3 Evaluación de `PostHookEvent` (observar y confirmar)
1. **Nunca está bloqueado por `maxRequests`:**
   - Un `post` **no** consume `requestsUsed` ni se rechaza si el último `pre` agotó el presupuesto; siempre puede cerrar un intento ya iniciado.
2. **Correlación obligatoria de intento:**
   - Si `pendingAttempt === null` o difiere en `sessionId`, `attemptId` o `action` $\rightarrow$ retorna **`IGNORE`** (`policyReason: 'unmatched_post'`), sin mutar estado, cinta ni recibo.
3. **Resultado incierto (`outcome === 'unknown'`):**
   - Cierra `pendingAttempt = null`. Si no hay una regla `post` específica para `'unknown'`, transiciona a `haltStates.onUncertainOutcome` (`NEEDS_REVIEW`, `policyReason: 'uncertain_outcome'`) e invalida `receipt = null`.
4. **Búsqueda y aplicación de regla `post`:**
   - Cierra `pendingAttempt = null`.
   - Si la regla exige `requireObservedMatch: true` y (`event.observedTarget == null` o no coincide con `pendingAttempt.target`):
     - No produce recibo; transiciona a `rule.onMismatchState ?? haltStates.onUncertainOutcome` (`NEEDS_REVIEW` si cae en $F_{\text{review}}$, o `RECORD` si vuelve a `EDITING`).
   - Si coincide (o no exige match): aplica `write`, `move`, `nextState`, y actualiza `receipt` según `producesReceipt` / `invalidatesReceipt`.
   - Retorna `HALT_ACCEPT` si `nextState ∈ F_accept`, `HALT_REJECT` si `∈ F_reject`, `NEEDS_REVIEW` si `∈ F_review`, o `RECORD` en otro caso.

### 4.4 Detector de repeticiones (sin mezclar `PERMIT` y `DENY`)
La clave de repetición distingue explícitamente la **disposición** para evitar que una acción permitida seguida de una denegada con igual configuración se sumen como si fueran el mismo evento:

$$\text{repeatKey} = \text{serialize}(\text{dispositionClass},\; \text{state},\; \text{head},\; \text{tapeSymbols},\; \text{action},\; \text{outcome},\; \text{fingerprint})$$

Donde `dispositionClass ∈ {'PERMIT', 'DENY', 'RECORD'}`.

- Cuando `count(repeatKey)` (incluyendo la ocurrencia actual) alcanza `limits.repeatThreshold` ($\ge 2$):
  - Si `limits.repeatPolicy === 'WARN'`: **no bloquea** la transición, emite `warning: { code: 'repeat_detected', count, threshold }` para solicitar verificación de progreso.
  - Si `limits.repeatPolicy === 'REVIEW'`: deriva a `haltStates.onLoop` ($\in F_{\text{review}}$) con `NEEDS_REVIEW`.
  - Si `limits.repeatPolicy === 'HALT'`: deriva a `haltStates.onLoop` ($\in F_{\text{reject}}$) con `HALT_REJECT`.
- Las reglas pueden marcar `exemptFromRepeatDetector: true` para operaciones de sondeo/espera legítimas (`POLL_STATUS`), quedando siempre acotadas por `maxRequests`.

### 4.5 Menú estructural vs acciones ejecutables
En cada resultado, el núcleo calcula dos listas separadas:
- `structuralAllowedActions`: acciones `pre` válidas según $\delta$ para `(snapshot.state, tape[head].symbol)`.
- `executableActions`:
  - `[]` si `state ∈ F`, `pendingAttempt !== null`, o `requestsUsed >= limits.maxRequests`.
  - En caso contrario, igual a `structuralAllowedActions`.

---

## 5. Contrato de Tipos TypeScript (`src/core/types.ts`)

```ts
export type StateId = string;
export type TapeSymbol = string;
export type ActionSymbol = string;

export const BLANK_SYMBOL: TapeSymbol = '_';
export const WILDCARD_SYMBOL = '*' as const;
export const KEEP_STATE = '$KEEP' as const;

export type HeadMove = 'L' | 'R' | 'S';
export type ToolOutcome = 'ok' | 'fail' | 'unknown';
export type RepeatPolicy = 'WARN' | 'REVIEW' | 'HALT';

/** Identidad verificable del candidato y criterio (medidos fuera del núcleo) */
export interface ArtifactTarget {
  readonly artifactId: string; // Ej. hash de `git write-tree`
  readonly scopeId: string;    // Ej. identificador de suite + versión/config
}

/** Evento de entrada discriminado por fase */
export interface PreHookEvent {
  readonly phase: 'pre';
  readonly sessionId: string;
  readonly attemptId: string;
  readonly action: ActionSymbol;
  readonly fingerprint: string;
  readonly target?: ArtifactTarget;
  readonly outcome?: never;
  readonly observedTarget?: never;
}

export interface PostHookEvent {
  readonly phase: 'post';
  readonly sessionId: string;
  readonly attemptId: string;
  readonly action: ActionSymbol;
  readonly fingerprint: string;
  readonly outcome: ToolOutcome;
  readonly observedTarget?: ArtifactTarget | null;
  readonly target?: never;
}

export type HookEvent = PreHookEvent | PostHookEvent;

/** Celda de la cinta simbólica */
export interface TapeCell {
  readonly symbol: TapeSymbol;
}

/** Regla de transición discriminada por fase */
interface BaseTransitionRule {
  readonly id: string;
  readonly from: StateId | typeof WILDCARD_SYMBOL;
  readonly on: ActionSymbol;
  readonly read: TapeSymbol | typeof WILDCARD_SYMBOL;
  readonly to: StateId | typeof KEEP_STATE;
  readonly write?: TapeSymbol;
  readonly move: HeadMove;
  readonly invalidatesReceipt?: boolean;
  readonly exemptFromRepeatDetector?: boolean;
  readonly description?: string;
}

export interface PreTransitionRule extends BaseTransitionRule {
  readonly phase: 'pre';
  readonly outcome?: never;
  /** Por defecto true: registra pendingAttempt hasta recibir post */
  readonly opensAttempt?: boolean;
  /** Exige recibo vigente coincidente con event.target */
  readonly requireValidReceipt?: boolean;
  /** Estado al que volver si el recibo es obsoleto (ej. 'EDITING') */
  readonly onStaleReceiptState?: StateId;
}

export interface PostTransitionRule extends BaseTransitionRule {
  readonly phase: 'post';
  /** Si se omite, aplica a 'ok', 'fail' y 'unknown' */
  readonly outcome?: ToolOutcome;
  /** Exige que observedTarget coincida con pendingAttempt.target */
  readonly requireObservedMatch?: boolean;
  /** Estado destino si observedTarget no coincide (por defecto onUncertainOutcome) */
  readonly onMismatchState?: StateId;
  /** Si true y outcome === 'ok' (y match válido), guarda pendingAttempt.target como recibo */
  readonly producesReceipt?: boolean;
}

export type TransitionRule = PreTransitionRule | PostTransitionRule;

/** Definición formal de la 5-tupla v2 */
export interface TuringMachineDefinition {
  readonly id: string;
  readonly version: string;
  readonly states: readonly StateId[];             // Q
  readonly tapeAlphabet: readonly TapeSymbol[];    // Γ (incluye BLANK_SYMBOL)
  readonly transitions: readonly TransitionRule[]; // δ
  readonly initialState: StateId;                  // q0 ∈ Q
  readonly acceptStates: readonly StateId[];       // F_accept ⊆ Q
  readonly rejectStates: readonly StateId[];       // F_reject ⊆ Q
  readonly reviewStates: readonly StateId[];       // F_review ⊆ Q
  readonly allowTerminalInitialState?: boolean;
  readonly haltStates: {
    readonly onLoop: StateId;                      // ∈ F_reject ∪ F_review
    readonly onMaxRequests: StateId;               // ∈ F_reject
    readonly onUncertainOutcome: StateId;          // ∈ F_review
  };
  readonly limits: {
    readonly maxRequests: number;                  // Entero >= 1 (solo cuenta pre)
    readonly repeatThreshold: number;              // Entero >= 2 (ocurrencias iguales)
    readonly repeatPolicy: RepeatPolicy;
  };
}

/** Intento en curso pendiente de confirmación en post */
export interface PendingAttempt {
  readonly sessionId: string;
  readonly attemptId: string;
  readonly action: ActionSymbol;
  readonly fingerprint: string;
  readonly target?: ArtifactTarget;
}

/** Estado operativo persistido en .turing/state.json */
export interface MachineSnapshot {
  readonly definitionId: string;
  readonly sessionId: string;
  readonly state: StateId;
  readonly tape: readonly TapeCell[];
  readonly head: number;
  readonly requestsUsed: number;
  readonly pendingAttempt: PendingAttempt | null;
  readonly receipt: ArtifactTarget | null;
  readonly repeatHistory: readonly string[];
}

export type Disposition =
  | 'PERMIT'
  | 'DENY'
  | 'RECORD'
  | 'IGNORE'
  | 'HALT_ACCEPT'
  | 'HALT_REJECT'
  | 'NEEDS_REVIEW';

export type PolicyReason =
  | 'rule_matched'
  | 'out_of_order'
  | 'stale_receipt'
  | 'pending_attempt'
  | 'invalid_identity'
  | 'budget_exhausted'
  | 'repeat_limit_reached'
  | 'uncertain_outcome'
  | 'observed_target_mismatch'
  | 'unmatched_post'
  | 'terminal_accept'
  | 'terminal_reject'
  | 'needs_review';

export interface StepWarning {
  readonly code: 'repeat_detected';
  readonly count: number;
  readonly threshold: number;
}

/** Respuesta estructurada que separa hechos, decisión y opciones */
export interface StepResult {
  readonly disposition: Disposition;
  readonly policyReason: PolicyReason;
  readonly previousState: StateId;
  readonly nextState: StateId;
  readonly snapshot: MachineSnapshot;
  readonly observed: {
    readonly phase: HookEvent['phase'];
    readonly action: ActionSymbol;
    readonly tapeSymbolBefore: TapeSymbol;
    readonly tapeSymbolAfter: TapeSymbol;
    readonly stateChanged: boolean;
    readonly receiptValidForTarget?: boolean;
  };
  readonly warning?: StepWarning;
  /** Acciones válidas según δ para (nextState, tape[head]) */
  readonly structuralAllowedActions: readonly ActionSymbol[];
  /** Acciones realmente invocables ahora (considerando presupuesto y pendingAttempt) */
  readonly executableActions: readonly ActionSymbol[];
  /** Presente cuando el estado requiere intervención/conciliación humana */
  readonly humanReviewRequired: boolean;
}
```

---

## 6. Ejemplo Corregido (`code-refactor` v2)

- **$Q$:** `["IDLE", "READING", "CONTEXT_READ", "EDITING", "TESTING", "VERIFIED", "COMMITTING", "DONE", "REVIEW", "HALT_LOOP", "HALT_MAX_REQUESTS"]`
- **$\Gamma$:** `["_", "CTX_OK", "DIRTY", "TEST_PASS", "TEST_FAIL"]`
- **$q_0$:** `"IDLE"`
- **$F_{\text{accept}}$:** `["DONE"]`
- **$F_{\text{reject}}$:** `["HALT_LOOP", "HALT_MAX_REQUESTS"]`
- **$F_{\text{review}}$:** `["REVIEW"]`

Tabla completa de $\delta$ (libre de ambigüedades y con cierre exclusivamente en `post`):

| `id` | `from` | `phase` | `on` | `outcome` | `read` | Guarda / Efecto | `to` | `write` | `move` |
|---|---|---|---|---|---|---|---|---|---|
| `r1` | `IDLE` | `pre` | `READ_FILE` | — | `*` | `opensAttempt: true` | `READING` | *(keep)* | `S` |
| `r2` | `READING` | `post` | `READ_FILE` | `ok` | `*` | — | `CONTEXT_READ` | `CTX_OK` | `S` |
| `r3` | `READING` | `post` | `READ_FILE` | `fail` | `*` | — | `IDLE` | *(keep)* | `S` |
| `r4` | `CONTEXT_READ` | `pre` | `EDIT_FILE` | — | `CTX_OK` | `invalidatesReceipt: true` | `EDITING` | `DIRTY` | `R` |
| `r5` | `EDITING` | `pre` | `EDIT_FILE` | — | `*` | `invalidatesReceipt: true` | `EDITING` | `DIRTY` | `S` |
| `r6` | `VERIFIED` | `pre` | `EDIT_FILE` | — | `*` | `invalidatesReceipt: true` | `EDITING` | `DIRTY` | `S` |
| `r7` | `EDITING` | `post` | `EDIT_FILE` | `ok` | `*` | — | `EDITING` | `DIRTY` | `S` |
| `r8` | `EDITING` | `post` | `EDIT_FILE` | `fail` | `*` | — | `EDITING` | *(keep)* | `S` |
| `r9` | `EDITING` | `pre` | `RUN_TESTS` | — | `*` | `invalidatesReceipt: true` | `TESTING` | *(keep)* | `S` |
| `r10` | `VERIFIED` | `pre` | `RUN_TESTS` | — | `*` | `invalidatesReceipt: true` | `TESTING` | *(keep)* | `S` |
| `r11` | `TESTING` | `post` | `RUN_TESTS` | `ok` | `*` | `requireObservedMatch: true`, `producesReceipt: true`, `onMismatchState: 'EDITING'` | `VERIFIED` | `TEST_PASS` | `S` |
| `r12` | `TESTING` | `post` | `RUN_TESTS` | `fail` | `*` | `invalidatesReceipt: true` | `EDITING` | `TEST_FAIL` | `S` |
| `r13` | `VERIFIED` | `pre` | `GIT_COMMIT` | — | `TEST_PASS` | `requireValidReceipt: true`, `onStaleReceiptState: 'EDITING'` | `COMMITTING` | *(keep)* | `S` |
| `r14` | `COMMITTING` | `post` | `GIT_COMMIT` | `ok` | `*` | `requireObservedMatch: true`, `onMismatchState: 'REVIEW'` | `DONE` | *(keep)* | `S` |
| `r15` | `COMMITTING` | `post` | `GIT_COMMIT` | `fail` | `*` | `invalidatesReceipt: true` | `EDITING` | *(keep)* | `S` |

*(Cualquier `post` con `outcome: 'unknown'` en `READING`, `EDITING`, `TESTING` o `COMMITTING` deriva automáticamente a `REVIEW` por la regla §4.3.3. Lecturas adicionales en fases posteriores pueden habilitarse añadiendo una regla `from: '*', phase: 'pre', on: 'READ_FILE', to: '$KEEP', opensAttempt: false` sin ambigüedad respecto a `IDLE`, o declarando filas explícitas para `CONTEXT_READ`/`EDITING`/`VERIFIED`.)*

---

## 7. Trazabilidad de Cambios (v1 → v2)

| Hallazgo en `Dictamen.md` / `Estudio.md` | Resolución en v2 |
|---|---|
| `pre(GIT_COMMIT) -> DONE` dejaba `DONE` aunque Git rechazara el commit | Prohibido entrar a $F_{\text{accept}}$ en `pre` con efecto externo; añadido `COMMITTING` y cierre solo en `post` confirmado (§2.4, §6). |
| `pre(READ_FILE) -> CONTEXT_READ` marcaba `CTX_OK` antes de confirmar lectura | Separado en `READING` (`pre`) y confirmación `CONTEXT_READ` + `CTX_OK` (`post ok`) (§6). |
| Edición externa o cambio de suite pasaba si el monitor solo observaba eventos | Añadido `ArtifactTarget` (`artifactId`, `scopeId`) y `EvidenceReceipt` verificado en `pre(GIT_COMMIT)` y confirmado en `post` (§2.3, §4.2, §4.3). |
| Resultado tardío o de otra llamada podía adjudicarse al intento actual | Añadidos `sessionId`, `attemptId` y `pendingAttempt`; un `post` sin correspondencia retorna `IGNORE` (§4.3.2). |
| `maxSteps` bloqueaba el `post` del último `pre` aprobado | `maxRequests` aplica únicamente a solicitudes `pre`; `post` nunca se bloquea por presupuesto (§4.2, §4.3.1). |
| Empate no resuelto entre `from: '*'` + `outcome: 'ok'` y `from: q` + `outcome: undefined` | Validación exhaustiva en tiempo de carga que exige dominancia estricta y rechaza reglas incomparables (§3.4). |
| Tipos TS admitían `pre` con `outcome` y `post` sin `outcome`, y no reservaban `'*'` | Uniones discriminadas `PreHookEvent`/`PostHookEvent` y `PreTransitionRule`/`PostTransitionRule`; tokens `'*'` y `'$KEEP'` reservados (§3.1, §5). |
| Mezcla de `ALLOW` y `DENY` en `configHistory` disparaba `HALT_LOOP` en el primer rechazo | `repeatKey` incluye `dispositionClass` (`PERMIT \| DENY \| RECORD`) y `repeatThreshold >= 2` (§4.4). |
| Repeticiones ocurren en tareas resueltas (31% en SWE-bench Lite) y esperas legítimas | Política graduada `WARN \| REVIEW \| HALT` y flag `exemptFromRepeatDetector` para sondeos (§4.4). |
| Mensajes mezclaban hechos, decisión y recomendación (induciendo obediencia a reglas erróneas) | `StepResult` separa `observed`, `disposition`, `policyReason`, `structuralAllowedActions`, `executableActions` y `humanReviewRequired` (§4.5, §5). |

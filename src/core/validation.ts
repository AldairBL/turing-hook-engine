// Validación determinista en tiempo de carga (validateDefinition), validación de snapshots
// (validateSnapshot) y resolución estricta de transiciones (selectRule).
import {
  BLANK_SYMBOL,
  CoreValidationError,
  KEEP_STATE,
  WILDCARD_SYMBOL,
  type ActionSymbol,
  type ArtifactTarget,
  type CoreErrorCode,
  type MachineSnapshot,
  type StateId,
  type TapeSymbol,
  type ToolOutcome,
  type TransitionRule,
  type TuringMachineDefinition,
} from './types.js';

const RESERVED_TOKENS = new Set<string>([WILDCARD_SYMBOL, KEEP_STATE]);

export function requireCond(
  cond: boolean,
  message: string,
  code: CoreErrorCode = 'INVALID_DEFINITION'
): asserts cond {
  if (!cond) {
    throw new CoreValidationError(code, message);
  }
}

export function isNonEmptyTrimmed(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function validateStringSet(
  items: readonly string[],
  label: string,
  forbidReserved: boolean
): Set<string> {
  requireCond(Array.isArray(items), `${label}: debe ser un arreglo`);
  const seen = new Set<string>();
  for (const item of items) {
    requireCond(isNonEmptyTrimmed(item), `${label}: elemento inválido`);
    if (forbidReserved) {
      requireCond(!RESERVED_TOKENS.has(item), `${label}: token reservado prohibido (${item})`);
    }
    requireCond(!seen.has(item), `${label}: duplicado (${item})`);
    seen.add(item);
  }
  return seen;
}

function validateArtifactTarget(target: ArtifactTarget, label: string, code: CoreErrorCode): void {
  requireCond(
    typeof target === 'object' && target !== null,
    `${label}: debe ser un objeto ArtifactTarget`,
    code
  );
  requireCond(
    isNonEmptyTrimmed(target.artifactId),
    `${label}.artifactId inválido`,
    code
  );
  requireCond(
    isNonEmptyTrimmed(target.scopeId),
    `${label}.scopeId inválido`,
    code
  );
}

export function isTerminalState(def: TuringMachineDefinition, state: StateId): boolean {
  return (
    def.acceptStates.includes(state) ||
    def.rejectStates.includes(state) ||
    def.reviewStates.includes(state)
  );
}

export function targetsMatch(
  a: ArtifactTarget | null | undefined,
  b: ArtifactTarget | null | undefined
): boolean {
  if (!a || !b) return false;
  if (!isNonEmptyTrimmed(a.artifactId) || !isNonEmptyTrimmed(a.scopeId)) return false;
  if (!isNonEmptyTrimmed(b.artifactId) || !isNonEmptyTrimmed(b.scopeId)) return false;
  return a.artifactId === b.artifactId && a.scopeId === b.scopeId;
}

export function ruleMatches(
  rule: TransitionRule,
  state: StateId,
  sym: TapeSymbol,
  phase: 'pre' | 'post',
  action: ActionSymbol,
  outcome?: ToolOutcome
): boolean {
  if (rule.phase !== phase) return false;
  if (rule.on !== action) return false;
  if (rule.from !== state && rule.from !== WILDCARD_SYMBOL) return false;
  if (rule.read !== sym && rule.read !== WILDCARD_SYMBOL) return false;
  if (rule.phase === 'post' && rule.outcome !== undefined && rule.outcome !== outcome) {
    return false;
  }
  return true;
}

export function ruleDominates(a: TransitionRule, b: TransitionRule): boolean {
  const fromAtLeast = a.from === b.from || b.from === WILDCARD_SYMBOL;
  const aOut = a.phase === 'post' ? a.outcome : undefined;
  const bOut = b.phase === 'post' ? b.outcome : undefined;
  const outAtLeast = aOut === bOut || bOut === undefined;
  const strictlyMoreSpecific = a.from !== b.from || aOut !== bOut;
  return fromAtLeast && outAtLeast && strictlyMoreSpecific;
}

export function selectRule(
  def: TuringMachineDefinition,
  state: StateId,
  sym: TapeSymbol,
  phase: 'pre' | 'post',
  action: ActionSymbol,
  outcome?: ToolOutcome
): TransitionRule | undefined {
  let candidates = def.transitions.filter((r) =>
    ruleMatches(r, state, sym, phase, action, outcome)
  );
  if (candidates.length <= 1) return candidates[0];

  // Prioridad 1: lectura exacta sobre comodín '*'
  if (candidates.some((r) => r.read === sym)) {
    candidates = candidates.filter((r) => r.read === sym);
  }
  if (candidates.length <= 1) return candidates[0];

  // Prioridad 2: dominancia estricta en (from, outcome)
  const maxima = candidates.filter(
    (r) => !candidates.some((other) => other !== r && ruleDominates(other, r))
  );
  if (maxima.length === 1) return maxima[0];

  const ids = maxima.map((r) => r.id).join(', ');
  throw new CoreValidationError(
    'AMBIGUOUS_TRANSITION',
    `ambiguedad_transicion: (${state}, ${phase}, ${action}, ${outcome ?? 'none'}, ${sym}) -> [${ids}]`
  );
}

export function validateDefinition(def: TuringMachineDefinition): TuringMachineDefinition {
  requireCond(isNonEmptyTrimmed(def.id), 'definition.id inválido');
  requireCond(isNonEmptyTrimmed(def.version), 'definition.version inválido');

  const states = validateStringSet(def.states, 'states', true);
  requireCond(states.size > 0, 'states: conjunto vacío');

  const alphabet = validateStringSet(def.tapeAlphabet, 'tapeAlphabet', true);
  requireCond(alphabet.has(BLANK_SYMBOL), 'tapeAlphabet: debe incluir BLANK_SYMBOL ("_")');

  const accept = validateStringSet(def.acceptStates, 'acceptStates', true);
  const reject = validateStringSet(def.rejectStates, 'rejectStates', true);
  const review = validateStringSet(def.reviewStates, 'reviewStates', true);

  for (const s of [...accept, ...reject, ...review]) {
    requireCond(states.has(s), `estado terminal fuera de Q: ${s}`);
  }
  for (const s of accept) {
    requireCond(!reject.has(s) && !review.has(s), `conjuntos F no disjuntos: ${s}`);
  }
  for (const s of reject) {
    requireCond(!review.has(s), `conjuntos F no disjuntos: ${s}`);
  }

  requireCond(states.has(def.initialState), 'initialState fuera de Q');
  requireCond(!reject.has(def.initialState), 'initialState no puede estar en rejectStates');
  requireCond(!review.has(def.initialState), 'initialState no puede estar en reviewStates');
  if (!def.allowTerminalInitialState) {
    requireCond(!accept.has(def.initialState), 'initialState no puede estar en acceptStates');
  }

  requireCond(
    reject.has(def.haltStates.onLoop) || review.has(def.haltStates.onLoop),
    'haltStates.onLoop debe estar en rejectStates o reviewStates'
  );
  requireCond(
    reject.has(def.haltStates.onMaxRequests),
    'haltStates.onMaxRequests debe estar en rejectStates'
  );
  requireCond(
    review.has(def.haltStates.onUncertainOutcome),
    'haltStates.onUncertainOutcome debe estar en reviewStates'
  );

  requireCond(
    Number.isSafeInteger(def.limits.maxRequests) && def.limits.maxRequests >= 1,
    'limits.maxRequests debe ser entero >= 1'
  );
  requireCond(
    Number.isSafeInteger(def.limits.repeatThreshold) && def.limits.repeatThreshold >= 2,
    'limits.repeatThreshold debe ser entero >= 2'
  );
  if (def.limits.maxConsecutiveDenies !== undefined) {
    requireCond(
      Number.isSafeInteger(def.limits.maxConsecutiveDenies) &&
        def.limits.maxConsecutiveDenies >= 1,
      'limits.maxConsecutiveDenies debe ser entero >= 1'
    );
  }
  requireCond(
    def.limits.repeatPolicy === 'WARN' ||
      def.limits.repeatPolicy === 'REVIEW' ||
      def.limits.repeatPolicy === 'HALT',
    'limits.repeatPolicy inválido'
  );
  if (def.limits.repeatPolicy === 'HALT') {
    requireCond(reject.has(def.haltStates.onLoop), 'repeatPolicy=HALT requiere onLoop en rejectStates');
  }
  if (def.limits.repeatPolicy === 'REVIEW') {
    requireCond(review.has(def.haltStates.onLoop), 'repeatPolicy=REVIEW requiere onLoop en reviewStates');
  }

  const ruleIds = new Set<string>();
  const ruleKeys = new Set<string>();
  const declaredActions = new Set<string>();

  for (const r of def.transitions) {
    requireCond(isNonEmptyTrimmed(r.id) && !ruleIds.has(r.id), `rule.id inválido o duplicado: ${r.id}`);
    ruleIds.add(r.id);

    requireCond(
      r.from === WILDCARD_SYMBOL || (states.has(r.from) && !isTerminalState(def, r.from)),
      `rule.from inválido o terminal (${r.id})`
    );
    requireCond(r.to === KEEP_STATE || states.has(r.to), `rule.to fuera de Q (${r.id})`);
    requireCond(isNonEmptyTrimmed(r.on), `rule.on inválido (${r.id})`);
    declaredActions.add(r.on);

    requireCond(r.read === WILDCARD_SYMBOL || alphabet.has(r.read), `rule.read fuera de Γ (${r.id})`);
    requireCond(r.write === undefined || alphabet.has(r.write), `rule.write fuera de Γ (${r.id})`);
    requireCond(r.move === 'L' || r.move === 'R' || r.move === 'S', `rule.move inválido (${r.id})`);

    if (r.phase === 'pre') {
      requireCond((r as { outcome?: unknown }).outcome === undefined, `pre no admite outcome (${r.id})`);
      requireCond(
        (r as { requireObservedMatch?: unknown }).requireObservedMatch === undefined,
        `pre no admite requireObservedMatch (${r.id})`
      );
      requireCond(
        (r as { producesReceipt?: unknown }).producesReceipt === undefined,
        `pre no admite producesReceipt (${r.id})`
      );
      requireCond(
        (r as { completesCycle?: unknown }).completesCycle === undefined,
        `pre no admite completesCycle (${r.id})`
      );
      if (r.onStaleReceiptState !== undefined) {
        requireCond(states.has(r.onStaleReceiptState), `onStaleReceiptState fuera de Q (${r.id})`);
      }
      if (r.opensAttempt !== false && r.to !== KEEP_STATE) {
        requireCond(
          !accept.has(r.to),
          `pre con opensAttempt no puede cerrar en acceptStates (${r.id})`
        );
      }
    } else if (r.phase === 'post') {
      requireCond(
        (r as { opensAttempt?: unknown }).opensAttempt === undefined,
        `post no admite opensAttempt (${r.id})`
      );
      requireCond(
        (r as { requireValidReceipt?: unknown }).requireValidReceipt === undefined,
        `post no admite requireValidReceipt (${r.id})`
      );
      requireCond(
        (r as { onStaleReceiptState?: unknown }).onStaleReceiptState === undefined,
        `post no admite onStaleReceiptState (${r.id})`
      );
      if (r.outcome !== undefined) {
        requireCond(
          r.outcome === 'ok' || r.outcome === 'fail' || r.outcome === 'unknown',
          `post.outcome inválido (${r.id})`
        );
      }
      if (r.onMismatchState !== undefined) {
        requireCond(states.has(r.onMismatchState), `onMismatchState fuera de Q (${r.id})`);
      }
      if (r.completesCycle === true) {
        requireCond(
          r.to === def.initialState,
          `post con completesCycle=true debe apuntar a initialState (${r.id})`
        );
      }
    } else {
      throw new CoreValidationError(
        'INVALID_DEFINITION',
        `rule.phase inválido (${(r as { id?: string }).id})`
      );
    }

    const key = JSON.stringify([
      r.from,
      r.phase,
      r.on,
      r.phase === 'post' ? r.outcome ?? '*' : 'pre',
      r.read,
    ]);
    requireCond(!ruleKeys.has(key), `regla duplicada: ${r.id}`);
    ruleKeys.add(key);
  }

  // Verificación exhaustiva de determinismo en tiempo de carga (independiente del orden).
  const nonTerminalStates = def.states.filter((s) => !isTerminalState(def, s));
  for (const q of nonTerminalStates) {
    for (const sym of def.tapeAlphabet) {
      for (const action of declaredActions) {
        selectRule(def, q, sym, 'pre', action);
        for (const outcome of ['ok', 'fail', 'unknown'] as const) {
          selectRule(def, q, sym, 'post', action, outcome);
        }
      }
    }
  }

  return def;
}

export function validateSnapshot(
  def: TuringMachineDefinition,
  snapshot: MachineSnapshot
): MachineSnapshot {
  const code: CoreErrorCode = 'INVALID_SNAPSHOT';
  requireCond(snapshot.definitionId === def.id, 'snapshot.definitionId no coincide', code);
  requireCond(isNonEmptyTrimmed(snapshot.sessionId), 'snapshot.sessionId inválido', code);
  requireCond(def.states.includes(snapshot.state), 'snapshot.state fuera de Q', code);
  requireCond(Array.isArray(snapshot.tape) && snapshot.tape.length > 0, 'snapshot.tape vacía', code);
  requireCond(
    Number.isSafeInteger(snapshot.head) && snapshot.head >= 0 && snapshot.head < snapshot.tape.length,
    'snapshot.head fuera de rango',
    code
  );
  for (const cell of snapshot.tape) {
    requireCond(
      typeof cell === 'object' && cell !== null && def.tapeAlphabet.includes(cell.symbol),
      `símbolo fuera de Γ: ${String((cell as { symbol?: unknown } | undefined)?.symbol)}`,
      code
    );
  }
  requireCond(
    Number.isSafeInteger(snapshot.requestsUsed) && snapshot.requestsUsed >= 0,
    'snapshot.requestsUsed inválido',
    code
  );
  if (snapshot.pendingAttempt !== null) {
    requireCond(
      snapshot.pendingAttempt.sessionId === snapshot.sessionId,
      'pendingAttempt.sessionId inconsistente',
      code
    );
    requireCond(
      isNonEmptyTrimmed(snapshot.pendingAttempt.attemptId),
      'pendingAttempt.attemptId inválido',
      code
    );
    requireCond(
      isNonEmptyTrimmed(snapshot.pendingAttempt.action),
      'pendingAttempt.action inválido',
      code
    );
    requireCond(
      isNonEmptyTrimmed(snapshot.pendingAttempt.fingerprint),
      'pendingAttempt.fingerprint inválido',
      code
    );
    if (snapshot.pendingAttempt.target !== undefined) {
      validateArtifactTarget(snapshot.pendingAttempt.target, 'pendingAttempt.target', code);
    }
  }
  if (snapshot.receipt !== null) {
    validateArtifactTarget(snapshot.receipt, 'snapshot.receipt', code);
  }
  requireCond(
    Array.isArray(snapshot.repeatHistory) && snapshot.repeatHistory.every((x) => typeof x === 'string'),
    'snapshot.repeatHistory inválido',
    code
  );
  if (snapshot.consecutiveDenies !== undefined) {
    requireCond(
      Number.isSafeInteger(snapshot.consecutiveDenies) && snapshot.consecutiveDenies >= 0,
      'snapshot.consecutiveDenies inválido',
      code
    );
  }
  if (snapshot.cyclesCompleted !== undefined) {
    requireCond(
      Number.isSafeInteger(snapshot.cyclesCompleted) && snapshot.cyclesCompleted >= 0,
      'snapshot.cyclesCompleted inválido',
      code
    );
  }
  return snapshot;
}

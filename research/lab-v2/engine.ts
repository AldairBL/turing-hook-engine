// Implementación pura de laboratorio del Contrato de la 5-Tupla v2.
// Cero dependencias externas, cero I/O, cero acceso a reloj/red/procesos.

export type StateId = string;
export type TapeSymbol = string;
export type ActionSymbol = string;

export const BLANK_SYMBOL: TapeSymbol = '_';
export const WILDCARD_SYMBOL = '*' as const;
export const KEEP_STATE = '$KEEP' as const;

export type HeadMove = 'L' | 'R' | 'S';
export type ToolOutcome = 'ok' | 'fail' | 'unknown';
export type RepeatPolicy = 'WARN' | 'REVIEW' | 'HALT';

export interface ArtifactTarget {
  readonly artifactId: string;
  readonly scopeId: string;
}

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

export interface TapeCell {
  readonly symbol: TapeSymbol;
}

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
  readonly opensAttempt?: boolean;
  readonly requireValidReceipt?: boolean;
  readonly onStaleReceiptState?: StateId;
}

export interface PostTransitionRule extends BaseTransitionRule {
  readonly phase: 'post';
  readonly outcome?: ToolOutcome;
  readonly requireObservedMatch?: boolean;
  readonly onMismatchState?: StateId;
  readonly producesReceipt?: boolean;
}

export type TransitionRule = PreTransitionRule | PostTransitionRule;

export interface TuringMachineDefinition {
  readonly id: string;
  readonly version: string;
  readonly states: readonly StateId[];
  readonly tapeAlphabet: readonly TapeSymbol[];
  readonly transitions: readonly TransitionRule[];
  readonly initialState: StateId;
  readonly acceptStates: readonly StateId[];
  readonly rejectStates: readonly StateId[];
  readonly reviewStates: readonly StateId[];
  readonly allowTerminalInitialState?: boolean;
  readonly haltStates: {
    readonly onLoop: StateId;
    readonly onMaxRequests: StateId;
    readonly onUncertainOutcome: StateId;
  };
  readonly limits: {
    readonly maxRequests: number;
    readonly repeatThreshold: number;
    readonly repeatPolicy: RepeatPolicy;
  };
}

export interface PendingAttempt {
  readonly sessionId: string;
  readonly attemptId: string;
  readonly action: ActionSymbol;
  readonly fingerprint: string;
  readonly target?: ArtifactTarget;
}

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
  readonly structuralAllowedActions: readonly ActionSymbol[];
  readonly executableActions: readonly ActionSymbol[];
  readonly humanReviewRequired: boolean;
}

const RESERVED_TOKENS = new Set<string>([WILDCARD_SYMBOL, KEEP_STATE]);

function requireCond(cond: boolean, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

function isNonEmptyTrimmed(s: unknown): s is string {
  return typeof s === 'string' && s.length > 0 && s.trim() === s;
}

function validateStringSet(items: readonly string[], label: string, forbidReserved: boolean): Set<string> {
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

function ruleMatches(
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

function ruleDominates(a: TransitionRule, b: TransitionRule): boolean {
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
  throw new Error(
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
      if (r.outcome !== undefined) {
        requireCond(
          r.outcome === 'ok' || r.outcome === 'fail' || r.outcome === 'unknown',
          `post.outcome inválido (${r.id})`
        );
      }
      if (r.onMismatchState !== undefined) {
        requireCond(states.has(r.onMismatchState), `onMismatchState fuera de Q (${r.id})`);
      }
    } else {
      throw new Error(`rule.phase inválido (${(r as { id?: string }).id})`);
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

  // Verificación exhaustiva de determinismo en tiempo de carga (independiente del orden)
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

export function createInitialSnapshot(
  def: TuringMachineDefinition,
  sessionId: string
): MachineSnapshot {
  validateDefinition(def);
  requireCond(isNonEmptyTrimmed(sessionId), 'sessionId inválido');
  return {
    definitionId: def.id,
    sessionId,
    state: def.initialState,
    tape: [{ symbol: BLANK_SYMBOL }],
    head: 0,
    requestsUsed: 0,
    pendingAttempt: null,
    receipt: null,
    repeatHistory: [],
  };
}

export function validateSnapshot(
  def: TuringMachineDefinition,
  snapshot: MachineSnapshot
): MachineSnapshot {
  requireCond(snapshot.definitionId === def.id, 'snapshot.definitionId no coincide');
  requireCond(isNonEmptyTrimmed(snapshot.sessionId), 'snapshot.sessionId inválido');
  requireCond(def.states.includes(snapshot.state), 'snapshot.state fuera de Q');
  requireCond(Array.isArray(snapshot.tape) && snapshot.tape.length > 0, 'snapshot.tape vacía');
  requireCond(
    Number.isSafeInteger(snapshot.head) && snapshot.head >= 0 && snapshot.head < snapshot.tape.length,
    'snapshot.head fuera de rango'
  );
  for (const cell of snapshot.tape) {
    requireCond(def.tapeAlphabet.includes(cell.symbol), `símbolo fuera de Γ: ${cell.symbol}`);
  }
  requireCond(
    Number.isSafeInteger(snapshot.requestsUsed) && snapshot.requestsUsed >= 0,
    'snapshot.requestsUsed inválido'
  );
  if (snapshot.pendingAttempt !== null) {
    requireCond(
      snapshot.pendingAttempt.sessionId === snapshot.sessionId,
      'pendingAttempt.sessionId inconsistente'
    );
    requireCond(
      isNonEmptyTrimmed(snapshot.pendingAttempt.attemptId),
      'pendingAttempt.attemptId inválido'
    );
  }
  requireCond(
    Array.isArray(snapshot.repeatHistory) && snapshot.repeatHistory.every((x) => typeof x === 'string'),
    'snapshot.repeatHistory inválido'
  );
  return snapshot;
}

export function computeStructuralAllowedActions(
  def: TuringMachineDefinition,
  snapshot: MachineSnapshot
): readonly ActionSymbol[] {
  if (isTerminalState(def, snapshot.state)) return [];
  const sym = snapshot.tape[snapshot.head]!.symbol;
  const actions = new Set<ActionSymbol>();
  for (const r of def.transitions) {
    if (
      r.phase === 'pre' &&
      (r.from === snapshot.state || r.from === WILDCARD_SYMBOL) &&
      (r.read === sym || r.read === WILDCARD_SYMBOL)
    ) {
      actions.add(r.on);
    }
  }
  return Array.from(actions).sort();
}

export function computeExecutableActions(
  def: TuringMachineDefinition,
  snapshot: MachineSnapshot,
  structural?: readonly ActionSymbol[]
): readonly ActionSymbol[] {
  if (isTerminalState(def, snapshot.state)) return [];
  if (snapshot.pendingAttempt !== null) return [];
  if (snapshot.requestsUsed >= def.limits.maxRequests) return [];
  return structural ?? computeStructuralAllowedActions(def, snapshot);
}

function applyTapeMutation(
  tape: readonly TapeCell[],
  head: number,
  write: TapeSymbol | undefined,
  move: HeadMove
): { tape: readonly TapeCell[]; head: number } {
  const nextTape = tape.slice();
  if (write !== undefined) {
    nextTape[head] = { symbol: write };
  }
  const delta = move === 'R' ? 1 : move === 'L' ? -1 : 0;
  const nextHead = Math.max(0, head + delta);
  if (nextHead === nextTape.length) {
    nextTape.push({ symbol: BLANK_SYMBOL });
  }
  return { tape: nextTape, head: nextHead };
}

function buildRepeatKey(
  dispositionClass: 'PERMIT' | 'DENY' | 'RECORD',
  snapshot: MachineSnapshot,
  event: HookEvent
): string {
  return JSON.stringify([
    dispositionClass,
    snapshot.state,
    snapshot.head,
    snapshot.tape.map((c) => c.symbol),
    event.action,
    event.phase === 'post' ? event.outcome : null,
    event.fingerprint,
  ]);
}

function applyRepeatDetector(
  def: TuringMachineDefinition,
  dispositionClass: 'PERMIT' | 'DENY' | 'RECORD',
  currentDisposition: Disposition,
  currentReason: PolicyReason,
  snapshot: MachineSnapshot,
  event: HookEvent,
  exempt: boolean
): {
  disposition: Disposition;
  policyReason: PolicyReason;
  snapshot: MachineSnapshot;
  warning?: StepWarning;
} {
  if (exempt || isTerminalState(def, snapshot.state)) {
    return { disposition: currentDisposition, policyReason: currentReason, snapshot };
  }

  const key = buildRepeatKey(dispositionClass, snapshot, event);
  const nextHistory = [...snapshot.repeatHistory, key];
  const count = nextHistory.filter((k) => k === key).length;
  const updatedSnapshot: MachineSnapshot = { ...snapshot, repeatHistory: nextHistory };

  if (count < def.limits.repeatThreshold) {
    return { disposition: currentDisposition, policyReason: currentReason, snapshot: updatedSnapshot };
  }

  if (def.limits.repeatPolicy === 'WARN') {
    return {
      disposition: currentDisposition,
      policyReason: currentReason,
      snapshot: updatedSnapshot,
      warning: { code: 'repeat_detected', count, threshold: def.limits.repeatThreshold },
    };
  }

  const haltState = def.haltStates.onLoop;
  const haltedSnapshot: MachineSnapshot = {
    ...updatedSnapshot,
    state: haltState,
    pendingAttempt: null,
  };
  return {
    disposition: def.limits.repeatPolicy === 'REVIEW' ? 'NEEDS_REVIEW' : 'HALT_REJECT',
    policyReason: 'repeat_limit_reached',
    snapshot: haltedSnapshot,
  };
}

function makeResult(
  def: TuringMachineDefinition,
  previous: MachineSnapshot,
  next: MachineSnapshot,
  event: HookEvent,
  disposition: Disposition,
  policyReason: PolicyReason,
  warning?: StepWarning,
  receiptValidForTarget?: boolean
): StepResult {
  const structural = computeStructuralAllowedActions(def, next);
  const executable = computeExecutableActions(def, next, structural);
  return {
    disposition,
    policyReason,
    previousState: previous.state,
    nextState: next.state,
    snapshot: next,
    observed: {
      phase: event.phase,
      action: event.action,
      tapeSymbolBefore: previous.tape[previous.head]!.symbol,
      tapeSymbolAfter: next.tape[next.head]!.symbol,
      stateChanged: previous.state !== next.state,
      ...(receiptValidForTarget !== undefined ? { receiptValidForTarget } : {}),
    },
    ...(warning ? { warning } : {}),
    structuralAllowedActions: structural,
    executableActions: executable,
    humanReviewRequired: disposition === 'NEEDS_REVIEW' || def.reviewStates.includes(next.state),
  };
}

function evaluatePre(
  def: TuringMachineDefinition,
  snapshot: MachineSnapshot,
  event: PreHookEvent
): StepResult {
  if (def.rejectStates.includes(snapshot.state)) {
    return makeResult(def, snapshot, snapshot, event, 'HALT_REJECT', 'terminal_reject');
  }
  if (def.acceptStates.includes(snapshot.state)) {
    return makeResult(def, snapshot, snapshot, event, 'HALT_ACCEPT', 'terminal_accept');
  }
  if (def.reviewStates.includes(snapshot.state)) {
    return makeResult(def, snapshot, snapshot, event, 'NEEDS_REVIEW', 'needs_review');
  }

  // Presupuesto solo aplica a solicitudes pre
  if (snapshot.requestsUsed >= def.limits.maxRequests) {
    const halted: MachineSnapshot = {
      ...snapshot,
      state: def.haltStates.onMaxRequests,
      pendingAttempt: null,
    };
    return makeResult(def, snapshot, halted, event, 'HALT_REJECT', 'budget_exhausted');
  }

  const withRequest: MachineSnapshot = {
    ...snapshot,
    requestsUsed: snapshot.requestsUsed + 1,
  };

  if (snapshot.pendingAttempt !== null) {
    const checked = applyRepeatDetector(def, 'DENY', 'DENY', 'pending_attempt', withRequest, event, false);
    return makeResult(def, snapshot, checked.snapshot, event, checked.disposition, checked.policyReason, checked.warning);
  }

  if (event.sessionId !== snapshot.sessionId || !isNonEmptyTrimmed(event.attemptId)) {
    const checked = applyRepeatDetector(def, 'DENY', 'DENY', 'invalid_identity', withRequest, event, false);
    return makeResult(def, snapshot, checked.snapshot, event, checked.disposition, checked.policyReason, checked.warning);
  }

  const currentSym = snapshot.tape[snapshot.head]!.symbol;
  const rule = selectRule(def, snapshot.state, currentSym, 'pre', event.action) as
    | PreTransitionRule
    | undefined;

  if (!rule) {
    const checked = applyRepeatDetector(def, 'DENY', 'DENY', 'out_of_order', withRequest, event, false);
    return makeResult(def, snapshot, checked.snapshot, event, checked.disposition, checked.policyReason, checked.warning);
  }

  if (rule.requireValidReceipt) {
    const valid = targetsMatch(snapshot.receipt, event.target);
    if (!valid) {
      const recovered: MachineSnapshot = {
        ...withRequest,
        state: rule.onStaleReceiptState ?? snapshot.state,
        receipt: null,
      };
      const checked = applyRepeatDetector(
        def,
        'DENY',
        'DENY',
        'stale_receipt',
        recovered,
        event,
        Boolean(rule.exemptFromRepeatDetector)
      );
      return makeResult(
        def,
        snapshot,
        checked.snapshot,
        event,
        checked.disposition,
        checked.policyReason,
        checked.warning,
        false
      );
    }
  }

  const { tape, head } = applyTapeMutation(snapshot.tape, snapshot.head, rule.write, rule.move);
  const nextState = rule.to === KEEP_STATE ? snapshot.state : rule.to;
  const opensAttempt = rule.opensAttempt !== false;
  const nextSnapshot: MachineSnapshot = {
    ...withRequest,
    state: nextState,
    tape,
    head,
    receipt: rule.invalidatesReceipt ? null : snapshot.receipt,
    pendingAttempt: opensAttempt
      ? {
          sessionId: event.sessionId,
          attemptId: event.attemptId,
          action: event.action,
          fingerprint: event.fingerprint,
          ...(event.target ? { target: { ...event.target } } : {}),
        }
      : null,
  };

  let baseDisposition: Disposition = 'PERMIT';
  if (def.rejectStates.includes(nextState)) baseDisposition = 'HALT_REJECT';
  else if (def.reviewStates.includes(nextState)) baseDisposition = 'NEEDS_REVIEW';
  else if (def.acceptStates.includes(nextState)) baseDisposition = 'HALT_ACCEPT';

  const checked = applyRepeatDetector(
    def,
    'PERMIT',
    baseDisposition,
    'rule_matched',
    nextSnapshot,
    event,
    Boolean(rule.exemptFromRepeatDetector)
  );
  return makeResult(
    def,
    snapshot,
    checked.snapshot,
    event,
    checked.disposition,
    checked.policyReason,
    checked.warning,
    rule.requireValidReceipt ? true : undefined
  );
}

function evaluatePost(
  def: TuringMachineDefinition,
  snapshot: MachineSnapshot,
  event: PostHookEvent
): StepResult {
  // Correlación estricta con pendingAttempt; post nunca se bloquea por presupuesto.
  const pending = snapshot.pendingAttempt;
  if (
    !pending ||
    pending.sessionId !== event.sessionId ||
    pending.attemptId !== event.attemptId ||
    pending.action !== event.action
  ) {
    return makeResult(def, snapshot, snapshot, event, 'IGNORE', 'unmatched_post');
  }

  const currentSym = snapshot.tape[snapshot.head]!.symbol;
  const rule = selectRule(def, snapshot.state, currentSym, 'post', event.action, event.outcome) as
    | PostTransitionRule
    | undefined;

  // Resultado incierto sin regla específica -> REVIEW
  if (!rule && event.outcome === 'unknown') {
    const reviewSnap: MachineSnapshot = {
      ...snapshot,
      state: def.haltStates.onUncertainOutcome,
      pendingAttempt: null,
      receipt: null,
    };
    return makeResult(def, snapshot, reviewSnap, event, 'NEEDS_REVIEW', 'uncertain_outcome');
  }

  // Post sin regla explícita para ok/fail -> cierra intento sin mutar estado/cinta
  if (!rule) {
    const closedSnap: MachineSnapshot = { ...snapshot, pendingAttempt: null };
    return makeResult(def, snapshot, closedSnap, event, 'RECORD', 'rule_matched');
  }

  // Validación de objeto observado cuando la regla lo exige
  if (rule.requireObservedMatch && event.outcome === 'ok') {
    const matched = targetsMatch(pending.target, event.observedTarget);
    if (!matched) {
      const targetState = rule.onMismatchState ?? def.haltStates.onUncertainOutcome;
      const mismatchSnap: MachineSnapshot = {
        ...snapshot,
        state: targetState,
        pendingAttempt: null,
        receipt: null,
      };
      const disp: Disposition = def.reviewStates.includes(targetState)
        ? 'NEEDS_REVIEW'
        : def.rejectStates.includes(targetState)
          ? 'HALT_REJECT'
          : 'RECORD';
      return makeResult(def, snapshot, mismatchSnap, event, disp, 'observed_target_mismatch', undefined, false);
    }
  }

  const { tape, head } = applyTapeMutation(snapshot.tape, snapshot.head, rule.write, rule.move);
  const nextState = rule.to === KEEP_STATE ? snapshot.state : rule.to;

  let nextReceipt = snapshot.receipt;
  if (rule.producesReceipt && event.outcome === 'ok') {
    nextReceipt = pending.target ? { ...pending.target } : null;
  } else if (rule.invalidatesReceipt) {
    nextReceipt = null;
  }

  const nextSnapshot: MachineSnapshot = {
    ...snapshot,
    state: nextState,
    tape,
    head,
    pendingAttempt: null,
    receipt: nextReceipt,
  };

  let baseDisposition: Disposition = 'RECORD';
  if (def.acceptStates.includes(nextState)) baseDisposition = 'HALT_ACCEPT';
  else if (def.rejectStates.includes(nextState)) baseDisposition = 'HALT_REJECT';
  else if (def.reviewStates.includes(nextState)) baseDisposition = 'NEEDS_REVIEW';

  const checked = applyRepeatDetector(
    def,
    'RECORD',
    baseDisposition,
    'rule_matched',
    nextSnapshot,
    event,
    Boolean(rule.exemptFromRepeatDetector)
  );
  return makeResult(
    def,
    snapshot,
    checked.snapshot,
    event,
    checked.disposition,
    checked.policyReason,
    checked.warning,
    rule.requireObservedMatch && event.outcome === 'ok' ? true : undefined
  );
}

export function step(
  def: TuringMachineDefinition,
  snapshot: MachineSnapshot,
  event: HookEvent
): StepResult {
  validateSnapshot(def, snapshot);
  requireCond(isNonEmptyTrimmed(event.action), 'event.action inválido');
  requireCond(isNonEmptyTrimmed(event.fingerprint), 'event.fingerprint inválido');
  if (event.phase === 'pre') {
    requireCond((event as { outcome?: unknown }).outcome === undefined, 'pre no puede incluir outcome');
    return evaluatePre(def, snapshot, event);
  }
  requireCond(
    event.outcome === 'ok' || event.outcome === 'fail' || event.outcome === 'unknown',
    'post requiere outcome válido'
  );
  return evaluatePost(def, snapshot, event);
}

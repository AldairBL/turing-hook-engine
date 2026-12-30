// Evaluador determinista puro de la 5-Tupla v2 (Nivel 1 + Nivel 2).
import { applyRepeatDetector } from './repeat-detector.js';
import { applyTapeMutation, createInitialTape, readTapeSymbol } from './tape.js';
import {
  KEEP_STATE,
  WILDCARD_SYMBOL,
  type ActionSymbol,
  type Disposition,
  type HookEvent,
  type MachineSnapshot,
  type PolicyReason,
  type PostHookEvent,
  type PostTransitionRule,
  type PreHookEvent,
  type PreTransitionRule,
  type ReconcileRequest,
  type ReconcileResult,
  type StepResult,
  type StepWarning,
  type TuringMachineDefinition,
} from './types.js';
import {
  isNonEmptyTrimmed,
  isTerminalState,
  requireCond,
  selectRule,
  targetsMatch,
  validateDefinition,
  validateSnapshot,
} from './validation.js';

export function createInitialSnapshot(
  def: TuringMachineDefinition,
  sessionId: string
): MachineSnapshot {
  validateDefinition(def);
  requireCond(isNonEmptyTrimmed(sessionId), 'sessionId inválido', 'INVALID_SNAPSHOT');
  return {
    definitionId: def.id,
    sessionId,
    state: def.initialState,
    tape: createInitialTape(),
    head: 0,
    requestsUsed: 0,
    pendingAttempt: null,
    receipt: null,
    repeatHistory: [],
    consecutiveDenies: 0,
    cyclesCompleted: 0,
  };
}

export function computeStructuralAllowedActions(
  def: TuringMachineDefinition,
  snapshot: MachineSnapshot
): readonly ActionSymbol[] {
  if (isTerminalState(def, snapshot.state)) return [];
  const sym = readTapeSymbol(snapshot.tape, snapshot.head);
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

function makeResult(
  def: TuringMachineDefinition,
  previous: MachineSnapshot,
  next: MachineSnapshot,
  event: HookEvent,
  disposition: Disposition,
  policyReason: PolicyReason,
  warning?: StepWarning,
  receiptValidForTarget?: boolean,
  guardMessage?: string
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
      tapeSymbolBefore: readTapeSymbol(previous.tape, previous.head),
      tapeSymbolAfter: readTapeSymbol(next.tape, next.head),
      stateChanged: previous.state !== next.state,
      ...(receiptValidForTarget !== undefined ? { receiptValidForTarget } : {}),
    },
    ...(warning ? { warning } : {}),
    ...(guardMessage !== undefined ? { guardMessage } : {}),
    structuralAllowedActions: structural,
    executableActions: executable,
    humanReviewRequired: disposition === 'NEEDS_REVIEW' || def.reviewStates.includes(next.state),
  };
}

function applyDenyLimit(
  def: TuringMachineDefinition,
  checked: {
    readonly snapshot: MachineSnapshot;
    readonly disposition: Disposition;
    readonly policyReason: PolicyReason;
    readonly warning?: StepWarning;
  }
): {
  readonly snapshot: MachineSnapshot;
  readonly disposition: Disposition;
  readonly policyReason: PolicyReason;
  readonly warning?: StepWarning;
} {
  if (checked.disposition !== 'DENY') return checked;
  const nextCount = (checked.snapshot.consecutiveDenies ?? 0) + 1;
  const limit = def.limits.maxConsecutiveDenies;
  if (limit !== undefined && nextCount >= limit) {
    const target = def.haltStates.onLoop;
    const nextDisposition: Disposition = def.reviewStates.includes(target)
      ? 'NEEDS_REVIEW'
      : 'HALT_REJECT';
    return {
      snapshot: {
        ...checked.snapshot,
        state: target,
        pendingAttempt: null,
        consecutiveDenies: nextCount,
      },
      disposition: nextDisposition,
      policyReason: 'deny_limit_reached',
      ...(checked.warning ? { warning: checked.warning } : {}),
    };
  }
  return {
    ...checked,
    snapshot: {
      ...checked.snapshot,
      consecutiveDenies: nextCount,
    },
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

  // Presupuesto aplica únicamente a solicitudes pre.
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
    const checked = applyDenyLimit(
      def,
      applyRepeatDetector(def, 'DENY', 'DENY', 'pending_attempt', withRequest, event, false)
    );
    return makeResult(def, snapshot, checked.snapshot, event, checked.disposition, checked.policyReason, checked.warning);
  }

  if (event.sessionId !== snapshot.sessionId || !isNonEmptyTrimmed(event.attemptId)) {
    const checked = applyDenyLimit(
      def,
      applyRepeatDetector(def, 'DENY', 'DENY', 'invalid_identity', withRequest, event, false)
    );
    return makeResult(def, snapshot, checked.snapshot, event, checked.disposition, checked.policyReason, checked.warning);
  }

  const currentSym = readTapeSymbol(snapshot.tape, snapshot.head);
  const rule = selectRule(def, snapshot.state, currentSym, 'pre', event.action) as
    | PreTransitionRule
    | undefined;

  if (!rule) {
    const checked = applyDenyLimit(
      def,
      applyRepeatDetector(def, 'DENY', 'DENY', 'out_of_order', withRequest, event, false)
    );
    return makeResult(def, snapshot, checked.snapshot, event, checked.disposition, checked.policyReason, checked.warning);
  }

  if (typeof event.guardRefusal === 'string' && event.guardRefusal.trim().length > 0) {
    const reasonText = event.guardRefusal.trim();
    const checked = applyDenyLimit(
      def,
      applyRepeatDetector(
        def,
        'DENY',
        'DENY',
        'guard_refused',
        withRequest,
        event,
        Boolean(rule.exemptFromRepeatDetector)
      )
    );
    return makeResult(
      def,
      snapshot,
      checked.snapshot,
      event,
      checked.disposition,
      checked.policyReason,
      checked.warning,
      undefined,
      reasonText
    );
  }

  if (rule.requireValidReceipt) {
    const valid = targetsMatch(snapshot.receipt, event.target);
    if (!valid) {
      const recovered: MachineSnapshot = {
        ...withRequest,
        state: rule.onStaleReceiptState ?? snapshot.state,
        receipt: null,
      };
      const checked = applyDenyLimit(
        def,
        applyRepeatDetector(
          def,
          'DENY',
          'DENY',
          'stale_receipt',
          recovered,
          event,
          Boolean(rule.exemptFromRepeatDetector)
        )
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
    consecutiveDenies: nextState !== snapshot.state ? 0 : (snapshot.consecutiveDenies ?? 0),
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

  const currentSym = readTapeSymbol(snapshot.tape, snapshot.head);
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

  // Cierre de ciclo continuo (ej. guard-critical): limpia cinta, recibo, presupuesto e historial para la siguiente tarea
  if (rule.completesCycle === true) {
    const nextCycleSnapshot: MachineSnapshot = {
      ...snapshot,
      state: def.initialState,
      tape: createInitialTape(),
      head: 0,
      requestsUsed: 0,
      pendingAttempt: null,
      receipt: null,
      repeatHistory: [],
      consecutiveDenies: 0,
      cyclesCompleted: (snapshot.cyclesCompleted ?? 0) + 1,
    };
    return makeResult(
      def,
      snapshot,
      nextCycleSnapshot,
      event,
      'RECORD',
      'rule_matched',
      undefined,
      rule.requireObservedMatch && event.outcome === 'ok' ? true : undefined
    );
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
    consecutiveDenies: nextState !== snapshot.state ? 0 : (snapshot.consecutiveDenies ?? 0),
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
  requireCond(isNonEmptyTrimmed(event.action), 'event.action inválido', 'INVALID_EVENT');
  requireCond(isNonEmptyTrimmed(event.fingerprint), 'event.fingerprint inválido', 'INVALID_EVENT');
  if (event.phase === 'pre') {
    requireCond(
      (event as { outcome?: unknown }).outcome === undefined,
      'pre no puede incluir outcome',
      'INVALID_EVENT'
    );
    return evaluatePre(def, snapshot, event);
  }
  requireCond(
    event.outcome === 'ok' || event.outcome === 'fail' || event.outcome === 'unknown',
    'post requiere outcome válido',
    'INVALID_EVENT'
  );
  return evaluatePost(def, snapshot, event);
}

/**
 * Conciliación pura para recuperación tras caída del cliente entre `pre` y `post`,
 * o para reanudar manualmente desde un estado `REVIEW` tras inspección humana.
 * Nunca permite saltar a un estado terminal (en particular nunca a F_accept).
 */
export function reconcile(
  def: TuringMachineDefinition,
  snapshot: MachineSnapshot,
  request: ReconcileRequest
): ReconcileResult {
  validateSnapshot(def, snapshot);

  if (request.mode === 'mark_unknown') {
    const pending = snapshot.pendingAttempt;
    requireCond(
      pending !== null,
      'reconcile(mark_unknown): no existe pendingAttempt abierto',
      'INVALID_RECONCILE'
    );
    const res = evaluatePost(def, snapshot, {
      phase: 'post',
      sessionId: pending.sessionId,
      attemptId: pending.attemptId,
      action: pending.action,
      fingerprint: pending.fingerprint,
      outcome: 'unknown',
      observedTarget: null,
    });
    return {
      previousState: snapshot.state,
      nextState: res.nextState,
      clearedPendingAttempt: pending,
      snapshot: res.snapshot,
      structuralAllowedActions: res.structuralAllowedActions,
      executableActions: res.executableActions,
      humanReviewRequired: res.humanReviewRequired,
    };
  }

  requireCond(
    def.states.includes(request.targetState) && !isTerminalState(def, request.targetState),
    `reconcile(recover): targetState debe ser un estado no terminal en Q (${request.targetState})`,
    'INVALID_RECONCILE'
  );
  requireCond(
    !def.acceptStates.includes(snapshot.state),
    'reconcile(recover): una sesión en acceptStates requiere reset para iniciar una nueva sesión',
    'INVALID_RECONCILE'
  );

  const nextSnapshot: MachineSnapshot = {
    ...snapshot,
    state: request.targetState,
    pendingAttempt: null,
    receipt: null,
    consecutiveDenies: 0,
  };
  const structural = computeStructuralAllowedActions(def, nextSnapshot);
  const executable = computeExecutableActions(def, nextSnapshot, structural);

  return {
    previousState: snapshot.state,
    nextState: nextSnapshot.state,
    clearedPendingAttempt: snapshot.pendingAttempt,
    snapshot: nextSnapshot,
    structuralAllowedActions: structural,
    executableActions: executable,
    humanReviewRequired: false,
  };
}

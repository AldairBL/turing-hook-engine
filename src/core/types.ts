// Contrato de tipos de la 5-Tupla v2 para el núcleo puro de Turing Hook Engine.
// Restricción estricta: cero dependencias externas y cero I/O.

export type StateId = string;
export type TapeSymbol = string;
export type ActionSymbol = string;

export const BLANK_SYMBOL: TapeSymbol = '_';
export const WILDCARD_SYMBOL = '*' as const;
export const KEEP_STATE = '$KEEP' as const;

export type HeadMove = 'L' | 'R' | 'S';
export type ToolOutcome = 'ok' | 'fail' | 'unknown';
export type RepeatPolicy = 'WARN' | 'REVIEW' | 'HALT';
export type DispositionClass = 'PERMIT' | 'DENY' | 'RECORD';

/** Identidad verificable del candidato y criterio (medidos fuera del núcleo). */
export interface ArtifactTarget {
  readonly artifactId: string;
  readonly scopeId: string;
}

/** Evento de entrada en fase pre-tool-use. Nunca admite outcome ni observedTarget. */
export interface PreHookEvent {
  readonly phase: 'pre';
  readonly sessionId: string;
  readonly attemptId: string;
  readonly action: ActionSymbol;
  readonly fingerprint: string;
  readonly target?: ArtifactTarget;
  /** Motivo no vacío cuando una guarda declarativa de Nivel 3 rechaza el contexto de la llamada (fail-closed). */
  readonly guardRefusal?: string;
  readonly outcome?: never;
  readonly observedTarget?: never;
}

/** Evento de entrada en fase post-tool-use. Exige outcome y admite observedTarget. */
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

/** Celda de la cinta simbólica semi-infinita. */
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
  /** Mensaje de dominio personalizado cuando una acción/transición es rechazada. */
  readonly refusalMessage?: string;
}

export interface PreTransitionRule extends BaseTransitionRule {
  readonly phase: 'pre';
  readonly outcome?: never;
  /** Por defecto true: registra pendingAttempt hasta recibir su post correspondiente. */
  readonly opensAttempt?: boolean;
  /** Exige recibo vigente coincidente con event.target. */
  readonly requireValidReceipt?: boolean;
  /** Estado destino si el recibo es obsoleto o no coincide (ej. 'EDITING'). */
  readonly onStaleReceiptState?: StateId;
}

export interface PostTransitionRule extends BaseTransitionRule {
  readonly phase: 'post';
  /** Si se omite, cubre 'ok', 'fail' y 'unknown'. */
  readonly outcome?: ToolOutcome;
  /** Exige que observedTarget coincida con pendingAttempt.target cuando outcome === 'ok'. */
  readonly requireObservedMatch?: boolean;
  /** Estado destino si observedTarget no coincide (por defecto haltStates.onUncertainOutcome). */
  readonly onMismatchState?: StateId;
  /** Si true y outcome === 'ok' (y match válido), guarda pendingAttempt.target como recibo. */
  readonly producesReceipt?: boolean;
  /** Si true (requiere `to === def.initialState`), cierra un ciclo verificado y reinicia cinta, recibo, presupuesto e historial para la siguiente tarea. */
  readonly completesCycle?: boolean;
}

export type TransitionRule = PreTransitionRule | PostTransitionRule;

/** Definición formal de la 5-tupla v2: (Q, Γ, δ, q0, F) + límites y estados de parada. */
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
    /** Opcional: máximo de bloqueos DENY consecutivos sin cambiar de estado antes de detener en haltStates.onLoop. */
    readonly maxConsecutiveDenies?: number;
  };
  /** Mensajes de rechazo de dominio opcionales indexados por ActionSymbol. */
  readonly refusalMessages?: Readonly<Record<ActionSymbol, string>>;
}

/** Intento en curso pendiente de confirmación en post. */
export interface PendingAttempt {
  readonly sessionId: string;
  readonly attemptId: string;
  readonly action: ActionSymbol;
  readonly fingerprint: string;
  readonly target?: ArtifactTarget;
}

/** Estado operativo persistido de una sesión. */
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
  readonly consecutiveDenies?: number;
  readonly cyclesCompleted?: number;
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
  | 'guard_refused'
  | 'stale_receipt'
  | 'pending_attempt'
  | 'invalid_identity'
  | 'budget_exhausted'
  | 'repeat_limit_reached'
  | 'deny_limit_reached'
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

/** Respuesta estructurada que separa hechos observados, decisión y opciones disponibles. */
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
  /** Motivo textual explícito cuando policyReason === 'guard_refused'. */
  readonly guardMessage?: string;
  /** Acciones pre válidas según δ para (nextState, tape[head]). */
  readonly structuralAllowedActions: readonly ActionSymbol[];
  /** Acciones realmente invocables ahora (considerando F, presupuesto y pendingAttempt). */
  readonly executableActions: readonly ActionSymbol[];
  /** Presente cuando el estado requiere intervención o conciliación humana. */
  readonly humanReviewRequired: boolean;
}

export type ReconcileRequest =
  | { readonly mode: 'mark_unknown' }
  | { readonly mode: 'recover'; readonly targetState: StateId };

export interface ReconcileResult {
  readonly previousState: StateId;
  readonly nextState: StateId;
  readonly clearedPendingAttempt: PendingAttempt | null;
  readonly snapshot: MachineSnapshot;
  readonly structuralAllowedActions: readonly ActionSymbol[];
  readonly executableActions: readonly ActionSymbol[];
  readonly humanReviewRequired: boolean;
}

export type CoreErrorCode =
  | 'INVALID_DEFINITION'
  | 'AMBIGUOUS_TRANSITION'
  | 'INVALID_SNAPSHOT'
  | 'INVALID_EVENT'
  | 'INVALID_RECONCILE';

export class CoreValidationError extends Error {
  readonly code: CoreErrorCode;

  constructor(code: CoreErrorCode, message: string) {
    super(message);
    this.name = 'CoreValidationError';
    this.code = code;
  }
}

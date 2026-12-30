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

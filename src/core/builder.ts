// Builder inmutable Open/Closed e introspección declarativa del grafo (Nivel 1, 0 dependencias, 0 I/O).
// Inspirado en la filosofía de extensión inmutable e introspección de `milpa/state-machine`.
import {
  BLANK_SYMBOL,
  KEEP_STATE,
  WILDCARD_SYMBOL,
  type ActionSymbol,
  type StateId,
  type TapeSymbol,
  type TransitionRule,
  type TuringMachineDefinition,
} from './types.js';
import { isTerminalState, validateDefinition } from './validation.js';

export interface MachineDescription {
  readonly id: string;
  readonly version: string;
  readonly initialState: StateId;
  readonly states: readonly StateId[];
  readonly activeStates: readonly StateId[];
  readonly acceptStates: readonly StateId[];
  readonly rejectStates: readonly StateId[];
  readonly reviewStates: readonly StateId[];
  readonly tapeAlphabet: readonly TapeSymbol[];
  readonly haltStates: TuringMachineDefinition['haltStates'];
  readonly limits: TuringMachineDefinition['limits'];
  readonly refusalMessages: Readonly<Record<ActionSymbol, string>>;
  readonly transitions: readonly {
    readonly id: string;
    readonly phase: TransitionRule['phase'];
    readonly from: StateId | typeof WILDCARD_SYMBOL;
    readonly on: ActionSymbol;
    readonly read: TapeSymbol | typeof WILDCARD_SYMBOL;
    readonly to: StateId | typeof KEEP_STATE;
    readonly write?: TapeSymbol;
    readonly move: TransitionRule['move'];
    readonly outcome?: 'ok' | 'fail' | 'unknown';
    readonly guarded: boolean;
    readonly refusalMessage?: string;
    readonly description?: string;
  }[];
}

function appendUnique<T>(list: readonly T[], item: T): readonly T[] {
  return list.includes(item) ? list : [...list, item];
}

/**
 * Builder inmutable Open/Closed para construir o extender definiciones de la 5-tupla v2.
 * Cada método retorna una instancia nueva sin mutar el grafo base.
 */
export class MachineBuilder {
  private readonly def: TuringMachineDefinition;

  constructor(base: TuringMachineDefinition) {
    this.def = {
      ...base,
      states: [...base.states],
      tapeAlphabet: [...base.tapeAlphabet],
      transitions: [...base.transitions],
      acceptStates: [...base.acceptStates],
      rejectStates: [...base.rejectStates],
      reviewStates: [...base.reviewStates],
      haltStates: { ...base.haltStates },
      limits: { ...base.limits },
      ...(base.refusalMessages ? { refusalMessages: { ...base.refusalMessages } } : {}),
    };
  }

  /** Cambia el identificador o versión de la máquina resultante. */
  id(id: string, version?: string): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      id,
      ...(version !== undefined ? { version } : {}),
    });
  }

  /** Declara un estado activo (no terminal) en Q. Idempotente si ya existía. */
  state(state: StateId): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      states: appendUnique(this.def.states, state),
    });
  }

  /** Declara un estado terminal de aceptación (F_accept). */
  terminalAccept(state: StateId): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      states: appendUnique(this.def.states, state),
      acceptStates: appendUnique(this.def.acceptStates, state),
    });
  }

  /** Declara un estado terminal de rechazo (F_reject). */
  terminalReject(state: StateId): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      states: appendUnique(this.def.states, state),
      rejectStates: appendUnique(this.def.rejectStates, state),
    });
  }

  /** Declara un estado terminal de revisión humana (F_review). */
  reviewState(state: StateId): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      states: appendUnique(this.def.states, state),
      reviewStates: appendUnique(this.def.reviewStates, state),
    });
  }

  /** Declara un símbolo adicional en el alfabeto de cinta Γ. */
  tapeSymbol(symbol: TapeSymbol): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      tapeAlphabet: appendUnique(this.def.tapeAlphabet, symbol),
    });
  }

  /** Agrega una transición a δ (fail-closed al validar en `build()`). */
  transition(rule: TransitionRule): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      transitions: [...this.def.transitions, rule],
    });
  }

  /** Registra un mensaje de rechazo de dominio personalizado para una acción. */
  refusalMessage(action: ActionSymbol, message: string): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      refusalMessages: {
        ...(this.def.refusalMessages ?? {}),
        [action]: message,
      },
    });
  }

  /** Ajusta límites sin modificar la instancia base. */
  limits(partial: Partial<TuringMachineDefinition['limits']>): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      limits: {
        ...this.def.limits,
        ...partial,
      },
    });
  }

  /** Ajusta los estados de parada del supervisor. */
  haltStates(partial: Partial<TuringMachineDefinition['haltStates']>): MachineBuilder {
    return new MachineBuilder({
      ...this.def,
      haltStates: {
        ...this.def.haltStates,
        ...partial,
      },
    });
  }

  /** Valida exhaustivamente la 5-tupla y devuelve la definición inmutable lista para `step()`. */
  build(): TuringMachineDefinition {
    return validateDefinition(this.def);
  }
}

/** Extiende una definición existente (ej. un preset) aplicando el principio Open/Closed. */
export function extendMachine(base: TuringMachineDefinition): MachineBuilder {
  return new MachineBuilder(base);
}

/** Inicia una máquina nueva mínima lista para encadenar estados y transiciones. */
export function defineMachine(init: {
  readonly id: string;
  readonly version?: string;
  readonly initialState: StateId;
  readonly haltStates?: Partial<TuringMachineDefinition['haltStates']>;
  readonly limits?: Partial<TuringMachineDefinition['limits']>;
}): MachineBuilder {
  const onLoop = init.haltStates?.onLoop ?? 'HALT_LOOP';
  const onMaxRequests = init.haltStates?.onMaxRequests ?? 'HALT_MAX_REQUESTS';
  const onUncertainOutcome = init.haltStates?.onUncertainOutcome ?? 'REVIEW';
  const states = [init.initialState];
  const rejectStates: StateId[] = [];
  const reviewStates: StateId[] = [];

  for (const s of [onLoop, onMaxRequests, onUncertainOutcome]) {
    if (!states.includes(s)) states.push(s);
  }
  if (!rejectStates.includes(onMaxRequests)) rejectStates.push(onMaxRequests);
  if (!reviewStates.includes(onUncertainOutcome)) reviewStates.push(onUncertainOutcome);
  if (!reviewStates.includes(onLoop) && !rejectStates.includes(onLoop)) {
    rejectStates.push(onLoop);
  }

  return new MachineBuilder({
    id: init.id,
    version: init.version ?? '1.0.0',
    states,
    tapeAlphabet: [BLANK_SYMBOL],
    initialState: init.initialState,
    acceptStates: [],
    rejectStates,
    reviewStates,
    haltStates: { onLoop, onMaxRequests, onUncertainOutcome },
    limits: {
      maxRequests: init.limits?.maxRequests ?? 40,
      repeatThreshold: init.limits?.repeatThreshold ?? 2,
      repeatPolicy: init.limits?.repeatPolicy ?? 'WARN',
      ...(init.limits?.maxConsecutiveDenies !== undefined
        ? { maxConsecutiveDenies: init.limits.maxConsecutiveDenies }
        : {}),
    },
    transitions: [],
  });
}

/** Devuelve las acciones `pre` declaradas explícitamente desde un estado activo. */
export function allowedFrom(def: TuringMachineDefinition, state: StateId): readonly ActionSymbol[] {
  if (!def.states.includes(state) || isTerminalState(def, state)) {
    return [];
  }
  const actions = new Set<ActionSymbol>();
  for (const r of def.transitions) {
    if (r.phase === 'pre' && (r.from === state || r.from === WILDCARD_SYMBOL)) {
      actions.add(r.on);
    }
  }
  return Array.from(actions).sort();
}

/** Proyección JSON-serializable del grafo de la 5-tupla (estados activos/terminales y transiciones). */
export function describeDefinition(def: TuringMachineDefinition): MachineDescription {
  const activeStates = def.states.filter((s) => !isTerminalState(def, s));
  return {
    id: def.id,
    version: def.version,
    initialState: def.initialState,
    states: [...def.states],
    activeStates,
    acceptStates: [...def.acceptStates],
    rejectStates: [...def.rejectStates],
    reviewStates: [...def.reviewStates],
    tapeAlphabet: [...def.tapeAlphabet],
    haltStates: { ...def.haltStates },
    limits: { ...def.limits },
    refusalMessages: { ...(def.refusalMessages ?? {}) },
    transitions: def.transitions.map((r) => ({
      id: r.id,
      phase: r.phase,
      from: r.from,
      on: r.on,
      read: r.read,
      to: r.to,
      ...(r.write !== undefined ? { write: r.write } : {}),
      move: r.move,
      ...(r.phase === 'post' && r.outcome !== undefined ? { outcome: r.outcome } : {}),
      guarded:
        (r.phase === 'pre' && Boolean(r.requireValidReceipt)) ||
        (r.phase === 'post' && Boolean(r.requireObservedMatch)),
      ...(r.refusalMessage !== undefined ? { refusalMessage: r.refusalMessage } : {}),
      ...(r.description !== undefined ? { description: r.description } : {}),
    })),
  };
}

/** Proyecta la 5-tupla como diagrama Mermaid (`stateDiagram-v2`) determinista. */
export function toMermaidGraph(def: TuringMachineDefinition): string {
  const lines: string[] = ['stateDiagram-v2', `  [*] --> ${def.initialState}`];

  for (const r of def.transitions) {
    if (r.from === WILDCARD_SYMBOL) continue;
    const target = r.to === KEEP_STATE ? r.from : r.to;
    const labelParts = [`${r.phase}:${r.on}`];
    if (r.phase === 'post' && r.outcome) {
      labelParts.push(`(${r.outcome})`);
    }
    if (r.read !== WILDCARD_SYMBOL) {
      labelParts.push(`[${r.read}]`);
    }
    if (r.phase === 'pre' && r.requireValidReceipt) {
      labelParts.push('receipt');
    }
    if (r.phase === 'post' && r.requireObservedMatch) {
      labelParts.push('match');
    }
    lines.push(`  ${r.from} --> ${target}: ${labelParts.join(' ')}`);
  }

  for (const acc of def.acceptStates) {
    lines.push(`  ${acc} --> [*]`);
  }

  return lines.join('\n');
}

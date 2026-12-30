// Punto de entrada público del núcleo puro de Turing Hook Engine (0 dependencias, 0 I/O).
export {
  BLANK_SYMBOL,
  KEEP_STATE,
  WILDCARD_SYMBOL,
  CoreValidationError,
  type ActionSymbol,
  type ArtifactTarget,
  type CoreErrorCode,
  type Disposition,
  type DispositionClass,
  type HeadMove,
  type HookEvent,
  type MachineSnapshot,
  type PendingAttempt,
  type PolicyReason,
  type PostHookEvent,
  type PostTransitionRule,
  type PreHookEvent,
  type PreTransitionRule,
  type ReconcileRequest,
  type ReconcileResult,
  type RepeatPolicy,
  type StateId,
  type StepResult,
  type StepWarning,
  type TapeCell,
  type TapeSymbol,
  type ToolOutcome,
  type TransitionRule,
  type TuringMachineDefinition,
} from './types.js';

export { applyTapeMutation, createInitialTape, readTapeSymbol } from './tape.js';

export {
  isNonEmptyTrimmed,
  isTerminalState,
  ruleDominates,
  ruleMatches,
  selectRule,
  targetsMatch,
  validateDefinition,
  validateSnapshot,
} from './validation.js';

export { applyRepeatDetector, buildRepeatKey, type RepeatDetectorOutput } from './repeat-detector.js';

export {
  computeExecutableActions,
  computeStructuralAllowedActions,
  createInitialSnapshot,
  reconcile,
  step,
} from './machine.js';

export {
  MachineBuilder,
  allowedFrom,
  defineMachine,
  describeDefinition,
  extendMachine,
  toMermaidGraph,
  type MachineDescription,
} from './builder.js';

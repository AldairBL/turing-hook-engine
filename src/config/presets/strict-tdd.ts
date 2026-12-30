// Preset `strict-tdd` v2: lectura -> escribir prueba -> confirmar rojo -> implementar -> verde -> commit (y push opcional).
import {
  BLANK_SYMBOL,
  KEEP_STATE,
  WILDCARD_SYMBOL,
  validateDefinition,
  type StateId,
  type TapeSymbol,
  type TransitionRule,
  type TuringMachineDefinition,
} from '../../core/index.js';

export interface StrictTddPresetOptions {
  readonly maxRequests?: number;
  readonly repeatThreshold?: number;
  readonly repeatPolicy?: TuringMachineDefinition['limits']['repeatPolicy'];
  readonly onLoopState?: 'HALT_LOOP' | 'REVIEW';
  readonly allowGlobalRead?: boolean;
  readonly allowReadOnlyShell?: boolean;
  readonly allowChecks?: boolean;
  readonly allowUnmappedShell?: boolean;
  readonly enableGitPush?: boolean;
  readonly cycleMode?: 'continuous' | 'single-task';
}

export function buildStrictTddDefinition(
  overrides?: StrictTddPresetOptions
): TuringMachineDefinition {
  const repeatPolicy = overrides?.repeatPolicy ?? 'WARN';
  const onLoop =
    overrides?.onLoopState ?? (repeatPolicy === 'REVIEW' ? 'REVIEW' : 'HALT_LOOP');
  const enableGitPush = overrides?.enableGitPush === true;
  const continuous = overrides?.cycleMode === 'continuous';

  const states: StateId[] = [
    'IDLE',
    'READING',
    'CONTEXT_READ',
    'WRITING_TEST',
    'TEST_WRITTEN',
    'VERIFYING_RED',
    'RED_CONFIRMED',
    'IMPLEMENTING',
    'VERIFYING_GREEN',
    'GREEN_VERIFIED',
    'COMMITTING',
    ...(enableGitPush ? ['COMMITTED', 'PUSHING'] : []),
    'DONE',
    'REVIEW',
    'HALT_LOOP',
    'HALT_MAX_REQUESTS',
  ];

  const tapeAlphabet: TapeSymbol[] = [
    BLANK_SYMBOL,
    'CTX_OK',
    'TEST_WRITTEN',
    'RED_OK',
    'IMPL_DIRTY',
    'GREEN_OK',
    'GREEN_FAIL',
    ...(enableGitPush ? ['COMMIT_OK'] : []),
  ];

  const transitions: TransitionRule[] = [
    {
      id: 't1',
      from: 'IDLE',
      phase: 'pre',
      on: 'READ_FILE',
      read: WILDCARD_SYMBOL,
      opensAttempt: true,
      to: 'READING',
      move: 'S',
    },
    {
      id: 't2',
      from: 'READING',
      phase: 'post',
      on: 'READ_FILE',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'CONTEXT_READ',
      write: 'CTX_OK',
      move: 'S',
    },
    {
      id: 't3',
      from: 'READING',
      phase: 'post',
      on: 'READ_FILE',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'IDLE',
      move: 'S',
    },
    {
      id: 't4',
      from: 'CONTEXT_READ',
      phase: 'pre',
      on: 'EDIT_TEST',
      read: 'CTX_OK',
      invalidatesReceipt: true,
      to: 'WRITING_TEST',
      move: 'S',
      description: 'Solo permite escribir prueba tras confirmar contexto',
    },
    {
      id: 't5',
      from: 'TEST_WRITTEN',
      phase: 'pre',
      on: 'EDIT_TEST',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'WRITING_TEST',
      move: 'S',
    },
    {
      id: 't6',
      from: 'WRITING_TEST',
      phase: 'post',
      on: 'EDIT_TEST',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'TEST_WRITTEN',
      write: 'TEST_WRITTEN',
      move: 'R',
    },
    {
      id: 't7',
      from: 'WRITING_TEST',
      phase: 'post',
      on: 'EDIT_TEST',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'CONTEXT_READ',
      move: 'S',
    },
    {
      id: 't8',
      from: 'TEST_WRITTEN',
      phase: 'pre',
      on: 'RUN_TESTS',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'VERIFYING_RED',
      move: 'S',
      description: 'Verifica que la nueva prueba falle antes de implementar (fase ROJO)',
    },
    {
      id: 't9',
      from: 'VERIFYING_RED',
      phase: 'post',
      on: 'RUN_TESTS',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'RED_CONFIRMED',
      write: 'RED_OK',
      move: 'S',
      description: 'Fallo observado confirma fase ROJO y habilita implementación',
    },
    {
      id: 't10',
      from: 'VERIFYING_RED',
      phase: 'post',
      on: 'RUN_TESTS',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'TEST_WRITTEN',
      move: 'S',
      description: 'Si la prueba ya pasaba, no confirma ROJO y obliga a ajustar la prueba',
    },
    {
      id: 't11',
      from: 'RED_CONFIRMED',
      phase: 'pre',
      on: 'EDIT_FILE',
      read: 'RED_OK',
      invalidatesReceipt: true,
      to: 'IMPLEMENTING',
      write: 'IMPL_DIRTY',
      move: 'R',
    },
    {
      id: 't12',
      from: 'IMPLEMENTING',
      phase: 'pre',
      on: 'EDIT_FILE',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'IMPLEMENTING',
      write: 'IMPL_DIRTY',
      move: 'S',
    },
    {
      id: 't13',
      from: 'IMPLEMENTING',
      phase: 'pre',
      on: 'EDIT_TEST',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'IMPLEMENTING',
      write: 'IMPL_DIRTY',
      move: 'S',
    },
    {
      id: 't14',
      from: 'GREEN_VERIFIED',
      phase: 'pre',
      on: 'EDIT_FILE',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'IMPLEMENTING',
      write: 'IMPL_DIRTY',
      move: 'S',
    },
    {
      id: 't15',
      from: 'GREEN_VERIFIED',
      phase: 'pre',
      on: 'EDIT_TEST',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'IMPLEMENTING',
      write: 'IMPL_DIRTY',
      move: 'S',
    },
    {
      id: 't16',
      from: 'IMPLEMENTING',
      phase: 'post',
      on: 'EDIT_FILE',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'IMPLEMENTING',
      write: 'IMPL_DIRTY',
      move: 'S',
    },
    {
      id: 't17',
      from: 'IMPLEMENTING',
      phase: 'post',
      on: 'EDIT_FILE',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'IMPLEMENTING',
      move: 'S',
    },
    {
      id: 't18',
      from: 'IMPLEMENTING',
      phase: 'post',
      on: 'EDIT_TEST',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'IMPLEMENTING',
      write: 'IMPL_DIRTY',
      move: 'S',
    },
    {
      id: 't19',
      from: 'IMPLEMENTING',
      phase: 'post',
      on: 'EDIT_TEST',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'IMPLEMENTING',
      move: 'S',
    },
    {
      id: 't20',
      from: 'IMPLEMENTING',
      phase: 'pre',
      on: 'RUN_TESTS',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'VERIFYING_GREEN',
      move: 'S',
    },
    {
      id: 't21',
      from: 'GREEN_VERIFIED',
      phase: 'pre',
      on: 'RUN_TESTS',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'VERIFYING_GREEN',
      move: 'S',
    },
    {
      id: 't22',
      from: 'VERIFYING_GREEN',
      phase: 'post',
      on: 'RUN_TESTS',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      requireObservedMatch: true,
      onMismatchState: 'IMPLEMENTING',
      producesReceipt: true,
      to: 'GREEN_VERIFIED',
      write: 'GREEN_OK',
      move: 'S',
    },
    {
      id: 't23',
      from: 'VERIFYING_GREEN',
      phase: 'post',
      on: 'RUN_TESTS',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'IMPLEMENTING',
      write: 'GREEN_FAIL',
      move: 'S',
    },
    {
      id: 't24',
      from: 'GREEN_VERIFIED',
      phase: 'pre',
      on: 'GIT_COMMIT',
      read: 'GREEN_OK',
      requireValidReceipt: true,
      onStaleReceiptState: 'IMPLEMENTING',
      to: 'COMMITTING',
      move: 'S',
    },
    {
      id: 't25',
      from: 'COMMITTING',
      phase: 'post',
      on: 'GIT_COMMIT',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      requireObservedMatch: true,
      onMismatchState: 'REVIEW',
      ...(enableGitPush
        ? { producesReceipt: true, write: 'COMMIT_OK' }
        : continuous
          ? { completesCycle: true, invalidatesReceipt: true }
          : {}),
      to: enableGitPush ? 'COMMITTED' : continuous ? 'IDLE' : 'DONE',
      move: 'S',
    },
    {
      id: 't26',
      from: 'COMMITTING',
      phase: 'post',
      on: 'GIT_COMMIT',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'IMPLEMENTING',
      move: 'S',
    },
  ];

  if (enableGitPush) {
    transitions.push(
      {
        id: 't27-push-pre',
        from: 'COMMITTED',
        phase: 'pre',
        on: 'GIT_PUSH',
        read: 'COMMIT_OK',
        requireValidReceipt: true,
        onStaleReceiptState: 'IMPLEMENTING',
        to: 'PUSHING',
        move: 'S',
      },
      {
        id: 't28-push-ok',
        from: 'PUSHING',
        phase: 'post',
        on: 'GIT_PUSH',
        outcome: 'ok',
        read: WILDCARD_SYMBOL,
        requireObservedMatch: true,
        onMismatchState: 'REVIEW',
        ...(continuous ? { completesCycle: true, invalidatesReceipt: true } : {}),
        to: continuous ? 'IDLE' : 'DONE',
        move: 'S',
      },
      {
        id: 't29-push-fail',
        from: 'PUSHING',
        phase: 'post',
        on: 'GIT_PUSH',
        outcome: 'fail',
        read: WILDCARD_SYMBOL,
        to: 'COMMITTED',
        move: 'S',
      },
      {
        id: 't30-edit-after-commit',
        from: 'COMMITTED',
        phase: 'pre',
        on: 'EDIT_FILE',
        read: WILDCARD_SYMBOL,
        invalidatesReceipt: true,
        to: 'IMPLEMENTING',
        write: 'IMPL_DIRTY',
        move: 'S',
      },
      {
        id: 't31-test-after-commit',
        from: 'COMMITTED',
        phase: 'pre',
        on: 'RUN_TESTS',
        read: WILDCARD_SYMBOL,
        invalidatesReceipt: true,
        to: 'VERIFYING_GREEN',
        move: 'S',
      }
    );
  }

  if (overrides?.allowGlobalRead) {
    transitions.push({
      id: 't32-global-read',
      from: WILDCARD_SYMBOL,
      phase: 'pre',
      on: 'READ_FILE',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S',
    });
  }

  if (overrides?.allowReadOnlyShell) {
    transitions.push({
      id: 't33-readonly-shell',
      from: WILDCARD_SYMBOL,
      phase: 'pre',
      on: 'READ_ONLY_SHELL',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S',
    });
  }

  if (overrides?.allowChecks) {
    transitions.push({
      id: 't34-run-check',
      from: WILDCARD_SYMBOL,
      phase: 'pre',
      on: 'RUN_CHECK',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S',
    });
  }

  if (overrides?.allowUnmappedShell) {
    transitions.push({
      id: 't35-unmapped-shell',
      from: WILDCARD_SYMBOL,
      phase: 'pre',
      on: 'SHELL_COMMAND',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S',
    });
  }

  const def: TuringMachineDefinition = {
    id: 'strict-tdd-v2',
    version: '2.0.0',
    states,
    tapeAlphabet,
    initialState: 'IDLE',
    acceptStates: ['DONE'],
    rejectStates: ['HALT_LOOP', 'HALT_MAX_REQUESTS'],
    reviewStates: ['REVIEW'],
    haltStates: {
      onLoop,
      onMaxRequests: 'HALT_MAX_REQUESTS',
      onUncertainOutcome: 'REVIEW',
    },
    limits: {
      maxRequests: overrides?.maxRequests ?? 30,
      repeatThreshold: overrides?.repeatThreshold ?? 2,
      repeatPolicy,
    },
    transitions,
  };

  return validateDefinition(def);
}

// Preset `code-refactor` v2 (Sección 6 de docs/specs/contrato-5-tupla-v2.md) con soporte opcional para
// lecturas globales, inspección shell segura, checks (lint/typecheck) y GIT_PUSH protegido.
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

export interface CodeRefactorPresetOptions {
  readonly maxRequests?: number;
  readonly repeatThreshold?: number;
  readonly repeatPolicy?: TuringMachineDefinition['limits']['repeatPolicy'];
  readonly onLoopState?: 'HALT_LOOP' | 'REVIEW';
  /** Si true, permite lecturas auxiliares (READ_FILE) en cualquier fase posterior a IDLE sin abrir intento. */
  readonly allowGlobalRead?: boolean;
  /** Si true, permite comandos shell de solo lectura (READ_ONLY_SHELL) en cualquier estado no terminal. */
  readonly allowReadOnlyShell?: boolean;
  /** Si true, permite checks no destructivos (RUN_CHECK: typecheck/lint) en cualquier estado no terminal. */
  readonly allowChecks?: boolean;
  /** Si true (modo guard-critical), permite SHELL_COMMAND no destructivos sin alterar compuertas críticas. */
  readonly allowUnmappedShell?: boolean;
  /** Si true, extiende el cierre para exigir GIT_PUSH confirmado tras GIT_COMMIT (COMMITTED -> PUSHING -> DONE). */
  readonly enableGitPush?: boolean;
  /** 'continuous' reinicia limpiamente a IDLE al completar el ciclo; 'single-task' cierra en estado terminal DONE. */
  readonly cycleMode?: 'continuous' | 'single-task';
}

export function buildCodeRefactorDefinition(
  overrides?: CodeRefactorPresetOptions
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
    'EDITING',
    'TESTING',
    'VERIFIED',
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
    'DIRTY',
    'TEST_PASS',
    'TEST_FAIL',
    ...(enableGitPush ? ['COMMIT_OK'] : []),
  ];

  const transitions: TransitionRule[] = [
    {
      id: 'r1',
      from: 'IDLE',
      phase: 'pre',
      on: 'READ_FILE',
      read: WILDCARD_SYMBOL,
      opensAttempt: true,
      to: 'READING',
      move: 'S',
      description: 'Inicia lectura obligatoria de contexto antes de editar',
    },
    {
      id: 'r2',
      from: 'READING',
      phase: 'post',
      on: 'READ_FILE',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'CONTEXT_READ',
      write: 'CTX_OK',
      move: 'S',
      description: 'Confirma contexto leído en la cinta',
    },
    {
      id: 'r3',
      from: 'READING',
      phase: 'post',
      on: 'READ_FILE',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'IDLE',
      move: 'S',
      description: 'Lectura fallida retorna a IDLE sin marcar CTX_OK',
    },
    {
      id: 'r4',
      from: 'CONTEXT_READ',
      phase: 'pre',
      on: 'EDIT_FILE',
      read: 'CTX_OK',
      invalidatesReceipt: true,
      to: 'EDITING',
      write: 'DIRTY',
      move: 'R',
      description: 'Primera edición permitida solo tras confirmar CTX_OK',
    },
    {
      id: 'r5',
      from: 'EDITING',
      phase: 'pre',
      on: 'EDIT_FILE',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'EDITING',
      write: 'DIRTY',
      move: 'S',
    },
    {
      id: 'r6',
      from: 'VERIFIED',
      phase: 'pre',
      on: 'EDIT_FILE',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'EDITING',
      write: 'DIRTY',
      move: 'S',
      description: 'Editar tras verificar invalida recibo y exige nuevas pruebas',
    },
    {
      id: 'r7',
      from: 'EDITING',
      phase: 'post',
      on: 'EDIT_FILE',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'EDITING',
      write: 'DIRTY',
      move: 'S',
    },
    {
      id: 'r8',
      from: 'EDITING',
      phase: 'post',
      on: 'EDIT_FILE',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'EDITING',
      move: 'S',
    },
    {
      id: 'r9',
      from: 'EDITING',
      phase: 'pre',
      on: 'RUN_TESTS',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'TESTING',
      move: 'S',
    },
    {
      id: 'r10',
      from: 'VERIFIED',
      phase: 'pre',
      on: 'RUN_TESTS',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'TESTING',
      move: 'S',
    },
    {
      id: 'r11',
      from: 'TESTING',
      phase: 'post',
      on: 'RUN_TESTS',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      requireObservedMatch: true,
      onMismatchState: 'EDITING',
      producesReceipt: true,
      to: 'VERIFIED',
      write: 'TEST_PASS',
      move: 'S',
      description: 'Emite recibo de verificación vinculado al candidato observado',
    },
    {
      id: 'r12',
      from: 'TESTING',
      phase: 'post',
      on: 'RUN_TESTS',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'EDITING',
      write: 'TEST_FAIL',
      move: 'S',
    },
    {
      id: 'r13',
      from: 'VERIFIED',
      phase: 'pre',
      on: 'GIT_COMMIT',
      read: 'TEST_PASS',
      requireValidReceipt: true,
      onStaleReceiptState: 'EDITING',
      to: 'COMMITTING',
      move: 'S',
      description: 'Autoriza commit solo si el candidato coincide con el recibo vigente',
    },
    {
      id: 'r14',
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
      description: enableGitPush
        ? 'Confirma árbol en HEAD y habilita GIT_PUSH con recibo vigente'
        : continuous
          ? 'Confirma árbol en HEAD, cierra el ciclo y regresa limpio a IDLE'
          : 'Cierra en DONE únicamente tras confirmar el árbol registrado en HEAD',
    },
    {
      id: 'r15',
      from: 'COMMITTING',
      phase: 'post',
      on: 'GIT_COMMIT',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'EDITING',
      move: 'S',
      description: 'Si Git rechaza el commit, vuelve a EDITING sin marcar DONE',
    },
  ];

  if (enableGitPush) {
    transitions.push(
      {
        id: 'r16-push-pre',
        from: 'COMMITTED',
        phase: 'pre',
        on: 'GIT_PUSH',
        read: 'COMMIT_OK',
        requireValidReceipt: true,
        onStaleReceiptState: 'EDITING',
        to: 'PUSHING',
        move: 'S',
        description: 'Autoriza git push únicamente cuando HEAD^{tree} coincide con el commit verificado',
      },
      {
        id: 'r17-push-ok',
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
        description: continuous
          ? 'Confirma el push del árbol verificado, cierra el ciclo y regresa limpio a IDLE'
          : 'Cierra en DONE únicamente tras confirmar el push del árbol verificado',
      },
      {
        id: 'r18-push-fail',
        from: 'PUSHING',
        phase: 'post',
        on: 'GIT_PUSH',
        outcome: 'fail',
        read: WILDCARD_SYMBOL,
        to: 'COMMITTED',
        move: 'S',
        description: 'Fallo de push mantiene COMMITTED sin declarar DONE',
      },
      {
        id: 'r19-edit-after-commit',
        from: 'COMMITTED',
        phase: 'pre',
        on: 'EDIT_FILE',
        read: WILDCARD_SYMBOL,
        invalidatesReceipt: true,
        to: 'EDITING',
        write: 'DIRTY',
        move: 'S',
        description: 'Editar tras commit invalida recibo y exige nuevas pruebas antes de push',
      },
      {
        id: 'r20-test-after-commit',
        from: 'COMMITTED',
        phase: 'pre',
        on: 'RUN_TESTS',
        read: WILDCARD_SYMBOL,
        invalidatesReceipt: true,
        to: 'TESTING',
        move: 'S',
      }
    );
  }

  if (overrides?.allowGlobalRead) {
    transitions.push({
      id: 'r21-global-read',
      from: WILDCARD_SYMBOL,
      phase: 'pre',
      on: 'READ_FILE',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S',
      description: 'Permite lecturas auxiliares en cualquier estado no terminal (IDLE domina con r1)',
    });
  }

  if (overrides?.allowReadOnlyShell) {
    transitions.push({
      id: 'r22-readonly-shell',
      from: WILDCARD_SYMBOL,
      phase: 'pre',
      on: 'READ_ONLY_SHELL',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S',
      description: 'Permite inspección shell de solo lectura sin alterar estado ni recibo',
    });
  }

  if (overrides?.allowChecks) {
    transitions.push({
      id: 'r23-run-check',
      from: WILDCARD_SYMBOL,
      phase: 'pre',
      on: 'RUN_CHECK',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S',
      description: 'Permite validaciones no destructivas (typecheck/lint) en cualquier estado no terminal',
    });
  }

  if (overrides?.allowUnmappedShell) {
    transitions.push({
      id: 'r24-unmapped-shell',
      from: WILDCARD_SYMBOL,
      phase: 'pre',
      on: 'SHELL_COMMAND',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S',
      description: 'Modo guard-critical: permite comandos shell auxiliares no destructivos sin relajar compuertas críticas',
    });
  }

  const def: TuringMachineDefinition = {
    id: 'code-refactor-v2',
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
      maxRequests: overrides?.maxRequests ?? 20,
      repeatThreshold: overrides?.repeatThreshold ?? 2,
      repeatPolicy,
    },
    transitions,
  };

  return validateDefinition(def);
}

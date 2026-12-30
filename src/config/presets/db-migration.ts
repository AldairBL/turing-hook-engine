// Preset `db-migration` v2: protege migraciones de base de datos exigiendo
// inspección del estado de la BD -> dry-run/respaldo con recibo -> migración -> verificación post-migración.
import {
  BLANK_SYMBOL,
  KEEP_STATE,
  WILDCARD_SYMBOL,
  validateDefinition,
  type TransitionRule,
  type TuringMachineDefinition,
} from '../../core/index.js';

export interface DbMigrationPresetOptions {
  readonly maxRequests?: number;
  readonly repeatThreshold?: number;
  readonly repeatPolicy?: TuringMachineDefinition['limits']['repeatPolicy'];
  readonly onLoopState?: 'HALT_LOOP' | 'REVIEW';
  /** Si true, exige recibo vigente (ej. hash del árbol con archivos de migración) al ejecutar DB_MIGRATE. Por defecto true. */
  readonly requireReceipt?: boolean;
  /** Si true, permite READ_FILE en cualquier estado no terminal. */
  readonly allowGlobalRead?: boolean;
  /** Si true, permite READ_ONLY_SHELL en cualquier estado no terminal. */
  readonly allowReadOnlyShell?: boolean;
  /** Si true, permite RUN_CHECK en cualquier estado no terminal. */
  readonly allowChecks?: boolean;
  /** Si true (modo guard-critical), permite SHELL_COMMAND auxiliares no destructivos. */
  readonly allowUnmappedShell?: boolean;
}

export function buildDbMigrationDefinition(
  overrides?: DbMigrationPresetOptions
): TuringMachineDefinition {
  const repeatPolicy = overrides?.repeatPolicy ?? 'WARN';
  const onLoop =
    overrides?.onLoopState ?? (repeatPolicy === 'REVIEW' ? 'REVIEW' : 'HALT_LOOP');
  const requireReceipt = overrides?.requireReceipt !== false;

  const transitions: TransitionRule[] = [
    {
      id: 'd1-inspect-pre',
      from: 'IDLE',
      phase: 'pre',
      on: 'DB_INSPECT',
      read: WILDCARD_SYMBOL,
      opensAttempt: true,
      to: 'INSPECTING_DB',
      move: 'S',
      description: 'Obliga a inspeccionar el estado actual de la base de datos antes de cualquier operación',
    },
    {
      id: 'd2-inspect-ok',
      from: 'INSPECTING_DB',
      phase: 'post',
      on: 'DB_INSPECT',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'DB_INSPECTED',
      write: 'DB_STATE_OK',
      move: 'S',
      description: 'Confirma inspección exitosa del estado de la BD en la cinta',
    },
    {
      id: 'd3-inspect-fail',
      from: 'INSPECTING_DB',
      phase: 'post',
      on: 'DB_INSPECT',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'IDLE',
      move: 'S',
    },
    // Permite editar scripts de migración solo tras inspeccionar la BD, invalidando cualquier dry-run previo
    {
      id: 'd4-edit-pre',
      from: 'DB_INSPECTED',
      phase: 'pre',
      on: 'EDIT_FILE',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'EDITING_MIGRATION',
      write: 'MIGRATION_DIRTY',
      move: 'S',
    },
    {
      id: 'd5-edit-from-dryrun',
      from: 'DRY_RUN_VERIFIED',
      phase: 'pre',
      on: 'EDIT_FILE',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'EDITING_MIGRATION',
      write: 'MIGRATION_DIRTY',
      move: 'S',
      description: 'Editar un archivo de migración tras dry-run invalida el recibo y exige nuevo dry-run',
    },
    {
      id: 'd6-edit-post-ok',
      from: 'EDITING_MIGRATION',
      phase: 'post',
      on: 'EDIT_FILE',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'DB_INSPECTED',
      write: 'DB_STATE_OK',
      move: 'S',
    },
    {
      id: 'd7-edit-post-fail',
      from: 'EDITING_MIGRATION',
      phase: 'post',
      on: 'EDIT_FILE',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'DB_INSPECTED',
      move: 'S',
    },
    // Dry-run / respaldo / verificación de plan de migración
    {
      id: 'd8-dryrun-pre',
      from: 'DB_INSPECTED',
      phase: 'pre',
      on: 'DB_DRY_RUN',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'RUNNING_DRY_RUN',
      move: 'S',
      description: 'Exige dry-run / backup / diff antes de aplicar migración',
    },
    {
      id: 'd9-dryrun-ok',
      from: 'RUNNING_DRY_RUN',
      phase: 'post',
      on: 'DB_DRY_RUN',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      ...(requireReceipt
        ? { requireObservedMatch: true, onMismatchState: 'DB_INSPECTED', producesReceipt: true }
        : {}),
      to: 'DRY_RUN_VERIFIED',
      write: 'DRY_RUN_OK',
      move: 'S',
      description: 'Confirma plan/respaldo y emite recibo ligado al candidato verificado',
    },
    {
      id: 'd10-dryrun-fail',
      from: 'RUNNING_DRY_RUN',
      phase: 'post',
      on: 'DB_DRY_RUN',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'DB_INSPECTED',
      write: 'DRY_RUN_FAIL',
      move: 'S',
    },
    // Aplicar migración (solo con DRY_RUN_OK y recibo vigente)
    {
      id: 'd11-migrate-pre',
      from: 'DRY_RUN_VERIFIED',
      phase: 'pre',
      on: 'DB_MIGRATE',
      read: 'DRY_RUN_OK',
      ...(requireReceipt ? { requireValidReceipt: true, onStaleReceiptState: 'DB_INSPECTED' } : {}),
      to: 'MIGRATING',
      move: 'S',
      description: 'Autoriza DB_MIGRATE únicamente tras dry-run aprobado y sin cambios fuera de banda',
    },
    {
      id: 'd12-migrate-ok',
      from: 'MIGRATING',
      phase: 'post',
      on: 'DB_MIGRATE',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      ...(requireReceipt ? { requireObservedMatch: true, onMismatchState: 'REVIEW' } : {}),
      invalidatesReceipt: true,
      to: 'MIGRATED',
      write: 'MIGRATED_OK',
      move: 'S',
      description: 'Migración aplicada; aún requiere verificación post-migración para cerrar en DONE',
    },
    {
      id: 'd13-migrate-fail',
      from: 'MIGRATING',
      phase: 'post',
      on: 'DB_MIGRATE',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      invalidatesReceipt: true,
      to: 'REVIEW',
      write: 'MIGRATE_FAIL',
      move: 'S',
      description: 'Una migración fallida escala a REVIEW para verificar estado/rollback antes de reintentar',
    },
    // Verificación post-migración obligatoria (DB_INSPECT o RUN_TESTS)
    {
      id: 'd14-post-inspect-pre',
      from: 'MIGRATED',
      phase: 'pre',
      on: 'DB_INSPECT',
      read: 'MIGRATED_OK',
      to: 'VERIFYING_POST_DB',
      move: 'S',
    },
    {
      id: 'd15-post-tests-pre',
      from: 'MIGRATED',
      phase: 'pre',
      on: 'RUN_TESTS',
      read: 'MIGRATED_OK',
      to: 'VERIFYING_POST_DB',
      move: 'S',
    },
    {
      id: 'd16-post-inspect-ok',
      from: 'VERIFYING_POST_DB',
      phase: 'post',
      on: 'DB_INSPECT',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'DONE',
      move: 'S',
    },
    {
      id: 'd17-post-inspect-fail',
      from: 'VERIFYING_POST_DB',
      phase: 'post',
      on: 'DB_INSPECT',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'REVIEW',
      write: 'VERIFY_FAIL',
      move: 'S',
    },
    {
      id: 'd18-post-tests-ok',
      from: 'VERIFYING_POST_DB',
      phase: 'post',
      on: 'RUN_TESTS',
      outcome: 'ok',
      read: WILDCARD_SYMBOL,
      to: 'DONE',
      move: 'S',
    },
    {
      id: 'd19-post-tests-fail',
      from: 'VERIFYING_POST_DB',
      phase: 'post',
      on: 'RUN_TESTS',
      outcome: 'fail',
      read: WILDCARD_SYMBOL,
      to: 'REVIEW',
      write: 'VERIFY_FAIL',
      move: 'S',
    },
  ];

  if (overrides?.allowGlobalRead) {
    transitions.push({
      id: 'd20-global-read',
      from: WILDCARD_SYMBOL,
      phase: 'pre',
      on: 'READ_FILE',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S',
      description: 'Permite leer archivos de esquema y migraciones en cualquier estado no terminal',
    });
  }

  if (overrides?.allowReadOnlyShell) {
    transitions.push({
      id: 'd21-readonly-shell',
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
      id: 'd22-run-check',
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
      id: 'd23-unmapped-shell',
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
    id: 'db-migration-v2',
    version: '2.0.0',
    states: [
      'IDLE',
      'INSPECTING_DB',
      'DB_INSPECTED',
      'EDITING_MIGRATION',
      'RUNNING_DRY_RUN',
      'DRY_RUN_VERIFIED',
      'MIGRATING',
      'MIGRATED',
      'VERIFYING_POST_DB',
      'DONE',
      'REVIEW',
      'HALT_LOOP',
      'HALT_MAX_REQUESTS',
    ],
    tapeAlphabet: [
      BLANK_SYMBOL,
      'DB_STATE_OK',
      'MIGRATION_DIRTY',
      'DRY_RUN_OK',
      'DRY_RUN_FAIL',
      'MIGRATED_OK',
      'MIGRATE_FAIL',
      'VERIFY_FAIL',
    ],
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
      maxRequests: overrides?.maxRequests ?? 25,
      repeatThreshold: overrides?.repeatThreshold ?? 2,
      repeatPolicy,
    },
    transitions,
  };

  return validateDefinition(def);
}

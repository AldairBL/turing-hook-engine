// Configuración tipada y validación estricta sin dependencias externas para `turing.config.json`.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  extendMachine,
  isNonEmptyTrimmed,
  validateDefinition,
  type ActionSymbol,
  type RepeatPolicy,
  type StateId,
  type TapeSymbol,
  type TransitionRule,
  type TuringMachineDefinition,
} from '../core/index.js';
import type { DeclarativeGuardRule } from './guards.js';
import { PRESET_NAMES, resolvePreset, type PresetName } from './presets/index.js';

export interface CommandPatternRule {
  readonly pattern: string;
  readonly action: ActionSymbol;
}

export interface ToolMappingConfig {
  /** Mapa directo de nombre de herramienta -> ActionSymbol (ej. "Read" -> "READ_FILE"). */
  readonly tools: Readonly<Record<string, ActionSymbol>>;
  /** Nombres de herramientas que ejecutan comandos shell (ej. "Bash", "run_command"). */
  readonly shellTools: readonly string[];
  /** Reglas ordenadas de regex sobre el comando shell -> ActionSymbol. */
  readonly commandPatterns: readonly CommandPatternRule[];
  /** Patrones regex de rutas protegidas contra edición/mutación por el agente (bloqueadas como PROTECTED_FILE). */
  readonly protectedFilePatterns?: readonly string[];
  /** Patrón regex opcional de rutas de archivo de prueba (para clasificar EDIT_TEST en strict-tdd). */
  readonly testFilePattern?: string;
  /** Acción por defecto si la herramienta no coincide (si se omite, usa el nombre normalizado). */
  readonly fallbackAction?: ActionSymbol;
}

export interface VerifierConfig {
  readonly mode: 'git' | 'none';
  readonly scopeId: string;
}

export type SessionScope = 'per-session' | 'single';

export interface StoreConfig {
  readonly stateDir: string;
  readonly auditLog: boolean;
  /** 'per-session' (por defecto en guard-critical) aísla cada chat/pestaña sin colisiones; 'single' (por defecto en --strict) exige una sola sesión. */
  readonly sessionScope?: SessionScope;
  /** Tiempo máximo opcional (ms) tras el cual un pendingAttempt huérfano se marca como obsoleto. */
  readonly pendingTimeoutMs?: number;
  /** Si true, guarda el último payload crudo recibido en `.turing/last-{pre,post}-payload.json` para depuración de adaptadores. */
  readonly debugPayloads?: boolean;
}

export interface LimitsOverrideConfig {
  readonly maxRequests?: number;
  readonly repeatThreshold?: number;
  readonly repeatPolicy?: RepeatPolicy;
  readonly onLoopState?: 'HALT_LOOP' | 'REVIEW';
  readonly maxConsecutiveDenies?: number;
}

export type GuardMode = 'guard-critical' | 'strict-allowlist';
export type CycleMode = 'continuous' | 'single-task';

/** Extensión declarativa Open/Closed sobre un preset o máquina base sin reescribirla. */
export interface MachineExtendConfig {
  readonly id?: string;
  readonly version?: string;
  readonly states?: readonly StateId[];
  readonly acceptStates?: readonly StateId[];
  readonly rejectStates?: readonly StateId[];
  readonly reviewStates?: readonly StateId[];
  readonly tapeAlphabet?: readonly TapeSymbol[];
  readonly transitions?: readonly TransitionRule[];
  readonly refusalMessages?: Readonly<Record<ActionSymbol, string>>;
}

export interface TuringConfig {
  readonly $schema?: string;
  readonly preset?: PresetName;
  readonly guardMode?: GuardMode;
  readonly cycleMode?: CycleMode;
  readonly machine?: TuringMachineDefinition;
  /** Extensión incremental Open/Closed aplicada encima del preset o `machine`. */
  readonly extend?: MachineExtendConfig;
  /** Guardas declarativas de contexto evaluadas fail-closed en fase `pre`. */
  readonly guards?: readonly DeclarativeGuardRule[];
  /** Mensajes de rechazo de dominio personalizados indexados por ActionSymbol. */
  readonly refusalMessages?: Readonly<Record<ActionSymbol, string>>;
  readonly limits?: LimitsOverrideConfig;
  readonly allowGlobalRead?: boolean;
  readonly allowReadOnlyShell?: boolean;
  readonly allowChecks?: boolean;
  readonly enableGitPush?: boolean;
  readonly toolMapping: ToolMappingConfig;
  readonly verifier: VerifierConfig;
  readonly store: StoreConfig;
}

export const DEFAULT_CONFIG_FILENAME = 'turing.config.json';

export const DEFAULT_TOOL_MAPPING: ToolMappingConfig = {
  tools: {
    Read: 'READ_FILE',
    read_file: 'READ_FILE',
    view_file: 'READ_FILE',
    view_file_outline: 'READ_FILE',
    view_code_item: 'READ_FILE',
    Grep: 'READ_FILE',
    Glob: 'READ_FILE',
    LS: 'READ_FILE',
    list_dir: 'READ_FILE',
    grep_search: 'READ_FILE',
    find_by_name: 'READ_FILE',
    Edit: 'EDIT_FILE',
    MultiEdit: 'EDIT_FILE',
    Write: 'EDIT_FILE',
    NotebookEdit: 'EDIT_FILE',
    edit_file: 'EDIT_FILE',
    write_file: 'EDIT_FILE',
    write_to_file: 'EDIT_FILE',
    replace_file_content: 'EDIT_FILE',
    multi_replace_file_content: 'EDIT_FILE',
    apply_patch: 'EDIT_FILE',
  },
  shellTools: ['Bash', 'bash', 'run_command', 'shell', 'terminal', 'exec_command'],
  // Orden estricto: comandos destructivos primero, luego mutaciones críticas, al final lectura pura.
  commandPatterns: [
    {
      // Comandos destructivos bloqueados en TODOS los modos (nunca tienen transición en δ).
      pattern:
        '(^|[;&|\\s])(rm\\s+-[a-zA-Z]*[rf][a-zA-Z]*\\b|sudo\\s+rm\\b|mkfs\\b|dd\\s+if=|git(?:\\s+(?:-[Cc]\\s+\\S+|--git-dir(?:=\\S+|\\s+\\S+)|--work-tree(?:=\\S+|\\s+\\S+)|--no-pager))*\\s+reset\\s+--hard\\b|git(?:\\s+(?:-[Cc]\\s+\\S+|--git-dir(?:=\\S+|\\s+\\S+)|--work-tree(?:=\\S+|\\s+\\S+)|--no-pager))*\\s+clean\\s+-[a-zA-Z]*f|git(?:\\s+(?:-[Cc]\\s+\\S+|--git-dir(?:=\\S+|\\s+\\S+)|--work-tree(?:=\\S+|\\s+\\S+)|--no-pager))*\\s+push\\b[^\\n;&|]*(?:\\s(?:--force|-f|--force-with-lease(?:=\\S+)?|--delete)\\b|\\s\\+[^\\s]+)|curl\\b[^\\n]*\\|\\s*(ba)?sh\\b|wget\\b[^\\n]*\\|\\s*(ba)?sh\\b)|\\b(drop\\s+(table|database|schema)|truncate\\s+table)\\b',
      action: 'DANGEROUS_SHELL',
    },
    {
      // Impide que el agente reinicie, reconfigure o manipule el motor del hook desde shell.
      pattern:
        '(?:^|(?:&&|\\|\\||;|\\||\\n)\\s*)(?:(?:npx|pnpm\\s+exec|yarn|bunx|node)\\s+)?(?:\\S*\\/)?turing(?:-hook)?(?:\\.js)?\\s+(?:init|reset|reconcile|step|hook)(?=\\s|$)',
      action: 'PROTECTED_FILE',
    },
    {
      pattern:
        '\\bgit(?:\\s+(?:-[Cc]\\s+\\S+|--git-dir(?:=\\S+|\\s+\\S+)|--work-tree(?:=\\S+|\\s+\\S+)|--no-pager))*\\s+push\\b',
      action: 'GIT_PUSH',
    },
    {
      pattern:
        '\\bgit(?:\\s+(?:-[Cc]\\s+\\S+|--git-dir(?:=\\S+|\\s+\\S+)|--work-tree(?:=\\S+|\\s+\\S+)|--no-pager))*\\s+commit\\b',
      action: 'GIT_COMMIT',
    },
    {
      pattern:
        '\\b(prisma\\s+migrate\\s+(deploy|dev|reset)|drizzle-kit\\s+(push|migrate)|typeorm\\s+migration:run|knex\\s+migrate:(latest|up)|alembic\\s+upgrade|flyway\\s+migrate|liquibase\\s+update|rails\\s+db:migrate|php\\s+artisan\\s+migrate|sequelize(?:-cli)?\\s+db:migrate)\\b',
      action: 'DB_MIGRATE',
    },
    {
      pattern:
        '\\b(prisma\\s+migrate\\s+(diff|status)|drizzle-kit\\s+check|alembic\\s+check|flyway\\s+info|liquibase\\s+status|pg_dump|mysqldump|sqlite3\\s+.*\\.backup)\\b',
      action: 'DB_DRY_RUN',
    },
    {
      pattern:
        '\\b(prisma\\s+db\\s+pull|prisma\\s+validate|psql\\b.*\\\\d|psql\\b.*-c\\s*["\']?\\s*select\\b|alembic\\s+(current|heads)|knex\\s+migrate:status|typeorm\\s+migration:show|rails\\s+db:migrate:status)\\b',
      action: 'DB_INSPECT',
    },
    {
      // Anclado a posición de comando (nunca matchea nombres de archivo como `cat phpunit.xml` o `cat vitest.config.ts`).
      pattern:
        '(?:^|(?:&&|\\|\\||;|\\n)\\s*)(?:[A-Za-z_][A-Za-z0-9_]*=\\S+\\s+)*(?:(?:(?:npx|pnpm\\s+exec|yarn|bunx|php|python3?\\s+-m)\\s+)?(?:(?:\\.?\\/)?(?:vendor\\/bin|node_modules\\/\\.bin)\\/)?(?:vitest|jest|pytest|mocha|ava|phpunit|pest)(?=\\s|$)|(?:npm|pnpm|yarn|bun)\\s+(?:(?:--prefix|--filter|-C)\\s+\\S+\\s+)?(?:run\\s+)?test(?:[:\\w-]*)(?=\\s|$)|(?:composer|cargo|go)\\s+test(?=\\s|$)|node\\s+--test(?=\\s|$))',
      action: 'RUN_TESTS',
    },
    {
      // Anclado a posición de comando (evita que `cat phpstan.neon` o `cat .eslintrc` clasifiquen como RUN_CHECK).
      pattern:
        '(?:^|(?:&&|\\|\\||;|\\n)\\s*)(?:[A-Za-z_][A-Za-z0-9_]*=\\S+\\s+)*(?:(?:(?:npx|pnpm\\s+exec|yarn|bunx|php|python3?\\s+-m)\\s+)?(?:(?:\\.?\\/)?(?:vendor\\/bin|node_modules\\/\\.bin)\\/)?(?:tsc|vue-tsc|eslint|phpstan|psalm|php-cs-fixer|mypy)(?=\\s|$)|(?:biome|ruff)\\s+check(?=\\s|$)|(?:npm|pnpm|yarn|bun)\\s+(?:(?:--prefix|--filter|-C)\\s+\\S+\\s+)?(?:run\\s+)?(?:typecheck|type-check|lint|check)(?=\\s|$)|cargo\\s+(?:check|clippy)(?=\\s|$)|go\\s+vet(?=\\s|$))',
      action: 'RUN_CHECK',
    },
    {
      // Preparar cambios en el índice Git (sin encadenamiento) cuenta como edición e invalida recibos previos.
      pattern: '^\\s*git\\s+add\\b[^;&|`$<>\\n]*$',
      action: 'EDIT_FILE',
    },
    {
      // Lectura pura de archivos por shell (para agentes shell-first como Codex) sin encadenamiento ni redirección.
      pattern:
        '^\\s*(cat\\b|head\\b|tail\\b|nl\\b|sed\\s+-n\\b|rg\\b|grep\\b)[^;&|`$<>\\n]*$',
      action: 'READ_FILE',
    },
    {
      // Solo comandos de inspección simples sin metacaracteres de encadenamiento/redirección/subshell.
      pattern:
        '^\\s*(git\\s+(status|diff|log|show|branch|rev-parse)\\b|ls\\b|pwd\\b|wc\\b|find\\b|tree\\b|which\\b|node\\s+-v\\b)[^;&|`$<>\\n]*$',
      action: 'READ_ONLY_SHELL',
    },
  ],
  protectedFilePatterns: [
    '(^|/)turing\\.config\\.json$',
    '(^|/)\\.turing(/|$)',
    '(^|/)\\.claude/settings(\\.local)?\\.json$',
    '(^|/)\\.codex/hooks\\.json$',
    '(^|/)\\.agents/hooks\\.json$',
  ],
  testFilePattern: '(^|/)((tests?|__tests__)/.*|.*\\.(test|spec)\\.[cm]?[jt]sx?|.*Test\\.php)$',
};

export function buildDefaultConfig(
  preset: PresetName = 'code-refactor',
  options?: {
    readonly guardMode?: GuardMode;
    readonly cycleMode?: CycleMode;
    readonly scopeId?: string;
    readonly allowGlobalRead?: boolean;
    readonly allowReadOnlyShell?: boolean;
    readonly allowChecks?: boolean;
    readonly enableGitPush?: boolean;
  }
): TuringConfig {
  const defaultMaxRequests =
    preset === 'strict-tdd' ? 80 : preset === 'db-migration' ? 40 : 60;
  const guardMode = options?.guardMode ?? 'guard-critical';
  // Modelo híbrido por defecto:
  // - guard-critical (flujo diario): enableGitPush=true y cycleMode='continuous' (sin exigir turing reset tras cada push).
  // - strict-allowlist (--strict) o db-migration: enableGitPush=false (en code/tdd) y cycleMode='single-task' (cierra en DONE).
  const enableGitPush =
    preset === 'db-migration'
      ? undefined
      : (options?.enableGitPush ?? (guardMode === 'guard-critical'));
  const cycleMode: CycleMode =
    options?.cycleMode ??
    (preset !== 'db-migration' && guardMode === 'guard-critical' ? 'continuous' : 'single-task');

  return {
    $schema: './turing.config.schema.json',
    preset,
    guardMode,
    cycleMode,
    allowGlobalRead: options?.allowGlobalRead ?? true,
    allowReadOnlyShell: options?.allowReadOnlyShell ?? true,
    allowChecks: options?.allowChecks ?? true,
    ...(enableGitPush !== undefined ? { enableGitPush } : {}),
    limits: {
      maxRequests: defaultMaxRequests,
      repeatThreshold: 2,
      repeatPolicy: 'WARN',
      maxConsecutiveDenies: 3,
    },
    toolMapping: DEFAULT_TOOL_MAPPING,
    verifier: {
      mode: 'git',
      scopeId:
        options?.scopeId ??
        (preset === 'db-migration' ? 'db:migrations:v1' : 'suite:default:v1'),
    },
    store: {
      stateDir: '.turing',
      auditLog: true,
      sessionScope: guardMode === 'strict-allowlist' ? 'single' : 'per-session',
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertValidRegex(pattern: string, label: string): void {
  try {
    new RegExp(pattern);
  } catch (err) {
    throw new Error(`${label}: expresión regular inválida (${pattern}): ${(err as Error).message}`);
  }
}

export function parseTuringConfig(raw: unknown): TuringConfig {
  if (!isRecord(raw)) {
    throw new Error('turing.config.json debe ser un objeto JSON');
  }

  let preset: PresetName | undefined;
  if (raw.preset !== undefined) {
    if (typeof raw.preset !== 'string' || !PRESET_NAMES.includes(raw.preset as PresetName)) {
      throw new Error(`preset inválido: ${String(raw.preset)} (soportados: ${PRESET_NAMES.join(', ')})`);
    }
    preset = raw.preset as PresetName;
  }

  let machine: TuringMachineDefinition | undefined;
  if (raw.machine !== undefined) {
    if (!isRecord(raw.machine)) {
      throw new Error('machine debe ser un objeto TuringMachineDefinition');
    }
    machine = validateDefinition(raw.machine as unknown as TuringMachineDefinition);
  }

  if (!preset && !machine) {
    preset = 'code-refactor';
  }

  let guardMode: GuardMode | undefined;
  if (raw.guardMode !== undefined) {
    if (raw.guardMode !== 'guard-critical' && raw.guardMode !== 'strict-allowlist') {
      throw new Error(
        `guardMode inválido: ${String(raw.guardMode)} (soportados: guard-critical, strict-allowlist)`
      );
    }
    guardMode = raw.guardMode;
  }

  let cycleMode: CycleMode | undefined;
  if (raw.cycleMode !== undefined) {
    if (raw.cycleMode !== 'continuous' && raw.cycleMode !== 'single-task') {
      throw new Error(
        `cycleMode inválido: ${String(raw.cycleMode)} (soportados: continuous, single-task)`
      );
    }
    cycleMode = raw.cycleMode;
  }

  let allowGlobalRead: boolean | undefined;
  if (raw.allowGlobalRead !== undefined) {
    if (typeof raw.allowGlobalRead !== 'boolean') {
      throw new Error('allowGlobalRead debe ser booleano');
    }
    allowGlobalRead = raw.allowGlobalRead;
  }

  let allowReadOnlyShell: boolean | undefined;
  if (raw.allowReadOnlyShell !== undefined) {
    if (typeof raw.allowReadOnlyShell !== 'boolean') {
      throw new Error('allowReadOnlyShell debe ser booleano');
    }
    allowReadOnlyShell = raw.allowReadOnlyShell;
  }

  let allowChecks: boolean | undefined;
  if (raw.allowChecks !== undefined) {
    if (typeof raw.allowChecks !== 'boolean') {
      throw new Error('allowChecks debe ser booleano');
    }
    allowChecks = raw.allowChecks;
  }

  let enableGitPush: boolean | undefined;
  if (raw.enableGitPush !== undefined) {
    if (typeof raw.enableGitPush !== 'boolean') {
      throw new Error('enableGitPush debe ser booleano');
    }
    enableGitPush = raw.enableGitPush;
  }

  let limits: LimitsOverrideConfig | undefined;
  if (raw.limits !== undefined) {
    if (!isRecord(raw.limits)) {
      throw new Error('limits debe ser un objeto');
    }
    const parsedLimits: {
      maxRequests?: number;
      repeatThreshold?: number;
      repeatPolicy?: RepeatPolicy;
      onLoopState?: 'HALT_LOOP' | 'REVIEW';
      maxConsecutiveDenies?: number;
    } = {};
    if (raw.limits.maxRequests !== undefined) {
      if (!Number.isSafeInteger(raw.limits.maxRequests) || (raw.limits.maxRequests as number) < 1) {
        throw new Error('limits.maxRequests debe ser entero >= 1');
      }
      parsedLimits.maxRequests = raw.limits.maxRequests as number;
    }
    if (raw.limits.repeatThreshold !== undefined) {
      if (
        !Number.isSafeInteger(raw.limits.repeatThreshold) ||
        (raw.limits.repeatThreshold as number) < 2
      ) {
        throw new Error('limits.repeatThreshold debe ser entero >= 2');
      }
      parsedLimits.repeatThreshold = raw.limits.repeatThreshold as number;
    }
    if (raw.limits.repeatPolicy !== undefined) {
      if (
        raw.limits.repeatPolicy !== 'WARN' &&
        raw.limits.repeatPolicy !== 'REVIEW' &&
        raw.limits.repeatPolicy !== 'HALT'
      ) {
        throw new Error('limits.repeatPolicy debe ser WARN, REVIEW o HALT');
      }
      parsedLimits.repeatPolicy = raw.limits.repeatPolicy;
    }
    if (raw.limits.onLoopState !== undefined) {
      if (raw.limits.onLoopState !== 'HALT_LOOP' && raw.limits.onLoopState !== 'REVIEW') {
        throw new Error('limits.onLoopState debe ser HALT_LOOP o REVIEW');
      }
      parsedLimits.onLoopState = raw.limits.onLoopState;
    }
    if (raw.limits.maxConsecutiveDenies !== undefined) {
      if (
        !Number.isSafeInteger(raw.limits.maxConsecutiveDenies) ||
        (raw.limits.maxConsecutiveDenies as number) < 1
      ) {
        throw new Error('limits.maxConsecutiveDenies debe ser entero >= 1');
      }
      parsedLimits.maxConsecutiveDenies = raw.limits.maxConsecutiveDenies as number;
    }
    limits = parsedLimits;
  }

  // Tool mapping (con valores por defecto si no se especifica o es parcial)
  let toolMapping: ToolMappingConfig = DEFAULT_TOOL_MAPPING;
  if (raw.toolMapping !== undefined) {
    if (!isRecord(raw.toolMapping)) {
      throw new Error('toolMapping debe ser un objeto');
    }
    const tools: Record<string, ActionSymbol> = { ...DEFAULT_TOOL_MAPPING.tools };
    if (raw.toolMapping.tools !== undefined) {
      if (!isRecord(raw.toolMapping.tools)) {
        throw new Error('toolMapping.tools debe ser un diccionario string -> ActionSymbol');
      }
      for (const [k, v] of Object.entries(raw.toolMapping.tools)) {
        if (!isNonEmptyTrimmed(k) || !isNonEmptyTrimmed(v)) {
          throw new Error(`toolMapping.tools entrada inválida: ${k}`);
        }
        tools[k] = v;
      }
    }

    let shellTools: readonly string[] = DEFAULT_TOOL_MAPPING.shellTools;
    if (raw.toolMapping.shellTools !== undefined) {
      if (
        !Array.isArray(raw.toolMapping.shellTools) ||
        !raw.toolMapping.shellTools.every(isNonEmptyTrimmed)
      ) {
        throw new Error('toolMapping.shellTools debe ser un arreglo de strings no vacíos');
      }
      shellTools = [...raw.toolMapping.shellTools];
    }

    let commandPatterns: readonly CommandPatternRule[] = DEFAULT_TOOL_MAPPING.commandPatterns;
    if (raw.toolMapping.commandPatterns !== undefined) {
      if (!Array.isArray(raw.toolMapping.commandPatterns)) {
        throw new Error('toolMapping.commandPatterns debe ser un arreglo');
      }
      const parsed: CommandPatternRule[] = [];
      for (const entry of raw.toolMapping.commandPatterns) {
        if (!isRecord(entry) || !isNonEmptyTrimmed(entry.pattern) || !isNonEmptyTrimmed(entry.action)) {
          throw new Error('toolMapping.commandPatterns contiene una entrada inválida');
        }
        assertValidRegex(entry.pattern, 'toolMapping.commandPatterns');
        parsed.push({ pattern: entry.pattern, action: entry.action });
      }
      commandPatterns = parsed;
    }

    let protectedFilePatterns: readonly string[] | undefined =
      DEFAULT_TOOL_MAPPING.protectedFilePatterns;
    if (raw.toolMapping.protectedFilePatterns !== undefined) {
      if (
        !Array.isArray(raw.toolMapping.protectedFilePatterns) ||
        !raw.toolMapping.protectedFilePatterns.every(isNonEmptyTrimmed)
      ) {
        throw new Error('toolMapping.protectedFilePatterns debe ser un arreglo de strings no vacíos');
      }
      for (const pattern of raw.toolMapping.protectedFilePatterns) {
        assertValidRegex(pattern, 'toolMapping.protectedFilePatterns');
      }
      protectedFilePatterns = [...raw.toolMapping.protectedFilePatterns];
    }

    let testFilePattern = DEFAULT_TOOL_MAPPING.testFilePattern;
    if (raw.toolMapping.testFilePattern !== undefined) {
      if (!isNonEmptyTrimmed(raw.toolMapping.testFilePattern)) {
        throw new Error('toolMapping.testFilePattern debe ser un string no vacío');
      }
      assertValidRegex(raw.toolMapping.testFilePattern, 'toolMapping.testFilePattern');
      testFilePattern = raw.toolMapping.testFilePattern;
    }

    let fallbackAction: ActionSymbol | undefined;
    if (raw.toolMapping.fallbackAction !== undefined) {
      if (!isNonEmptyTrimmed(raw.toolMapping.fallbackAction)) {
        throw new Error('toolMapping.fallbackAction debe ser un string no vacío');
      }
      fallbackAction = raw.toolMapping.fallbackAction;
    }

    toolMapping = {
      tools,
      shellTools,
      commandPatterns,
      ...(protectedFilePatterns !== undefined ? { protectedFilePatterns } : {}),
      ...(testFilePattern !== undefined ? { testFilePattern } : {}),
      ...(fallbackAction !== undefined ? { fallbackAction } : {}),
    };
  }

  // Verifier
  let verifier: VerifierConfig = { mode: 'git', scopeId: 'suite:default:v1' };
  if (raw.verifier !== undefined) {
    if (!isRecord(raw.verifier)) {
      throw new Error('verifier debe ser un objeto');
    }
    const mode = raw.verifier.mode ?? 'git';
    if (mode !== 'git' && mode !== 'none') {
      throw new Error(`verifier.mode inválido: ${String(mode)}`);
    }
    const scopeId = raw.verifier.scopeId ?? 'suite:default:v1';
    if (!isNonEmptyTrimmed(scopeId)) {
      throw new Error('verifier.scopeId debe ser un string no vacío');
    }
    verifier = { mode, scopeId };
  }

  // Store
  let store: StoreConfig = {
    stateDir: '.turing',
    auditLog: true,
    sessionScope: (guardMode ?? 'guard-critical') === 'strict-allowlist' ? 'single' : 'per-session',
  };
  if (raw.store !== undefined) {
    if (!isRecord(raw.store)) {
      throw new Error('store debe ser un objeto');
    }
    const stateDir = raw.store.stateDir ?? '.turing';
    if (!isNonEmptyTrimmed(stateDir)) {
      throw new Error('store.stateDir debe ser un string no vacío');
    }
    const auditLog = raw.store.auditLog ?? true;
    if (typeof auditLog !== 'boolean') {
      throw new Error('store.auditLog debe ser booleano');
    }
    let sessionScope: SessionScope =
      (guardMode ?? 'guard-critical') === 'strict-allowlist' ? 'single' : 'per-session';
    if (raw.store.sessionScope !== undefined) {
      if (raw.store.sessionScope !== 'per-session' && raw.store.sessionScope !== 'single') {
        throw new Error(
          `store.sessionScope inválido: ${String(raw.store.sessionScope)} (soportados: per-session, single)`
        );
      }
      sessionScope = raw.store.sessionScope;
    }
    let pendingTimeoutMs: number | undefined;
    if (raw.store.pendingTimeoutMs !== undefined) {
      if (
        !Number.isSafeInteger(raw.store.pendingTimeoutMs) ||
        (raw.store.pendingTimeoutMs as number) < 1000
      ) {
        throw new Error('store.pendingTimeoutMs debe ser entero >= 1000');
      }
      pendingTimeoutMs = raw.store.pendingTimeoutMs as number;
    }
    let debugPayloads: boolean | undefined;
    if (raw.store.debugPayloads !== undefined) {
      if (typeof raw.store.debugPayloads !== 'boolean') {
        throw new Error('store.debugPayloads debe ser booleano');
      }
      debugPayloads = raw.store.debugPayloads;
    }
    store = {
      stateDir,
      auditLog,
      sessionScope,
      ...(pendingTimeoutMs !== undefined ? { pendingTimeoutMs } : {}),
      ...(debugPayloads !== undefined ? { debugPayloads } : {}),
    };
  }

  // Refusal messages globales opcionales
  let refusalMessages: Record<ActionSymbol, string> | undefined;
  if (raw.refusalMessages !== undefined) {
    if (!isRecord(raw.refusalMessages)) {
      throw new Error('refusalMessages debe ser un diccionario ActionSymbol -> string');
    }
    refusalMessages = {};
    for (const [k, v] of Object.entries(raw.refusalMessages)) {
      if (!isNonEmptyTrimmed(k) || !isNonEmptyTrimmed(v)) {
        throw new Error(`refusalMessages entrada inválida: ${k}`);
      }
      refusalMessages[k] = v.trim();
    }
  }

  // Extensión Open/Closed opcional sobre el preset o máquina base
  let extend: MachineExtendConfig | undefined;
  if (raw.extend !== undefined) {
    if (!isRecord(raw.extend)) {
      throw new Error('extend debe ser un objeto');
    }
    const readStrArray = (val: unknown, label: string): readonly string[] | undefined => {
      if (val === undefined) return undefined;
      if (!Array.isArray(val) || !val.every(isNonEmptyTrimmed)) {
        throw new Error(`${label} debe ser un arreglo de strings no vacíos`);
      }
      return [...val];
    };
    const extStates = readStrArray(raw.extend.states, 'extend.states');
    const extAccept = readStrArray(raw.extend.acceptStates, 'extend.acceptStates');
    const extReject = readStrArray(raw.extend.rejectStates, 'extend.rejectStates');
    const extReview = readStrArray(raw.extend.reviewStates, 'extend.reviewStates');
    const extTape = readStrArray(raw.extend.tapeAlphabet, 'extend.tapeAlphabet');
    let extTransitions: readonly TransitionRule[] | undefined;
    if (raw.extend.transitions !== undefined) {
      if (!Array.isArray(raw.extend.transitions)) {
        throw new Error('extend.transitions debe ser un arreglo');
      }
      extTransitions = raw.extend.transitions as readonly TransitionRule[];
    }
    let extRefusals: Record<ActionSymbol, string> | undefined;
    if (raw.extend.refusalMessages !== undefined) {
      if (!isRecord(raw.extend.refusalMessages)) {
        throw new Error('extend.refusalMessages debe ser un diccionario');
      }
      extRefusals = {};
      for (const [k, v] of Object.entries(raw.extend.refusalMessages)) {
        if (!isNonEmptyTrimmed(k) || !isNonEmptyTrimmed(v)) {
          throw new Error(`extend.refusalMessages entrada inválida: ${k}`);
        }
        extRefusals[k] = v.trim();
      }
    }
    if (raw.extend.id !== undefined && !isNonEmptyTrimmed(raw.extend.id)) {
      throw new Error('extend.id debe ser un string no vacío');
    }
    if (raw.extend.version !== undefined && !isNonEmptyTrimmed(raw.extend.version)) {
      throw new Error('extend.version debe ser un string no vacío');
    }
    extend = {
      ...(typeof raw.extend.id === 'string' ? { id: raw.extend.id } : {}),
      ...(typeof raw.extend.version === 'string' ? { version: raw.extend.version } : {}),
      ...(extStates !== undefined ? { states: extStates } : {}),
      ...(extAccept !== undefined ? { acceptStates: extAccept } : {}),
      ...(extReject !== undefined ? { rejectStates: extReject } : {}),
      ...(extReview !== undefined ? { reviewStates: extReview } : {}),
      ...(extTape !== undefined ? { tapeAlphabet: extTape } : {}),
      ...(extTransitions !== undefined ? { transitions: extTransitions } : {}),
      ...(extRefusals !== undefined ? { refusalMessages: extRefusals } : {}),
    };
  }

  // Guardas declarativas de contexto opcionales
  let guards: readonly DeclarativeGuardRule[] | undefined;
  if (raw.guards !== undefined) {
    if (!Array.isArray(raw.guards)) {
      throw new Error('guards debe ser un arreglo');
    }
    const parsedGuards: DeclarativeGuardRule[] = [];
    const seenIds = new Set<string>();
    for (const entry of raw.guards) {
      if (!isRecord(entry) || !isNonEmptyTrimmed(entry.id) || !isNonEmptyTrimmed(entry.on) || !isNonEmptyTrimmed(entry.message)) {
        throw new Error('guards contiene una entrada inválida (requiere id, on y message no vacíos)');
      }
      if (seenIds.has(entry.id)) {
        throw new Error(`guards contiene un id duplicado: ${entry.id}`);
      }
      seenIds.add(entry.id);

      const readBranchList = (val: unknown, label: string): readonly string[] | undefined => {
        if (val === undefined) return undefined;
        if (!Array.isArray(val) || !val.every(isNonEmptyTrimmed)) {
          throw new Error(`${label} debe ser un arreglo de strings no vacíos`);
        }
        return [...val];
      };
      const readRegex = (val: unknown, label: string): string | undefined => {
        if (val === undefined) return undefined;
        if (!isNonEmptyTrimmed(val)) {
          throw new Error(`${label} debe ser un string regex no vacío`);
        }
        assertValidRegex(val, label);
        return val;
      };

      const forbidBranches = readBranchList(entry.forbidBranches, `guards[${entry.id}].forbidBranches`);
      const requireBranches = readBranchList(entry.requireBranches, `guards[${entry.id}].requireBranches`);
      const requireCommandMatch = readRegex(entry.requireCommandMatch, `guards[${entry.id}].requireCommandMatch`);
      const forbidCommandMatch = readRegex(entry.forbidCommandMatch, `guards[${entry.id}].forbidCommandMatch`);
      const requireArgMatch = readRegex(entry.requireArgMatch, `guards[${entry.id}].requireArgMatch`);
      const forbidArgMatch = readRegex(entry.forbidArgMatch, `guards[${entry.id}].forbidArgMatch`);

      parsedGuards.push({
        id: entry.id,
        on: entry.on,
        message: entry.message.trim(),
        ...(forbidBranches !== undefined ? { forbidBranches } : {}),
        ...(requireBranches !== undefined ? { requireBranches } : {}),
        ...(requireCommandMatch !== undefined ? { requireCommandMatch } : {}),
        ...(forbidCommandMatch !== undefined ? { forbidCommandMatch } : {}),
        ...(requireArgMatch !== undefined ? { requireArgMatch } : {}),
        ...(forbidArgMatch !== undefined ? { forbidArgMatch } : {}),
      });
    }
    guards = parsedGuards;
  }

  const config: TuringConfig = {
    ...(typeof raw.$schema === 'string' ? { $schema: raw.$schema } : {}),
    ...(preset !== undefined ? { preset } : {}),
    ...(guardMode !== undefined ? { guardMode } : {}),
    ...(cycleMode !== undefined ? { cycleMode } : {}),
    ...(machine !== undefined ? { machine } : {}),
    ...(extend !== undefined ? { extend } : {}),
    ...(guards !== undefined ? { guards } : {}),
    ...(refusalMessages !== undefined ? { refusalMessages } : {}),
    ...(limits !== undefined ? { limits } : {}),
    ...(allowGlobalRead !== undefined ? { allowGlobalRead } : {}),
    ...(allowReadOnlyShell !== undefined ? { allowReadOnlyShell } : {}),
    ...(allowChecks !== undefined ? { allowChecks } : {}),
    ...(enableGitPush !== undefined ? { enableGitPush } : {}),
    toolMapping,
    verifier,
    store,
  };

  // Validar que la definición final resuelta sea 100% válida en tiempo de carga.
  resolveMachineDefinition(config);
  return config;
}

function applyExtensionsAndRefusals(
  base: TuringMachineDefinition,
  config: TuringConfig
): TuringMachineDefinition {
  if (!config.extend && !config.refusalMessages) {
    return base;
  }
  let builder = extendMachine(base);
  if (config.extend) {
    if (config.extend.id !== undefined || config.extend.version !== undefined) {
      builder = builder.id(config.extend.id ?? base.id, config.extend.version);
    }
    for (const s of config.extend.states ?? []) builder = builder.state(s);
    for (const s of config.extend.acceptStates ?? []) builder = builder.terminalAccept(s);
    for (const s of config.extend.rejectStates ?? []) builder = builder.terminalReject(s);
    for (const s of config.extend.reviewStates ?? []) builder = builder.reviewState(s);
    for (const sym of config.extend.tapeAlphabet ?? []) builder = builder.tapeSymbol(sym);
    for (const rule of config.extend.transitions ?? []) builder = builder.transition(rule);
    if (config.extend.refusalMessages) {
      for (const [act, msg] of Object.entries(config.extend.refusalMessages)) {
        builder = builder.refusalMessage(act, msg);
      }
    }
  }
  if (config.refusalMessages) {
    for (const [act, msg] of Object.entries(config.refusalMessages)) {
      builder = builder.refusalMessage(act, msg);
    }
  }
  return builder.build();
}

export function resolveMachineDefinition(config: TuringConfig): TuringMachineDefinition {
  if (config.machine) {
    const merged: TuringMachineDefinition = {
      ...config.machine,
      limits: {
        ...config.machine.limits,
        ...(config.limits?.maxRequests !== undefined ? { maxRequests: config.limits.maxRequests } : {}),
        ...(config.limits?.repeatThreshold !== undefined
          ? { repeatThreshold: config.limits.repeatThreshold }
          : {}),
        ...(config.limits?.repeatPolicy !== undefined ? { repeatPolicy: config.limits.repeatPolicy } : {}),
        ...(config.limits?.maxConsecutiveDenies !== undefined
          ? { maxConsecutiveDenies: config.limits.maxConsecutiveDenies }
          : {}),
      },
      haltStates: {
        ...config.machine.haltStates,
        ...(config.limits?.onLoopState !== undefined ? { onLoop: config.limits.onLoopState } : {}),
      },
    };
    return applyExtensionsAndRefusals(validateDefinition(merged), config);
  }

  const preset = config.preset ?? 'code-refactor';
  const allowUnmappedShell = (config.guardMode ?? 'guard-critical') === 'guard-critical';
  const presetDef = resolvePreset(preset, {
    ...(config.limits?.maxRequests !== undefined ? { maxRequests: config.limits.maxRequests } : {}),
    ...(config.limits?.repeatThreshold !== undefined
      ? { repeatThreshold: config.limits.repeatThreshold }
      : {}),
    ...(config.limits?.repeatPolicy !== undefined ? { repeatPolicy: config.limits.repeatPolicy } : {}),
    ...(config.limits?.onLoopState !== undefined ? { onLoopState: config.limits.onLoopState } : {}),
    ...(config.allowGlobalRead !== undefined ? { allowGlobalRead: config.allowGlobalRead } : {}),
    ...(config.allowReadOnlyShell !== undefined ? { allowReadOnlyShell: config.allowReadOnlyShell } : {}),
    ...(config.allowChecks !== undefined ? { allowChecks: config.allowChecks } : {}),
    allowUnmappedShell,
    ...(config.enableGitPush !== undefined ? { enableGitPush: config.enableGitPush } : {}),
    ...(config.cycleMode !== undefined ? { cycleMode: config.cycleMode } : {}),
  });
  const withLimits =
    config.limits?.maxConsecutiveDenies !== undefined
      ? validateDefinition({
          ...presetDef,
          limits: {
            ...presetDef.limits,
            maxConsecutiveDenies: config.limits.maxConsecutiveDenies,
          },
        })
      : presetDef;
  return applyExtensionsAndRefusals(withLimits, config);
}

export function loadTuringConfig(projectRoot: string, configPath?: string): TuringConfig {
  const fullPath = configPath
    ? resolve(projectRoot, configPath)
    : resolve(projectRoot, DEFAULT_CONFIG_FILENAME);
  if (!existsSync(fullPath)) {
    throw new Error(
      `No se encontró ${DEFAULT_CONFIG_FILENAME} en ${fullPath}. Ejecuta "turing init" primero.`
    );
  }
  const rawText = readFileSync(fullPath, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Error al parsear ${fullPath}: ${(err as Error).message}`);
  }
  return parseTuringConfig(parsed);
}

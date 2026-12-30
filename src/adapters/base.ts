// Interfaz común y utilidades deterministas para adaptadores de agentes (Nivel 3).
import { createHash } from 'node:crypto';
import type {
  ActionSymbol,
  PreTransitionRule,
  StateId,
  StepResult,
  ToolOutcome,
  TuringMachineDefinition,
} from '../core/index.js';
import type { ToolMappingConfig } from '../config/schema.js';

export type AdapterName = 'generic' | 'claude-code' | 'opencode' | 'codex' | 'antigravity';

export const ADAPTER_NAMES: readonly AdapterName[] = [
  'generic',
  'claude-code',
  'opencode',
  'codex',
  'antigravity',
] as const;

export interface RawAdapterInput {
  readonly phase: 'pre' | 'post';
  readonly stdinText?: string;
  readonly flags: Readonly<Record<string, string | boolean | undefined>>;
  readonly declaredActions?: ReadonlySet<ActionSymbol>;
}

export interface NormalizedHookInput {
  readonly phase: 'pre' | 'post';
  readonly sessionId?: string;
  readonly attemptId?: string;
  readonly toolName: string;
  readonly action: ActionSymbol;
  readonly fingerprint: string;
  readonly outcome?: ToolOutcome;
  readonly rawArgs?: unknown;
}

export interface AdapterOutput {
  readonly exitCode: number;
  readonly stdout?: string;
  readonly stderr?: string;
}

export interface AdapterFormatOptions {
  readonly json?: boolean;
  readonly definition?: TuringMachineDefinition;
}

export interface HookAdapter {
  readonly name: AdapterName;
  parse(input: RawAdapterInput, mapping: ToolMappingConfig): NormalizedHookInput;
  format(result: StepResult, options?: AdapterFormatOptions): AdapterOutput;
}

function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const record = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    const entry = record[key];
    if (entry !== undefined) {
      sorted[key] = canonicalize(entry);
    }
  }
  return sorted;
}

export function computeFingerprint(action: ActionSymbol, args: unknown): string {
  const payload = JSON.stringify({ action, args: canonicalize(args ?? null) });
  const digest = createHash('sha256').update(payload).digest('hex').slice(0, 16);
  return `${action}:${digest}`;
}

export function extractCommandText(args: unknown): string | undefined {
  if (typeof args === 'string') return args;
  if (typeof args !== 'object' || args === null) return undefined;
  const obj = args as Record<string, unknown>;
  for (const key of ['command', 'CommandLine', 'cmd', 'script', 'input']) {
    if (typeof obj[key] === 'string' && obj[key].trim().length > 0) {
      return obj[key];
    }
  }
  return undefined;
}

export function extractFilePath(args: unknown): string | undefined {
  if (typeof args !== 'object' || args === null) return undefined;
  const obj = args as Record<string, unknown>;
  for (const key of ['file_path', 'filePath', 'path', 'Path', 'TargetFile', 'target_file', 'filename']) {
    if (typeof obj[key] === 'string' && obj[key].trim().length > 0) {
      return obj[key];
    }
  }
  return undefined;
}

const SAFE_READ_PROTECTED_SHELL_RE =
  /^\s*(?:cat|head|tail|nl|sed\s+-n|rg|grep|ls|stat|wc|file|git\s+(?:status|diff|log|show))\b[^;&|`$<>\n]*$/;

const TURING_CONTROL_CLI_RE =
  /(?:^|(?:&&|\|\||;|\||\n)\s*)(?:(?:npx|pnpm\s+exec|yarn|bunx|node)\s+)?(?:\S*\/)?turing(?:-hook)?(?:\.js)?\s+(?:init|reset|reconcile|step|hook)(?=\s|$)/;

// Flags informativos / no-ejecutivos que NUNCA deben otorgar evidencia RUN_TESTS ni RUN_CHECK (ej. `phpunit --version`, `pytest --collect-only`, `vitest --passWithNoTests`).
const NON_EXEC_TEST_FLAG_RE =
  /(?:^|\s)(?:--version|-V|--help|-h|--list-(?:tests|suites|groups|files|tests-xml)|--collect-only|--show-config|--dry-run|--check-version|--generate-configuration|--migrate-configuration|--passWithNoTests|--pass-with-no-tests)(?=\s|$)/i;

const SHELL_CHAIN_META_RE = /[;&|`$<>\n]/;

function normalizePathSlashes(filePath: string): string {
  return filePath.replace(/\\/g, '/').trim();
}

export function matchesProtectedFile(
  filePath: string,
  patterns?: readonly string[]
): boolean {
  if (!patterns || patterns.length === 0) return false;
  const normalized = normalizePathSlashes(filePath);
  if (normalized.length === 0) return false;
  for (const pattern of patterns) {
    if (new RegExp(pattern, 'i').test(normalized)) {
      return true;
    }
  }
  return false;
}

function extractEditTargetPaths(args: unknown): string[] {
  const paths: string[] = [];
  const direct = extractFilePath(args);
  if (direct) paths.push(direct);

  if (typeof args === 'object' && args !== null) {
    const obj = args as Record<string, unknown>;
    for (const key of ['patch', 'diff', 'input']) {
      if (typeof obj[key] === 'string') {
        const text = obj[key];
        for (const match of text.matchAll(
          /^\*\*\*\s+(?:Update|Add|Delete|Move to)\s+File:\s*(.+)$/gm
        )) {
          if (match[1]) paths.push(match[1].trim());
        }
        for (const match of text.matchAll(/^(?:\+\+\+|---)\s+(?:[ab]\/)?([^\t\n]+)$/gm)) {
          if (match[1] && match[1].trim() !== '/dev/null') {
            paths.push(match[1].trim());
          }
        }
      }
    }
  }

  return paths;
}

function commandTouchesProtectedFile(
  cmd: string,
  patterns?: readonly string[]
): boolean {
  if (!patterns || patterns.length === 0) return false;
  const tokens = cmd.split(/[\s'"`(),;&|<>=]+/);
  for (const token of tokens) {
    if (token.length > 0 && matchesProtectedFile(token, patterns)) {
      return true;
    }
  }
  return false;
}

export function normalizeToolToAction(
  toolName: string,
  args: unknown,
  mapping: ToolMappingConfig,
  declaredActions?: ReadonlySet<ActionSymbol>
): ActionSymbol {
  // 1. Si es una herramienta shell, clasificar por patrones de comando
  if (mapping.shellTools.includes(toolName)) {
    const cmd = extractCommandText(args) ?? '';
    // Prioridad 1: comandos destructivos y manipulación directa del CLI del hook
    for (const rule of mapping.commandPatterns) {
      if (
        (rule.action === 'DANGEROUS_SHELL' || rule.action === 'PROTECTED_FILE') &&
        new RegExp(rule.pattern).test(cmd)
      ) {
        return rule.action;
      }
    }
    // Prioridad 2: cualquier comando shell no puramente de lectura que toque archivos protegidos o manipule el CLI del hook
    if (
      mapping.protectedFilePatterns &&
      mapping.protectedFilePatterns.length > 0 &&
      (TURING_CONTROL_CLI_RE.test(cmd) ||
        (commandTouchesProtectedFile(cmd, mapping.protectedFilePatterns) &&
          !SAFE_READ_PROTECTED_SHELL_RE.test(cmd)))
    ) {
      return 'PROTECTED_FILE';
    }
    // Prioridad 3: resto de patrones ordenados
    for (const rule of mapping.commandPatterns) {
      if (
        rule.action !== 'DANGEROUS_SHELL' &&
        rule.action !== 'PROTECTED_FILE' &&
        new RegExp(rule.pattern).test(cmd)
      ) {
        if (
          (rule.action === 'RUN_TESTS' || rule.action === 'RUN_CHECK') &&
          NON_EXEC_TEST_FLAG_RE.test(cmd)
        ) {
          return SHELL_CHAIN_META_RE.test(cmd) ? 'SHELL_COMMAND' : 'READ_ONLY_SHELL';
        }
        return rule.action;
      }
    }
    return mapping.fallbackAction ?? 'SHELL_COMMAND';
  }

  // 2. Mapa directo de herramienta -> acción
  const mapped = mapping.tools[toolName];
  if (mapped) {
    // Bloquear ediciones/escrituras sobre archivos protegidos (turing.config.json, .turing/, hooks.json)
    if (
      (mapped === 'EDIT_FILE' || mapped === 'EDIT_TEST') &&
      mapping.protectedFilePatterns &&
      mapping.protectedFilePatterns.length > 0
    ) {
      const targetPaths = extractEditTargetPaths(args);
      if (targetPaths.some((p) => matchesProtectedFile(p, mapping.protectedFilePatterns))) {
        return 'PROTECTED_FILE';
      }
    }
    // Si es edición sobre archivo de pruebas y la máquina declara EDIT_TEST (ej. strict-tdd)
    if (
      mapped === 'EDIT_FILE' &&
      mapping.testFilePattern &&
      declaredActions?.has('EDIT_TEST')
    ) {
      const filePath = extractFilePath(args);
      if (filePath && new RegExp(mapping.testFilePattern).test(filePath)) {
        return 'EDIT_TEST';
      }
    }
    return mapped;
  }

  // 3. Si el nombre ya parece una ActionSymbol declarada, preservarlo
  if (declaredActions?.has(toolName)) {
    return toolName;
  }

  return mapping.fallbackAction ?? toolName.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_');
}

export function parseJsonObject(text: string | undefined): Record<string, unknown> {
  if (!text || text.trim().length === 0) return {};
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('El payload JSON recibido en stdin debe ser un objeto');
  }
  return parsed as Record<string, unknown>;
}

export function pickString(obj: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return undefined;
}

function extractNumericExitCode(obj: Record<string, unknown>): number | undefined {
  for (const key of ['exit_code', 'exitCode', 'exit_status', 'exitStatus', 'return_code', 'returnCode']) {
    if (typeof obj[key] === 'number' && Number.isFinite(obj[key])) {
      return obj[key];
    }
  }
  return undefined;
}

function inferOutcomeFromString(text: string): ToolOutcome | undefined {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return inferOutcomeFromResponseObject(parsed as Record<string, unknown>);
      }
    } catch {
      // No es JSON; continuar con análisis de encabezado de salida shell.
    }
  }

  const exitMatch = trimmed.match(
    /(?:^|\n)\s*(?:Exit code|Process exited with code|Command exited with code|Command failed with exit code|exit_code)\s*[:=]?\s*(-?\d+)/i
  );
  if (exitMatch && exitMatch[1] !== undefined) {
    const code = Number(exitMatch[1]);
    if (Number.isFinite(code)) {
      return code === 0 ? 'ok' : 'fail';
    }
  }

  return undefined;
}

function inferOutcomeFromResponseObject(r: Record<string, unknown>): ToolOutcome | undefined {
  if (r.interrupted === true || r.timed_out === true || r.timedOut === true) {
    return 'unknown';
  }
  if (
    r.is_error === true ||
    r.isError === true ||
    r.success === false ||
    r.ok === false ||
    (r.error !== undefined && r.error !== null && r.error !== '' && r.error !== false)
  ) {
    return 'fail';
  }

  const directExit = extractNumericExitCode(r);
  if (directExit !== undefined) {
    return directExit === 0 ? 'ok' : 'fail';
  }

  if (typeof r.metadata === 'object' && r.metadata !== null && !Array.isArray(r.metadata)) {
    const metaExit = extractNumericExitCode(r.metadata as Record<string, unknown>);
    if (metaExit !== undefined) {
      return metaExit === 0 ? 'ok' : 'fail';
    }
  }

  const status = pickString(r, ['outcome', 'status']);
  if (status) {
    const lower = status.toLowerCase();
    if (lower === 'ok' || lower === 'success' || lower === 'succeeded' || lower === 'passed') {
      return 'ok';
    }
    if (lower === 'fail' || lower === 'failed' || lower === 'error' || lower === 'failure') {
      return 'fail';
    }
    if (lower === 'unknown' || lower === 'timeout' || lower === 'cancelled' || lower === 'canceled') {
      return 'unknown';
    }
  }

  for (const textKey of ['output', 'text', 'stdout', 'stderr']) {
    if (typeof r[textKey] === 'string') {
      const fromText = inferOutcomeFromString(r[textKey]);
      if (fromText !== undefined) return fromText;
    }
  }

  return undefined;
}

const SHELL_VERIFICATION_ACTIONS = new Set<ActionSymbol>([
  'RUN_TESTS',
  'GIT_COMMIT',
  'GIT_PUSH',
  'DB_DRY_RUN',
  'DB_MIGRATE',
]);

const SHELL_FAILURE_PATTERNS: readonly RegExp[] = [
  /^node:\s+/im,
  /\b(ERR_TEST_FAILURE|AssertionError)\b/,
  /^\s*not ok\s+\d+/m,
  /[ℹ#]\s*fail\s+[1-9]\d*/i,
  /^\s*FAIL\s+/m,
  /^\s*---\s*FAIL:/m,
  /\b[1-9]\d*\s+failed\b/i,
  /^FAILED\b/m,
  /test result:\s*FAILED/i,
  /npm ERR!/i,
  /command not found/i,
  /Traceback \(most recent call last\)/i,
  /^(fatal|error):/im,
  /^Error:\s+/m,
  /\bMigration failed\b/i,
];

const RUN_TESTS_NO_EVIDENCE_PATTERNS: readonly RegExp[] = [
  /\bNo tests executed\b/i,
  /\bcollected\s+0\s+items\b/i,
  /\bNo test files found\b/i,
  /\b(?:0\s+tests?\s+ran|ran\s+0\s+tests?)\b/i,
  /[ℹ#]\s*tests\s+0\b/i,
  /^Usage:\s/m,
];

function hasNoTestEvidence(trimmed: string): boolean {
  for (const pattern of RUN_TESTS_NO_EVIDENCE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return true;
    }
  }
  if (
    /^PHPUnit\s+\d+\.\d+/i.test(trimmed) &&
    !/\b(OK\s*\(|Tests:\s*[1-9]|Assertions:\s*[1-9])/i.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function extractResponseText(resp: unknown): string | undefined {
  if (typeof resp === 'string') return resp;
  if (typeof resp === 'object' && resp !== null && !Array.isArray(resp)) {
    const r = resp as Record<string, unknown>;
    const chunks: string[] = [];
    for (const key of ['stdout', 'output', 'text', 'stderr']) {
      if (typeof r[key] === 'string' && r[key].length > 0) {
        chunks.push(r[key]);
      }
    }
    if (chunks.length > 0) return chunks.join('\n');
  }
  return undefined;
}

function inferShellOutputOutcome(text: string, action: ActionSymbol): ToolOutcome | undefined {
  if (!SHELL_VERIFICATION_ACTIONS.has(action)) return undefined;
  const trimmed = text.trim();
  if (trimmed.length === 0 && action === 'RUN_TESTS') {
    return 'unknown';
  }
  for (const pattern of SHELL_FAILURE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return 'fail';
    }
  }
  if (action === 'RUN_TESTS' && hasNoTestEvidence(trimmed)) {
    return 'fail';
  }
  return undefined;
}

export function inferOutcome(
  obj: Record<string, unknown>,
  flagOutcome?: string,
  action?: ActionSymbol
): ToolOutcome {
  if (flagOutcome === 'ok' || flagOutcome === 'fail' || flagOutcome === 'unknown') {
    return flagOutcome;
  }

  const rawOutcome = pickString(obj, ['outcome', 'status']);
  if (rawOutcome) {
    const lower = rawOutcome.toLowerCase();
    if (lower === 'ok' || lower === 'success' || lower === 'succeeded' || lower === 'passed') {
      return 'ok';
    }
    if (lower === 'fail' || lower === 'failed' || lower === 'error' || lower === 'failure') {
      return 'fail';
    }
    if (lower === 'unknown' || lower === 'timeout' || lower === 'cancelled' || lower === 'canceled') {
      return 'unknown';
    }
  }

  const hookEvent = pickString(obj, ['hook_event_name', 'event']);
  if (hookEvent && /failure|error/i.test(hookEvent)) {
    return 'fail';
  }

  if (obj.is_error === true || obj.isError === true || (obj.error !== undefined && obj.error !== null && obj.error !== '')) {
    return 'fail';
  }

  const resp = obj.tool_response ?? obj.toolResponse ?? obj.result ?? obj.output ?? obj.tool_output;
  const respText = extractResponseText(resp);

  const exitCode = extractNumericExitCode(obj);
  if (exitCode !== undefined) {
    if (exitCode !== 0) return 'fail';
    if (action === 'RUN_TESTS' && respText !== undefined && hasNoTestEvidence(respText.trim())) {
      return 'fail';
    }
    return 'ok';
  }

  if (typeof resp === 'string') {
    const inferred = inferOutcomeFromString(resp);
    if (inferred !== undefined) {
      if (inferred === 'ok' && action === 'RUN_TESTS' && hasNoTestEvidence(resp.trim())) {
        return 'fail';
      }
      return inferred;
    }
    if (action) {
      const shellInferred = inferShellOutputOutcome(resp, action);
      if (shellInferred !== undefined) return shellInferred;
    }
  } else if (typeof resp === 'object' && resp !== null && !Array.isArray(resp)) {
    const inferred = inferOutcomeFromResponseObject(resp as Record<string, unknown>);
    if (inferred !== undefined) {
      if (inferred === 'ok' && action === 'RUN_TESTS' && respText !== undefined && hasNoTestEvidence(respText.trim())) {
        return 'fail';
      }
      return inferred;
    }
    if (action && respText !== undefined) {
      const shellInferred = inferShellOutputOutcome(respText, action);
      if (shellInferred !== undefined) return shellInferred;
    }
  }

  return 'ok';
}

export function isBlockingPreDisposition(result: StepResult): boolean {
  if (result.observed.phase !== 'pre') return false;
  return result.disposition !== 'PERMIT';
}

/**
 * Calcula por BFS sobre δ la ruta mínima de acciones `pre` desde `startState`
 * hasta un estado donde `targetAction` sí tiene transición `pre`.
 * 100% determinista y derivado de la 5-tupla (sin reglas cableadas por preset).
 */
export function computeActionPathToEnable(
  def: TuringMachineDefinition,
  startState: StateId,
  targetAction: ActionSymbol
): { readonly validFromStates: readonly StateId[]; readonly path: readonly ActionSymbol[] | null } {
  const preRules = def.transitions.filter(
    (r): r is PreTransitionRule => r.phase === 'pre' && r.from !== '*'
  );
  const targetStates = new Set<StateId>();
  for (const r of preRules) {
    if (r.on === targetAction) {
      targetStates.add(r.from);
    }
  }
  const validFromStates = Array.from(targetStates).sort();
  if (validFromStates.length === 0) {
    return { validFromStates, path: null };
  }

  // Construye aristas de avance de fase: pre(action) en q -> qMid, seguido de post(action, ok) en qMid -> qNext
  // (o pre con opensAttempt=false -> qNext directo).
  const edges = new Map<StateId, Array<{ readonly action: ActionSymbol; readonly to: StateId }>>();
  const addEdge = (from: StateId, action: ActionSymbol, to: StateId) => {
    if (from === to) return;
    const list = edges.get(from) ?? [];
    if (!list.some((e) => e.action === action && e.to === to)) {
      list.push({ action, to });
      edges.set(from, list);
    }
  };

  for (const pre of preRules) {
    if (pre.to === '$KEEP') continue;
    if (pre.opensAttempt === false) {
      addEdge(pre.from, pre.on, pre.to);
      continue;
    }
    // Buscar las salidas post (priorizando 'ok', y 'fail' para casos TDD fase ROJO) desde pre.to
    const postRules = def.transitions.filter(
      (p) =>
        p.phase === 'post' &&
        p.on === pre.on &&
        (p.from === pre.to || p.from === '*') &&
        p.to !== '$KEEP' &&
        !def.rejectStates.includes(p.to) &&
        !def.reviewStates.includes(p.to)
    );
    for (const post of postRules) {
      if (post.to !== '$KEEP') {
        addEdge(pre.from, pre.on, post.to);
      }
    }
  }

  // BFS determinista desde startState hasta cualquier estado en targetStates
  const queue: Array<{ readonly state: StateId; readonly actions: readonly ActionSymbol[] }> = [
    { state: startState, actions: [] },
  ];
  const visited = new Set<StateId>([startState]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (targetStates.has(current.state)) {
      return { validFromStates, path: [...current.actions, targetAction] };
    }
    const nextEdges = (edges.get(current.state) ?? []).slice().sort((a, b) =>
      a.action.localeCompare(b.action)
    );
    for (const edge of nextEdges) {
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        queue.push({ state: edge.to, actions: [...current.actions, edge.action] });
      }
    }
  }

  return { validFromStates, path: null };
}

function resolveCustomRefusalMessage(
  def: TuringMachineDefinition | undefined,
  action: ActionSymbol
): string | undefined {
  if (!def) return undefined;
  const direct = def.refusalMessages?.[action];
  if (typeof direct === 'string' && direct.trim().length > 0) {
    return direct.trim();
  }
  const ruleWithMsg = def.transitions.find(
    (r) => r.phase === 'pre' && r.on === action && typeof r.refusalMessage === 'string' && r.refusalMessage.trim().length > 0
  );
  return ruleWithMsg?.refusalMessage?.trim();
}

export function buildGuidance(
  result: StepResult,
  def?: TuringMachineDefinition
): { readonly detail: string; readonly how: string } | null {
  if (
    result.disposition === 'PERMIT' ||
    result.disposition === 'RECORD' ||
    result.disposition === 'IGNORE'
  ) {
    return null;
  }

  const action = result.observed.action;
  const tapeSym = result.observed.tapeSymbolAfter;
  const customRefusal = resolveCustomRefusalMessage(def, action);
  switch (result.policyReason) {
    case 'guard_refused':
      return {
        detail: result.guardMessage ?? customRefusal ?? `guarda declarativa rechazó ${action} en estado ${result.nextState}`,
        how: `informa al usuario por qué la guarda bloqueó ${action} y solicita su confirmación o ajuste antes de reintentar (no intentes evadir el bloqueo)`,
      };
    case 'out_of_order': {
      if (action === 'DANGEROUS_SHELL') {
        return {
          detail: 'comando destructivo bloqueado por seguridad en todos los modos',
          how: 'informa al usuario que el comando fue bloqueado por seguridad y solicita que lo ejecute manualmente fuera del agente si realmente lo necesita (no intentes evadir el bloqueo)',
        };
      }
      if (action === 'PROTECTED_FILE') {
        return {
          detail:
            'archivo o control protegido del hook bloqueado contra modificaciones por el agente',
          how: 'informa al usuario del bloqueo y pídele editar turing.config.json o ejecutar comandos de control (turing init/reset/reconcile) manualmente fuera del agente (no intentes evadir el bloqueo)',
        };
      }
      if (def) {
        const { validFromStates, path } = computeActionPathToEnable(def, result.nextState, action);
        if (validFromStates.length === 0) {
          const hint =
            action === 'GIT_PUSH'
              ? 'informa al usuario que GIT_PUSH no está habilitado y pide confirmación para que lo ejecute manualmente o habilite enableGitPush: true (turing init --push)'
              : `informa al usuario que ${action} está bloqueada por la definición actual y pide confirmación para agregar un patrón/transición en turing.config.json o usar guardMode="guard-critical"`;
          return {
            detail:
              customRefusal ??
              `la acción ${action} no está habilitada en la definición actual (${def.id})`,
            how: hint,
          };
        }
        if (path && path.length > 0) {
          const prereqs = path.slice(0, -1);
          const prereqText = prereqs.length > 0 ? prereqs.join(' -> ') : path.join(' -> ');
          const baseDetail = `${action} solo está permitida desde [${validFromStates.join(', ')}] (estado actual: ${result.nextState}, cinta: ${tapeSym})`;
          return {
            detail: customRefusal ? `${customRefusal} (${baseDetail})` : baseDetail,
            how: `informa al usuario que no puedes continuar con ${action} sin completar [${prereqText}] (secuencia: ${path.join(' -> ')}) y solicita su confirmación antes de ejecutar pasos previos que no haya pedido (no intentes evadir el bloqueo)`,
          };
        }
        const fallbackDetail = `${action} requiere estar en [${validFromStates.join(', ')}] (estado actual: ${result.nextState}, cinta: ${tapeSym})`;
        return {
          detail: customRefusal ? `${customRefusal} (${fallbackDetail})` : fallbackDetail,
          how:
            result.executableActions.length > 0
              ? `informa al usuario del bloqueo actual y solicita confirmación antes de ejecutar acciones previas (${result.executableActions.join(', ')}) (no intentes evadir el bloqueo)`
              : 'informa al usuario que la sesión no puede avanzar y pídele ejecutar "turing reset"',
        };
      }
      return {
        detail: `${action} no está permitida en el estado ${result.nextState} (cinta: ${tapeSym})`,
        how:
          result.executableActions.length > 0
            ? `informa al usuario del bloqueo actual y solicita confirmación antes de ejecutar acciones previas (${result.executableActions.join(', ')}) (no intentes evadir el bloqueo)`
            : 'informa al usuario que la sesión no puede avanzar y pídele ejecutar "turing reset"',
      };
    }
    case 'stale_receipt':
      return {
        detail: `el artefacto o criterio cambió desde la última verificación (recibo invalidado; estado: ${result.nextState}, cinta: ${tapeSym})`,
        how: 'informa al usuario que los cambios invalidaron la verificación previa y solicita su confirmación antes de re-ejecutar las pruebas/verificación (RUN_TESTS o DB_DRY_RUN)',
      };
    case 'pending_attempt': {
      const pending = result.snapshot.pendingAttempt;
      return {
        detail: pending
          ? `hay una acción previa sin cerrar (${pending.action}, attempt=${pending.attemptId})`
          : 'hay un intento pendiente sin confirmación post',
        how: 'informa al usuario del intento pendiente y solicita esperar su cierre o conciliar manualmente con "turing reconcile --mark-unknown" y "turing reconcile --recover <ESTADO>"',
      };
    }
    case 'invalid_identity':
      return {
        detail: `el sessionId no coincide con la sesión activa (${result.snapshot.sessionId})`,
        how: 'informa al usuario del conflicto de sesión y pídele ejecutar "turing reset" o configurar store.sessionScope="per-session" en turing.config.json',
      };
    case 'needs_review':
    case 'uncertain_outcome':
    case 'observed_target_mismatch':
      return {
        detail: `la sesión requiere revisión humana en ${result.nextState} por desenlace incierto o discrepancia en el artefacto observado`,
        how: 'detente, informa al usuario que se requiere revisión humana y pídele verificar el repositorio y ejecutar "turing reconcile --recover <ESTADO>" o "turing reset"',
      };
    case 'budget_exhausted':
      return {
        detail: `se alcanzó el límite de presupuesto (${result.snapshot.requestsUsed} solicitudes pre)`,
        how: 'detente, informa al usuario que se agotó el presupuesto y pídele ejecutar "turing reset" o aumentar limits.maxRequests en turing.config.json',
      };
    case 'repeat_limit_reached':
      return {
        detail: 'se detectó un bucle de intentos idénticos sin progreso',
        how: 'detente, informa al usuario del bucle detectado y pídele indicar otra estrategia o ejecutar "turing reconcile --recover <ESTADO>" / "turing reset"',
      };
    case 'deny_limit_reached':
      return {
        detail: 'se alcanzó el límite de bloqueos consecutivos sin avanzar de estado',
        how: 'detente, informa al usuario que se alcanzó el límite de bloqueos consecutivos y pídele confirmar cómo proceder o ejecutar "turing reconcile --recover <ESTADO>" / "turing reset"',
      };
    case 'terminal_accept':
    case 'terminal_reject':
      return {
        detail: `la sesión terminó en estado ${result.nextState} (cinta: ${tapeSym})`,
        how: 'detente, informa al usuario que la sesión concluyó y pídele ejecutar "turing reset" para iniciar una nueva tarea',
      };
    default:
      return null;
  }
}

/** Formatea hechos observados, decisión, motivo detallado y cómo avanzar de forma neutral y auditable. */
export function formatFactualSummary(result: StepResult, def?: TuringMachineDefinition): string {
  const parts: string[] = [
    `[turing-hook] disposition=${result.disposition}`,
    `reason=${result.policyReason}`,
    `state=${result.previousState}->${result.nextState}`,
    `action=${result.observed.action}`,
    `requests=${result.snapshot.requestsUsed}`,
  ];
  if (result.executableActions.length > 0) {
    parts.push(`executableActions=[${result.executableActions.join(', ')}]`);
  } else {
    parts.push('executableActions=[]');
  }
  const guidance = buildGuidance(result, def);
  if (guidance) {
    parts.push(`why="${guidance.detail}"`);
    parts.push(`how="${guidance.how}"`);
  }
  if (result.warning) {
    parts.push(
      `warning=${result.warning.code}(${result.warning.count}/${result.warning.threshold})`
    );
  }
  if (result.humanReviewRequired) {
    parts.push('humanReviewRequired=true');
  }
  return parts.join(' | ');
}

export function buildStructuredEnvelope(result: StepResult): Record<string, unknown> {
  return {
    disposition: result.disposition,
    policyReason: result.policyReason,
    previousState: result.previousState,
    nextState: result.nextState,
    observed: result.observed,
    structuralAllowedActions: result.structuralAllowedActions,
    executableActions: result.executableActions,
    humanReviewRequired: result.humanReviewRequired,
    requestsUsed: result.snapshot.requestsUsed,
    sessionId: result.snapshot.sessionId,
    ...(result.warning ? { warning: result.warning } : {}),
  };
}

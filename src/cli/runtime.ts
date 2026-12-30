// Ejecutor compartido para hooks `step` (pre) y `post` conectando Config + Verifier + FileStore + Core + Adapter.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractCommandText, getAdapter, type AdapterOutput } from '../adapters/index.js';
import { evaluateDeclarativeGuards } from '../config/guards.js';
import { DEFAULT_CONFIG_FILENAME, loadTuringConfig, resolveMachineDefinition } from '../config/schema.js';
import {
  reconcile,
  step,
  type ArtifactTarget,
  type PostHookEvent,
  type PreHookEvent,
  type StepResult,
} from '../core/index.js';
import { FileStore, type TransitionEvent } from '../store/file-store.js';
import { createGitArtifactVerifier, readGitBranch } from '../verifiers/git.js';

export interface HookExecutionContext {
  readonly cwd: string;
  readonly phase: 'pre' | 'post';
  readonly stdinText: string;
  readonly flags: Readonly<Record<string, string | boolean | undefined>>;
  /** Callback opcional disparado únicamente tras persistir la transición en disco. */
  readonly onTransition?: (event: TransitionEvent) => void;
}

function resolveOverrideTarget(
  flags: Readonly<Record<string, string | boolean | undefined>>,
  defaultScopeId: string
): ArtifactTarget | undefined {
  const artifactId = typeof flags.artifact === 'string' ? flags.artifact.trim() : undefined;
  if (!artifactId) return undefined;
  const scopeId =
    typeof flags.scope === 'string' && flags.scope.trim().length > 0
      ? flags.scope.trim()
      : defaultScopeId;
  return { artifactId, scopeId };
}

function resolveEffectiveCwd(baseCwd: string, stdinText: string): string {
  // Algunos clientes (ej. Antigravity `.agents/hooks.json`) ejecutan el hook con CWD en `.agents/`
  // pero envían el directorio real del workspace en `payload.cwd` o `payload.workspacePaths[0]`.
  if (existsSync(join(baseCwd, DEFAULT_CONFIG_FILENAME))) {
    return baseCwd;
  }
  if (stdinText.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(stdinText) as { cwd?: unknown; workspacePaths?: unknown };
      if (typeof parsed.cwd === 'string' && existsSync(join(parsed.cwd, DEFAULT_CONFIG_FILENAME))) {
        return parsed.cwd;
      }
      if (
        Array.isArray(parsed.workspacePaths) &&
        typeof parsed.workspacePaths[0] === 'string' &&
        existsSync(join(parsed.workspacePaths[0], DEFAULT_CONFIG_FILENAME))
      ) {
        return parsed.workspacePaths[0];
      }
    } catch {
      // Continuar con baseCwd; el adaptador reportará el error JSON si aplica.
    }
  }
  return baseCwd;
}

export function executeHookPhase(ctx: HookExecutionContext): AdapterOutput {
  const effectiveCwd = resolveEffectiveCwd(ctx.cwd, ctx.stdinText);
  const configPath = typeof ctx.flags.config === 'string' ? ctx.flags.config : undefined;
  const config = loadTuringConfig(effectiveCwd, configPath);
  const def = resolveMachineDefinition(config);
  const declaredActions = new Set(def.transitions.map((t) => t.on));

  const adapterName =
    typeof ctx.flags.adapter === 'string' && ctx.flags.adapter.trim().length > 0
      ? ctx.flags.adapter.trim()
      : 'generic';
  const adapter = getAdapter(adapterName);

  const parsed = adapter.parse(
    {
      phase: ctx.phase,
      stdinText: ctx.stdinText,
      flags: ctx.flags,
      declaredActions,
    },
    config.toolMapping
  );

  const verifier = createGitArtifactVerifier(effectiveCwd, config.verifier);
  const rootStore = new FileStore(effectiveCwd, {
    stateDir: config.store.stateDir,
    auditLog: config.store.auditLog,
    ...(config.store.sessionScope !== undefined ? { sessionScope: config.store.sessionScope } : {}),
    ...(ctx.onTransition ? { onTransition: ctx.onTransition } : {}),
  });
  const store = rootStore.forSession(parsed.sessionId);

  if (config.store.debugPayloads && ctx.stdinText.trim().length > 0) {
    mkdirSync(rootStore.stateDir, { recursive: true });
    writeFileSync(join(rootStore.stateDir, `last-${ctx.phase}-payload.json`), ctx.stdinText, 'utf8');
  }

  const overrideTarget = resolveOverrideTarget(ctx.flags, config.verifier.scopeId);

  const { result } = store.withTransaction<StepResult>(
    def,
    (current) => {
      let workingSnapshot = current.snapshot;

      // Si la sesión fue creada por `init`/`reset` sin `--session` y aún está virgen en q0,
      // enlazar automáticamente al primer sessionId real que envíe el agente (Codex, Claude Code, etc.).
      if (
        ctx.phase === 'pre' &&
        parsed.sessionId !== undefined &&
        !current.sessionBound &&
        workingSnapshot.requestsUsed === 0 &&
        workingSnapshot.state === def.initialState &&
        workingSnapshot.pendingAttempt === null
      ) {
        workingSnapshot = {
          ...workingSnapshot,
          sessionId: parsed.sessionId,
        };
      }

      // Política opcional de expiración de pendingAttempt huérfano: deriva a REVIEW (nunca asume éxito).
      if (
        ctx.phase === 'pre' &&
        workingSnapshot.pendingAttempt !== null &&
        config.store.pendingTimeoutMs !== undefined &&
        current.pendingOpenedAt !== null
      ) {
        const elapsed = Date.now() - Date.parse(current.pendingOpenedAt);
        if (Number.isFinite(elapsed) && elapsed > config.store.pendingTimeoutMs) {
          const reconciled = reconcile(def, workingSnapshot, { mode: 'mark_unknown' });
          workingSnapshot = reconciled.snapshot;
        }
      }

      const sessionId = parsed.sessionId ?? workingSnapshot.sessionId;

      if (ctx.phase === 'pre') {
        const attemptId = parsed.attemptId ?? `att-${randomUUID()}`;
        const target = overrideTarget ?? verifier.measurePreTarget(parsed.action);
        const commandText = extractCommandText(parsed.rawArgs);
        const guardCheck = evaluateDeclarativeGuards(config.guards, {
          action: parsed.action,
          ...(commandText !== undefined ? { commandText } : {}),
          rawArgs: parsed.rawArgs,
          getBranch: () => readGitBranch(effectiveCwd),
        });
        const event: PreHookEvent = {
          phase: 'pre',
          sessionId,
          attemptId,
          action: parsed.action,
          fingerprint: parsed.fingerprint,
          ...(target !== undefined ? { target } : {}),
          ...(guardCheck !== null ? { guardRefusal: guardCheck.message } : {}),
        };
        const stepResult = step(def, workingSnapshot, event);
        return {
          nextSnapshot: stepResult.snapshot,
          result: stepResult,
          audit: {
            kind: 'step',
            sessionId: stepResult.snapshot.sessionId,
            previousState: stepResult.previousState,
            nextState: stepResult.nextState,
            detail: {
              phase: 'pre',
              adapter: adapter.name,
              toolName: parsed.toolName,
              action: parsed.action,
              attemptId,
              disposition: stepResult.disposition,
              policyReason: stepResult.policyReason,
              ...(guardCheck !== null ? { guardId: guardCheck.guardId } : {}),
              ...(target ? { target } : {}),
            },
          },
        };
      }

      const fallbackAttemptId =
        workingSnapshot.pendingAttempt &&
        workingSnapshot.pendingAttempt.action === parsed.action
          ? workingSnapshot.pendingAttempt.attemptId
          : 'missing-attempt-id';
      const attemptId = parsed.attemptId ?? fallbackAttemptId;
      const outcome = parsed.outcome ?? 'ok';
      const observedTarget =
        overrideTarget ?? verifier.measurePostObservedTarget(parsed.action, outcome);

      const event: PostHookEvent = {
        phase: 'post',
        sessionId,
        attemptId,
        action: parsed.action,
        fingerprint: parsed.fingerprint,
        outcome,
        ...(observedTarget !== undefined ? { observedTarget } : {}),
      };
      const stepResult = step(def, workingSnapshot, event);
      return {
        nextSnapshot: stepResult.snapshot,
        result: stepResult,
        audit: {
          kind: 'step',
          sessionId: stepResult.snapshot.sessionId,
          previousState: stepResult.previousState,
          nextState: stepResult.nextState,
          detail: {
            phase: 'post',
            adapter: adapter.name,
            toolName: parsed.toolName,
            action: parsed.action,
            attemptId,
            outcome,
            disposition: stepResult.disposition,
            policyReason: stepResult.policyReason,
            ...(observedTarget !== undefined ? { observedTarget } : {}),
          },
        },
      };
    },
    parsed.sessionId
  );

  return adapter.format(result, { json: ctx.flags.json === true, definition: def });
}

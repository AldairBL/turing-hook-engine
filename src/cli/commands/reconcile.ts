// Comando `turing reconcile`: concilia intentos huérfanos o recupera tras estado REVIEW.
import { existsSync } from 'node:fs';
import type { AdapterOutput } from '../../adapters/index.js';
import { loadTuringConfig, resolveMachineDefinition } from '../../config/schema.js';
import {
  reconcile,
  type ReconcileRequest,
  type ReconcileResult,
} from '../../core/index.js';
import { FileStore } from '../../store/file-store.js';

export function runReconcileCommand(
  cwd: string,
  flags: Readonly<Record<string, string | boolean | undefined>>
): AdapterOutput {
  const configPath = typeof flags.config === 'string' ? flags.config : undefined;
  const config = loadTuringConfig(cwd, configPath);
  const def = resolveMachineDefinition(config);
  const rootStore = new FileStore(cwd, {
    stateDir: config.store.stateDir,
    auditLog: config.store.auditLog,
    ...(config.store.sessionScope !== undefined ? { sessionScope: config.store.sessionScope } : {}),
  });
  const sessionFilter = typeof flags.session === 'string' ? flags.session : undefined;
  const activeEnvelope = rootStore.read(def);
  const targetSessionId = sessionFilter ?? activeEnvelope?.snapshot.sessionId;
  const candidateStore =
    config.store.sessionScope === 'per-session' && targetSessionId
      ? rootStore.forSession(targetSessionId)
      : rootStore;
  const store = existsSync(candidateStore.statePath) ? candidateStore : rootStore;

  const markUnknown = flags['mark-unknown'] === true;
  const recoverTarget = typeof flags.recover === 'string' ? flags.recover.trim() : undefined;

  if ((markUnknown && recoverTarget) || (!markUnknown && !recoverTarget)) {
    throw new Error(
      'Uso: turing reconcile --mark-unknown | --recover <ESTADO_NO_TERMINAL>'
    );
  }

  const request: ReconcileRequest = markUnknown
    ? { mode: 'mark_unknown' }
    : { mode: 'recover', targetState: recoverTarget! };

  const { result } = store.withTransaction<ReconcileResult>(def, (current) => {
    const res = reconcile(def, current.snapshot, request);
    return {
      nextSnapshot: res.snapshot,
      result: res,
      audit: {
        kind: 'reconcile',
        sessionId: res.snapshot.sessionId,
        previousState: res.previousState,
        nextState: res.nextState,
        detail: {
          mode: request.mode,
          ...(request.mode === 'recover' ? { targetState: request.targetState } : {}),
          clearedAttemptId: res.clearedPendingAttempt?.attemptId ?? null,
        },
      },
    };
  });

  if (flags.json === true) {
    return {
      exitCode: 0,
      stdout: JSON.stringify(result, null, 2),
    };
  }

  return {
    exitCode: 0,
    stdout: `Conciliado (${request.mode}): ${result.previousState} -> ${result.nextState} | executableActions=[${result.executableActions.join(', ')}]`,
  };
}

// Comando `turing reset`: reinicia atómicamente la sesión al estado inicial q0.
import type { AdapterOutput } from '../../adapters/index.js';
import { loadTuringConfig, resolveMachineDefinition } from '../../config/schema.js';
import { FileStore } from '../../store/file-store.js';

export function runResetCommand(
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

  const sessionId = typeof flags.session === 'string' ? flags.session : undefined;
  const store = sessionId ? rootStore.forSession(sessionId) : rootStore;
  const envelope = store.reset(def, sessionId);

  if (flags.json === true) {
    return {
      exitCode: 0,
      stdout: JSON.stringify(
        {
          ok: true,
          definitionId: def.id,
          sessionId: envelope.snapshot.sessionId,
          state: envelope.snapshot.state,
          statePath: store.statePath,
        },
        null,
        2
      ),
    };
  }

  return {
    exitCode: 0,
    stdout: `Sesión reiniciada: ${envelope.snapshot.sessionId} -> ${envelope.snapshot.state} (${store.statePath})`,
  };
}

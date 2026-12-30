// Comando `turing sessions`: lista y agrupa sesiones persistidas por estado (inspirado en StateRunner).
import type { AdapterOutput } from '../../adapters/index.js';
import { loadTuringConfig, resolveMachineDefinition } from '../../config/schema.js';
import { FileStore, type SessionSummary } from '../../store/file-store.js';

function formatLocalTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatSessionRow(s: SessionSummary): string {
  const flags: string[] = [];
  if (s.humanReviewRequired) flags.push('REVIEW');
  if (s.isTerminal) flags.push('TERMINAL');
  if (s.hasPendingAttempt) flags.push('PENDING');
  if (s.hasReceipt) flags.push('RECEIPT');
  const suffix = flags.length > 0 ? ` [${flags.join(',')}]` : '';
  return `  - ${s.sessionId} | state=${s.state} | req=${s.requestsUsed} | denies=${s.consecutiveDenies} | ${formatLocalTimestamp(s.updatedAt)}${suffix}`;
}

export function runSessionsCommand(
  cwd: string,
  flags: Readonly<Record<string, string | boolean | undefined>>
): AdapterOutput {
  const configPath = typeof flags.config === 'string' ? flags.config : undefined;
  const config = loadTuringConfig(cwd, configPath);
  const def = resolveMachineDefinition(config);
  const store = new FileStore(cwd, {
    stateDir: config.store.stateDir,
    auditLog: config.store.auditLog,
    ...(config.store.sessionScope !== undefined ? { sessionScope: config.store.sessionScope } : {}),
  });

  if (flags.grouped === true) {
    const includeTerminal = flags['include-terminal'] === true;
    const grouped = store.groupSessionsByState(def, includeTerminal);
    if (flags.json === true) {
      return { exitCode: 0, stdout: JSON.stringify({ definitionId: def.id, grouped }, null, 2) };
    }
    const lines = [`Sesiones agrupadas (${def.id}):`];
    for (const [state, list] of Object.entries(grouped)) {
      lines.push(`${state} (${list.length}):`);
      for (const s of list) {
        lines.push(formatSessionRow(s));
      }
    }
    return { exitCode: 0, stdout: lines.join('\n') };
  }

  let sessions: SessionSummary[];
  if (typeof flags.state === 'string' && flags.state.trim().length > 0) {
    const wanted = flags.state
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    sessions = store.sessionsInState(def, ...wanted);
  } else if (flags.active === true) {
    sessions = store.listActiveSessions(def);
  } else {
    sessions = store.listSessions(def);
  }

  if (flags.json === true) {
    return {
      exitCode: 0,
      stdout: JSON.stringify({ definitionId: def.id, count: sessions.length, sessions }, null, 2),
    };
  }

  if (sessions.length === 0) {
    return {
      exitCode: 0,
      stdout: `No se encontraron sesiones para ${def.id}.`,
    };
  }

  const lines = [`Sesiones (${sessions.length}) — ${def.id}:`];
  for (const s of sessions) {
    lines.push(formatSessionRow(s));
  }
  return { exitCode: 0, stdout: lines.join('\n') };
}

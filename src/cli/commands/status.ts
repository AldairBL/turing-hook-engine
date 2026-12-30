// Comando `turing status`: inspecciona estado actual, cinta, presupuesto, recibo y auditoría.
import type { AdapterOutput } from '../../adapters/index.js';
import { loadTuringConfig, resolveMachineDefinition } from '../../config/schema.js';
import {
  computeExecutableActions,
  computeStructuralAllowedActions,
} from '../../core/index.js';
import { FileStore } from '../../store/file-store.js';

function formatLocalTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function runStatusCommand(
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
  const store = sessionFilter ? rootStore.forSession(sessionFilter) : rootStore;

  const envelope = store.read(def);
  if (!envelope) {
    const payload = {
      initialized: false,
      definitionId: def.id,
      statePath: store.statePath,
    };
    return {
      exitCode: 0,
      stdout:
        flags.json === true
          ? JSON.stringify(payload, null, 2)
          : `Sin sesión activa en ${store.statePath} (definición: ${def.id}). Ejecuta "turing reset" o "turing step".`,
    };
  }

  const snap = envelope.snapshot;
  const structural = computeStructuralAllowedActions(def, snap);
  const executable = computeExecutableActions(def, snap, structural);
  const humanReviewRequired = def.reviewStates.includes(snap.state);
  const auditTail = flags.audit === true ? store.readAuditLog().slice(-10) : undefined;

  const payload = {
    initialized: true,
    definitionId: def.id,
    sessionId: snap.sessionId,
    state: snap.state,
    head: snap.head,
    tape: snap.tape.map((c) => c.symbol),
    requestsUsed: snap.requestsUsed,
    maxRequests: def.limits.maxRequests,
    cyclesCompleted: snap.cyclesCompleted ?? 0,
    consecutiveDenies: snap.consecutiveDenies ?? 0,
    ...(def.limits.maxConsecutiveDenies !== undefined
      ? { maxConsecutiveDenies: def.limits.maxConsecutiveDenies }
      : {}),
    pendingAttempt: snap.pendingAttempt,
    pendingOpenedAt: envelope.pendingOpenedAt,
    receipt: snap.receipt,
    structuralAllowedActions: structural,
    executableActions: executable,
    humanReviewRequired,
    updatedAt: envelope.updatedAt,
    ...(auditTail !== undefined ? { recentAudit: auditTail } : {}),
  };

  if (flags.json === true) {
    return { exitCode: 0, stdout: JSON.stringify(payload, null, 2) };
  }

  const tapeView = snap.tape
    .map((c, idx) => (idx === snap.head ? `[${c.symbol}]` : c.symbol))
    .join(' ');
  const lines = [
    `Máquina:     ${def.id} (v${def.version})`,
    `Sesión:      ${snap.sessionId}`,
    `Estado:      ${snap.state}${humanReviewRequired ? ' (REQUIERE REVISIÓN HUMANA)' : ''}`,
    `Cinta:       ${tapeView}  (head=${snap.head})`,
    `Presupuesto: ${snap.requestsUsed}/${def.limits.maxRequests} solicitudes pre`,
    ...((snap.cyclesCompleted ?? 0) > 0
      ? [`Ciclos:      ${snap.cyclesCompleted} completados`]
      : []),
    ...(def.limits.maxConsecutiveDenies !== undefined
      ? [
          `Bloqueos:    ${snap.consecutiveDenies ?? 0}/${def.limits.maxConsecutiveDenies} consecutivos`,
        ]
      : []),
    `Pendiente:   ${snap.pendingAttempt ? `${snap.pendingAttempt.action} (${snap.pendingAttempt.attemptId})` : 'ninguno'}`,
    `Recibo:      ${snap.receipt ? `${snap.receipt.artifactId.slice(0, 12)} @ ${snap.receipt.scopeId}` : 'ninguno'}`,
    `Ejecutables: ${executable.length > 0 ? executable.join(', ') : '[]'}`,
  ];
  if (auditTail) {
    lines.push(`Auditoría (últimos ${auditTail.length}):`);
    for (const entry of auditTail) {
      lines.push(
        `  - ${formatLocalTimestamp(entry.timestamp)} [${entry.kind}] ${entry.previousState} -> ${entry.nextState}`
      );
    }
  }
  return { exitCode: 0, stdout: lines.join('\n') };
}

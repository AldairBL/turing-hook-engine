// Persistencia atómica y segura frente a concurrencia entre procesos del SO.
// Usa lockfile exclusivo (O_CREAT|O_EXCL) con detección de locks huérfanos + escritura tmp + fsync + rename.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  appendFileSync,
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  createInitialSnapshot,
  isTerminalState,
  validateSnapshot,
  type MachineSnapshot,
  type StateId,
  type TuringMachineDefinition,
} from '../core/index.js';

export interface PersistedStateEnvelope {
  readonly schemaVersion: 2;
  readonly updatedAt: string;
  readonly pendingOpenedAt: string | null;
  /** False tras `init`/`reset` sin `--session`; se enlaza automáticamente al primer `sessionId` real del agente. */
  readonly sessionBound: boolean;
  readonly snapshot: MachineSnapshot;
}

export interface AuditRecord {
  readonly timestamp: string;
  readonly kind: 'step' | 'reset' | 'reconcile';
  readonly sessionId: string;
  readonly previousState: string;
  readonly nextState: string;
  readonly detail: Record<string, unknown>;
}

export interface TransitionEvent {
  readonly timestamp: string;
  readonly kind: 'step' | 'reset' | 'reconcile';
  readonly sessionId: string;
  readonly previousState: StateId;
  readonly nextState: StateId;
  readonly snapshot: MachineSnapshot;
  readonly detail: Record<string, unknown>;
}

export interface SessionSummary {
  readonly sessionId: string;
  readonly definitionId: string;
  readonly state: StateId;
  readonly isTerminal: boolean;
  readonly humanReviewRequired: boolean;
  readonly requestsUsed: number;
  readonly consecutiveDenies: number;
  readonly hasPendingAttempt: boolean;
  readonly hasReceipt: boolean;
  readonly updatedAt: string;
  readonly statePath: string;
}

export interface FileStoreOptions {
  readonly stateDir?: string;
  readonly auditLog?: boolean;
  readonly sessionScope?: 'per-session' | 'single';
  readonly lockTimeoutMs?: number;
  readonly staleLockMs?: number;
  /** Callback opcional disparado únicamente después de persistir con éxito y liberar el lock. */
  readonly onTransition?: (event: TransitionEvent) => void;
  /** Uso interno para instancias por sesión: archivo espejo principal (`.turing/state.json`). */
  readonly mirrorStatePath?: string;
  /** Uso interno: sobrescribe la ruta exacta de state.json para una sesión aislada. */
  readonly customStatePath?: string;
  /** Uso interno: sobrescribe la ruta exacta de state.lock para una sesión aislada. */
  readonly customLockPath?: string;
}

interface LockPayload {
  readonly pid: number;
  readonly token: string;
  readonly acquiredAt: number;
}

const SLEEP_ARRAY = new Int32Array(new SharedArrayBuffer(4));

function sleepSync(ms: number): void {
  Atomics.wait(SLEEP_ARRAY, 0, 0, Math.max(1, ms));
}

function isProcessAlive(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return code === 'EPERM';
  }
}

export class FileStore {
  readonly projectRoot: string;
  readonly stateDir: string;
  readonly sessionsDir: string;
  readonly statePath: string;
  readonly lockPath: string;
  readonly auditPath: string;
  readonly auditLog: boolean;
  readonly sessionScope: 'per-session' | 'single';
  readonly lockTimeoutMs: number;
  readonly staleLockMs: number;
  private readonly onTransition: ((event: TransitionEvent) => void) | undefined;
  private readonly mirrorStatePath: string | undefined;

  constructor(projectRoot: string, options?: FileStoreOptions) {
    this.projectRoot = projectRoot;
    this.stateDir = resolve(projectRoot, options?.stateDir ?? '.turing');
    this.sessionsDir = join(this.stateDir, 'sessions');
    this.statePath = options?.customStatePath ?? join(this.stateDir, 'state.json');
    this.lockPath = options?.customLockPath ?? join(this.stateDir, 'state.lock');
    this.auditPath = join(this.stateDir, 'audit.jsonl');
    this.auditLog = options?.auditLog ?? true;
    this.sessionScope = options?.sessionScope ?? 'single';
    this.lockTimeoutMs = options?.lockTimeoutMs ?? 5000;
    this.staleLockMs = options?.staleLockMs ?? 10000;
    this.onTransition = options?.onTransition;
    this.mirrorStatePath = options?.mirrorStatePath;
  }

  /**
   * En modo `per-session`, devuelve un FileStore aislado para `sessionId` dentro de `.turing/sessions/`
   * que refleja el último estado en `.turing/state.json` para que `turing status` siga funcionando sin flags.
   */
  forSession(sessionId?: string): FileStore {
    if (this.sessionScope !== 'per-session' || !sessionId || sessionId.trim().length === 0) {
      return this;
    }
    const key = createHash('sha256').update(sessionId.trim()).digest('hex').slice(0, 16);
    return new FileStore(this.projectRoot, {
      stateDir: this.stateDir,
      auditLog: this.auditLog,
      sessionScope: 'single',
      lockTimeoutMs: this.lockTimeoutMs,
      staleLockMs: this.staleLockMs,
      ...(this.onTransition ? { onTransition: this.onTransition } : {}),
      customStatePath: join(this.sessionsDir, `${key}.json`),
      customLockPath: join(this.sessionsDir, `${key}.lock`),
      mirrorStatePath: this.statePath,
    });
  }

  private ensureDir(): void {
    mkdirSync(this.stateDir, { recursive: true });
    mkdirSync(dirname(this.statePath), { recursive: true });
  }

  private acquireLock(): string {
    this.ensureDir();
    const token = `${process.pid}-${randomBytes(8).toString('hex')}`;
    const deadline = Date.now() + this.lockTimeoutMs;
    let attempt = 0;

    while (true) {
      const payload: LockPayload = { pid: process.pid, token, acquiredAt: Date.now() };
      try {
        const fd = openSync(this.lockPath, 'wx', 0o600);
        try {
          writeFileSync(fd, JSON.stringify(payload), 'utf8');
        } finally {
          closeSync(fd);
        }
        return token;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code !== 'EEXIST') {
          throw err;
        }
      }

      // Comprobar si el lock existente quedó huérfano (proceso muerto o expirado)
      if (this.tryCleanStaleLock()) {
        continue;
      }

      if (Date.now() >= deadline) {
        throw new Error(
          `Timeout (${this.lockTimeoutMs} ms) esperando lock exclusivo en ${this.lockPath}`
        );
      }

      attempt++;
      sleepSync(Math.min(20, 2 + attempt * 2));
    }
  }

  private tryCleanStaleLock(): boolean {
    try {
      const raw = readFileSync(this.lockPath, 'utf8');
      let parsed: Partial<LockPayload> | null = null;
      try {
        parsed = JSON.parse(raw) as Partial<LockPayload>;
      } catch {
        // Archivo truncado o corrupto: solo limpiar si excede tiempo mínimo de creación
        const st = statSync(this.lockPath);
        if (Date.now() - st.mtimeMs > Math.min(this.staleLockMs, 1000)) {
          unlinkSync(this.lockPath);
          return true;
        }
        return false;
      }

      const ageMs =
        typeof parsed.acquiredAt === 'number' ? Date.now() - parsed.acquiredAt : this.staleLockMs + 1;
      const deadOwner = typeof parsed.pid === 'number' && !isProcessAlive(parsed.pid);

      if (deadOwner || ageMs > this.staleLockMs) {
        unlinkSync(this.lockPath);
        return true;
      }
      return false;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      return code === 'ENOENT';
    }
  }

  private releaseLock(token: string): void {
    try {
      const raw = readFileSync(this.lockPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LockPayload>;
      if (parsed.token === token) {
        unlinkSync(this.lockPath);
      }
    } catch {
      // Si ya fue removido o expiró, no borrar un lock ajeno.
    }
  }

  private readEnvelopeUnlocked(): PersistedStateEnvelope | null {
    if (!existsSync(this.statePath)) return null;
    const raw = readFileSync(this.statePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedStateEnvelope>;
    if (parsed.schemaVersion !== 2 || !parsed.snapshot) {
      throw new Error(`Formato de estado no soportado en ${this.statePath}`);
    }
    return {
      schemaVersion: 2,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      pendingOpenedAt: typeof parsed.pendingOpenedAt === 'string' ? parsed.pendingOpenedAt : null,
      sessionBound: typeof parsed.sessionBound === 'boolean' ? parsed.sessionBound : true,
      snapshot: parsed.snapshot,
    };
  }

  private writeEnvelopeToPathAtomic(targetPath: string, envelope: PersistedStateEnvelope): void {
    mkdirSync(dirname(targetPath), { recursive: true });
    const tmpPath = join(
      dirname(targetPath),
      `.state.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
    );
    const data = JSON.stringify(envelope, null, 2) + '\n';
    const fd = openSync(tmpPath, 'wx', 0o600);
    try {
      writeFileSync(fd, data, 'utf8');
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmpPath, targetPath);
  }

  private writeEnvelopeAtomicUnlocked(envelope: PersistedStateEnvelope): void {
    this.ensureDir();
    this.writeEnvelopeToPathAtomic(this.statePath, envelope);
    if (this.mirrorStatePath && this.mirrorStatePath !== this.statePath) {
      this.writeEnvelopeToPathAtomic(this.mirrorStatePath, envelope);
    }
  }

  private appendAuditUnlocked(record: AuditRecord): void {
    if (!this.auditLog) return;
    this.ensureDir();
    appendFileSync(this.auditPath, JSON.stringify(record) + '\n', 'utf8');
  }

  /** Lectura consistente sin modificar disco (retorna null si aún no existe sesión). */
  read(def: TuringMachineDefinition): PersistedStateEnvelope | null {
    const env = this.readEnvelopeUnlocked();
    if (!env) return null;
    validateSnapshot(def, env.snapshot);
    return env;
  }

  /** Inicializa o reinicia la sesión atómicamente bajo lock exclusivo. */
  reset(def: TuringMachineDefinition, sessionId?: string): PersistedStateEnvelope {
    const token = this.acquireLock();
    let envelope!: PersistedStateEnvelope;
    let event: TransitionEvent | undefined;
    try {
      const previous = this.existsUnsafe() ? this.tryReadStateId() : null;
      const sid = sessionId ?? `sess-${randomUUID()}`;
      const snapshot = createInitialSnapshot(def, sid);
      envelope = {
        schemaVersion: 2,
        updatedAt: new Date().toISOString(),
        pendingOpenedAt: null,
        sessionBound: sessionId !== undefined,
        snapshot,
      };
      if (this.sessionScope === 'per-session' && sessionId === undefined && existsSync(this.sessionsDir)) {
        rmSync(this.sessionsDir, { recursive: true, force: true });
      }
      this.writeEnvelopeAtomicUnlocked(envelope);
      const record: AuditRecord = {
        timestamp: envelope.updatedAt,
        kind: 'reset',
        sessionId: sid,
        previousState: previous ?? 'NONE',
        nextState: snapshot.state,
        detail: { definitionId: def.id },
      };
      this.appendAuditUnlocked(record);
      event = {
        ...record,
        snapshot,
      };
    } finally {
      this.releaseLock(token);
    }
    if (event && this.onTransition) {
      this.onTransition(event);
    }
    return envelope;
  }

  /**
   * Ejecuta una transacción atómica lectura -> transformación -> escritura bajo lock exclusivo.
   * Si el archivo de estado no existe todavía, crea automáticamente una sesión inicial.
   */
  withTransaction<T>(
    def: TuringMachineDefinition,
    fn: (current: PersistedStateEnvelope) => {
      readonly nextSnapshot: MachineSnapshot;
      readonly result: T;
      readonly audit?: Omit<AuditRecord, 'timestamp'>;
    },
    defaultSessionId?: string
  ): { readonly envelope: PersistedStateEnvelope; readonly result: T } {
    const token = this.acquireLock();
    let output!: { readonly envelope: PersistedStateEnvelope; readonly result: T };
    let transitionEvent: TransitionEvent | undefined;
    try {
      let current = this.readEnvelopeUnlocked();
      if (!current) {
        const sid = defaultSessionId ?? `sess-${randomUUID()}`;
        current = {
          schemaVersion: 2,
          updatedAt: new Date().toISOString(),
          pendingOpenedAt: null,
          sessionBound: defaultSessionId !== undefined,
          snapshot: createInitialSnapshot(def, sid),
        };
      } else {
        validateSnapshot(def, current.snapshot);
      }

      const { nextSnapshot, result, audit } = fn(current);
      validateSnapshot(def, nextSnapshot);

      const now = new Date().toISOString();
      const pendingOpenedAt =
        nextSnapshot.pendingAttempt === null
          ? null
          : current.snapshot.pendingAttempt?.attemptId === nextSnapshot.pendingAttempt.attemptId
            ? current.pendingOpenedAt ?? now
            : now;

      const envelope: PersistedStateEnvelope = {
        schemaVersion: 2,
        updatedAt: now,
        pendingOpenedAt,
        sessionBound: current.sessionBound || nextSnapshot.requestsUsed > 0,
        snapshot: nextSnapshot,
      };

      this.writeEnvelopeAtomicUnlocked(envelope);
      if (audit) {
        const record: AuditRecord = { timestamp: now, ...audit };
        this.appendAuditUnlocked(record);
        transitionEvent = { ...record, snapshot: nextSnapshot };
      }
      output = { envelope, result };
    } finally {
      this.releaseLock(token);
    }
    if (transitionEvent && this.onTransition) {
      this.onTransition(transitionEvent);
    }
    return output;
  }

  /**
   * Lista todas las sesiones persistidas (`.turing/sessions/*.json` y respaldo `.turing/state.json`),
   * ordenadas por actualización más reciente.
   */
  listSessions(def: TuringMachineDefinition): SessionSummary[] {
    const byId = new Map<string, SessionSummary>();
    const readFileAsSummary = (filePath: string) => {
      if (!existsSync(filePath)) return;
      try {
        const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as PersistedStateEnvelope;
        if (parsed.schemaVersion !== 2 || !parsed.snapshot) return;
        if (parsed.snapshot.definitionId !== def.id) return;
        validateSnapshot(def, parsed.snapshot);
        const snap = parsed.snapshot;
        const summary: SessionSummary = {
          sessionId: snap.sessionId,
          definitionId: snap.definitionId,
          state: snap.state,
          isTerminal: isTerminalState(def, snap.state),
          humanReviewRequired: def.reviewStates.includes(snap.state),
          requestsUsed: snap.requestsUsed,
          consecutiveDenies: snap.consecutiveDenies ?? 0,
          hasPendingAttempt: snap.pendingAttempt !== null,
          hasReceipt: snap.receipt !== null,
          updatedAt: parsed.updatedAt,
          statePath: filePath,
        };
        const existing = byId.get(snap.sessionId);
        if (!existing || Date.parse(summary.updatedAt) >= Date.parse(existing.updatedAt)) {
          byId.set(snap.sessionId, summary);
        }
      } catch {
        // Ignorar archivos corruptos o de otra definición al listar.
      }
    };

    if (existsSync(this.sessionsDir)) {
      for (const entry of readdirSync(this.sessionsDir)) {
        if (entry.endsWith('.json')) {
          readFileAsSummary(join(this.sessionsDir, entry));
        }
      }
    }
    readFileAsSummary(this.statePath);

    return Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    );
  }

  /** Devuelve únicamente las sesiones en estados no terminales (OCP-safe ante nuevos estados F). */
  listActiveSessions(def: TuringMachineDefinition): SessionSummary[] {
    return this.listSessions(def).filter((s) => !s.isTerminal);
  }

  /** Filtra sesiones que se encuentran en cualquiera de los estados declarados (fail-closed si un estado no existe en Q). */
  sessionsInState(def: TuringMachineDefinition, ...states: StateId[]): SessionSummary[] {
    const wanted = new Set<StateId>();
    for (const s of states) {
      if (!def.states.includes(s)) {
        throw new Error(`Estado no declarado en ${def.id}: "${s}" (válidos: ${def.states.join(', ')})`);
      }
      wanted.add(s);
    }
    if (wanted.size === 0) return [];
    return this.listSessions(def).filter((s) => wanted.has(s.state));
  }

  /** Agrupa sesiones por estado declarado en orden de declaración (omite terminales salvo `includeTerminal=true`). */
  groupSessionsByState(
    def: TuringMachineDefinition,
    includeTerminal = false
  ): Record<StateId, SessionSummary[]> {
    const groups: Record<StateId, SessionSummary[]> = {};
    for (const state of def.states) {
      if (!includeTerminal && isTerminalState(def, state)) continue;
      groups[state] = [];
    }
    for (const session of this.listSessions(def)) {
      if (!includeTerminal && session.isTerminal) continue;
      if (!groups[session.state]) {
        groups[session.state] = [];
      }
      groups[session.state]!.push(session);
    }
    return groups;
  }

  readAuditLog(): AuditRecord[] {
    if (!existsSync(this.auditPath)) return [];
    const content = readFileSync(this.auditPath, 'utf8').trim();
    if (!content) return [];
    return content
      .split('\n')
      .filter((line) => line.trim().length > 0)
      .map((line) => JSON.parse(line) as AuditRecord);
  }

  private existsUnsafe(): boolean {
    return existsSync(this.statePath);
  }

  private tryReadStateId(): string | null {
    try {
      return this.readEnvelopeUnlocked()?.snapshot.state ?? null;
    } catch {
      return null;
    }
  }
}

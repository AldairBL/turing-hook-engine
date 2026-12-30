import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { buildCodeRefactorDefinition } from '../../src/config/presets/code-refactor.js';
import { step } from '../../src/core/index.js';
import { FileStore, type TransitionEvent } from '../../src/store/file-store.js';

const PROJECT_ROOT = resolve(import.meta.dirname, '..', '..');

function runChild(script: string, cwd: string): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += String(d)));
    child.stderr.on('data', (d) => (stderr += String(d)));
    child.on('close', (code) => resolvePromise({ code, stdout: stdout.trim(), stderr: stderr.trim() }));
  });
}

describe('store/FileStore — concurrencia entre procesos del SO y recuperación de locks', () => {
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'turing-store-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('serializa 8 procesos OS concurrentes sin corrupción ni actualizaciones perdidas y bloquea carrera de pendingAttempt', async () => {
    const dir = makeTempDir();
    const def = buildCodeRefactorDefinition({ maxRequests: 20 });
    const store = new FileStore(dir);
    store.reset(def, 'race-session');

    const distEntry = join(PROJECT_ROOT, 'dist', 'index.js');
    const workerScript = (workerId: number) => `
      import { FileStore, buildCodeRefactorDefinition, step } from ${JSON.stringify(distEntry)};
      const def = buildCodeRefactorDefinition({ maxRequests: 20 });
      const store = new FileStore(${JSON.stringify(dir)});
      const { result } = store.withTransaction(def, (current) => {
        const res = step(def, current.snapshot, {
          phase: 'pre',
          sessionId: current.snapshot.sessionId,
          attemptId: 'att-${workerId}',
          action: 'READ_FILE',
          fingerprint: 'read-${workerId}',
        });
        return {
          nextSnapshot: res.snapshot,
          result: { disposition: res.disposition, reason: res.policyReason },
          audit: {
            kind: 'step',
            sessionId: res.snapshot.sessionId,
            previousState: res.previousState,
            nextState: res.nextState,
            detail: { workerId: ${workerId}, disposition: res.disposition },
          },
        };
      });
      console.log(JSON.stringify(result));
    `;

    const outcomes = await Promise.all(
      Array.from({ length: 8 }, (_, idx) => runChild(workerScript(idx + 1), dir))
    );

    for (const o of outcomes) {
      expect(o.code, `worker stderr: ${o.stderr}`).toBe(0);
    }

    const parsed = outcomes.map((o) => JSON.parse(o.stdout) as { disposition: string; reason: string });
    const permits = parsed.filter((p) => p.disposition === 'PERMIT');
    const pendingDenies = parsed.filter(
      (p) => p.disposition === 'DENY' && p.reason === 'pending_attempt'
    );

    // Exactamente 1 proceso gana el intento y los otros 7 ven pending_attempt (0 corrupción, 0 doble PERMIT)
    expect(permits).toHaveLength(1);
    expect(pendingDenies).toHaveLength(7);

    const finalEnv = store.read(def);
    expect(finalEnv).not.toBeNull();
    expect(finalEnv!.snapshot.state).toBe('READING');
    expect(finalEnv!.snapshot.requestsUsed).toBe(8);
    expect(finalEnv!.snapshot.pendingAttempt).not.toBeNull();

    // 1 reset + 8 pasos concurrentes = 9 registros íntegros en audit.jsonl
    const audit = store.readAuditLog();
    expect(audit).toHaveLength(9);
  });

  it('limpia automáticamente un lockfile huérfano de un PID inexistente sin bloquear la sesión', () => {
    const dir = makeTempDir();
    const def = buildCodeRefactorDefinition();
    const store = new FileStore(dir);
    store.reset(def, 'stale-lock-session');

    // Simula un proceso que murió abruptamente dejando state.lock con PID inexistente
    mkdirSync(store.stateDir, { recursive: true });
    writeFileSync(
      store.lockPath,
      JSON.stringify({ pid: 999999, token: 'dead-token', acquiredAt: Date.now() }),
      'utf8'
    );

    const { envelope, result } = store.withTransaction(def, (current) => {
      const res = step(def, current.snapshot, {
        phase: 'pre',
        sessionId: current.snapshot.sessionId,
        attemptId: 'att-after-crash',
        action: 'READ_FILE',
        fingerprint: 'fp',
      });
      return { nextSnapshot: res.snapshot, result: res };
    });

    expect(result.disposition).toBe('PERMIT');
    expect(envelope.snapshot.state).toBe('READING');
    expect(envelope.pendingOpenedAt).not.toBeNull();
  });

  it('dispara onTransition solo tras persistir y soporta consultas multi-sesión (listActiveSessions, sessionsInState, groupSessionsByState)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'turing-store-multi-'));
    tempDirs.push(dir);
    const def = buildCodeRefactorDefinition({ enableGitPush: false });
    const events: TransitionEvent[] = [];

    const rootStore = new FileStore(dir, {
      sessionScope: 'per-session',
      onTransition: (ev) => events.push(ev),
    });

    // Sesión A: avanza a CONTEXT_READ (activa)
    const storeA = rootStore.forSession('sess-a');
    storeA.withTransaction(
      def,
      (cur) => {
        const pre = step(def, cur.snapshot, {
          phase: 'pre',
          sessionId: 'sess-a',
          attemptId: 'a1',
          action: 'READ_FILE',
          fingerprint: 'r1',
        });
        const post = step(def, pre.snapshot, {
          phase: 'post',
          sessionId: 'sess-a',
          attemptId: 'a1',
          action: 'READ_FILE',
          fingerprint: 'r1',
          outcome: 'ok',
        });
        return {
          nextSnapshot: post.snapshot,
          result: post,
          audit: {
            kind: 'step',
            sessionId: 'sess-a',
            previousState: 'IDLE',
            nextState: post.nextState,
            detail: {},
          },
        };
      },
      'sess-a'
    );

    // Sesión B: queda en REVIEW (terminal de revisión)
    const storeB = rootStore.forSession('sess-b');
    storeB.withTransaction(
      def,
      (cur) => {
        const pre = step(def, cur.snapshot, {
          phase: 'pre',
          sessionId: 'sess-b',
          attemptId: 'b1',
          action: 'READ_FILE',
          fingerprint: 'r1',
        });
        const post = step(def, pre.snapshot, {
          phase: 'post',
          sessionId: 'sess-b',
          attemptId: 'b1',
          action: 'READ_FILE',
          fingerprint: 'r1',
          outcome: 'unknown',
        });
        return {
          nextSnapshot: post.snapshot,
          result: post,
          audit: {
            kind: 'step',
            sessionId: 'sess-b',
            previousState: 'IDLE',
            nextState: post.nextState,
            detail: {},
          },
        };
      },
      'sess-b'
    );

    expect(events.length).toBe(2);
    expect(events[0]?.sessionId).toBe('sess-a');
    expect(events[0]?.nextState).toBe('CONTEXT_READ');
    expect(events[1]?.sessionId).toBe('sess-b');
    expect(events[1]?.nextState).toBe('REVIEW');

    expect(rootStore.listSessions(def).map((s) => s.sessionId).sort()).toEqual(['sess-a', 'sess-b']);
    expect(rootStore.listActiveSessions(def).map((s) => s.sessionId)).toEqual(['sess-a']);
    expect(rootStore.sessionsInState(def, 'REVIEW').map((s) => s.sessionId)).toEqual(['sess-b']);
    expect(() => rootStore.sessionsInState(def, 'ESTADO_INEXISTENTE')).toThrow(/Estado no declarado/);

    const activeGrouped = rootStore.groupSessionsByState(def, false);
    expect(activeGrouped.CONTEXT_READ?.map((s) => s.sessionId)).toEqual(['sess-a']);
    expect(activeGrouped.REVIEW).toBeUndefined();

    const allGrouped = rootStore.groupSessionsByState(def, true);
    expect(allGrouped.REVIEW?.map((s) => s.sessionId)).toEqual(['sess-b']);
  });
});

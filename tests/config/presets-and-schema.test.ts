import { describe, expect, it } from 'vitest';
import {
  buildDefaultConfig,
  parseTuringConfig,
  resolveMachineDefinition,
} from '../../src/config/schema.js';
import { evaluateDeclarativeGuards } from '../../src/config/guards.js';
import { formatFactualSummary } from '../../src/adapters/index.js';
import {
  buildCodeRefactorDefinition,
  buildDbMigrationDefinition,
  buildStrictTddDefinition,
} from '../../src/config/presets/index.js';
import { createInitialSnapshot, step, type ArtifactTarget } from '../../src/core/index.js';

describe('config/presets & schema', () => {
  it('strict-tdd obliga ciclo completo READ -> EDIT_TEST -> RUN_TESTS(fail=ROJO) -> EDIT_FILE -> RUN_TESTS(ok=VERDE) -> GIT_COMMIT', () => {
    const def = buildStrictTddDefinition({ maxRequests: 20 });
    const target: ArtifactTarget = { artifactId: 'tdd-tree-1', scopeId: 'suite:tdd:v1' };
    let snap = createInitialSnapshot(def, 'tdd-1');

    // No puede editar implementación ni escribir test antes de leer
    const earlyEdit = step(def, snap, {
      phase: 'pre',
      sessionId: 'tdd-1',
      attemptId: 'e0',
      action: 'EDIT_FILE',
      fingerprint: 'edit',
    });
    expect(earlyEdit.disposition).toBe('DENY');

    // 1. READ_FILE ok -> CONTEXT_READ
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'tdd-1',
      attemptId: 'a1',
      action: 'READ_FILE',
      fingerprint: 'r1',
    }).snapshot;
    snap = step(def, snap, {
      phase: 'post',
      sessionId: 'tdd-1',
      attemptId: 'a1',
      action: 'READ_FILE',
      fingerprint: 'r1',
      outcome: 'ok',
    }).snapshot;
    expect(snap.state).toBe('CONTEXT_READ');

    // Aún no puede editar implementación (solo EDIT_TEST)
    const implBeforeTest = step(def, snap, {
      phase: 'pre',
      sessionId: 'tdd-1',
      attemptId: 'e1',
      action: 'EDIT_FILE',
      fingerprint: 'impl',
    });
    expect(implBeforeTest.disposition).toBe('DENY');

    // 2. EDIT_TEST ok -> TEST_WRITTEN
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'tdd-1',
      attemptId: 'a2',
      action: 'EDIT_TEST',
      fingerprint: 't1',
    }).snapshot;
    snap = step(def, snap, {
      phase: 'post',
      sessionId: 'tdd-1',
      attemptId: 'a2',
      action: 'EDIT_TEST',
      fingerprint: 't1',
      outcome: 'ok',
    }).snapshot;
    expect(snap.state).toBe('TEST_WRITTEN');

    // 3a. Si RUN_TESTS pasa en VERIFYING_RED, NO confirma rojo (vuelve a TEST_WRITTEN)
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'tdd-1',
      attemptId: 'a3',
      action: 'RUN_TESTS',
      fingerprint: 'red-pass',
      target,
    }).snapshot;
    snap = step(def, snap, {
      phase: 'post',
      sessionId: 'tdd-1',
      attemptId: 'a3',
      action: 'RUN_TESTS',
      fingerprint: 'red-pass',
      outcome: 'ok',
      observedTarget: target,
    }).snapshot;
    expect(snap.state).toBe('TEST_WRITTEN');

    // 3b. RUN_TESTS fail -> RED_CONFIRMED
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'tdd-1',
      attemptId: 'a4',
      action: 'RUN_TESTS',
      fingerprint: 'red-fail',
      target,
    }).snapshot;
    snap = step(def, snap, {
      phase: 'post',
      sessionId: 'tdd-1',
      attemptId: 'a4',
      action: 'RUN_TESTS',
      fingerprint: 'red-fail',
      outcome: 'fail',
      observedTarget: null,
    }).snapshot;
    expect(snap.state).toBe('RED_CONFIRMED');

    // 4. EDIT_FILE -> IMPLEMENTING -> RUN_TESTS ok -> GREEN_VERIFIED -> GIT_COMMIT ok -> DONE
    for (const [idx, action] of (['EDIT_FILE', 'RUN_TESTS', 'GIT_COMMIT'] as const).entries()) {
      const pre = step(def, snap, {
        phase: 'pre',
        sessionId: 'tdd-1',
        attemptId: `g-${idx}`,
        action,
        fingerprint: action,
        target,
      });
      expect(pre.disposition).toBe('PERMIT');
      const post = step(def, pre.snapshot, {
        phase: 'post',
        sessionId: 'tdd-1',
        attemptId: `g-${idx}`,
        action,
        fingerprint: action,
        outcome: 'ok',
        observedTarget: target,
      });
      snap = post.snapshot;
    }
    expect(snap.state).toBe('DONE');
  });

  it('code-refactor con allowGlobalRead=true habilita lecturas auxiliares sin perder r1 en IDLE', () => {
    const def = buildCodeRefactorDefinition({ allowGlobalRead: true });
    let snap = createInitialSnapshot(def, 'gread-1');

    const firstRead = step(def, snap, {
      phase: 'pre',
      sessionId: 'gread-1',
      attemptId: 'a1',
      action: 'READ_FILE',
      fingerprint: 'r1',
    });
    expect(firstRead.nextState).toBe('READING');
    expect(firstRead.snapshot.pendingAttempt).not.toBeNull();

    snap = step(def, firstRead.snapshot, {
      phase: 'post',
      sessionId: 'gread-1',
      attemptId: 'a1',
      action: 'READ_FILE',
      fingerprint: 'r1',
      outcome: 'ok',
    }).snapshot;
    expect(snap.state).toBe('CONTEXT_READ');

    const extraRead = step(def, snap, {
      phase: 'pre',
      sessionId: 'gread-1',
      attemptId: 'a2',
      action: 'READ_FILE',
      fingerprint: 'r2',
    });
    expect(extraRead.disposition).toBe('PERMIT');
    expect(extraRead.nextState).toBe('CONTEXT_READ');
    expect(extraRead.snapshot.pendingAttempt).toBeNull();
  });

  it('parseTuringConfig valida opciones y rechaza configuraciones inválidas', () => {
    const defCfg = buildDefaultConfig('code-refactor');
    expect(defCfg.enableGitPush).toBe(true);
    expect(buildDefaultConfig('code-refactor', { enableGitPush: false }).enableGitPush).toBe(false);
    expect(buildDefaultConfig('code-refactor', { guardMode: 'strict-allowlist' }).enableGitPush).toBe(false);
    expect(
      buildDefaultConfig('code-refactor', { guardMode: 'strict-allowlist', enableGitPush: true }).enableGitPush
    ).toBe(true);
    expect(buildDefaultConfig('db-migration').enableGitPush).toBeUndefined();
    const parsed = parseTuringConfig(defCfg);
    const machine = resolveMachineDefinition(parsed);
    expect(machine.id).toBe('code-refactor-v2');

    expect(() => parseTuringConfig({ preset: 'no-existe' })).toThrow(/preset inválido/);
    expect(() =>
      parseTuringConfig({
        preset: 'code-refactor',
        toolMapping: { commandPatterns: [{ pattern: '[invalid(', action: 'RUN_TESTS' }] },
      })
    ).toThrow(/expresión regular inválida/);
    expect(() =>
      parseTuringConfig({
        preset: 'code-refactor',
        toolMapping: { protectedFilePatterns: ['[invalid('] },
      })
    ).toThrow(/expresión regular inválida/);
    expect(
      parseTuringConfig({
        preset: 'code-refactor',
        toolMapping: { protectedFilePatterns: [] },
      }).toolMapping.protectedFilePatterns
    ).toEqual([]);
    expect(() => parseTuringConfig({ limits: { repeatThreshold: 1 } })).toThrow(/repeatThreshold/);
  });

  it('code-refactor con enableGitPush, allowReadOnlyShell y allowChecks protege GIT_PUSH con recibo de HEAD^{tree}', () => {
    const def = buildCodeRefactorDefinition({
      enableGitPush: true,
      allowReadOnlyShell: true,
      allowChecks: true,
      maxRequests: 20,
    });
    const tree1: ArtifactTarget = { artifactId: 'tree-commit-1', scopeId: 'suite:v1' };
    const treeOther: ArtifactTarget = { artifactId: 'tree-altered', scopeId: 'suite:v1' };
    let snap = createInitialSnapshot(def, 'push-1');

    // Inspección shell y checks permitidos sin abrir pendingAttempt
    const ro = step(def, snap, {
      phase: 'pre',
      sessionId: 'push-1',
      attemptId: 'ro-1',
      action: 'READ_ONLY_SHELL',
      fingerprint: 'git-status',
    });
    expect(ro.disposition).toBe('PERMIT');
    expect(ro.snapshot.pendingAttempt).toBeNull();
    snap = ro.snapshot;

    const chk = step(def, snap, {
      phase: 'pre',
      sessionId: 'push-1',
      attemptId: 'chk-1',
      action: 'RUN_CHECK',
      fingerprint: 'tsc',
    });
    expect(chk.disposition).toBe('PERMIT');
    expect(chk.snapshot.pendingAttempt).toBeNull();
    snap = chk.snapshot;

    // GIT_PUSH bloqueado en IDLE
    const earlyPush = step(def, snap, {
      phase: 'pre',
      sessionId: 'push-1',
      attemptId: 'p0',
      action: 'GIT_PUSH',
      fingerprint: 'push',
      target: tree1,
    });
    expect(earlyPush.disposition).toBe('DENY');
    snap = earlyPush.snapshot;

    // READ -> EDIT -> RUN_TESTS -> GIT_COMMIT deja estado en COMMITTED (aún no DONE)
    for (const [idx, action] of (['READ_FILE', 'EDIT_FILE', 'RUN_TESTS', 'GIT_COMMIT'] as const).entries()) {
      const pre = step(def, snap, {
        phase: 'pre',
        sessionId: 'push-1',
        attemptId: `op-${idx}`,
        action,
        fingerprint: action,
        target: tree1,
      });
      expect(pre.disposition).toBe('PERMIT');
      const post = step(def, pre.snapshot, {
        phase: 'post',
        sessionId: 'push-1',
        attemptId: `op-${idx}`,
        action,
        fingerprint: action,
        outcome: 'ok',
        observedTarget: tree1,
      });
      snap = post.snapshot;
    }
    expect(snap.state).toBe('COMMITTED');

    // Si HEAD cambió externamente, GIT_PUSH falla por stale_receipt
    const stalePush = step(def, snap, {
      phase: 'pre',
      sessionId: 'push-1',
      attemptId: 'p-stale',
      action: 'GIT_PUSH',
      fingerprint: 'push',
      target: treeOther,
    });
    expect(stalePush.disposition).toBe('DENY');
    expect(stalePush.policyReason).toBe('stale_receipt');
    expect(stalePush.nextState).toBe('EDITING');

    // Desde COMMITTED válido: push fallido mantiene COMMITTED; push exitoso cierra en DONE
    const pushFailPre = step(def, snap, {
      phase: 'pre',
      sessionId: 'push-1',
      attemptId: 'p-fail',
      action: 'GIT_PUSH',
      fingerprint: 'push-1',
      target: tree1,
    });
    expect(pushFailPre.disposition).toBe('PERMIT');
    expect(pushFailPre.nextState).toBe('PUSHING');
    const pushFailPost = step(def, pushFailPre.snapshot, {
      phase: 'post',
      sessionId: 'push-1',
      attemptId: 'p-fail',
      action: 'GIT_PUSH',
      fingerprint: 'push-1',
      outcome: 'fail',
      observedTarget: null,
    });
    expect(pushFailPost.nextState).toBe('COMMITTED');
    snap = pushFailPost.snapshot;

    const pushOkPre = step(def, snap, {
      phase: 'pre',
      sessionId: 'push-1',
      attemptId: 'p-ok',
      action: 'GIT_PUSH',
      fingerprint: 'push-2',
      target: tree1,
    });
    const pushOkPost = step(def, pushOkPre.snapshot, {
      phase: 'post',
      sessionId: 'push-1',
      attemptId: 'p-ok',
      action: 'GIT_PUSH',
      fingerprint: 'push-2',
      outcome: 'ok',
      observedTarget: tree1,
    });
    expect(pushOkPost.disposition).toBe('HALT_ACCEPT');
    expect(pushOkPost.nextState).toBe('DONE');
  });

  it('db-migration exige DB_INSPECT -> DB_DRY_RUN (con recibo) -> DB_MIGRATE -> verificación post-migración y escala fallos a REVIEW', () => {
    const def = buildDbMigrationDefinition({ allowGlobalRead: true, allowReadOnlyShell: true });
    const migV1: ArtifactTarget = { artifactId: 'mig-tree-1', scopeId: 'db:migrations:v1' };
    const migV2: ArtifactTarget = { artifactId: 'mig-tree-2', scopeId: 'db:migrations:v1' };
    let snap = createInitialSnapshot(def, 'db-1');

    // No se puede migrar ni hacer dry-run sin inspeccionar la BD
    expect(
      step(def, snap, {
        phase: 'pre',
        sessionId: 'db-1',
        attemptId: 'm0',
        action: 'DB_MIGRATE',
        fingerprint: 'mig',
        target: migV1,
      }).disposition
    ).toBe('DENY');
    expect(
      step(def, snap, {
        phase: 'pre',
        sessionId: 'db-1',
        attemptId: 'd0',
        action: 'DB_DRY_RUN',
        fingerprint: 'dry',
        target: migV1,
      }).disposition
    ).toBe('DENY');

    // 1. DB_INSPECT ok -> DB_INSPECTED
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'db-1',
      attemptId: 'a1',
      action: 'DB_INSPECT',
      fingerprint: 'ins',
    }).snapshot;
    snap = step(def, snap, {
      phase: 'post',
      sessionId: 'db-1',
      attemptId: 'a1',
      action: 'DB_INSPECT',
      fingerprint: 'ins',
      outcome: 'ok',
    }).snapshot;
    expect(snap.state).toBe('DB_INSPECTED');

    // Aún no puede migrar sin dry-run
    expect(
      step(def, snap, {
        phase: 'pre',
        sessionId: 'db-1',
        attemptId: 'm1',
        action: 'DB_MIGRATE',
        fingerprint: 'mig',
        target: migV1,
      }).disposition
    ).toBe('DENY');

    // 2. DB_DRY_RUN ok -> DRY_RUN_VERIFIED con recibo migV1
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'db-1',
      attemptId: 'a2',
      action: 'DB_DRY_RUN',
      fingerprint: 'dry1',
      target: migV1,
    }).snapshot;
    snap = step(def, snap, {
      phase: 'post',
      sessionId: 'db-1',
      attemptId: 'a2',
      action: 'DB_DRY_RUN',
      fingerprint: 'dry1',
      outcome: 'ok',
      observedTarget: migV1,
    }).snapshot;
    expect(snap.state).toBe('DRY_RUN_VERIFIED');

    // Si los archivos de migración cambiaron externamente (migV2), DB_MIGRATE se deniega y vuelve a DB_INSPECTED
    const staleMig = step(def, snap, {
      phase: 'pre',
      sessionId: 'db-1',
      attemptId: 'a3',
      action: 'DB_MIGRATE',
      fingerprint: 'mig-stale',
      target: migV2,
    });
    expect(staleMig.disposition).toBe('DENY');
    expect(staleMig.policyReason).toBe('stale_receipt');
    expect(staleMig.nextState).toBe('DB_INSPECTED');
    snap = staleMig.snapshot;

    // Re-ejecutar DB_DRY_RUN sobre migV2
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'db-1',
      attemptId: 'a4',
      action: 'DB_DRY_RUN',
      fingerprint: 'dry2',
      target: migV2,
    }).snapshot;
    snap = step(def, snap, {
      phase: 'post',
      sessionId: 'db-1',
      attemptId: 'a4',
      action: 'DB_DRY_RUN',
      fingerprint: 'dry2',
      outcome: 'ok',
      observedTarget: migV2,
    }).snapshot;
    expect(snap.state).toBe('DRY_RUN_VERIFIED');

    // Rama de fallo en migración -> debe escalar a REVIEW (nunca asumir seguridad)
    const migFailPre = step(def, snap, {
      phase: 'pre',
      sessionId: 'db-1',
      attemptId: 'a5-fail',
      action: 'DB_MIGRATE',
      fingerprint: 'mig-fail',
      target: migV2,
    });
    const migFailPost = step(def, migFailPre.snapshot, {
      phase: 'post',
      sessionId: 'db-1',
      attemptId: 'a5-fail',
      action: 'DB_MIGRATE',
      fingerprint: 'mig-fail',
      outcome: 'fail',
      observedTarget: null,
    });
    expect(migFailPost.nextState).toBe('REVIEW');
    expect(migFailPost.disposition).toBe('NEEDS_REVIEW');
    expect(migFailPost.humanReviewRequired).toBe(true);

    // Rama exitosa: DB_MIGRATE ok -> MIGRATED (aún no DONE) -> DB_INSPECT ok -> DONE
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'db-1',
      attemptId: 'a5',
      action: 'DB_MIGRATE',
      fingerprint: 'mig-ok',
      target: migV2,
    }).snapshot;
    snap = step(def, snap, {
      phase: 'post',
      sessionId: 'db-1',
      attemptId: 'a5',
      action: 'DB_MIGRATE',
      fingerprint: 'mig-ok',
      outcome: 'ok',
      observedTarget: migV2,
    }).snapshot;
    expect(snap.state).toBe('MIGRATED');

    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'db-1',
      attemptId: 'a6',
      action: 'DB_INSPECT',
      fingerprint: 'post-verify',
    }).snapshot;
    const done = step(def, snap, {
      phase: 'post',
      sessionId: 'db-1',
      attemptId: 'a6',
      action: 'DB_INSPECT',
      fingerprint: 'post-verify',
      outcome: 'ok',
    });
    expect(done.disposition).toBe('HALT_ACCEPT');
    expect(done.nextState).toBe('DONE');
  });

  it('soporta extend (OCP), refusalMessages y guardas declarativas fail-closed en turing.config.json', () => {
    const raw = {
      ...buildDefaultConfig('code-refactor'),
      refusalMessages: {
        GIT_COMMIT: 'Política del equipo: corre composer test antes de commitear.',
      },
      extend: {
        id: 'code-refactor-team',
        states: ['AUDITING'],
        transitions: [
          {
            id: 'ext-audit-pre',
            from: 'VERIFIED',
            phase: 'pre',
            on: 'RUN_AUDIT',
            read: '*',
            to: 'AUDITING',
            move: 'S',
          },
          {
            id: 'ext-audit-post',
            from: 'AUDITING',
            phase: 'post',
            on: 'RUN_AUDIT',
            outcome: 'ok',
            read: '*',
            to: 'VERIFIED',
            move: 'S',
          },
        ],
      },
      guards: [
        {
          id: 'no-main-push',
          on: 'GIT_PUSH',
          forbidBranches: ['main', 'master'],
          message: 'No se permite push directo a main/master; abre un PR.',
        },
        {
          id: 'conventional-commit',
          on: 'GIT_COMMIT',
          requireCommandMatch: '(feat|fix|chore|docs|refactor|test):',
          message: 'El mensaje de commit debe seguir Conventional Commits.',
        },
      ],
    };

    const cfg = parseTuringConfig(raw);
    const def = resolveMachineDefinition(cfg);
    expect(def.id).toBe('code-refactor-team');
    expect(def.states).toContain('AUDITING');

    // refusalMessages se proyecta en formatFactualSummary
    const snap0 = createInitialSnapshot(def, 'msg-1');
    const deniedCommit = step(def, snap0, {
      phase: 'pre',
      sessionId: 'msg-1',
      attemptId: 'c1',
      action: 'GIT_COMMIT',
      fingerprint: 'commit',
    });
    expect(formatFactualSummary(deniedCommit, def)).toContain(
      'Política del equipo: corre composer test antes de commitear.'
    );

    // Guardas declarativas fail-closed
    expect(
      evaluateDeclarativeGuards(cfg.guards, {
        action: 'GIT_PUSH',
        getBranch: () => 'main',
      })
    ).toEqual({
      guardId: 'no-main-push',
      message: 'No se permite push directo a main/master; abre un PR.',
    });
    expect(
      evaluateDeclarativeGuards(cfg.guards, {
        action: 'GIT_PUSH',
        getBranch: () => 'feat/nueva-api',
      })
    ).toBeNull();
    expect(
      evaluateDeclarativeGuards(cfg.guards, {
        action: 'GIT_COMMIT',
        commandText: 'git commit -m "cambios varios"',
      })?.guardId
    ).toBe('conventional-commit');
    expect(
      evaluateDeclarativeGuards(cfg.guards, {
        action: 'GIT_COMMIT',
        commandText: 'git commit -m "feat: agrega soporte OCP"',
      })
    ).toBeNull();

    // Validación rechaza regex inválido o ids duplicados en guards
    expect(() =>
      parseTuringConfig({
        preset: 'code-refactor',
        guards: [{ id: 'bad', on: 'GIT_COMMIT', requireCommandMatch: '[bad(', message: 'x' }],
      })
    ).toThrow(/expresión regular inválida/);

    // Política híbrida de cycleMode
    expect(buildDefaultConfig('code-refactor').cycleMode).toBe('continuous');
    expect(buildDefaultConfig('strict-tdd').cycleMode).toBe('continuous');
    expect(buildDefaultConfig('code-refactor', { guardMode: 'strict-allowlist' }).cycleMode).toBe(
      'single-task'
    );
    expect(buildDefaultConfig('db-migration').cycleMode).toBe('single-task');
    expect(() => parseTuringConfig({ cycleMode: 'invalido' })).toThrow(/cycleMode inválido/);

    // Refutación #2: strict-tdd en modo continuous reinicia cinta (head >= 2 -> head 0) tras completar ciclo sin falsos repeat_detected
    const tddContinuous = buildStrictTddDefinition({
      cycleMode: 'continuous',
      enableGitPush: false,
      repeatThreshold: 2,
      repeatPolicy: 'HALT',
      maxRequests: 10,
    });
    let tddSnap = createInitialSnapshot(tddContinuous, 'tdd-cont');
    const target: ArtifactTarget = { artifactId: 'tdd-tree', scopeId: 'suite:tdd' };
    for (let cycle = 1; cycle <= 2; cycle++) {
      const seq: Array<{ action: string; outcome: 'ok' | 'fail' }> = [
        { action: 'READ_FILE', outcome: 'ok' },
        { action: 'EDIT_TEST', outcome: 'ok' },
        { action: 'RUN_TESTS', outcome: 'fail' },
        { action: 'EDIT_FILE', outcome: 'ok' },
        { action: 'RUN_TESTS', outcome: 'ok' },
        { action: 'GIT_COMMIT', outcome: 'ok' },
      ];
      for (const [i, item] of seq.entries()) {
        const pre = step(tddContinuous, tddSnap, {
          phase: 'pre',
          sessionId: 'tdd-cont',
          attemptId: `c${cycle}-${i}`,
          action: item.action,
          fingerprint: `fp-${item.action}`,
          target,
        });
        expect(pre.disposition).toBe('PERMIT');
        const post = step(tddContinuous, pre.snapshot, {
          phase: 'post',
          sessionId: 'tdd-cont',
          attemptId: `c${cycle}-${i}`,
          action: item.action,
          fingerprint: `fp-${item.action}`,
          outcome: item.outcome,
          observedTarget: item.outcome === 'ok' ? target : null,
        });
        tddSnap = post.snapshot;
      }
      expect(tddSnap.state).toBe('IDLE');
      expect(tddSnap.head).toBe(0);
      expect(tddSnap.tape).toEqual([{ symbol: '_' }]);
      expect(tddSnap.cyclesCompleted).toBe(cycle);
    }
  });
});

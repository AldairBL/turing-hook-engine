import { describe, expect, it } from 'vitest';
import {
  BLANK_SYMBOL,
  CoreValidationError,
  KEEP_STATE,
  WILDCARD_SYMBOL,
  allowedFrom,
  applyTapeMutation,
  createInitialSnapshot,
  createInitialTape,
  defineMachine,
  describeDefinition,
  extendMachine,
  reconcile,
  step,
  toMermaidGraph,
  validateDefinition,
  validateSnapshot,
  type ArtifactTarget,
  type TuringMachineDefinition,
} from '../../src/core/index.js';
import { buildCodeRefactorDefinition } from '../../src/config/presets/code-refactor.js';

describe('core/tape', () => {
  it('mantiene cinta semi-infinita acotada en 0 y se expande con _ hacia la derecha', () => {
    const t0 = createInitialTape();
    expect(t0).toEqual([{ symbol: BLANK_SYMBOL }]);

    const leftClamped = applyTapeMutation(t0, 0, 'CTX_OK', 'L');
    expect(leftClamped.head).toBe(0);
    expect(leftClamped.tape).toEqual([{ symbol: 'CTX_OK' }]);
    // Inmutabilidad del arreglo original
    expect(t0).toEqual([{ symbol: BLANK_SYMBOL }]);

    const rightExpanded = applyTapeMutation(leftClamped.tape, 0, 'DIRTY', 'R');
    expect(rightExpanded.head).toBe(1);
    expect(rightExpanded.tape).toEqual([{ symbol: 'DIRTY' }, { symbol: BLANK_SYMBOL }]);
  });
});

describe('core/machine — propiedades formales v2', () => {
  it('matriz exhaustiva de 16 guiones: ningún fallo de READ/TEST/COMMIT llega a DONE', () => {
    const def = buildCodeRefactorDefinition({ maxRequests: 10 });
    const target: ArtifactTarget = { artifactId: 'tree-v1', scopeId: 'suite-1' };
    const ops = ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS', 'GIT_COMMIT'] as const;

    let reachedDone = 0;
    let readFailReachedDone = 0;
    let testFailReachedDone = 0;
    let commitFailReachedDone = 0;

    for (let mask = 0; mask < 16; mask++) {
      const outcomes = [
        mask & 8 ? 'ok' : 'fail',
        mask & 4 ? 'ok' : 'fail',
        mask & 2 ? 'ok' : 'fail',
        mask & 1 ? 'ok' : 'fail',
      ] as const;

      let snap = createInitialSnapshot(def, `m-${mask}`);
      for (let i = 0; i < ops.length; i++) {
        const action = ops[i]!;
        const attemptId = `a-${i + 1}`;
        const pre = step(def, snap, {
          phase: 'pre',
          sessionId: snap.sessionId,
          attemptId,
          action,
          fingerprint: `${action}:fp`,
          target,
        });
        snap = pre.snapshot;
        if (pre.disposition !== 'PERMIT') break;

        const outcome = outcomes[i]!;
        const post = step(def, snap, {
          phase: 'post',
          sessionId: snap.sessionId,
          attemptId,
          action,
          fingerprint: `${action}:fp`,
          outcome,
          observedTarget: outcome === 'ok' ? target : null,
        });
        snap = post.snapshot;
      }

      if (snap.state === 'DONE') {
        reachedDone++;
        if (outcomes[0] === 'fail') readFailReachedDone++;
        if (outcomes[2] === 'fail') testFailReachedDone++;
        if (outcomes[3] === 'fail') commitFailReachedDone++;
      }
    }

    expect(readFailReachedDone).toBe(0);
    expect(testFailReachedDone).toBe(0);
    expect(commitFailReachedDone).toBe(0);
    expect(reachedDone).toBe(2);
  });

  it('rechaza reglas incomparables en ambos órdenes y aplica dominancia estricta con $KEEP', () => {
    const base = buildCodeRefactorDefinition();

    const ruleA = {
      id: 'amb-A',
      from: 'TESTING',
      phase: 'post' as const,
      on: 'EXTRA_OP',
      read: BLANK_SYMBOL,
      to: 'EDITING',
      move: 'S' as const,
    };
    const ruleB = {
      id: 'amb-B',
      from: WILDCARD_SYMBOL,
      phase: 'post' as const,
      on: 'EXTRA_OP',
      outcome: 'ok' as const,
      read: BLANK_SYMBOL,
      to: 'VERIFIED',
      move: 'S' as const,
    };

    for (const pair of [
      [ruleA, ruleB],
      [ruleB, ruleA],
    ]) {
      const ambiguous: TuringMachineDefinition = {
        ...base,
        transitions: [...base.transitions, ...pair],
      };
      expect(() => validateDefinition(ambiguous)).toThrow(/ambiguedad_transicion/);
    }

    const globalRead = {
      id: 'global-read',
      from: WILDCARD_SYMBOL,
      phase: 'pre' as const,
      on: 'READ_FILE',
      read: WILDCARD_SYMBOL,
      opensAttempt: false,
      to: KEEP_STATE,
      move: 'S' as const,
    };

    for (const list of [
      [...base.transitions, globalRead],
      [globalRead, ...base.transitions],
    ]) {
      const validWithGlobal = validateDefinition({ ...base, transitions: list });
      let snap = createInitialSnapshot(validWithGlobal, 'dom-test');
      const inIdle = step(validWithGlobal, snap, {
        phase: 'pre',
        sessionId: 'dom-test',
        attemptId: 'a1',
        action: 'READ_FILE',
        fingerprint: 'fp1',
      });
      expect(inIdle.nextState).toBe('READING');

      snap = step(validWithGlobal, inIdle.snapshot, {
        phase: 'post',
        sessionId: 'dom-test',
        attemptId: 'a1',
        action: 'READ_FILE',
        fingerprint: 'fp1',
        outcome: 'ok',
      }).snapshot;
      expect(snap.state).toBe('CONTEXT_READ');

      const inCtx = step(validWithGlobal, snap, {
        phase: 'pre',
        sessionId: 'dom-test',
        attemptId: 'a2',
        action: 'READ_FILE',
        fingerprint: 'fp2',
      });
      expect(inCtx.disposition).toBe('PERMIT');
      expect(inCtx.nextState).toBe('CONTEXT_READ');
      expect(inCtx.snapshot.pendingAttempt).toBeNull();
    }

    // Tokens reservados prohibidos en Q y Γ
    expect(() => validateDefinition({ ...base, states: [...base.states, '*'] })).toThrow(/reservado/);
    expect(() =>
      validateDefinition({ ...base, tapeAlphabet: [...base.tapeAlphabet, '$KEEP'] })
    ).toThrow(/reservado/);

    // Prohibido pre con opensAttempt -> acceptStates
    const badPreDone: TuringMachineDefinition = {
      ...base,
      transitions: base.transitions.map((r) => (r.id === 'r13' ? { ...r, to: 'DONE' } : r)),
    };
    expect(() => validateDefinition(badPreDone)).toThrow(/acceptStates/);

    // Defensa en tiempo de ejecución contra campos exclusivos de pre en reglas post
    const badPostField: TuringMachineDefinition = {
      ...base,
      transitions: [
        ...base.transitions,
        {
          id: 'bad-post',
          from: 'READING',
          phase: 'post',
          on: 'EXTRA',
          read: WILDCARD_SYMBOL,
          to: 'IDLE',
          move: 'S',
          requireValidReceipt: true,
        } as unknown as TuringMachineDefinition['transitions'][number],
      ],
    };
    expect(() => validateDefinition(badPostField)).toThrow(/post no admite requireValidReceipt/);
  });

  it('aplica maxRequests únicamente a pre y separa structuralAllowedActions de executableActions', () => {
    const target: ArtifactTarget = { artifactId: 'tree-exact', scopeId: 'suite-1' };
    const ops = ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS', 'GIT_COMMIT'] as const;

    const def4 = buildCodeRefactorDefinition({ maxRequests: 4 });
    let snap = createInitialSnapshot(def4, 'budget-4');
    for (let i = 0; i < ops.length; i++) {
      const action = ops[i]!;
      const attemptId = `b-${i + 1}`;
      const pre = step(def4, snap, {
        phase: 'pre',
        sessionId: 'budget-4',
        attemptId,
        action,
        fingerprint: `${action}:1`,
        target,
      });
      expect(pre.disposition).toBe('PERMIT');
      snap = pre.snapshot;

      const post = step(def4, snap, {
        phase: 'post',
        sessionId: 'budget-4',
        attemptId,
        action,
        fingerprint: `${action}:1`,
        outcome: 'ok',
        observedTarget: target,
      });
      snap = post.snapshot;
      if (i === 3) {
        expect(post.disposition).toBe('HALT_ACCEPT');
        expect(snap.state).toBe('DONE');
        expect(snap.requestsUsed).toBe(4);
      }
    }

    const def3 = buildCodeRefactorDefinition({ maxRequests: 3 });
    let snap3 = createInitialSnapshot(def3, 'budget-3');
    for (let i = 0; i < 3; i++) {
      const action = ops[i]!;
      const attemptId = `c-${i + 1}`;
      snap3 = step(def3, snap3, {
        phase: 'pre',
        sessionId: 'budget-3',
        attemptId,
        action,
        fingerprint: `${action}:1`,
        target,
      }).snapshot;
      const post = step(def3, snap3, {
        phase: 'post',
        sessionId: 'budget-3',
        attemptId,
        action,
        fingerprint: `${action}:1`,
        outcome: 'ok',
        observedTarget: target,
      });
      snap3 = post.snapshot;
      if (i === 2) {
        expect(post.structuralAllowedActions).toContain('GIT_COMMIT');
        expect(post.executableActions).toEqual([]);
      }
    }

    const fourth = step(def3, snap3, {
      phase: 'pre',
      sessionId: 'budget-3',
      attemptId: 'c-4',
      action: 'GIT_COMMIT',
      fingerprint: 'GIT_COMMIT:1',
      target,
    });
    expect(fourth.disposition).toBe('HALT_REJECT');
    expect(fourth.policyReason).toBe('budget_exhausted');
    expect(fourth.nextState).toBe('HALT_MAX_REQUESTS');
  });

  it('separa PERMIT y DENY en repeatHistory, soporta WARN/REVIEW/HALT, exención y correlación de attemptId', () => {
    const defBase = buildCodeRefactorDefinition({
      maxRequests: 10,
      repeatThreshold: 2,
      repeatPolicy: 'HALT',
    });
    const defSep = validateDefinition({
      ...defBase,
      id: 'sep-permit-deny-v2',
      transitions: [
        ...defBase.transitions,
        {
          id: 'inspect-once',
          from: 'IDLE',
          phase: 'pre',
          on: 'INSPECT',
          read: BLANK_SYMBOL,
          opensAttempt: false,
          to: KEEP_STATE,
          write: 'CTX_OK',
          move: 'S',
        },
      ],
    });

    const snap0 = createInitialSnapshot(defSep, 'rep-sep');
    const firstPermit = step(defSep, snap0, {
      phase: 'pre',
      sessionId: 'rep-sep',
      attemptId: 'a1',
      action: 'INSPECT',
      fingerprint: 'same-fp',
    });
    expect(firstPermit.disposition).toBe('PERMIT');

    const firstDeny = step(defSep, firstPermit.snapshot, {
      phase: 'pre',
      sessionId: 'rep-sep',
      attemptId: 'a2',
      action: 'INSPECT',
      fingerprint: 'same-fp',
    });
    expect(firstDeny.disposition).toBe('DENY');
    expect(firstDeny.policyReason).toBe('out_of_order');

    const secondDeny = step(defSep, firstDeny.snapshot, {
      phase: 'pre',
      sessionId: 'rep-sep',
      attemptId: 'a3',
      action: 'INSPECT',
      fingerprint: 'same-fp',
    });
    expect(secondDeny.disposition).toBe('HALT_REJECT');
    expect(secondDeny.policyReason).toBe('repeat_limit_reached');

    // Correlación estricta de attemptId con pendingAttempt activo
    let snapAtt = createInitialSnapshot(defBase, 'att-corr');
    snapAtt = step(defBase, snapAtt, {
      phase: 'pre',
      sessionId: 'att-corr',
      attemptId: 'att-real',
      action: 'READ_FILE',
      fingerprint: 'fp-read',
    }).snapshot;
    const wrongPost = step(defBase, snapAtt, {
      phase: 'post',
      sessionId: 'att-corr',
      attemptId: 'att-viejo',
      action: 'READ_FILE',
      fingerprint: 'fp-read',
      outcome: 'ok',
    });
    expect(wrongPost.disposition).toBe('IGNORE');
    expect(wrongPost.policyReason).toBe('unmatched_post');
    expect(wrongPost.snapshot.pendingAttempt?.attemptId).toBe('att-real');

    // Política REVIEW
    const defReview = buildCodeRefactorDefinition({
      maxRequests: 10,
      repeatThreshold: 2,
      repeatPolicy: 'REVIEW',
      onLoopState: 'REVIEW',
    });
    let snapRev = createInitialSnapshot(defReview, 'rep-rev');
    snapRev = step(defReview, snapRev, {
      phase: 'pre',
      sessionId: 'rep-rev',
      attemptId: 'r1',
      action: 'GIT_COMMIT',
      fingerprint: 'bad',
    }).snapshot;
    const revTrigger = step(defReview, snapRev, {
      phase: 'pre',
      sessionId: 'rep-rev',
      attemptId: 'r2',
      action: 'GIT_COMMIT',
      fingerprint: 'bad',
    });
    expect(revTrigger.disposition).toBe('NEEDS_REVIEW');
    expect(revTrigger.humanReviewRequired).toBe(true);

    // Política WARN emite advertencia pero permite recuperación completa
    const defWarn = buildCodeRefactorDefinition({
      maxRequests: 10,
      repeatThreshold: 2,
      repeatPolicy: 'WARN',
    });
    let snapW = createInitialSnapshot(defWarn, 'rep-warn');
    snapW = step(defWarn, snapW, {
      phase: 'pre',
      sessionId: 'rep-warn',
      attemptId: 'w1',
      action: 'GIT_COMMIT',
      fingerprint: 'premature',
    }).snapshot;
    const warned = step(defWarn, snapW, {
      phase: 'pre',
      sessionId: 'rep-warn',
      attemptId: 'w2',
      action: 'GIT_COMMIT',
      fingerprint: 'premature',
    });
    expect(warned.disposition).toBe('DENY');
    expect(warned.warning).toEqual({ code: 'repeat_detected', count: 2, threshold: 2 });

    // Exención de sondeos acotada por maxRequests
    const pollDef = validateDefinition({
      ...defBase,
      id: 'poll-v2',
      limits: { maxRequests: 4, repeatThreshold: 2, repeatPolicy: 'HALT' },
      transitions: [
        ...defBase.transitions,
        {
          id: 'poll-pre',
          from: 'IDLE',
          phase: 'pre',
          on: 'POLL_STATUS',
          read: WILDCARD_SYMBOL,
          opensAttempt: false,
          exemptFromRepeatDetector: true,
          to: KEEP_STATE,
          move: 'S',
        },
      ],
    });
    let snapPoll = createInitialSnapshot(pollDef, 'poll-s');
    for (let i = 1; i <= 4; i++) {
      const r = step(pollDef, snapPoll, {
        phase: 'pre',
        sessionId: 'poll-s',
        attemptId: `p-${i}`,
        action: 'POLL_STATUS',
        fingerprint: 'same-poll',
      });
      expect(r.disposition).toBe('PERMIT');
      snapPoll = r.snapshot;
    }
    const poll5 = step(pollDef, snapPoll, {
      phase: 'pre',
      sessionId: 'poll-s',
      attemptId: 'p-5',
      action: 'POLL_STATUS',
      fingerprint: 'same-poll',
    });
    expect(poll5.disposition).toBe('HALT_REJECT');
    expect(poll5.policyReason).toBe('budget_exhausted');
  });

  it('valida snapshots restaurados incluyendo receipt y pendingAttempt', () => {
    const def = buildCodeRefactorDefinition();
    const valid = createInitialSnapshot(def, 'snap-ok');
    expect(() => validateSnapshot(def, valid)).not.toThrow();
    expect(() => validateSnapshot(def, { ...valid, definitionId: 'otra' })).toThrow(CoreValidationError);
    expect(() => validateSnapshot(def, { ...valid, head: 5 })).toThrow(/head/);
    expect(() => validateSnapshot(def, { ...valid, tape: [{ symbol: 'BAD' }] })).toThrow(/fuera de Γ/);
    expect(() =>
      validateSnapshot(def, {
        ...valid,
        pendingAttempt: {
          sessionId: 'otra',
          attemptId: 'a1',
          action: 'READ_FILE',
          fingerprint: 'fp',
        },
      })
    ).toThrow(/pendingAttempt\.sessionId/);
    expect(() =>
      validateSnapshot(def, {
        ...valid,
        receipt: { artifactId: '', scopeId: 'suite-1' },
      })
    ).toThrow(/snapshot\.receipt\.artifactId/);
  });

  it('reconcile escala pendingAttempt huérfano a REVIEW y permite recuperar a un estado no terminal seguro', () => {
    const def = buildCodeRefactorDefinition();
    let snap = createInitialSnapshot(def, 'rec-1');
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'rec-1',
      attemptId: 'a1',
      action: 'READ_FILE',
      fingerprint: 'fp',
    }).snapshot;
    expect(snap.state).toBe('READING');
    expect(snap.pendingAttempt).not.toBeNull();

    // Escalamiento seguro ante caída -> REVIEW
    const marked = reconcile(def, snap, { mode: 'mark_unknown' });
    expect(marked.nextState).toBe('REVIEW');
    expect(marked.humanReviewRequired).toBe(true);
    expect(marked.snapshot.pendingAttempt).toBeNull();

    // Prohibido saltar a DONE o a estados terminales
    expect(() => reconcile(def, marked.snapshot, { mode: 'recover', targetState: 'DONE' })).toThrow(
      /estado no terminal/
    );

    // Recuperación explícita a IDLE limpia recibo y reactiva acciones ejecutables
    const recovered = reconcile(def, marked.snapshot, { mode: 'recover', targetState: 'IDLE' });
    expect(recovered.nextState).toBe('IDLE');
    expect(recovered.humanReviewRequired).toBe(false);
    expect(recovered.executableActions).toEqual(['READ_FILE']);
  });

  it('maxConsecutiveDenies frena reintentos persistentes sin avanzar de estado y se reinicia al cambiar de estado o reconciliar', () => {
    const baseDef = buildCodeRefactorDefinition({ allowUnmappedShell: true });
    const def: TuringMachineDefinition = {
      ...baseDef,
      limits: { ...baseDef.limits, maxConsecutiveDenies: 3 },
    };
    let snap = createInitialSnapshot(def, 'deny-lim-1');

    // 1er y 2do DENY acumulan consecutiveDenies aunque se intercale SHELL_COMMAND ($KEEP)
    const d1 = step(def, snap, {
      phase: 'pre',
      sessionId: 'deny-lim-1',
      attemptId: 'd1',
      action: 'GIT_COMMIT',
      fingerprint: 'fp1',
    });
    expect(d1.disposition).toBe('DENY');
    expect(d1.snapshot.consecutiveDenies).toBe(1);

    const keep = step(def, d1.snapshot, {
      phase: 'pre',
      sessionId: 'deny-lim-1',
      attemptId: 'k1',
      action: 'SHELL_COMMAND',
      fingerprint: 'shell1',
    });
    expect(keep.disposition).toBe('PERMIT');
    expect(keep.snapshot.consecutiveDenies).toBe(1);

    const d2 = step(def, keep.snapshot, {
      phase: 'pre',
      sessionId: 'deny-lim-1',
      attemptId: 'd2',
      action: 'EDIT_FILE',
      fingerprint: 'fp2',
    });
    expect(d2.disposition).toBe('DENY');
    expect(d2.snapshot.consecutiveDenies).toBe(2);

    // Avanzar de estado (IDLE -> READING) reinicia consecutiveDenies a 0
    const rPre = step(def, d2.snapshot, {
      phase: 'pre',
      sessionId: 'deny-lim-1',
      attemptId: 'r1',
      action: 'READ_FILE',
      fingerprint: 'read1',
    });
    expect(rPre.disposition).toBe('PERMIT');
    expect(rPre.snapshot.consecutiveDenies).toBe(0);
    snap = step(def, rPre.snapshot, {
      phase: 'post',
      sessionId: 'deny-lim-1',
      attemptId: 'r1',
      action: 'READ_FILE',
      fingerprint: 'read1',
      outcome: 'ok',
    }).snapshot;
    expect(snap.state).toBe('CONTEXT_READ');

    // 3 bloqueos consecutivos en CONTEXT_READ -> HALT_LOOP (deny_limit_reached)
    for (let i = 1; i <= 2; i++) {
      const res = step(def, snap, {
        phase: 'pre',
        sessionId: 'deny-lim-1',
        attemptId: `c-${i}`,
        action: 'GIT_COMMIT',
        fingerprint: `commit-${i}`,
      });
      expect(res.disposition).toBe('DENY');
      snap = res.snapshot;
    }
    const third = step(def, snap, {
      phase: 'pre',
      sessionId: 'deny-lim-1',
      attemptId: 'c-3',
      action: 'PROTECTED_FILE',
      fingerprint: 'prot-3',
    });
    expect(third.disposition).toBe('HALT_REJECT');
    expect(third.policyReason).toBe('deny_limit_reached');
    expect(third.nextState).toBe('HALT_LOOP');
    expect(third.executableActions).toEqual([]);

    // Reconciliar a CONTEXT_READ reinicia consecutiveDenies a 0
    const rec = reconcile(def, third.snapshot, { mode: 'recover', targetState: 'CONTEXT_READ' });
    expect(rec.snapshot.consecutiveDenies).toBe(0);
  });

  it('builder inmutable OCP (extendMachine / defineMachine), introspección (describeDefinition / toMermaidGraph) y guard_refused', () => {
    const base = buildCodeRefactorDefinition({ enableGitPush: true });
    const extended = extendMachine(base)
      .id('code-refactor-sec', '2.1.0')
      .state('SCANNING')
      .tapeSymbol('SEC_OK')
      .refusalMessage('GIT_COMMIT', 'Ejecuta auditoría y pruebas antes de commitear.')
      .transition({
        id: 'sec-pre',
        from: 'VERIFIED',
        phase: 'pre',
        on: 'SECURITY_SCAN',
        read: 'TEST_PASS',
        to: 'SCANNING',
        move: 'S',
      })
      .transition({
        id: 'sec-post-ok',
        from: 'SCANNING',
        phase: 'post',
        on: 'SECURITY_SCAN',
        outcome: 'ok',
        read: WILDCARD_SYMBOL,
        to: 'VERIFIED',
        write: 'SEC_OK',
        move: 'S',
      })
      .build();

    // El grafo base permanece inmutable (principio Open/Closed)
    expect(base.states).not.toContain('SCANNING');
    expect(extended.states).toContain('SCANNING');
    expect(extended.refusalMessages?.GIT_COMMIT).toContain('Ejecuta auditoría');

    // Introspección JSON y Mermaid
    const desc = describeDefinition(extended);
    expect(desc.id).toBe('code-refactor-sec');
    expect(desc.activeStates).toContain('SCANNING');
    expect(desc.acceptStates).toEqual(['DONE']);
    expect(allowedFrom(extended, 'VERIFIED')).toContain('SECURITY_SCAN');
    expect(allowedFrom(extended, 'DONE')).toEqual([]);

    const mermaid = toMermaidGraph(extended);
    expect(mermaid).toContain('stateDiagram-v2');
    expect(mermaid).toContain('[*] --> IDLE');
    expect(mermaid).toContain('VERIFIED --> SCANNING: pre:SECURITY_SCAN');
    expect(mermaid).toContain('DONE --> [*]');

    // defineMachine desde cero falla closed si una transición sale de un estado terminal
    expect(() =>
      defineMachine({ id: 'bad-def', initialState: 'START' })
        .terminalAccept('END')
        .transition({
          id: 'bad-out',
          from: 'END',
          phase: 'pre',
          on: 'GO',
          read: WILDCARD_SYMBOL,
          to: 'START',
          move: 'S',
        })
        .build()
    ).toThrow(CoreValidationError);

    // guardRefusal rechaza fail-closed con policyReason=guard_refused sin mutar estado ni cinta
    let snap = createInitialSnapshot(extended, 'guard-1');
    const refused = step(extended, snap, {
      phase: 'pre',
      sessionId: 'guard-1',
      attemptId: 'g1',
      action: 'READ_FILE',
      fingerprint: 'r1',
      guardRefusal: 'Ruta restringida por política del repositorio.',
    });
    expect(refused.disposition).toBe('DENY');
    expect(refused.policyReason).toBe('guard_refused');
    expect(refused.guardMessage).toBe('Ruta restringida por política del repositorio.');
    expect(refused.nextState).toBe('IDLE');
    expect(refused.snapshot.consecutiveDenies).toBe(1);
  });

  it('completesCycle reinicia limpiamente cinta, recibo, presupuesto e historial y resiste intentos de refutación', () => {
    // Validación fail-closed: completesCycle prohibido en pre o apuntando fuera de initialState
    const base = buildCodeRefactorDefinition();
    expect(() =>
      validateDefinition({
        ...base,
        transitions: [
          ...base.transitions,
          {
            id: 'bad-pre-cycle',
            from: 'IDLE',
            phase: 'pre',
            on: 'EXTRA',
            read: WILDCARD_SYMBOL,
            to: 'IDLE',
            move: 'S',
            completesCycle: true,
          } as unknown as TuringMachineDefinition['transitions'][number],
        ],
      })
    ).toThrow(/pre no admite completesCycle/);

    expect(() =>
      validateDefinition({
        ...base,
        transitions: [
          ...base.transitions,
          {
            id: 'bad-post-cycle-target',
            from: 'TESTING',
            phase: 'post',
            on: 'EXTRA',
            outcome: 'ok',
            read: WILDCARD_SYMBOL,
            to: 'VERIFIED',
            move: 'S',
            completesCycle: true,
          },
        ],
      })
    ).toThrow(/completesCycle=true debe apuntar a initialState/);

    // Ciclo continuo con enableGitPush=true
    const def = buildCodeRefactorDefinition({
      enableGitPush: true,
      cycleMode: 'continuous',
      maxRequests: 6,
      repeatThreshold: 2,
      repeatPolicy: 'HALT',
    });
    const t1: ArtifactTarget = { artifactId: 'tree-cycle-1', scopeId: 'suite:v1' };
    let snap = createInitialSnapshot(def, 'cyc-1');

    const runFullCycle = (tree: ArtifactTarget, tag: string) => {
      for (const action of ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS', 'GIT_COMMIT', 'GIT_PUSH'] as const) {
        const pre = step(def, snap, {
          phase: 'pre',
          sessionId: 'cyc-1',
          attemptId: `${tag}-${action}`,
          action,
          fingerprint: `same-fp-${action}`,
          target: tree,
        });
        expect(pre.disposition, `${tag} pre ${action}`).toBe('PERMIT');
        const post = step(def, pre.snapshot, {
          phase: 'post',
          sessionId: 'cyc-1',
          attemptId: `${tag}-${action}`,
          action,
          fingerprint: `same-fp-${action}`,
          outcome: 'ok',
          observedTarget: tree,
        });
        expect(post.disposition, `${tag} post ${action}`).toBe('RECORD');
        snap = post.snapshot;
      }
    };

    // Ciclo 1 completo -> regresa limpio a IDLE
    runFullCycle(t1, 'c1');
    expect(snap.state).toBe('IDLE');
    expect(snap.head).toBe(0);
    expect(snap.tape).toEqual([{ symbol: BLANK_SYMBOL }]);
    expect(snap.receipt).toBeNull();
    expect(snap.requestsUsed).toBe(0);
    expect(snap.repeatHistory).toEqual([]);
    expect(snap.consecutiveDenies).toBe(0);
    expect(snap.cyclesCompleted).toBe(1);

    // Refutación #1: tras completar ciclo 1, EDIT_FILE / GIT_COMMIT / GIT_PUSH siguen bloqueados sin volver a leer
    for (const blocked of ['EDIT_FILE', 'GIT_COMMIT', 'GIT_PUSH'] as const) {
      const res = step(def, snap, {
        phase: 'pre',
        sessionId: 'cyc-1',
        attemptId: `early-${blocked}`,
        action: blocked,
        fingerprint: `early-${blocked}`,
        target: t1,
      });
      expect(res.disposition).toBe('DENY');
      expect(res.policyReason).toBe('out_of_order');
    }

    // Ciclo 2 con las MISMAS huellas (repeatPolicy=HALT, maxRequests=6) completa sin falsos repeat_detected ni budget_exhausted
    runFullCycle({ artifactId: 'tree-cycle-2', scopeId: 'suite:v1' }, 'c2');
    expect(snap.state).toBe('IDLE');
    expect(snap.cyclesCompleted).toBe(2);
    expect(snap.head).toBe(0);

    // Refutación #3: observed_target_mismatch en GIT_PUSH NO reinicia el ciclo, escala a REVIEW
    const t3: ArtifactTarget = { artifactId: 'tree-cycle-3', scopeId: 'suite:v1' };
    for (const action of ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS', 'GIT_COMMIT'] as const) {
      snap = step(def, snap, {
        phase: 'pre',
        sessionId: 'cyc-1',
        attemptId: `c3-${action}`,
        action,
        fingerprint: `c3-${action}`,
        target: t3,
      }).snapshot;
      snap = step(def, snap, {
        phase: 'post',
        sessionId: 'cyc-1',
        attemptId: `c3-${action}`,
        action,
        fingerprint: `c3-${action}`,
        outcome: 'ok',
        observedTarget: t3,
      }).snapshot;
    }
    snap = step(def, snap, {
      phase: 'pre',
      sessionId: 'cyc-1',
      attemptId: 'c3-push',
      action: 'GIT_PUSH',
      fingerprint: 'c3-push',
      target: t3,
    }).snapshot;
    const mismatch = step(def, snap, {
      phase: 'post',
      sessionId: 'cyc-1',
      attemptId: 'c3-push',
      action: 'GIT_PUSH',
      fingerprint: 'c3-push',
      outcome: 'ok',
      observedTarget: { artifactId: 'tree-tampered', scopeId: 'suite:v1' },
    });
    expect(mismatch.disposition).toBe('NEEDS_REVIEW');
    expect(mismatch.nextState).toBe('REVIEW');
    expect(mismatch.snapshot.cyclesCompleted).toBe(2);
  });
});

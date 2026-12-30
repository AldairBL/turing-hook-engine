// Verificación de propiedades formales del Contrato 5-Tupla v2:
// matriz de 16 guiones, determinismo/empates, presupuesto, repeticiones, menú y snapshots.
import assert from 'node:assert/strict';
import {
  BLANK_SYMBOL,
  KEEP_STATE,
  WILDCARD_SYMBOL,
  createInitialSnapshot,
  step,
  validateDefinition,
  validateSnapshot,
  type ArtifactTarget,
  type TuringMachineDefinition,
} from './engine.ts';
import { buildCodeRefactorDefinition } from './preset-refactor.ts';

export interface PropertyCheckResult {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

function checkMatriz16Guiones(): PropertyCheckResult {
  const def = buildCodeRefactorDefinition({ maxRequests: 10 });
  const target: ArtifactTarget = { artifactId: 'tree-v1', scopeId: 'suite-1' };
  const ops = ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS', 'GIT_COMMIT'] as const;

  let reachedDone = 0;
  let readFailReachedDone = 0;
  let testFailReachedDone = 0;
  let commitFailReachedDone = 0;

  for (let mask = 0; mask < 16; mask++) {
    const outcomes = [
      (mask & 8) ? 'ok' : 'fail',
      (mask & 4) ? 'ok' : 'fail',
      (mask & 2) ? 'ok' : 'fail',
      (mask & 1) ? 'ok' : 'fail',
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

  assert.equal(readFailReachedDone, 0, 'matriz16: ningún fallo de lectura debe llegar a DONE');
  assert.equal(testFailReachedDone, 0, 'matriz16: ningún fallo de prueba debe llegar a DONE');
  assert.equal(commitFailReachedDone, 0, 'matriz16: ningún fallo de commit debe llegar a DONE');
  assert.equal(reachedDone, 2, 'matriz16: solo los casos con READ/TEST/COMMIT ok llegan a DONE');

  return {
    id: 'matriz_16_guiones',
    passed: true,
    detail: `16 combinaciones verificadas; DONE=${reachedDone} (0 con fallo en READ/TEST/COMMIT)`,
  };
}

function checkDeterminismoYEmpates(): PropertyCheckResult {
  const base = buildCodeRefactorDefinition();

  // 1. Reglas incomparables: (from: TESTING, outcome: undefined) vs (from: *, outcome: ok)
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
    assert.throws(
      () => validateDefinition(ambiguous),
      /ambiguedad_transicion/,
      'empates: reglas incomparables deben rechazarse sin importar orden'
    );
  }

  // 2. Dominancia estricta válida con from:'*' + to:'$KEEP' en ambos órdenes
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
    // En IDLE domina r1 (específico) -> READING
    const inIdle = step(validWithGlobal, snap, {
      phase: 'pre',
      sessionId: 'dom-test',
      attemptId: 'a1',
      action: 'READ_FILE',
      fingerprint: 'fp1',
    });
    assert.equal(inIdle.nextState, 'READING', 'dominancia: IDLE debe elegir r1 sobre *');
    snap = step(validWithGlobal, inIdle.snapshot, {
      phase: 'post',
      sessionId: 'dom-test',
      attemptId: 'a1',
      action: 'READ_FILE',
      fingerprint: 'fp1',
      outcome: 'ok',
    }).snapshot;
    assert.equal(snap.state, 'CONTEXT_READ');

    // En CONTEXT_READ aplica globalRead -> conserva estado con $KEEP sin abrir intento
    const inCtx = step(validWithGlobal, snap, {
      phase: 'pre',
      sessionId: 'dom-test',
      attemptId: 'a2',
      action: 'READ_FILE',
      fingerprint: 'fp2',
    });
    assert.equal(inCtx.disposition, 'PERMIT');
    assert.equal(inCtx.nextState, 'CONTEXT_READ', 'dominancia: $KEEP conserva estado');
    assert.equal(inCtx.snapshot.pendingAttempt, null, 'dominancia: opensAttempt=false');
  }

  // 3. Tokens reservados prohibidos en Q y Γ
  assert.throws(
    () => validateDefinition({ ...base, states: [...base.states, '*'] }),
    /reservado/,
    'reservado: * prohibido en Q'
  );
  assert.throws(
    () => validateDefinition({ ...base, tapeAlphabet: [...base.tapeAlphabet, '$KEEP'] }),
    /reservado/,
    'reservado: $KEEP prohibido en Γ'
  );

  // 4. Prohibido pre con opensAttempt apuntando a F_accept
  const badPreDone: TuringMachineDefinition = {
    ...base,
    transitions: base.transitions.map((r) => (r.id === 'r13' ? { ...r, to: 'DONE' } : r)),
  };
  assert.throws(
    () => validateDefinition(badPreDone),
    /acceptStates/,
    'pre_done: prohibido cerrar en acceptStates en pre con opensAttempt'
  );

  return {
    id: 'determinismo_y_empates',
    passed: true,
    detail: 'Empates rechazados (ambos órdenes), dominancia $KEEP verificada, tokens reservados y pre->DONE bloqueados',
  };
}

function checkPresupuestoEnFrontera(): PropertyCheckResult {
  const target: ArtifactTarget = { artifactId: 'tree-exact', scopeId: 'suite-1' };

  // Con maxRequests=4: READ, EDIT, RUN_TESTS, GIT_COMMIT consumen 4 pre, pero el 4to post SÍ cierra en DONE
  const def4 = buildCodeRefactorDefinition({ maxRequests: 4 });
  let snap = createInitialSnapshot(def4, 'budget-4');
  const ops = ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS', 'GIT_COMMIT'] as const;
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
    assert.equal(pre.disposition, 'PERMIT', `budget4: pre #${i + 1} debe permitirse`);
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
      assert.equal(post.disposition, 'HALT_ACCEPT', 'budget4: 4to post cierra en DONE sin ser bloqueado por maxRequests');
      assert.equal(snap.state, 'DONE');
      assert.equal(snap.requestsUsed, 4);
    }
  }

  // Con maxRequests=3: tras 3 operaciones válidas, el 4to pre se bloquea por presupuesto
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
      // Menú estructural tiene GIT_COMMIT/EDIT_FILE/RUN_TESTS, pero ejecutable es [] por presupuesto agotado
      assert.ok(post.structuralAllowedActions.includes('GIT_COMMIT'), 'menu: estructural incluye GIT_COMMIT');
      assert.deepEqual(post.executableActions, [], 'menu: executableActions vacío al agotar presupuesto');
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
  assert.equal(fourth.disposition, 'HALT_REJECT', 'budget3: 4to pre debe detener por presupuesto');
  assert.equal(fourth.policyReason, 'budget_exhausted');
  assert.equal(fourth.nextState, 'HALT_MAX_REQUESTS');

  return {
    id: 'presupuesto_en_frontera',
    passed: true,
    detail: 'maxRequests=4 permite cerrar 4to post en DONE; maxRequests=3 detiene 4to pre y vacía executableActions',
  };
}

function checkDetectorRepeticiones(): PropertyCheckResult {
  // 1. Separación PERMIT vs DENY en estado/cinta/huella idénticos:
  // 1er paso PERMIT sobre '_' escribe 'CTX_OK' -> post-estado (IDLE, 0, [CTX_OK]).
  // 2do paso sobre 'CTX_OK' no tiene regla -> DENY en el MISMO post-estado (IDLE, 0, [CTX_OK]).
  // Sin separar PERMIT/DENY, repeatThreshold=2 dispararía falsamente HALT_LOOP en el 1er DENY.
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
  let snapSep = createInitialSnapshot(defSep, 'rep-sep');
  const firstPermit = step(defSep, snapSep, {
    phase: 'pre',
    sessionId: 'rep-sep',
    attemptId: 'a1',
    action: 'INSPECT',
    fingerprint: 'same-fp',
  });
  assert.equal(firstPermit.disposition, 'PERMIT');
  assert.equal(firstPermit.snapshot.state, 'IDLE');
  assert.equal(firstPermit.snapshot.tape[0]!.symbol, 'CTX_OK');

  const firstDeny = step(defSep, firstPermit.snapshot, {
    phase: 'pre',
    sessionId: 'rep-sep',
    attemptId: 'a2',
    action: 'INSPECT',
    fingerprint: 'same-fp',
  });
  assert.equal(
    firstDeny.disposition,
    'DENY',
    'rep_sep_exact: 1ra denegación con igual post-configuración debe ser DENY, no HALT_REJECT'
  );
  assert.equal(firstDeny.policyReason, 'out_of_order');

  // Segunda denegación idéntica -> alcanza repeatThreshold=2 -> HALT_REJECT
  const secondDeny = step(defSep, firstDeny.snapshot, {
    phase: 'pre',
    sessionId: 'rep-sep',
    attemptId: 'a3',
    action: 'INSPECT',
    fingerprint: 'same-fp',
  });
  assert.equal(secondDeny.disposition, 'HALT_REJECT', 'rep_sep_exact: 2da denegación idéntica dispara HALT_REJECT');
  assert.equal(secondDeny.policyReason, 'repeat_limit_reached');
  assert.equal(secondDeny.nextState, 'HALT_LOOP');

  // 1b. Correlación de attemptId cuando hay un pendingAttempt activo de la misma acción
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
  assert.equal(wrongPost.disposition, 'IGNORE', 'post_attempt_ajeno: debe ignorar attemptId distinto');
  assert.equal(wrongPost.policyReason, 'unmatched_post');
  assert.equal(wrongPost.snapshot.state, 'READING');
  assert.equal(wrongPost.snapshot.pendingAttempt?.attemptId, 'att-real');

  const defHalt = defBase;

  // 2. Política REVIEW lleva a NEEDS_REVIEW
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
    fingerprint: 'bad-commit',
  }).snapshot;
  const revTrigger = step(defReview, snapRev, {
    phase: 'pre',
    sessionId: 'rep-rev',
    attemptId: 'r2',
    action: 'GIT_COMMIT',
    fingerprint: 'bad-commit',
  });
  assert.equal(revTrigger.disposition, 'NEEDS_REVIEW', 'rep_review: dispara NEEDS_REVIEW');
  assert.equal(revTrigger.humanReviewRequired, true);

  // 3. Política WARN permite que un servicio WAIT -> WAIT -> DONE termine (y cinta diferencia reintento de test)
  const defWarn = buildCodeRefactorDefinition({
    maxRequests: 10,
    repeatThreshold: 2,
    repeatPolicy: 'WARN',
  });
  let snapW = createInitialSnapshot(defWarn, 'rep-warn');
  const target: ArtifactTarget = { artifactId: 'tree-w', scopeId: 'suite-1' };
  // Dos denegaciones -> avisa pero NO bloquea el avance posterior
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
  assert.equal(warned.disposition, 'DENY', 'rep_warn: no fuerza HALT');
  assert.equal(warned.warning?.code, 'repeat_detected', 'rep_warn: emite warning');
  assert.equal(warned.warning?.count, 2);

  // Y el flujo aún puede recuperarse y completar con READ -> EDIT -> TEST(fail) -> TEST(ok) -> COMMIT
  let s = warned.snapshot;
  const runOp = (id: string, action: string, outcome: 'ok' | 'fail', fp = `${action}:fp`) => {
    const pre = step(defWarn, s, { phase: 'pre', sessionId: 'rep-warn', attemptId: id, action, fingerprint: fp, target });
    assert.equal(pre.disposition, 'PERMIT', `warn-recovery pre ${id}`);
    const post = step(defWarn, pre.snapshot, {
      phase: 'post',
      sessionId: 'rep-warn',
      attemptId: id,
      action,
      fingerprint: fp,
      outcome,
      observedTarget: outcome === 'ok' ? target : null,
    });
    s = post.snapshot;
    return post;
  };
  runOp('w3', 'READ_FILE', 'ok');
  runOp('w4', 'EDIT_FILE', 'ok');
  runOp('w5', 'RUN_TESTS', 'fail', 'same-test-cmd');
  runOp('w6', 'RUN_TESTS', 'ok', 'same-test-cmd');
  const finalCommit = runOp('w7', 'GIT_COMMIT', 'ok');
  assert.equal(finalCommit.disposition, 'HALT_ACCEPT', 'rep_warn: logra completar tras aviso y reintento');

  // 4. Exención de sondeo (`exemptFromRepeatDetector`) + acotado por maxRequests
  const pollDef = validateDefinition({
    ...defHalt,
    id: 'poll-v2',
    limits: { maxRequests: 4, repeatThreshold: 2, repeatPolicy: 'HALT' },
    transitions: [
      ...defHalt.transitions,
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
    assert.equal(r.disposition, 'PERMIT', `poll #${i}: exento del detector de repetición`);
    snapPoll = r.snapshot;
  }
  const poll5 = step(pollDef, snapPoll, {
    phase: 'pre',
    sessionId: 'poll-s',
    attemptId: 'p-5',
    action: 'POLL_STATUS',
    fingerprint: 'same-poll',
  });
  assert.equal(poll5.disposition, 'HALT_REJECT', 'poll #5: acotado por maxRequests');
  assert.equal(poll5.policyReason, 'budget_exhausted');

  return {
    id: 'detector_repeticiones',
    passed: true,
    detail: 'PERMIT/DENY separados, WARN/REVIEW/HALT verificados y sondeo exento acotado por maxRequests',
  };
}

function checkValidacionSnapshot(): PropertyCheckResult {
  const def = buildCodeRefactorDefinition();
  const valid = createInitialSnapshot(def, 'snap-ok');
  assert.doesNotThrow(() => validateSnapshot(def, valid));

  assert.throws(
    () => validateSnapshot(def, { ...valid, definitionId: 'otra-def' }),
    /definitionId/
  );
  assert.throws(
    () => validateSnapshot(def, { ...valid, head: 5 }),
    /head/
  );
  assert.throws(
    () => validateSnapshot(def, { ...valid, tape: [{ symbol: 'NO_EXISTE' }] }),
    /fuera de Γ/
  );
  assert.throws(
    () =>
      validateSnapshot(def, {
        ...valid,
        pendingAttempt: {
          sessionId: 'otra-sesion',
          attemptId: 'a1',
          action: 'READ_FILE',
          fingerprint: 'fp',
        },
      }),
    /pendingAttempt\.sessionId/
  );

  return {
    id: 'validacion_snapshot',
    passed: true,
    detail: 'definitionId, head, símbolos de cinta y consistencia de pendingAttempt validados',
  };
}

export function runPropertyChecks(): PropertyCheckResult[] {
  return [
    checkMatriz16Guiones(),
    checkDeterminismoYEmpates(),
    checkPresupuestoEnFrontera(),
    checkDetectorRepeticiones(),
    checkValidacionSnapshot(),
  ];
}

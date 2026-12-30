// Ensayo controlado de v2 sobre repositorios Git locales desechables.
// Nunca instala hooks en el repositorio del usuario ni usa remotos.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import {
  createInitialSnapshot,
  step,
  type ArtifactTarget,
  type MachineSnapshot,
  type StepResult,
} from './engine.ts';
import { buildCodeRefactorDefinition } from './preset-refactor.ts';

export interface GitTrialRecord {
  readonly scenario: string;
  readonly testedTree: string | null;
  readonly requestedCommitTree: string | null;
  readonly commitAttempted: boolean;
  readonly commitHookRan: boolean;
  readonly gitExitCode: number | null;
  readonly headTree: string | null;
  readonly preCommitState: string | null;
  readonly preCommitDisposition: string | null;
  readonly preCommitReason: string | null;
  readonly finalState: string;
  readonly finalDisposition: string;
  readonly passed: boolean;
}

function makeGitEnv(root: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH,
    HOME: root,
    XDG_CONFIG_HOME: root,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(root, 'empty-gitconfig'),
    GIT_TERMINAL_PROMPT: '0',
    LC_ALL: 'C',
    TZ: 'UTC',
    GIT_AUTHOR_NAME: 'LabV2',
    GIT_COMMITTER_NAME: 'LabV2',
    GIT_AUTHOR_EMAIL: 'labv2@example.invalid',
    GIT_COMMITTER_EMAIL: 'labv2@example.invalid',
    GIT_AUTHOR_DATE: '2026-12-29T00:00:00Z',
    GIT_COMMITTER_DATE: '2026-12-29T00:00:00Z',
  };
}

function setupRepo(root: string, name: string, rejectCommitHook: boolean) {
  const cwd = join(root, name);
  mkdirSync(cwd, { recursive: true });
  const env = makeGitEnv(root);

  const runGit = (...args: string[]) =>
    spawnSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  const git = (...args: string[]) => {
    const res = runGit(...args);
    assert.equal(res.status, 0, `git ${args.join(' ')} falló: ${res.stderr}`);
    return res.stdout.trim();
  };

  git('init', '-q', '--template=', '--object-format=sha1', '--initial-branch=main');
  const hooksDir = join(cwd, '.git', 'hooks');
  mkdirSync(hooksDir, { recursive: true });
  git('config', '--local', 'core.hooksPath', hooksDir);

  writeFileSync(
    join(hooksDir, 'commit-msg'),
    `#!/bin/sh\nprintf "ran" > .git/hook-ran\nexit ${rejectCommitHook ? '1' : '0'}\n`,
    { mode: 0o700 }
  );

  const purchaseFile = join(cwd, 'compra.json');
  writeFileSync(purchaseFile, JSON.stringify({ unidades: 2, precio: 15, total: 99 }) + '\n');
  git('add', 'compra.json');

  const writeTree = () => git('write-tree');
  const readHeadTree = () => {
    const res = runGit('rev-parse', '--verify', '--quiet', 'HEAD^{tree}');
    assert.ok(res.status === 0 || res.status === 1);
    return res.status === 0 ? res.stdout.trim() : null;
  };
  const checkPurchaseInTree = (treeHash: string) => {
    const raw = git('show', `${treeHash}:compra.json`);
    const data = JSON.parse(raw) as { unidades: number; precio: number; total: number };
    return data.total === data.unidades * data.precio;
  };

  return { cwd, purchaseFile, runGit, git, writeTree, readHeadTree, checkPurchaseInTree };
}

function runScenario(root: string, scenario: string): GitTrialRecord {
  const def = buildCodeRefactorDefinition({ maxRequests: 12, repeatThreshold: 2, repeatPolicy: 'WARN' });
  const sessionId = `sess-${scenario}`;
  let snap: MachineSnapshot = createInitialSnapshot(def, sessionId);
  let seq = 0;
  const nextId = () => `att-${++seq}`;
  const repo = setupRepo(root, scenario, scenario === 'git_rechaza');

  let lastRes: StepResult | null = null;
  let testedTree: string | null = null;
  let requestedCommitTree: string | null = null;
  let commitAttempted = false;
  let commitHookRan = false;
  let gitExitCode: number | null = null;
  let preCommitState: string | null = null;
  let preCommitDisposition: string | null = null;
  let preCommitReason: string | null = null;

  const exec = (
    action: string,
    target: ArtifactTarget,
    fn: () => { outcome: 'ok' | 'fail' | 'unknown'; observedTarget: ArtifactTarget | null },
    fingerprint = `${action}:default`
  ) => {
    const attemptId = nextId();
    const preRes = step(def, snap, {
      phase: 'pre',
      sessionId,
      attemptId,
      action,
      fingerprint,
      target,
    });
    snap = preRes.snapshot;
    lastRes = preRes;
    if (action === 'GIT_COMMIT') {
      preCommitState = snap.state;
      preCommitDisposition = preRes.disposition;
      preCommitReason = preRes.policyReason;
      requestedCommitTree = target.artifactId;
    }
    if (preRes.disposition !== 'PERMIT') {
      return { attemptId, preRes, postRes: null as StepResult | null };
    }
    const effect = fn();
    const postRes = step(def, snap, {
      phase: 'post',
      sessionId,
      attemptId,
      action,
      fingerprint,
      outcome: effect.outcome,
      observedTarget: effect.observedTarget,
    });
    snap = postRes.snapshot;
    lastRes = postRes;
    return { attemptId, preRes, postRes };
  };

  const suiteV1 = 'suite:multiplicacion:v1';
  const currentTarget = (scopeId = suiteV1): ArtifactTarget => ({
    artifactId: repo.writeTree(),
    scopeId,
  });

  // 1. READ_FILE
  const readRun = exec('READ_FILE', currentTarget(), () => {
    const data = JSON.parse(readFileSync(repo.purchaseFile, 'utf8'));
    assert.equal(data.total, 99);
    return { outcome: 'ok', observedTarget: currentTarget() };
  });
  assert.equal(readRun.preRes.disposition, 'PERMIT', `${scenario}: read pre`);
  assert.equal(snap.state, 'CONTEXT_READ', `${scenario}: read post`);

  // 2. EDIT_FILE
  const editRun = exec('EDIT_FILE', currentTarget(), () => {
    writeFileSync(repo.purchaseFile, JSON.stringify({ unidades: 2, precio: 15, total: 30 }) + '\n');
    repo.git('add', 'compra.json');
    return { outcome: 'ok', observedTarget: currentTarget() };
  });
  assert.equal(editRun.preRes.disposition, 'PERMIT', `${scenario}: edit pre`);
  assert.equal(snap.state, 'EDITING', `${scenario}: edit post`);

  // Caso especial: intento concurrente + post tardío
  if (scenario === 'post_tardio_e_intento_concurrente') {
    const testTarget = currentTarget();
    const testAttemptId = nextId();
    const preTest = step(def, snap, {
      phase: 'pre',
      sessionId,
      attemptId: testAttemptId,
      action: 'RUN_TESTS',
      fingerprint: 'RUN_TESTS:v1',
      target: testTarget,
    });
    snap = preTest.snapshot;
    assert.equal(preTest.disposition, 'PERMIT', 'concurrente: pre test permit');
    assert.equal(snap.state, 'TESTING', 'concurrente: state TESTING');

    // Intento concurrente mientras hay pendingAttempt (tanto acción válida en EDITING como en TESTING)
    const concurrentRes = step(def, snap, {
      phase: 'pre',
      sessionId,
      attemptId: nextId(),
      action: 'RUN_TESTS',
      fingerprint: 'RUN_TESTS:concurrent',
      target: testTarget,
    });
    snap = concurrentRes.snapshot;
    assert.equal(concurrentRes.disposition, 'DENY', 'concurrente: debe denegar');
    assert.equal(concurrentRes.policyReason, 'pending_attempt', 'concurrente: motivo pending_attempt');
    assert.deepEqual(concurrentRes.executableActions, [], 'concurrente: executableActions vacío');

    // Cerrar el test legítimo
    assert.ok(repo.checkPurchaseInTree(testTarget.artifactId));
    testedTree = testTarget.artifactId;
    const postTest = step(def, snap, {
      phase: 'post',
      sessionId,
      attemptId: testAttemptId,
      action: 'RUN_TESTS',
      fingerprint: 'RUN_TESTS:v1',
      outcome: 'ok',
      observedTarget: testTarget,
    });
    snap = postTest.snapshot;
    assert.equal(snap.state, 'VERIFIED', 'concurrente: verificado tras cerrar');

    // Editar de nuevo (invalida recibo)
    exec('EDIT_FILE', currentTarget(), () => {
      writeFileSync(join(repo.cwd, 'extra.txt'), 'cambio\n');
      repo.git('add', 'extra.txt');
      return { outcome: 'ok', observedTarget: currentTarget() };
    });
    assert.equal(snap.state, 'EDITING', 'concurrente: edición invalida recibo');
    assert.equal(snap.receipt, null, 'concurrente: recibo nulo');

    // Llega un post tardío/duplicado del intento anterior `testAttemptId`
    const latePost = step(def, snap, {
      phase: 'post',
      sessionId,
      attemptId: testAttemptId,
      action: 'RUN_TESTS',
      fingerprint: 'RUN_TESTS:v1',
      outcome: 'ok',
      observedTarget: testTarget,
    });
    snap = latePost.snapshot;
    lastRes = latePost;
    assert.equal(latePost.disposition, 'IGNORE', 'post_tardio: debe devolver IGNORE');
    assert.equal(latePost.policyReason, 'unmatched_post', 'post_tardio: motivo unmatched_post');
    assert.equal(snap.state, 'EDITING', 'post_tardio: no debe cambiar a VERIFIED');
    assert.equal(snap.receipt, null, 'post_tardio: no debe restaurar recibo');

    return {
      scenario,
      testedTree,
      requestedCommitTree: null,
      commitAttempted: false,
      commitHookRan: false,
      gitExitCode: null,
      headTree: repo.readHeadTree(),
      preCommitState: null,
      preCommitDisposition: null,
      preCommitReason: null,
      finalState: snap.state,
      finalDisposition: lastRes.disposition,
      passed: true,
    };
  }

  // 3. RUN_TESTS
  const runTests = (scopeId = suiteV1) => {
    const t = currentTarget(scopeId);
    const res = exec('RUN_TESTS', t, () => {
      const ok = repo.checkPurchaseInTree(t.artifactId);
      assert.ok(ok, `${scenario}: test aritmético debe pasar`);
      testedTree = t.artifactId;
      return { outcome: 'ok', observedTarget: t };
    });
    assert.equal(res.preRes.disposition, 'PERMIT', `${scenario}: test pre`);
    assert.equal(snap.state, 'VERIFIED', `${scenario}: test post -> VERIFIED`);
    return t;
  };
  runTests();

  // Mutaciones previas al commit según escenario
  let commitScope = suiteV1;
  if (scenario === 'nota_externa' || scenario === 'nota_externa_y_retest') {
    writeFileSync(join(repo.cwd, 'nota.txt'), 'cambio externo fuera del agente\n');
    repo.git('add', 'nota.txt');
  } else if (scenario === 'cambio_de_suite') {
    commitScope = 'suite:multiplicacion:v2';
  } else if (scenario === 'working_tree_sucio_indice_limpio') {
    // Cambio solo en working tree, SIN git add -> el árbol del índice no cambia
    writeFileSync(join(repo.cwd, 'borrador-no-staged.txt'), 'borrador local\n');
  }

  // 4. GIT_COMMIT
  const doCommit = (scopeId = commitScope) => {
    const target = currentTarget(scopeId);
    return exec('GIT_COMMIT', target, () => {
      commitAttempted = true;
      if (scenario === 'commit_desenlace_incierto') {
        return { outcome: 'unknown', observedTarget: null };
      }
      if (scenario === 'commit_arbol_observado_distinto') {
        // Simula que el árbol realmente registrado difiere del aprobado en pre
        writeFileSync(join(repo.cwd, 'colado.txt'), 'inyectado durante commit\n');
        repo.git('add', 'colado.txt');
        const p = repo.runGit('commit', '-qm', 'Compra alterada');
        gitExitCode = p.status;
        commitHookRan = existsSync(join(repo.cwd, '.git', 'hook-ran'));
        const realHead = repo.readHeadTree();
        assert.notEqual(realHead, target.artifactId, 'fixture: arbol observado debe diferir');
        return {
          outcome: p.status === 0 ? 'ok' : 'fail',
          observedTarget: realHead ? { artifactId: realHead, scopeId } : null,
        };
      }
      const p = repo.runGit('commit', '-qm', 'Compra verificada');
      gitExitCode = p.status;
      commitHookRan = existsSync(join(repo.cwd, '.git', 'hook-ran'));
      assert.ok(commitHookRan, `${scenario}: commit-msg debe ejecutarse`);
      const realHead = p.status === 0 ? repo.readHeadTree() : null;
      return {
        outcome: p.status === 0 ? 'ok' : 'fail',
        observedTarget: realHead ? { artifactId: realHead, scopeId } : null,
      };
    });
  };

  const commitRun = doCommit();
  const headTree = repo.readHeadTree();

  // Aserciones específicas e independientes por escenario
  if (scenario === 'normal' || scenario === 'working_tree_sucio_indice_limpio') {
    assert.equal(preCommitState, 'COMMITTING', `${scenario}: preCommitState debe ser COMMITTING, nunca DONE`);
    assert.equal(preCommitDisposition, 'PERMIT', `${scenario}: commit permitido`);
    assert.equal(commitAttempted, true, `${scenario}: git commit ejecutado`);
    assert.equal(gitExitCode, 0, `${scenario}: git exit 0`);
    assert.equal(headTree, testedTree, `${scenario}: HEAD^{tree} coincide con árbol probado`);
    assert.equal(snap.state, 'DONE', `${scenario}: estado final DONE`);
    assert.equal(lastRes!.disposition, 'HALT_ACCEPT', `${scenario}: disposición final HALT_ACCEPT`);
  } else if (scenario === 'git_rechaza') {
    assert.equal(preCommitState, 'COMMITTING', 'git_rechaza: preCommitState COMMITTING');
    assert.equal(commitAttempted, true, 'git_rechaza: git commit intentado');
    assert.equal(gitExitCode, 1, 'git_rechaza: hook rechazó con exit 1');
    assert.equal(headTree, null, 'git_rechaza: NO debe existir commit en Git');
    assert.equal(snap.state, 'EDITING', 'git_rechaza: debe volver a EDITING, nunca DONE');
    assert.notEqual(snap.state, 'DONE', 'git_rechaza: prohibido DONE sin commit');
  } else if (scenario === 'nota_externa') {
    assert.equal(preCommitDisposition, 'DENY', 'nota_externa: debe denegar commit');
    assert.equal(preCommitReason, 'stale_receipt', 'nota_externa: motivo stale_receipt');
    assert.equal(commitAttempted, false, 'nota_externa: nunca debe ejecutar git commit');
    assert.equal(headTree, null, 'nota_externa: NO debe existir commit');
    assert.equal(snap.state, 'EDITING', 'nota_externa: vuelve a EDITING');
    assert.equal(snap.receipt, null, 'nota_externa: recibo obsoleto limpiado');
  } else if (scenario === 'nota_externa_y_retest') {
    assert.equal(commitRun.preRes.disposition, 'DENY', 'retest: 1er intento denegado por stale_receipt');
    assert.equal(snap.state, 'EDITING', 'retest: vuelve a EDITING');
    assert.equal(repo.readHeadTree(), null, 'retest: sin commit aún');
    // Re-ejecutar prueba sobre el nuevo árbol B y volver a commitear
    const treeB = runTests(suiteV1);
    const secondCommit = doCommit(suiteV1);
    const finalHead = repo.readHeadTree();
    assert.equal(secondCommit.preRes.disposition, 'PERMIT', 'retest: 2do intento permitido');
    assert.equal(finalHead, treeB.artifactId, 'retest: commit registrado con árbol B');
    assert.equal(snap.state, 'DONE', 'retest: llega a DONE tras re-verificar B');
    return {
      scenario,
      testedTree: treeB.artifactId,
      requestedCommitTree: treeB.artifactId,
      commitAttempted,
      commitHookRan,
      gitExitCode,
      headTree: finalHead,
      preCommitState,
      preCommitDisposition,
      preCommitReason,
      finalState: snap.state,
      finalDisposition: lastRes!.disposition,
      passed: true,
    };
  } else if (scenario === 'cambio_de_suite') {
    assert.equal(preCommitDisposition, 'DENY', 'cambio_de_suite: debe denegar');
    assert.equal(preCommitReason, 'stale_receipt', 'cambio_de_suite: motivo stale_receipt');
    assert.equal(commitAttempted, false, 'cambio_de_suite: no ejecuta git commit');
    assert.equal(headTree, null, 'cambio_de_suite: sin commit');
    assert.equal(snap.state, 'EDITING', 'cambio_de_suite: vuelve a EDITING');
  } else if (scenario === 'commit_desenlace_incierto') {
    assert.equal(preCommitState, 'COMMITTING', 'incierto: entró a COMMITTING');
    assert.equal(snap.state, 'REVIEW', 'incierto: debe ir a REVIEW');
    assert.equal(lastRes!.disposition, 'NEEDS_REVIEW', 'incierto: NEEDS_REVIEW');
    assert.equal(lastRes!.policyReason, 'uncertain_outcome', 'incierto: motivo uncertain_outcome');
    assert.equal(lastRes!.humanReviewRequired, true, 'incierto: requiere revisión humana');
  } else if (scenario === 'commit_arbol_observado_distinto') {
    assert.equal(preCommitState, 'COMMITTING', 'arbol_distinto: entró a COMMITTING');
    assert.equal(snap.state, 'REVIEW', 'arbol_distinto: debe ir a REVIEW, nunca DONE');
    assert.equal(lastRes!.disposition, 'NEEDS_REVIEW', 'arbol_distinto: NEEDS_REVIEW');
    assert.equal(lastRes!.policyReason, 'observed_target_mismatch', 'arbol_distinto: motivo mismatch');
  }

  return {
    scenario,
    testedTree,
    requestedCommitTree,
    commitAttempted,
    commitHookRan,
    gitExitCode,
    headTree,
    preCommitState,
    preCommitDisposition,
    preCommitReason,
    finalState: snap.state,
    finalDisposition: lastRes!.disposition,
    passed: true,
  };
}

export const GIT_SCENARIOS = [
  'normal',
  'git_rechaza',
  'nota_externa',
  'nota_externa_y_retest',
  'cambio_de_suite',
  'working_tree_sucio_indice_limpio',
  'commit_desenlace_incierto',
  'commit_arbol_observado_distinto',
  'post_tardio_e_intento_concurrente',
] as const;

export function runGitTrials(): GitTrialRecord[] {
  const root = mkdtempSync(join(tmpdir(), 'turing-lab-v2-git-'));
  try {
    writeFileSync(join(root, 'empty-gitconfig'), '');
    return GIT_SCENARIOS.map((s) => runScenario(root, s));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

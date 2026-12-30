import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createInitialSnapshot,
  step,
  type ArtifactTarget,
  type MachineSnapshot,
  type StepResult,
} from '../../src/core/index.js';
import { buildCodeRefactorDefinition } from '../../src/config/presets/code-refactor.js';
import { readGitHeadTree, readGitIndexTree } from '../../src/verifiers/git.js';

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
    GIT_AUTHOR_NAME: 'TuringTest',
    GIT_COMMITTER_NAME: 'TuringTest',
    GIT_AUTHOR_EMAIL: 'turing@example.invalid',
    GIT_COMMITTER_EMAIL: 'turing@example.invalid',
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
    expect(res.status, `git ${args.join(' ')} falló: ${res.stderr}`).toBe(0);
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

  const checkPurchaseInTree = (treeHash: string) => {
    const raw = git('show', `${treeHash}:compra.json`);
    const data = JSON.parse(raw) as { unidades: number; precio: number; total: number };
    return data.total === data.unidades * data.precio;
  };

  return { cwd, purchaseFile, runGit, git, checkPurchaseInTree };
}

describe('core + verifiers/git — 9 ensayos controlados en Git real', () => {
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'turing-git-trials-'));
    writeFileSync(join(root, 'empty-gitconfig'), '');
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const scenarios = [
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

  for (const scenario of scenarios) {
    it(`escenario: ${scenario}`, () => {
      const def = buildCodeRefactorDefinition({
        maxRequests: 12,
        repeatThreshold: 2,
        repeatPolicy: 'WARN',
      });
      const sessionId = `sess-${scenario}`;
      let snap: MachineSnapshot = createInitialSnapshot(def, sessionId);
      let seq = 0;
      const nextId = () => `att-${++seq}`;
      const repo = setupRepo(root, scenario, scenario === 'git_rechaza');
      const suiteV1 = 'suite:multiplicacion:v1';

      const currentTarget = (scopeId = suiteV1): ArtifactTarget => {
        const tree = readGitIndexTree(repo.cwd);
        expect(tree).toBeTruthy();
        return { artifactId: tree!, scopeId };
      };

      let lastRes: StepResult | null = null;
      let testedTree: string | null = null;
      let commitAttempted = false;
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

      // 1. READ_FILE
      const readRun = exec('READ_FILE', currentTarget(), () => {
        const data = JSON.parse(readFileSync(repo.purchaseFile, 'utf8'));
        expect(data.total).toBe(99);
        return { outcome: 'ok', observedTarget: currentTarget() };
      });
      expect(readRun.preRes.disposition).toBe('PERMIT');
      expect(snap.state).toBe('CONTEXT_READ');

      // 2. EDIT_FILE
      const editRun = exec('EDIT_FILE', currentTarget(), () => {
        writeFileSync(repo.purchaseFile, JSON.stringify({ unidades: 2, precio: 15, total: 30 }) + '\n');
        repo.git('add', 'compra.json');
        return { outcome: 'ok', observedTarget: currentTarget() };
      });
      expect(editRun.preRes.disposition).toBe('PERMIT');
      expect(snap.state).toBe('EDITING');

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
        expect(preTest.disposition).toBe('PERMIT');

        const concurrentRes = step(def, snap, {
          phase: 'pre',
          sessionId,
          attemptId: nextId(),
          action: 'RUN_TESTS',
          fingerprint: 'RUN_TESTS:concurrent',
          target: testTarget,
        });
        snap = concurrentRes.snapshot;
        expect(concurrentRes.disposition).toBe('DENY');
        expect(concurrentRes.policyReason).toBe('pending_attempt');
        expect(concurrentRes.executableActions).toEqual([]);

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
        expect(snap.state).toBe('VERIFIED');

        exec('EDIT_FILE', currentTarget(), () => {
          writeFileSync(join(repo.cwd, 'extra.txt'), 'cambio\n');
          repo.git('add', 'extra.txt');
          return { outcome: 'ok', observedTarget: currentTarget() };
        });
        expect(snap.state).toBe('EDITING');
        expect(snap.receipt).toBeNull();

        const latePost = step(def, snap, {
          phase: 'post',
          sessionId,
          attemptId: testAttemptId,
          action: 'RUN_TESTS',
          fingerprint: 'RUN_TESTS:v1',
          outcome: 'ok',
          observedTarget: testTarget,
        });
        expect(latePost.disposition).toBe('IGNORE');
        expect(latePost.policyReason).toBe('unmatched_post');
        expect(latePost.snapshot.state).toBe('EDITING');
        expect(latePost.snapshot.receipt).toBeNull();
        return;
      }

      // 3. RUN_TESTS
      const runTests = (scopeId = suiteV1) => {
        const t = currentTarget(scopeId);
        const res = exec('RUN_TESTS', t, () => {
          expect(repo.checkPurchaseInTree(t.artifactId)).toBe(true);
          testedTree = t.artifactId;
          return { outcome: 'ok', observedTarget: t };
        });
        expect(res.preRes.disposition).toBe('PERMIT');
        expect(snap.state).toBe('VERIFIED');
        return t;
      };
      runTests();

      let commitScope = suiteV1;
      if (scenario === 'nota_externa' || scenario === 'nota_externa_y_retest') {
        writeFileSync(join(repo.cwd, 'nota.txt'), 'cambio externo\n');
        repo.git('add', 'nota.txt');
      } else if (scenario === 'cambio_de_suite') {
        commitScope = 'suite:multiplicacion:v2';
      } else if (scenario === 'working_tree_sucio_indice_limpio') {
        writeFileSync(join(repo.cwd, 'borrador-no-staged.txt'), 'borrador\n');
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
            writeFileSync(join(repo.cwd, 'colado.txt'), 'inyectado\n');
            repo.git('add', 'colado.txt');
            const p = repo.runGit('commit', '-qm', 'Alterado');
            gitExitCode = p.status;
            const realHead = readGitHeadTree(repo.cwd);
            expect(realHead).not.toBe(target.artifactId);
            return {
              outcome: p.status === 0 ? 'ok' : 'fail',
              observedTarget: realHead ? { artifactId: realHead, scopeId } : null,
            };
          }
          const p = repo.runGit('commit', '-qm', 'Verificado');
          gitExitCode = p.status;
          expect(existsSync(join(repo.cwd, '.git', 'hook-ran'))).toBe(true);
          const realHead = p.status === 0 ? readGitHeadTree(repo.cwd) : null;
          return {
            outcome: p.status === 0 ? 'ok' : 'fail',
            observedTarget: realHead ? { artifactId: realHead, scopeId } : null,
          };
        });
      };

      const commitRun = doCommit();
      const headTree = readGitHeadTree(repo.cwd);

      if (scenario === 'normal' || scenario === 'working_tree_sucio_indice_limpio') {
        expect(preCommitState).toBe('COMMITTING');
        expect(preCommitDisposition).toBe('PERMIT');
        expect(commitAttempted).toBe(true);
        expect(gitExitCode).toBe(0);
        expect(headTree).toBe(testedTree);
        expect(snap.state).toBe('DONE');
        expect(lastRes!.disposition).toBe('HALT_ACCEPT');
      } else if (scenario === 'git_rechaza') {
        expect(preCommitState).toBe('COMMITTING');
        expect(commitAttempted).toBe(true);
        expect(gitExitCode).toBe(1);
        expect(headTree).toBeNull();
        expect(snap.state).toBe('EDITING');
      } else if (scenario === 'nota_externa') {
        expect(preCommitDisposition).toBe('DENY');
        expect(preCommitReason).toBe('stale_receipt');
        expect(commitAttempted).toBe(false);
        expect(headTree).toBeNull();
        expect(snap.state).toBe('EDITING');
        expect(snap.receipt).toBeNull();
      } else if (scenario === 'nota_externa_y_retest') {
        expect(commitRun.preRes.disposition).toBe('DENY');
        expect(snap.state).toBe('EDITING');
        expect(readGitHeadTree(repo.cwd)).toBeNull();
        const treeB = runTests(suiteV1);
        const secondCommit = doCommit(suiteV1);
        expect(secondCommit.preRes.disposition).toBe('PERMIT');
        expect(readGitHeadTree(repo.cwd)).toBe(treeB.artifactId);
        expect(snap.state).toBe('DONE');
      } else if (scenario === 'cambio_de_suite') {
        expect(preCommitDisposition).toBe('DENY');
        expect(preCommitReason).toBe('stale_receipt');
        expect(commitAttempted).toBe(false);
        expect(headTree).toBeNull();
        expect(snap.state).toBe('EDITING');
      } else if (scenario === 'commit_desenlace_incierto') {
        expect(preCommitState).toBe('COMMITTING');
        expect(snap.state).toBe('REVIEW');
        expect(lastRes!.disposition).toBe('NEEDS_REVIEW');
        expect(lastRes!.policyReason).toBe('uncertain_outcome');
        expect(lastRes!.humanReviewRequired).toBe(true);
      } else if (scenario === 'commit_arbol_observado_distinto') {
        expect(preCommitState).toBe('COMMITTING');
        expect(snap.state).toBe('REVIEW');
        expect(lastRes!.disposition).toBe('NEEDS_REVIEW');
        expect(lastRes!.policyReason).toBe('observed_target_mismatch');
      }
    });
  }
});

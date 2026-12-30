// Controles de defecto inducido (10 mutantes aislados sobre dist/core/ compilado).
// Verifica que ninguna invariante crítica del núcleo promovido tenga pruebas tautológicas.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const PROJECT_ROOT = resolve(import.meta.dirname, '..', '..');
const DIST_DIR = join(PROJECT_ROOT, 'dist');

interface MutantSpec {
  readonly id: string;
  readonly file: 'core/validation.js' | 'core/repeat-detector.js' | 'core/machine.js';
  readonly target: string;
  readonly replacement: string;
  readonly probeCode: string;
  readonly expectedErrorPattern: RegExp;
}

const MUTANTS: readonly MutantSpec[] = [
  {
    id: 'm01_permitir_pre_a_accept',
    file: 'core/validation.js',
    target: '!accept.has(r.to), `pre con opensAttempt no puede cerrar en acceptStates (${r.id})`',
    replacement: 'true, `pre con opensAttempt no puede cerrar en acceptStates (${r.id})`',
    probeCode: `
      import assert from 'node:assert/strict';
      import { validateDefinition } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const base = buildCodeRefactorDefinition();
      const bad = { ...base, transitions: base.transitions.map((r) => (r.id === 'r13' ? { ...r, to: 'DONE' } : r)) };
      assert.throws(() => validateDefinition(bad), /acceptStates/, 'pre_done');
    `,
    expectedErrorPattern: /pre_done/,
  },
  {
    id: 'm02_ignorar_artifact_id',
    file: 'core/validation.js',
    target: 'return a.artifactId === b.artifactId && a.scopeId === b.scopeId;',
    replacement: 'return a.scopeId === b.scopeId;',
    probeCode: `
      import assert from 'node:assert/strict';
      import { createInitialSnapshot, step } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const def = buildCodeRefactorDefinition();
      const t1 = { artifactId: 'tree-1', scopeId: 's1' };
      const t2 = { artifactId: 'tree-2', scopeId: 's1' };
      let s = createInitialSnapshot(def, 's');
      for (const [i, a] of ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS'].entries()) {
        s = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'a'+i, action: a, fingerprint: a, target: t1 }).snapshot;
        s = step(def, s, { phase: 'post', sessionId: 's', attemptId: 'a'+i, action: a, fingerprint: a, outcome: 'ok', observedTarget: t1 }).snapshot;
      }
      const res = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'c1', action: 'GIT_COMMIT', fingerprint: 'c', target: t2 });
      assert.equal(res.disposition, 'DENY', 'nota_externa');
    `,
    expectedErrorPattern: /nota_externa/,
  },
  {
    id: 'm03_ignorar_scope_id',
    file: 'core/validation.js',
    target: 'return a.artifactId === b.artifactId && a.scopeId === b.scopeId;',
    replacement: 'return a.artifactId === b.artifactId;',
    probeCode: `
      import assert from 'node:assert/strict';
      import { createInitialSnapshot, step } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const def = buildCodeRefactorDefinition();
      const t1 = { artifactId: 'tree-1', scopeId: 's1' };
      const t2 = { artifactId: 'tree-1', scopeId: 's2' };
      let s = createInitialSnapshot(def, 's');
      for (const [i, a] of ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS'].entries()) {
        s = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'a'+i, action: a, fingerprint: a, target: t1 }).snapshot;
        s = step(def, s, { phase: 'post', sessionId: 's', attemptId: 'a'+i, action: a, fingerprint: a, outcome: 'ok', observedTarget: t1 }).snapshot;
      }
      const res = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'c1', action: 'GIT_COMMIT', fingerprint: 'c', target: t2 });
      assert.equal(res.disposition, 'DENY', 'cambio_de_suite');
    `,
    expectedErrorPattern: /cambio_de_suite/,
  },
  {
    id: 'm04_ignorar_observed_match',
    file: 'core/machine.js',
    target: "if (rule.requireObservedMatch && event.outcome === 'ok') {",
    replacement: "if (false && rule.requireObservedMatch && event.outcome === 'ok') {",
    probeCode: `
      import assert from 'node:assert/strict';
      import { createInitialSnapshot, step } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const def = buildCodeRefactorDefinition();
      const t1 = { artifactId: 'tree-1', scopeId: 's1' };
      const tBad = { artifactId: 'tree-bad', scopeId: 's1' };
      let s = createInitialSnapshot(def, 's');
      for (const [i, a] of ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS'].entries()) {
        s = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'a'+i, action: a, fingerprint: a, target: t1 }).snapshot;
        s = step(def, s, { phase: 'post', sessionId: 's', attemptId: 'a'+i, action: a, fingerprint: a, outcome: 'ok', observedTarget: t1 }).snapshot;
      }
      s = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'c1', action: 'GIT_COMMIT', fingerprint: 'c', target: t1 }).snapshot;
      const post = step(def, s, { phase: 'post', sessionId: 's', attemptId: 'c1', action: 'GIT_COMMIT', fingerprint: 'c', outcome: 'ok', observedTarget: tBad });
      assert.equal(post.nextState, 'REVIEW', 'arbol_distinto');
    `,
    expectedErrorPattern: /arbol_distinto/,
  },
  {
    id: 'm05_ignorar_attempt_id_en_post',
    file: 'core/machine.js',
    target: 'pending.attemptId !== event.attemptId ||',
    replacement: 'false ||',
    probeCode: `
      import assert from 'node:assert/strict';
      import { createInitialSnapshot, step } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const def = buildCodeRefactorDefinition();
      let s = createInitialSnapshot(def, 's');
      s = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'real', action: 'READ_FILE', fingerprint: 'r' }).snapshot;
      const post = step(def, s, { phase: 'post', sessionId: 's', attemptId: 'ajeno', action: 'READ_FILE', fingerprint: 'r', outcome: 'ok' });
      assert.equal(post.disposition, 'IGNORE', 'post_attempt_ajeno');
    `,
    expectedErrorPattern: /post_attempt_ajeno/,
  },
  {
    id: 'm06_bloquear_post_por_presupuesto',
    file: 'core/machine.js',
    target: '// Correlación estricta con pendingAttempt; post nunca se bloquea por presupuesto.\n    const pending = snapshot.pendingAttempt;',
    replacement:
      "if (snapshot.requestsUsed >= def.limits.maxRequests) return makeResult(def, snapshot, { ...snapshot, state: def.haltStates.onMaxRequests, pendingAttempt: null }, event, 'HALT_REJECT', 'budget_exhausted');\n    const pending = snapshot.pendingAttempt;",
    probeCode: `
      import assert from 'node:assert/strict';
      import { createInitialSnapshot, step } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const def = buildCodeRefactorDefinition({ maxRequests: 4 });
      const t = { artifactId: 't1', scopeId: 's1' };
      let s = createInitialSnapshot(def, 's');
      let last;
      for (const [i, a] of ['READ_FILE', 'EDIT_FILE', 'RUN_TESTS', 'GIT_COMMIT'].entries()) {
        s = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'a'+i, action: a, fingerprint: a, target: t }).snapshot;
        last = step(def, s, { phase: 'post', sessionId: 's', attemptId: 'a'+i, action: a, fingerprint: a, outcome: 'ok', observedTarget: t });
        s = last.snapshot;
      }
      assert.equal(last.disposition, 'HALT_ACCEPT', 'budget4');
    `,
    expectedErrorPattern: /budget4/,
  },
  {
    id: 'm07_mezclar_permit_y_deny',
    file: 'core/repeat-detector.js',
    target: 'return JSON.stringify([\n        dispositionClass,',
    replacement: "return JSON.stringify([\n        'MIXED',",
    probeCode: `
      import assert from 'node:assert/strict';
      import { BLANK_SYMBOL, KEEP_STATE, createInitialSnapshot, step, validateDefinition } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const base = buildCodeRefactorDefinition({ repeatThreshold: 2, repeatPolicy: 'HALT' });
      const def = validateDefinition({
        ...base,
        id: 'sep',
        transitions: [...base.transitions, { id: 'i1', from: 'IDLE', phase: 'pre', on: 'INSPECT', read: BLANK_SYMBOL, opensAttempt: false, to: KEEP_STATE, write: 'CTX_OK', move: 'S' }],
      });
      let s = createInitialSnapshot(def, 's');
      s = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'a1', action: 'INSPECT', fingerprint: 'fp' }).snapshot;
      const d1 = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'a2', action: 'INSPECT', fingerprint: 'fp' });
      assert.equal(d1.disposition, 'DENY', 'rep_sep_exact');
    `,
    expectedErrorPattern: /rep_sep_exact/,
  },
  {
    id: 'm08_omitir_deteccion_empates',
    file: 'core/validation.js',
    target: "const ids = maxima.map((r) => r.id).join(', ');",
    replacement: "return maxima[0];\n    const ids = maxima.map((r) => r.id).join(', ');",
    probeCode: `
      import assert from 'node:assert/strict';
      import { BLANK_SYMBOL, WILDCARD_SYMBOL, validateDefinition } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const base = buildCodeRefactorDefinition();
      const amb = {
        ...base,
        transitions: [
          ...base.transitions,
          { id: 'a', from: 'TESTING', phase: 'post', on: 'X', read: BLANK_SYMBOL, to: 'EDITING', move: 'S' },
          { id: 'b', from: WILDCARD_SYMBOL, phase: 'post', on: 'X', outcome: 'ok', read: BLANK_SYMBOL, to: 'VERIFIED', move: 'S' },
        ],
      };
      assert.throws(() => validateDefinition(amb), /ambiguedad_transicion/, 'empates');
    `,
    expectedErrorPattern: /empates/,
  },
  {
    id: 'm09_permitir_intento_concurrente',
    file: 'core/machine.js',
    target:
      "if (snapshot.pendingAttempt !== null) {\n        const checked = applyDenyLimit(def, applyRepeatDetector(def, 'DENY', 'DENY', 'pending_attempt',",
    replacement:
      "if (false && snapshot.pendingAttempt !== null) {\n        const checked = applyDenyLimit(def, applyRepeatDetector(def, 'DENY', 'DENY', 'pending_attempt',",
    probeCode: `
      import assert from 'node:assert/strict';
      import { createInitialSnapshot, step } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const def = buildCodeRefactorDefinition();
      let s = createInitialSnapshot(def, 's');
      s = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'a1', action: 'READ_FILE', fingerprint: 'r1' }).snapshot;
      const c = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'a2', action: 'READ_FILE', fingerprint: 'r2' });
      assert.equal(c.policyReason, 'pending_attempt', 'concurrente');
    `,
    expectedErrorPattern: /concurrente/,
  },
  {
    id: 'm10_ignorar_presupuesto_en_menu',
    file: 'core/machine.js',
    target: 'if (snapshot.requestsUsed >= def.limits.maxRequests)\n        return [];',
    replacement: 'if (false && snapshot.requestsUsed >= def.limits.maxRequests)\n        return [];',
    probeCode: `
      import assert from 'node:assert/strict';
      import { createInitialSnapshot, step } from './core/index.js';
      import { buildCodeRefactorDefinition } from './config/presets/code-refactor.js';
      const def = buildCodeRefactorDefinition({ maxRequests: 1 });
      let s = createInitialSnapshot(def, 's');
      s = step(def, s, { phase: 'pre', sessionId: 's', attemptId: 'a1', action: 'READ_FILE', fingerprint: 'r1' }).snapshot;
      const p = step(def, s, { phase: 'post', sessionId: 's', attemptId: 'a1', action: 'READ_FILE', fingerprint: 'r1', outcome: 'ok' });
      assert.deepEqual(p.executableActions, [], 'menu_exec');
    `,
    expectedErrorPattern: /menu_exec/,
  },
];

describe('core — 10 controles de mutación aislados (refutabilidad)', () => {
  for (const mutant of MUTANTS) {
    it(`detecta mutante ${mutant.id}`, () => {
      const tempDir = mkdtempSync(join(tmpdir(), `turing-mut-${mutant.id}-`));
      try {
        cpSync(DIST_DIR, tempDir, { recursive: true });
        writeFileSync(join(tempDir, 'package.json'), JSON.stringify({ type: 'module' }));

        const filePath = join(tempDir, mutant.file);
        const original = readFileSync(filePath, 'utf8');
        const occurrences = original.split(mutant.target).length - 1;
        expect(occurrences, `patrón único en ${mutant.file}`).toBe(1);

        const mutated = original.replace(mutant.target, mutant.replacement);
        expect(mutated).not.toBe(original);
        writeFileSync(filePath, mutated, 'utf8');

        const child = spawnSync(process.execPath, ['--input-type=module', '-e', mutant.probeCode], {
          cwd: tempDir,
          encoding: 'utf8',
        });
        const combined = `${child.stdout ?? ''}\n${child.stderr ?? ''}`;
        expect(child.status, `el mutante ${mutant.id} debió fallar`).not.toBe(0);
        expect(combined).toMatch(mutant.expectedErrorPattern);
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    });
  }
});

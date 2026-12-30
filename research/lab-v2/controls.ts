// Controles de defecto inducido (mutantes aislados, estilo D³).
// Cada control muta UNA sola condición en una copia temporal de engine.ts y exige
// que el ensayo falle exactamente por la aserción prevista.
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const LAB_DIR = dirname(fileURLToPath(import.meta.url));

interface MutantSpec {
  readonly id: string;
  readonly description: string;
  readonly suite: 'git' | 'properties';
  readonly target: string;
  readonly replacement: string;
  readonly expectedErrorPattern: RegExp;
}

export interface ControlResult {
  readonly id: string;
  readonly description: string;
  readonly suite: 'git' | 'properties';
  readonly detected: boolean;
  readonly matchedExpectedAssertion: boolean;
  readonly exitCode: number | null;
  readonly snippet: string;
}

const MUTANTS: readonly MutantSpec[] = [
  {
    id: 'm01_permitir_pre_a_accept',
    description: 'Quitar guarda que prohíbe pre con opensAttempt apuntando a acceptStates',
    suite: 'properties',
    target: "!accept.has(r.to),\n          `pre con opensAttempt no puede cerrar en acceptStates (${r.id})`",
    replacement: "true,\n          `pre con opensAttempt no puede cerrar en acceptStates (${r.id})`",
    expectedErrorPattern: /pre_done/,
  },
  {
    id: 'm02_ignorar_artifact_id',
    description: 'Ignorar comparación de artifactId en targetsMatch',
    suite: 'git',
    target: 'return a.artifactId === b.artifactId && a.scopeId === b.scopeId;',
    replacement: 'return a.scopeId === b.scopeId;',
    expectedErrorPattern: /nota_externa/,
  },
  {
    id: 'm03_ignorar_scope_id',
    description: 'Ignorar comparación de scopeId en targetsMatch',
    suite: 'git',
    target: 'return a.artifactId === b.artifactId && a.scopeId === b.scopeId;',
    replacement: 'return a.artifactId === b.artifactId;',
    expectedErrorPattern: /cambio_de_suite/,
  },
  {
    id: 'm04_ignorar_observed_match',
    description: 'Omitir verificación de observedTarget al confirmar post',
    suite: 'git',
    target: "if (rule.requireObservedMatch && event.outcome === 'ok') {",
    replacement: "if (false && rule.requireObservedMatch && event.outcome === 'ok') {",
    expectedErrorPattern: /arbol_distinto/,
  },
  {
    id: 'm05_ignorar_attempt_id_en_post',
    description: 'No verificar attemptId al correlacionar post con pendingAttempt',
    suite: 'properties',
    target: 'pending.attemptId !== event.attemptId ||',
    replacement: 'false ||',
    expectedErrorPattern: /post_attempt_ajeno/,
  },
  {
    id: 'm06_bloquear_post_por_presupuesto',
    description: 'Aplicar maxRequests también a post impidiendo cerrar el último intento',
    suite: 'properties',
    target: '// Correlación estricta con pendingAttempt; post nunca se bloquea por presupuesto.',
    replacement:
      "if (snapshot.requestsUsed >= def.limits.maxRequests) return makeResult(def, snapshot, { ...snapshot, state: def.haltStates.onMaxRequests, pendingAttempt: null }, event, 'HALT_REJECT', 'budget_exhausted');",
    expectedErrorPattern: /budget4/,
  },
  {
    id: 'm07_mezclar_permit_y_deny',
    description: 'Omitir dispositionClass en buildRepeatKey mezclando PERMIT y DENY',
    suite: 'properties',
    target: 'return JSON.stringify([\n    dispositionClass,',
    replacement: "return JSON.stringify([\n    'MIXED',",
    expectedErrorPattern: /rep_sep_exact/,
  },
  {
    id: 'm08_omitir_deteccion_empates',
    description: 'Devolver el primer máximo en vez de rechazar reglas incomparables',
    suite: 'properties',
    target: 'const ids = maxima.map((r) => r.id).join(\', \');\n  throw new Error(',
    replacement: 'return maxima[0];\n  const ids = maxima.map((r) => r.id).join(\', \');\n  throw new Error(',
    expectedErrorPattern: /empates/,
  },
  {
    id: 'm09_permitir_intento_concurrente',
    description: 'Permitir abrir un pre mientras ya existe pendingAttempt',
    suite: 'git',
    target:
      "  if (snapshot.pendingAttempt !== null) {\n    const checked = applyRepeatDetector(def, 'DENY', 'DENY', 'pending_attempt',",
    replacement:
      "  if (false && snapshot.pendingAttempt !== null) {\n    const checked = applyRepeatDetector(def, 'DENY', 'DENY', 'pending_attempt',",
    expectedErrorPattern: /concurrente/,
  },
  {
    id: 'm10_ignorar_presupuesto_en_menu',
    description: 'No vaciar executableActions cuando se agotó maxRequests',
    suite: 'properties',
    target: 'if (snapshot.requestsUsed >= def.limits.maxRequests) return [];',
    replacement: 'if (false && snapshot.requestsUsed >= def.limits.maxRequests) return [];',
    expectedErrorPattern: /menu: executableActions/,
  },
];

export function runNegativeControls(): ControlResult[] {
  const results: ControlResult[] = [];
  const filesToCopy = ['package.json', 'engine.ts', 'preset-refactor.ts', 'git-trials.ts', 'properties.ts'];

  for (const mutant of MUTANTS) {
    const tempDir = mkdtempSync(join(tmpdir(), `turing-lab-v2-${mutant.id}-`));
    try {
      for (const f of filesToCopy) {
        copyFileSync(join(LAB_DIR, f), join(tempDir, f));
      }
      const enginePath = join(tempDir, 'engine.ts');
      const original = readFileSync(enginePath, 'utf8');
      const occurrences = original.split(mutant.target).length - 1;
      assert.equal(
        occurrences,
        1,
        `control ${mutant.id}: patrón objetivo debe aparecer exactamente 1 vez (encontradas: ${occurrences})`
      );
      const mutated = original.replace(mutant.target, mutant.replacement);
      assert.notEqual(mutated, original, `control ${mutant.id}: mutación no produjo cambio`);
      writeFileSync(enginePath, mutated, 'utf8');

      const entry =
        mutant.suite === 'git'
          ? `import { runGitTrials } from './git-trials.ts'; runGitTrials();`
          : `import { runPropertyChecks } from './properties.ts'; runPropertyChecks();`;

      const child = spawnSync(process.execPath, ['--input-type=module', '-e', entry], {
        cwd: tempDir,
        encoding: 'utf8',
      });

      const combinedOutput = `${child.stdout ?? ''}\n${child.stderr ?? ''}`.trim();
      const detected = child.status !== 0;
      const matched = detected && mutant.expectedErrorPattern.test(combinedOutput);

      assert.ok(
        detected,
        `control ${mutant.id}: el mutante NO falló (el ensayo no detectó el defecto)`
      );
      assert.ok(
        matched,
        `control ${mutant.id}: falló por otro motivo.\nEsperado: ${mutant.expectedErrorPattern}\nSalida:\n${combinedOutput}`
      );

      const firstErrorLine =
        combinedOutput
          .split('\n')
          .find((l) => mutant.expectedErrorPattern.test(l))
          ?.trim() ?? combinedOutput.slice(0, 140);

      results.push({
        id: mutant.id,
        description: mutant.description,
        suite: mutant.suite,
        detected,
        matchedExpectedAssertion: matched,
        exitCode: child.status,
        snippet: firstErrorLine,
      });
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }

  return results;
}

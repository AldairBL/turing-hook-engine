// Runner principal del laboratorio controlado para Contrato 5-Tupla v2.
// Uso:
//   node lab-v2/run.ts
//   node lab-v2/run.ts --json
//   node lab-v2/run.ts --skip-controls
import { runGitTrials } from './git-trials.ts';
import { runPropertyChecks } from './properties.ts';
import { runNegativeControls } from './controls.ts';

const asJson = process.argv.includes('--json');
const skipControls = process.argv.includes('--skip-controls');

const startedAt = performance.now();
const git = runGitTrials();
const properties = runPropertyChecks();
const controls = skipControls ? [] : runNegativeControls();
const elapsedMs = Math.round(performance.now() - startedAt);

const report = {
  contractVersion: '2.0',
  elapsedMs,
  summary: {
    gitPassed: git.filter((g) => g.passed).length,
    gitTotal: git.length,
    propertiesPassed: properties.filter((p) => p.passed).length,
    propertiesTotal: properties.length,
    controlsDetected: controls.filter((c) => c.matchedExpectedAssertion).length,
    controlsTotal: controls.length,
    ok:
      git.every((g) => g.passed) &&
      properties.every((p) => p.passed) &&
      controls.every((c) => c.matchedExpectedAssertion),
  },
  git,
  properties,
  controls,
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('=== Laboratorio Controlado: Contrato 5-Tupla v2 ===\n');

  console.log(`1) Ensayos en Git real (${report.summary.gitPassed}/${report.summary.gitTotal})`);
  for (const g of git) {
    const commitCol = !g.commitAttempted
      ? 'sin intento'
      : g.headTree
        ? `commit ${g.headTree.slice(0, 8)}`
        : g.gitExitCode === null
          ? 'incierto'
          : 'rechazado';
    console.log(
      `   [OK] ${g.scenario.padEnd(34)} pre=${String(g.preCommitState ?? '-').padEnd(11)} git=${commitCol.padEnd(16)} fin=${g.finalState} (${g.finalDisposition})`
    );
  }

  console.log(`\n2) Propiedades formales (${report.summary.propertiesPassed}/${report.summary.propertiesTotal})`);
  for (const p of properties) {
    console.log(`   [OK] ${p.id.padEnd(26)} ${p.detail}`);
  }

  if (!skipControls) {
    console.log(
      `\n3) Controles de defecto inducido (${report.summary.controlsDetected}/${report.summary.controlsTotal})`
    );
    for (const c of controls) {
      console.log(`   [OK] ${c.id.padEnd(34)} [${c.suite.padEnd(10)}] detectado -> ${c.snippet}`);
    }
  }

  console.log(`\nResultado: ${report.summary.ok ? 'OK' : 'FAIL'} (${elapsedMs} ms)`);
}

if (!report.summary.ok) {
  process.exitCode = 1;
}

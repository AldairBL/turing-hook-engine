// Comando `turing describe`: proyecta el grafo formal de la máquina activa en texto, JSON o Mermaid.
import type { AdapterOutput } from '../../adapters/index.js';
import { loadTuringConfig, resolveMachineDefinition } from '../../config/schema.js';
import { describeDefinition, toMermaidGraph } from '../../core/index.js';

export function runDescribeCommand(
  cwd: string,
  flags: Readonly<Record<string, string | boolean | undefined>>
): AdapterOutput {
  const configPath = typeof flags.config === 'string' ? flags.config : undefined;
  const config = loadTuringConfig(cwd, configPath);
  const def = resolveMachineDefinition(config);

  if (flags.mermaid === true) {
    return { exitCode: 0, stdout: toMermaidGraph(def) };
  }

  const desc = describeDefinition(def);
  if (flags.json === true) {
    return {
      exitCode: 0,
      stdout: JSON.stringify(
        {
          ...desc,
          guardMode: config.guardMode ?? 'guard-critical',
          guards: (config.guards ?? []).map((g) => ({ id: g.id, on: g.on, message: g.message })),
        },
        null,
        2
      ),
    };
  }

  const lines: string[] = [
    `Máquina:     ${desc.id} (v${desc.version})`,
    `Modo:        ${config.guardMode ?? 'guard-critical'}`,
    `Inicial:     ${desc.initialState}`,
    `Activos:     ${desc.activeStates.join(', ')}`,
    `Aceptación:  ${desc.acceptStates.join(', ') || '[]'}`,
    `Revisión:    ${desc.reviewStates.join(', ') || '[]'}`,
    `Rechazo:     ${desc.rejectStates.join(', ') || '[]'}`,
    `Cinta (Γ):   ${desc.tapeAlphabet.join(', ')}`,
    `Límites:     maxRequests=${desc.limits.maxRequests}, repeatThreshold=${desc.limits.repeatThreshold} (${desc.limits.repeatPolicy})${desc.limits.maxConsecutiveDenies !== undefined ? `, maxConsecutiveDenies=${desc.limits.maxConsecutiveDenies}` : ''}`,
    `Guardas:     ${config.guards && config.guards.length > 0 ? config.guards.map((g) => `${g.id}(${g.on})`).join(', ') : 'ninguna'}`,
    `Transiciones (${desc.transitions.length}):`,
  ];

  for (const t of desc.transitions) {
    const outPart = t.outcome ? `:${t.outcome}` : '';
    const guardTag = t.guarded ? ' [verificado]' : '';
    lines.push(`  - [${t.id}] ${t.from} --(${t.phase}:${t.on}${outPart} | read=${t.read})--> ${t.to}${guardTag}`);
  }

  return { exitCode: 0, stdout: lines.join('\n') };
}

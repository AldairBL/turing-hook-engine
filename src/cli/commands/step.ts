// Comando `turing step` (hook pre-tool-use).
import type { AdapterOutput } from '../../adapters/index.js';
import { executeHookPhase } from '../runtime.js';

export function runStepCommand(
  cwd: string,
  stdinText: string,
  flags: Readonly<Record<string, string | boolean | undefined>>
): AdapterOutput {
  return executeHookPhase({ cwd, phase: 'pre', stdinText, flags });
}

// Comando `turing post` (hook post-tool-use).
import type { AdapterOutput } from '../../adapters/index.js';
import { executeHookPhase } from '../runtime.js';

export function runPostCommand(
  cwd: string,
  stdinText: string,
  flags: Readonly<Record<string, string | boolean | undefined>>
): AdapterOutput {
  return executeHookPhase({ cwd, phase: 'post', stdinText, flags });
}

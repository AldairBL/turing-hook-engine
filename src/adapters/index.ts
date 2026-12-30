import { antigravityAdapter } from './antigravity.js';
import { ADAPTER_NAMES, type AdapterName, type HookAdapter } from './base.js';
import { claudeCodeAdapter } from './claude-code.js';
import { codexAdapter } from './client-json.js';
import { genericAdapter } from './generic.js';
import { opencodeAdapter } from './opencode.js';

const ADAPTER_REGISTRY: Readonly<Record<AdapterName, HookAdapter>> = {
  generic: genericAdapter,
  'claude-code': claudeCodeAdapter,
  opencode: opencodeAdapter,
  codex: codexAdapter,
  antigravity: antigravityAdapter,
};

export function getAdapter(name: string = 'generic'): HookAdapter {
  const adapter = ADAPTER_REGISTRY[name as AdapterName];
  if (!adapter) {
    throw new Error(
      `Adaptador desconocido: "${name}" (soportados: ${ADAPTER_NAMES.join(', ')})`
    );
  }
  return adapter;
}

export {
  ADAPTER_NAMES,
  buildGuidance,
  buildStructuredEnvelope,
  computeActionPathToEnable,
  computeFingerprint,
  extractCommandText,
  extractFilePath,
  formatFactualSummary,
  inferOutcome,
  isBlockingPreDisposition,
  matchesProtectedFile,
  normalizeToolToAction,
  type AdapterFormatOptions,
  type AdapterName,
  type AdapterOutput,
  type HookAdapter,
  type NormalizedHookInput,
  type RawAdapterInput,
} from './base.js';
export { claudeCodeAdapter } from './claude-code.js';
export { opencodeAdapter } from './opencode.js';
export { codexAdapter } from './client-json.js';
export { antigravityAdapter } from './antigravity.js';
export { genericAdapter } from './generic.js';

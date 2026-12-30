// Adaptador genérico por flags CLI (--tool / --action, --args, --session, --attempt, --outcome).
import type { ToolMappingConfig } from '../config/schema.js';
import type { StepResult } from '../core/index.js';
import {
  buildStructuredEnvelope,
  computeFingerprint,
  formatFactualSummary,
  inferOutcome,
  isBlockingPreDisposition,
  normalizeToolToAction,
  parseJsonObject,
  pickString,
  type AdapterOutput,
  type HookAdapter,
  type NormalizedHookInput,
  type RawAdapterInput,
} from './base.js';

function parseArgsFlag(raw: string | boolean | undefined): unknown {
  if (typeof raw !== 'string' || raw.trim().length === 0) return {};
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return { raw: trimmed };
    }
  }
  return { command: trimmed };
}

export const genericAdapter: HookAdapter = {
  name: 'generic',

  parse(input: RawAdapterInput, mapping: ToolMappingConfig): NormalizedHookInput {
    const stdinPayload =
      input.stdinText && input.stdinText.trim().length > 0 ? parseJsonObject(input.stdinText) : {};

    const explicitAction =
      typeof input.flags.action === 'string' && input.flags.action.trim().length > 0
        ? input.flags.action.trim()
        : undefined;

    const toolName =
      (typeof input.flags.tool === 'string' && input.flags.tool.trim().length > 0
        ? input.flags.tool.trim()
        : undefined) ??
      pickString(stdinPayload, ['tool', 'toolName', 'tool_name']) ??
      explicitAction;

    if (!toolName) {
      throw new Error('generic adapter: debes indicar --action <ACTION> o --tool <TOOL>');
    }

    const args =
      input.flags.args !== undefined
        ? parseArgsFlag(input.flags.args)
        : (stdinPayload.args ?? stdinPayload.tool_input ?? stdinPayload.input ?? {});

    const action =
      explicitAction ?? normalizeToolToAction(toolName, args, mapping, input.declaredActions);

    const sessionId =
      (typeof input.flags.session === 'string' ? input.flags.session : undefined) ??
      pickString(stdinPayload, ['sessionId', 'session_id']);

    const attemptId =
      (typeof input.flags.attempt === 'string' ? input.flags.attempt : undefined) ??
      pickString(stdinPayload, ['attemptId', 'attempt_id', 'callId', 'call_id', 'tool_use_id']);

    const fingerprint =
      typeof input.flags.fingerprint === 'string' && input.flags.fingerprint.trim().length > 0
        ? input.flags.fingerprint.trim()
        : computeFingerprint(action, args);

    if (input.phase === 'post') {
      const outcome = inferOutcome(
        stdinPayload,
        typeof input.flags.outcome === 'string' ? input.flags.outcome : undefined,
        action
      );
      return {
        phase: 'post',
        ...(sessionId !== undefined ? { sessionId } : {}),
        ...(attemptId !== undefined ? { attemptId } : {}),
        toolName,
        action,
        fingerprint,
        outcome,
        rawArgs: args,
      };
    }

    return {
      phase: 'pre',
      ...(sessionId !== undefined ? { sessionId } : {}),
      ...(attemptId !== undefined ? { attemptId } : {}),
      toolName,
      action,
      fingerprint,
      rawArgs: args,
    };
  },

  format(result: StepResult, options?: { readonly json?: boolean; readonly definition?: import('../core/index.js').TuringMachineDefinition }): AdapterOutput {
    const blocked = isBlockingPreDisposition(result);
    const text = options?.json
      ? JSON.stringify(buildStructuredEnvelope(result), null, 2)
      : formatFactualSummary(result, options?.definition);

    return {
      exitCode: blocked ? 2 : 0,
      ...(blocked ? { stderr: text } : { stdout: text }),
    };
  },
};

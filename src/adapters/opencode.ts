// Adaptador para OpenCode (hooks pre/post con stdin JSON y sobre de decisión estructurado).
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

export const opencodeAdapter: HookAdapter = {
  name: 'opencode',

  parse(input: RawAdapterInput, mapping: ToolMappingConfig): NormalizedHookInput {
    const payload = parseJsonObject(input.stdinText);
    const toolName =
      pickString(payload, ['tool', 'toolName', 'tool_name', 'name']) ??
      (typeof input.flags.tool === 'string' ? input.flags.tool : undefined) ??
      (typeof input.flags.action === 'string' ? input.flags.action : undefined);

    if (!toolName) {
      throw new Error('opencode adapter: falta tool/toolName en el payload JSON');
    }

    const args = payload.args ?? payload.input ?? payload.tool_input ?? {};
    const action =
      typeof input.flags.action === 'string' && input.flags.action.trim().length > 0
        ? input.flags.action.trim()
        : normalizeToolToAction(toolName, args, mapping, input.declaredActions);

    const sessionId =
      pickString(payload, ['sessionId', 'session_id']) ??
      (typeof input.flags.session === 'string' ? input.flags.session : undefined);

    const attemptId =
      pickString(payload, ['callId', 'call_id', 'toolCallId', 'id']) ??
      (typeof input.flags.attempt === 'string' ? input.flags.attempt : undefined);

    const fingerprint =
      typeof input.flags.fingerprint === 'string' && input.flags.fingerprint.trim().length > 0
        ? input.flags.fingerprint.trim()
        : computeFingerprint(action, args);

    if (input.phase === 'post') {
      const outcome = inferOutcome(
        payload,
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
    const decision =
      result.disposition === 'NEEDS_REVIEW'
        ? 'review'
        : blocked
          ? 'deny'
          : 'allow';
    const body = JSON.stringify({
      decision,
      message: formatFactualSummary(result, options?.definition),
      ...buildStructuredEnvelope(result),
    });

    return {
      exitCode: blocked ? 2 : 0,
      ...(blocked ? { stderr: body } : { stdout: body }),
    };
  },
};

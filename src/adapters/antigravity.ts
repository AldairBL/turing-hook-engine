// Adaptador nativo para Antigravity (`agy` CLI / Antigravity IDE) según el contrato protojson de `.agents/hooks.json`.
// Reglas clave del protocolo Antigravity:
// - Input stdin: camelCase con `conversationId`, `cwd`, `toolCall: { id, name, args }`, `error?` en PostToolUse.
// - Output stdout: protojson estricto (exit code 0 siempre; bloqueo en PreToolUse vía `{"decision":"deny","reason":"..."}`).
//   Un exit code distinto de 0 en hooks de workspace hace fail-open en Antigravity.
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

export const antigravityAdapter: HookAdapter = {
  name: 'antigravity',

  parse(input: RawAdapterInput, mapping: ToolMappingConfig): NormalizedHookInput {
    const payload = parseJsonObject(input.stdinText);
    const toolCall =
      typeof payload.toolCall === 'object' && payload.toolCall !== null && !Array.isArray(payload.toolCall)
        ? (payload.toolCall as Record<string, unknown>)
        : undefined;

    const toolName =
      (toolCall ? pickString(toolCall, ['name', 'toolName']) : undefined) ??
      pickString(payload, ['tool_name', 'toolName', 'tool', 'name']) ??
      (typeof input.flags.tool === 'string' ? input.flags.tool : undefined) ??
      (typeof input.flags.action === 'string' ? input.flags.action : undefined);

    if (!toolName) {
      throw new Error('antigravity adapter: falta toolCall.name en el payload JSON');
    }

    const args =
      toolCall?.args ??
      payload.tool_input ??
      payload.arguments ??
      payload.args ??
      payload.input ??
      {};

    const action =
      typeof input.flags.action === 'string' && input.flags.action.trim().length > 0
        ? input.flags.action.trim()
        : normalizeToolToAction(toolName, args, mapping, input.declaredActions);

    const sessionId =
      pickString(payload, ['conversationId', 'conversation_id', 'sessionId', 'session_id']) ??
      (typeof input.flags.session === 'string' ? input.flags.session : undefined);

    const attemptId =
      (toolCall ? pickString(toolCall, ['id', 'callId']) : undefined) ??
      pickString(payload, ['tool_call_id', 'toolCallId', 'call_id', 'callId', 'tool_use_id', 'id']) ??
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
    const summary = formatFactualSummary(result, options?.definition);

    if (options?.json) {
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          decision: blocked ? 'deny' : 'allow',
          reason: summary,
          ...buildStructuredEnvelope(result),
        }),
      };
    }

    if (result.observed.phase === 'pre') {
      if (blocked) {
        // Antigravity exige exit code 0 + {"decision":"deny","reason":"..."} en stdout (protojson estricto).
        return {
          exitCode: 0,
          stdout: JSON.stringify({
            decision: 'deny',
            reason: summary,
          }),
        };
      }
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          decision: 'allow',
          ...(result.warning ? { reason: summary } : {}),
        }),
      };
    }

    // PostToolUse en Antigravity acepta únicamente `{}` o `{"overwriteResult":"..."}`.
    return {
      exitCode: 0,
      stdout: '{}',
    };
  },
};

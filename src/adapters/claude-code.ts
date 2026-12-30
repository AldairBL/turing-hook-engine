// Adaptador para Claude Code (PreToolUse / PostToolUse / PostToolUseFailure via stdin JSON).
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

export const claudeCodeAdapter: HookAdapter = {
  name: 'claude-code',

  parse(input: RawAdapterInput, mapping: ToolMappingConfig): NormalizedHookInput {
    const payload = parseJsonObject(input.stdinText);
    const toolName =
      pickString(payload, ['tool_name', 'toolName', 'tool']) ??
      (typeof input.flags.tool === 'string' ? input.flags.tool : undefined) ??
      (typeof input.flags.action === 'string' ? input.flags.action : undefined);

    if (!toolName) {
      throw new Error('claude-code adapter: falta tool_name en el payload JSON');
    }

    const args = payload.tool_input ?? payload.input ?? payload.args ?? {};
    const action =
      typeof input.flags.action === 'string' && input.flags.action.trim().length > 0
        ? input.flags.action.trim()
        : normalizeToolToAction(toolName, args, mapping, input.declaredActions);

    const sessionId =
      pickString(payload, ['session_id', 'sessionId']) ??
      (typeof input.flags.session === 'string' ? input.flags.session : undefined);

    const attemptId =
      pickString(payload, ['tool_use_id', 'toolUseId', 'call_id', 'callId']) ??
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
    const summary = formatFactualSummary(result, options?.definition);
    if (isBlockingPreDisposition(result)) {
      // En paradas terminales o de revisión (HALT_*, NEEDS_REVIEW: ej. DONE, deny_limit_reached, budget_exhausted),
      // cortamos el turno completo de Claude Code con `continue: false` para evitar gasto inútil de tokens.
      const isHardStop =
        result.disposition === 'HALT_REJECT' ||
        result.disposition === 'HALT_ACCEPT' ||
        result.disposition === 'NEEDS_REVIEW';
      if (isHardStop) {
        return {
          exitCode: 0,
          stdout: JSON.stringify({
            continue: false,
            stopReason: summary,
            hookSpecificOutput: {
              hookEventName: 'PreToolUse',
              permissionDecision: 'deny',
              permissionDecisionReason: summary,
            },
            ...(options?.json ? { turing: buildStructuredEnvelope(result) } : {}),
          }),
        };
      }
      // En DENY recuperable puntual, exit code 2 bloquea la herramienta y entrega stderr al modelo para que corrija el paso.
      return {
        exitCode: 2,
        stderr: options?.json ? JSON.stringify(buildStructuredEnvelope(result)) : summary,
      };
    }

    if (options?.json) {
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          continue: true,
          systemMessage: summary,
          turing: buildStructuredEnvelope(result),
        }),
      };
    }

    if (result.warning || result.humanReviewRequired) {
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          continue: true,
          systemMessage: summary,
        }),
      };
    }

    return { exitCode: 0 };
  },
};

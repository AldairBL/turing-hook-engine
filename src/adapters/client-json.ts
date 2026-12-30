// Adaptador para OpenAI Codex CLI (payload JSON estándar de tool hooks en `.codex/hooks.json`).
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
  type AdapterName,
  type AdapterOutput,
  type HookAdapter,
  type NormalizedHookInput,
  type RawAdapterInput,
} from './base.js';

function createJsonToolAdapter(name: Extract<AdapterName, 'codex'>): HookAdapter {
  return {
    name,

    parse(input: RawAdapterInput, mapping: ToolMappingConfig): NormalizedHookInput {
      const payload = parseJsonObject(input.stdinText);
      const toolName =
        pickString(payload, ['tool_name', 'toolName', 'tool', 'name']) ??
        (typeof input.flags.tool === 'string' ? input.flags.tool : undefined) ??
        (typeof input.flags.action === 'string' ? input.flags.action : undefined);

      if (!toolName) {
        throw new Error(`${name} adapter: falta tool_name/tool en el payload JSON`);
      }

      const args =
        payload.tool_input ?? payload.arguments ?? payload.args ?? payload.input ?? {};
      const action =
        typeof input.flags.action === 'string' && input.flags.action.trim().length > 0
          ? input.flags.action.trim()
          : normalizeToolToAction(toolName, args, mapping, input.declaredActions);

      const sessionId =
        pickString(payload, ['conversation_id', 'conversationId', 'session_id', 'sessionId']) ??
        (typeof input.flags.session === 'string' ? input.flags.session : undefined);

      const attemptId =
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
        const body = JSON.stringify({
          allowed: !blocked,
          message: summary,
          ...buildStructuredEnvelope(result),
        });
        return {
          exitCode: blocked ? 2 : 0,
          ...(blocked ? { stderr: body } : { stdout: body }),
        };
      }

      if (blocked) {
        // Exit code 2 detiene la herramienta y entrega un resumen factual compacto en stderr.
        return {
          exitCode: 2,
          stderr: summary,
        };
      }

      // En salida 0, Codex valida estrictamente el esquema JSON de stdout:
      // stdout vacío = permitir silenciosamente; solo emitir campos universales válidos ante aviso/revisión.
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
}

export const codexAdapter: HookAdapter = createJsonToolAdapter('codex');

// Evaluador fail-closed de guardas declarativas de contexto (Nivel 3).
// Inspirado en las guardas fail-closed de `milpa/state-machine` sin sacrificar serialización JSON ni pureza de `src/core/`.
import { WILDCARD_SYMBOL, type ActionSymbol } from '../core/index.js';

export interface DeclarativeGuardRule {
  readonly id: string;
  /** ActionSymbol objetivo o '*' para aplicar a toda acción pre. */
  readonly on: ActionSymbol;
  /** Rechaza si la rama Git actual coincide con alguna de estas ramas (ej. ["main", "master"]). */
  readonly forbidBranches?: readonly string[];
  /** Exige que la rama Git actual esté en esta lista (fail-closed si no hay rama). */
  readonly requireBranches?: readonly string[];
  /** Exige que el comando shell coincida con esta regex. */
  readonly requireCommandMatch?: string;
  /** Rechaza si el comando shell coincide con esta regex. */
  readonly forbidCommandMatch?: string;
  /** Exige que los argumentos serializados coincidan con esta regex. */
  readonly requireArgMatch?: string;
  /** Rechaza si los argumentos serializados coinciden con esta regex. */
  readonly forbidArgMatch?: string;
  /** Motivo legible devuelto al agente y al usuario cuando la guarda rechaza. */
  readonly message: string;
}

export interface GuardEvaluationContext {
  readonly action: ActionSymbol;
  readonly commandText?: string;
  readonly rawArgs?: unknown;
  /** Proveedor perezoso de la rama Git actual (evita subprocesos si ninguna guarda consulta rama). */
  readonly getBranch?: () => string | null;
}

function serializeArgs(rawArgs: unknown): string {
  if (rawArgs === undefined || rawArgs === null) return '';
  if (typeof rawArgs === 'string') return rawArgs;
  try {
    return JSON.stringify(rawArgs);
  } catch {
    return String(rawArgs);
  }
}

/**
 * Evalúa en orden las guardas declarativas aplicables a `ctx.action`.
 * Devuelve `{ guardId, message }` en la primera guarda incumplida (fail-closed), o `null` si todas pasan.
 */
export function evaluateDeclarativeGuards(
  guards: readonly DeclarativeGuardRule[] | undefined,
  ctx: GuardEvaluationContext
): { readonly guardId: string; readonly message: string } | null {
  if (!guards || guards.length === 0) return null;

  let cachedBranch: string | null | undefined;
  const readBranch = (): string | null => {
    if (cachedBranch === undefined) {
      cachedBranch = ctx.getBranch ? ctx.getBranch() : null;
    }
    return cachedBranch;
  };

  let cachedArgsText: string | undefined;
  const readArgsText = (): string => {
    if (cachedArgsText === undefined) {
      cachedArgsText = serializeArgs(ctx.rawArgs);
    }
    return cachedArgsText;
  };

  for (const guard of guards) {
    if (guard.on !== WILDCARD_SYMBOL && guard.on !== ctx.action) {
      continue;
    }

    if (guard.forbidBranches && guard.forbidBranches.length > 0) {
      const branch = readBranch();
      if (branch !== null && guard.forbidBranches.includes(branch)) {
        return { guardId: guard.id, message: guard.message };
      }
    }

    if (guard.requireBranches && guard.requireBranches.length > 0) {
      const branch = readBranch();
      if (branch === null || !guard.requireBranches.includes(branch)) {
        return { guardId: guard.id, message: guard.message };
      }
    }

    if (guard.requireCommandMatch !== undefined) {
      const cmd = ctx.commandText ?? '';
      if (!new RegExp(guard.requireCommandMatch).test(cmd)) {
        return { guardId: guard.id, message: guard.message };
      }
    }

    if (guard.forbidCommandMatch !== undefined) {
      const cmd = ctx.commandText ?? '';
      if (new RegExp(guard.forbidCommandMatch).test(cmd)) {
        return { guardId: guard.id, message: guard.message };
      }
    }

    if (guard.requireArgMatch !== undefined) {
      if (!new RegExp(guard.requireArgMatch).test(readArgsText())) {
        return { guardId: guard.id, message: guard.message };
      }
    }

    if (guard.forbidArgMatch !== undefined) {
      if (new RegExp(guard.forbidArgMatch).test(readArgsText())) {
        return { guardId: guard.id, message: guard.message };
      }
    }
  }

  return null;
}

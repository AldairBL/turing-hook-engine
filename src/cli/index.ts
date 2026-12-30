// Router principal del CLI `turing` (`init`, `step`, `post`, `status`, `reset`, `reconcile`).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { AdapterOutput } from '../adapters/index.js';
import { parseCliArgs } from './args.js';
import { runDescribeCommand } from './commands/describe.js';
import { runInitCommand } from './commands/init.js';
import { runPostCommand } from './commands/post.js';
import { runReconcileCommand } from './commands/reconcile.js';
import { runResetCommand } from './commands/reset.js';
import { runSessionsCommand } from './commands/sessions.js';
import { runStatusCommand } from './commands/status.js';
import { runStepCommand } from './commands/step.js';

export const CLI_VERSION = '0.1.0';

const HELP_TEXT = `Turing Hook Engine v${CLI_VERSION} — Motor de hooks determinista basado en Máquinas de Turing (v2)

Uso:
  turing <comando> [opciones]

Comandos:
  init       Genera turing.config.json e inicializa .turing/state.json
             Opciones: --preset <code-refactor|strict-tdd|db-migration> --strict --continuous --single-task --scope <id> --adapter <claude-code|codex|antigravity> --push --no-push --no-skill --no-global-read --no-readonly-shell --no-checks --force --json
  step       Evalúa hook pre-tool-use (exit 0 = PERMIT, exit 2 = DENY/HALT/REVIEW)
             Opciones: --adapter <generic|claude-code|opencode|codex|antigravity> --tool <name> --action <SYM> --args <json|str> --session <id> --attempt <id> --json
  post       Registra hook post-tool-use (confirma resultado real y objeto observado)
             Opciones: --adapter <...> --tool <name> --action <SYM> --outcome <ok|fail|unknown> --session <id> --attempt <id> --json
  status     Muestra estado actual, cinta, presupuesto, recibo y acciones ejecutables
             Opciones: --audit --session <id> --json
  sessions   Lista o agrupa sesiones persistidas por estado (.turing/sessions/)
             Opciones: --active --state <S1,S2> --grouped --include-terminal --json
  describe   Inspecciona el grafo formal de la máquina activa (texto, JSON o Mermaid)
             Opciones: --mermaid --json
  reset      Reinicia atómicamente la sesión al estado inicial q0
             Opciones: --session <id> --json
  reconcile  Concilia un pendingAttempt huérfano o reanuda una sesión tras REVIEW
             Opciones: --mark-unknown | --recover <STATE> --json
`;

export interface RunCliOptions {
  readonly cwd?: string;
  readonly stdinText?: string;
}

export function runCli(argv: readonly string[], options?: RunCliOptions): AdapterOutput {
  const parsed = parseCliArgs(argv);
  const cwd = options?.cwd ?? process.cwd();
  const stdinText = options?.stdinText ?? '';

  if (parsed.flags.version === true) {
    return { exitCode: 0, stdout: CLI_VERSION };
  }
  if (!parsed.command || parsed.flags.help === true || parsed.command === 'help') {
    return { exitCode: 0, stdout: HELP_TEXT };
  }

  try {
    switch (parsed.command) {
      case 'init':
        return runInitCommand(cwd, parsed.flags);
      case 'step':
        return runStepCommand(cwd, stdinText, parsed.flags);
      case 'post':
        return runPostCommand(cwd, stdinText, parsed.flags);
      case 'status':
        return runStatusCommand(cwd, parsed.flags);
      case 'sessions':
        return runSessionsCommand(cwd, parsed.flags);
      case 'describe':
        return runDescribeCommand(cwd, parsed.flags);
      case 'reset':
        return runResetCommand(cwd, parsed.flags);
      case 'reconcile':
        return runReconcileCommand(cwd, parsed.flags);
      default:
        return {
          exitCode: 1,
          stderr: `Comando desconocido: "${parsed.command}". Ejecuta "turing --help".`,
        };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      exitCode: 1,
      stderr: parsed.flags.json === true ? JSON.stringify({ error: message }) : `Error: ${message}`,
    };
  }
}

function readStdinIfPiped(): string {
  if (process.stdin.isTTY) return '';
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

export function main(): void {
  const argv = process.argv.slice(2);
  const parsed = parseCliArgs(argv);
  const isHookCmd = parsed.command === 'step' || parsed.command === 'post';
  const adapter = typeof parsed.flags.adapter === 'string' ? parsed.flags.adapter : 'generic';
  const hasExplicitGenericTarget =
    adapter === 'generic' &&
    (typeof parsed.flags.action === 'string' || typeof parsed.flags.tool === 'string');
  const needsStdin = isHookCmd && !hasExplicitGenericTarget;
  const stdinText = needsStdin ? readStdinIfPiped() : '';
  const output = runCli(argv, { cwd: process.cwd(), stdinText });
  if (output.stdout) {
    process.stdout.write(output.stdout.endsWith('\n') ? output.stdout : `${output.stdout}\n`);
  }
  if (output.stderr) {
    process.stderr.write(output.stderr.endsWith('\n') ? output.stderr : `${output.stderr}\n`);
  }
  process.exitCode = output.exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

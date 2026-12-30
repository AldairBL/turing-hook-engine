import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';

const PROJECT_ROOT = resolve(import.meta.dirname, '..', '..');
const BIN_PATH = join(PROJECT_ROOT, 'bin', 'cli.js');

function runBin(
  cwd: string,
  args: readonly string[],
  stdinText?: string
): { status: number | null; stdout: string; stderr: string; elapsedMs: number } {
  const start = performance.now();
  const res = spawnSync(process.execPath, [BIN_PATH, ...args], {
    cwd,
    ...(stdinText !== undefined ? { input: stdinText } : {}),
    encoding: 'utf8',
    stdio: [stdinText !== undefined ? 'pipe' : 'ignore', 'pipe', 'pipe'],
  });
  return {
    status: res.status,
    stdout: (res.stdout ?? '').trim(),
    stderr: (res.stderr ?? '').trim(),
    elapsedMs: performance.now() - start,
  };
}

const ISOLATED_GIT_ENV: NodeJS.ProcessEnv = {
  ...process.env,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_TERMINAL_PROMPT: '0',
  GIT_AUTHOR_NAME: 'E2E',
  GIT_COMMITTER_NAME: 'E2E',
  GIT_AUTHOR_EMAIL: 'e2e@example.invalid',
  GIT_COMMITTER_EMAIL: 'e2e@example.invalid',
};

function initTempGitRepo(): string {
  const cwd = mkdtempSync(join(tmpdir(), 'turing-cli-e2e-'));
  const git = (...args: string[]) => {
    const r = spawnSync('git', args, {
      cwd,
      encoding: 'utf8',
      env: ISOLATED_GIT_ENV,
    });
    expect(r.status, `git ${args.join(' ')}: ${r.stderr}`).toBe(0);
  };
  git('init', '-q', '--initial-branch=main');
  git('config', 'user.name', 'E2E');
  git('config', 'user.email', 'e2e@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  writeFileSync(join(cwd, 'app.txt'), 'v1\n', 'utf8');
  git('add', 'app.txt');
  return cwd;
}

describe('CLI E2E (bin/cli.js) — flujo completo, bloqueo stale_receipt, reconcile y latencia', () => {
  const dirs: string[] = [];

  afterEach(() => {
    while (dirs.length > 0) {
      rmSync(dirs.pop()!, { recursive: true, force: true });
    }
  });

  it('ejecuta flujo completo de Claude Code (init -> Read -> Edit -> Test -> Commit -> DONE) y detecta edición externa', () => {
    const cwd = initTempGitRepo();
    dirs.push(cwd);

    // 1. init --adapter claude-code
    const initRes = runBin(cwd, ['init', '--adapter', 'claude-code', '--session', 'e2e-1', '--json']);
    expect(initRes.status, initRes.stderr).toBe(0);
    expect(existsSync(join(cwd, 'turing.config.json'))).toBe(true);
    expect(existsSync(join(cwd, '.turing', 'state.json'))).toBe(true);
    expect(existsSync(join(cwd, '.claude', 'settings.json'))).toBe(true);

    const claudeSettings = JSON.parse(readFileSync(join(cwd, '.claude', 'settings.json'), 'utf8'));
    expect(claudeSettings.hooks.PreToolUse).toBeDefined();
    expect(claudeSettings.hooks.PostToolUse).toBeDefined();

    // 2. Intentar commit prematuro -> exit 2 (DENY)
    const premature = runBin(
      cwd,
      ['step', '--adapter', 'claude-code'],
      JSON.stringify({
        session_id: 'e2e-1',
        tool_use_id: 'tu-0',
        tool_name: 'Bash',
        tool_input: { command: 'git commit -m "premature"' },
      })
    );
    expect(premature.status).toBe(2);
    expect(premature.stderr).toContain('reason=out_of_order');

    // 3. Read pre + post
    expect(
      runBin(
        cwd,
        ['step', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-1',
          tool_name: 'Read',
          tool_input: { file_path: 'app.txt' },
        })
      ).status
    ).toBe(0);
    expect(
      runBin(
        cwd,
        ['post', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-1',
          tool_name: 'Read',
          tool_input: { file_path: 'app.txt' },
        })
      ).status
    ).toBe(0);

    // 4. Edit pre + cambio real + post
    expect(
      runBin(
        cwd,
        ['step', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-2',
          tool_name: 'Edit',
          tool_input: { file_path: 'app.txt' },
        })
      ).status
    ).toBe(0);
    writeFileSync(join(cwd, 'app.txt'), 'v2\n', 'utf8');
    spawnSync('git', ['add', 'app.txt'], { cwd });
    expect(
      runBin(
        cwd,
        ['post', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-2',
          tool_name: 'Edit',
          tool_input: { file_path: 'app.txt' },
        })
      ).status
    ).toBe(0);

    // 5. RUN_TESTS pre + post -> VERIFIED con recibo
    expect(
      runBin(
        cwd,
        ['step', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-3',
          tool_name: 'Bash',
          tool_input: { command: 'npx vitest run' },
        })
      ).status
    ).toBe(0);
    expect(
      runBin(
        cwd,
        ['post', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-3',
          tool_name: 'Bash',
          tool_input: { command: 'npx vitest run' },
        })
      ).status
    ).toBe(0);

    // 6. Edición externa fuera de banda -> commit bloqueado con exit 2 (stale_receipt)
    writeFileSync(join(cwd, 'colado.txt'), 'fuera de banda\n', 'utf8');
    spawnSync('git', ['add', 'colado.txt'], { cwd });

    const staleCommit = runBin(
      cwd,
      ['step', '--adapter', 'claude-code'],
      JSON.stringify({
        session_id: 'e2e-1',
        tool_use_id: 'tu-4',
        tool_name: 'Bash',
        tool_input: { command: 'git commit -m "stale"' },
      })
    );
    expect(staleCommit.status).toBe(2);
    expect(staleCommit.stderr).toContain('reason=stale_receipt');

    // 7. Re-test sobre el nuevo árbol + git commit real -> DONE
    expect(
      runBin(
        cwd,
        ['step', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-5',
          tool_name: 'Bash',
          tool_input: { command: 'npx vitest run' },
        })
      ).status
    ).toBe(0);
    expect(
      runBin(
        cwd,
        ['post', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-5',
          tool_name: 'Bash',
          tool_input: { command: 'npx vitest run' },
        })
      ).status
    ).toBe(0);

    expect(
      runBin(
        cwd,
        ['step', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-6',
          tool_name: 'Bash',
          tool_input: { command: 'git commit -m "ok"' },
        })
      ).status
    ).toBe(0);

    const gitCommit = spawnSync('git', ['commit', '--no-gpg-sign', '-qm', 'ok'], {
      cwd,
      env: ISOLATED_GIT_ENV,
    });
    expect(gitCommit.status).toBe(0);

    expect(
      runBin(
        cwd,
        ['post', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-6',
          tool_name: 'Bash',
          tool_input: { command: 'git commit -m "ok"' },
        })
      ).status
    ).toBe(0);

    // Modelo híbrido por defecto (guard-critical): tras GIT_COMMIT queda en COMMITTED listo para GIT_PUSH (o nuevo EDIT_FILE)
    const afterCommitStatus = runBin(cwd, ['status', '--json']);
    expect(afterCommitStatus.status).toBe(0);
    const afterCommitJson = JSON.parse(afterCommitStatus.stdout);
    expect(afterCommitJson.state).toBe('COMMITTED');
    expect(afterCommitJson.executableActions).toContain('GIT_PUSH');

    // 8. GIT_PUSH pre + post con HEAD^{tree} verificado -> en guard-critical (cycleMode='continuous') vuelve limpio a IDLE (cyclesCompleted=1)
    expect(
      runBin(
        cwd,
        ['step', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-7',
          tool_name: 'Bash',
          tool_input: { command: 'git push origin main' },
        })
      ).status
    ).toBe(0);
    expect(
      runBin(
        cwd,
        ['post', '--adapter', 'claude-code'],
        JSON.stringify({
          session_id: 'e2e-1',
          tool_use_id: 'tu-7',
          tool_name: 'Bash',
          tool_input: { command: 'git push origin main' },
        })
      ).status
    ).toBe(0);

    const statusOut = runBin(cwd, ['status', '--json', '--audit']);
    expect(statusOut.status).toBe(0);
    const statusJson = JSON.parse(statusOut.stdout);
    expect(statusJson.state).toBe('IDLE');
    expect(statusJson.cyclesCompleted).toBe(1);
    expect(statusJson.requestsUsed).toBe(0);
    expect(statusJson.receipt).toBeNull();
    expect(statusJson.executableActions).toContain('READ_FILE');
    expect(statusJson.executableActions).not.toContain('EDIT_FILE');
    expect(statusJson.recentAudit.length).toBeGreaterThan(0);

    // En ciclo 2 (sin turing reset): Edit sin leer sigue bloqueado, y `turing status` muestra "Ciclos:      1 completados"
    const editWithoutRead = runBin(
      cwd,
      ['step', '--adapter', 'claude-code'],
      JSON.stringify({
        session_id: 'e2e-1',
        tool_use_id: 'tu-8',
        tool_name: 'Edit',
        tool_input: { file_path: 'app.txt' },
      })
    );
    expect(editWithoutRead.status).toBe(2);
    expect(editWithoutRead.stderr).toContain('reason=out_of_order');
    expect(runBin(cwd, ['status']).stdout).toContain('Ciclos:      1 completados');
  });

  it('soporta reconcile --mark-unknown y --recover tras caída entre pre y post, y reset', () => {
    const cwd = initTempGitRepo();
    dirs.push(cwd);

    expect(runBin(cwd, ['init', '--session', 'crash-1']).status).toBe(0);
    expect(runBin(cwd, ['step', '--action', 'READ_FILE', '--attempt', 'att-lost']).status).toBe(0);

    // Simula que el cliente murió sin enviar post: un nuevo step se bloquea
    const blocked = runBin(cwd, ['step', '--action', 'EDIT_FILE', '--attempt', 'att-2']);
    expect(blocked.status).toBe(2);
    expect(blocked.stderr).toContain('reason=pending_attempt');

    // Operador concilia como unknown -> REVIEW
    const markRes = runBin(cwd, ['reconcile', '--mark-unknown', '--json']);
    expect(markRes.status).toBe(0);
    expect(JSON.parse(markRes.stdout).nextState).toBe('REVIEW');

    // Operador recupera explícitamente a IDLE
    const recRes = runBin(cwd, ['reconcile', '--recover', 'IDLE', '--json']);
    expect(recRes.status).toBe(0);
    expect(JSON.parse(recRes.stdout).nextState).toBe('IDLE');

    // Reset inicia sesión nueva
    const resetRes = runBin(cwd, ['reset', '--session', 'fresh-2', '--json']);
    expect(resetRes.status).toBe(0);
    expect(JSON.parse(resetRes.stdout).sessionId).toBe('fresh-2');
  });

  it('soporta --push (GIT_PUSH protegido), comandos READ_ONLY_SHELL/RUN_CHECK y bloquea encadenamiento malicioso', () => {
    const cwd = initTempGitRepo();
    dirs.push(cwd);

    expect(runBin(cwd, ['init', '--preset', 'code-refactor', '--push', '--session', 'push-e2e']).status).toBe(0);

    // Inspección segura y typecheck permitidos desde IDLE
    expect(
      runBin(cwd, ['step', '--tool', 'Bash', '--args', 'git status', '--attempt', 'ro1']).status
    ).toBe(0);
    expect(
      runBin(cwd, ['step', '--tool', 'Bash', '--args', 'npx tsc --noEmit', '--attempt', 'chk1']).status
    ).toBe(0);

    // Comando encadenado malicioso bloqueado (exit 2)
    expect(
      runBin(cwd, ['step', '--tool', 'Bash', '--args', 'git status && rm -rf /', '--attempt', 'bad1']).status
    ).toBe(2);

    // git push prematuro bloqueado (exit 2)
    expect(
      runBin(cwd, ['step', '--tool', 'Bash', '--args', 'git push origin main', '--attempt', 'p0']).status
    ).toBe(2);

    // Flujo completo hasta COMMITTED y luego GIT_PUSH -> DONE
    expect(runBin(cwd, ['step', '--tool', 'Read', '--args', '{"file_path":"app.txt"}', '--attempt', 'a1']).status).toBe(0);
    expect(runBin(cwd, ['post', '--tool', 'Read', '--attempt', 'a1', '--outcome', 'ok']).status).toBe(0);

    expect(runBin(cwd, ['step', '--tool', 'Edit', '--args', '{"file_path":"app.txt"}', '--attempt', 'a2']).status).toBe(0);
    writeFileSync(join(cwd, 'app.txt'), 'v2\n', 'utf8');
    spawnSync('git', ['add', 'app.txt'], { cwd, env: ISOLATED_GIT_ENV });
    expect(runBin(cwd, ['post', '--tool', 'Edit', '--attempt', 'a2', '--outcome', 'ok']).status).toBe(0);

    expect(runBin(cwd, ['step', '--tool', 'Bash', '--args', 'npx vitest run', '--attempt', 'a3']).status).toBe(0);
    expect(runBin(cwd, ['post', '--tool', 'Bash', '--args', 'npx vitest run', '--attempt', 'a3', '--outcome', 'ok']).status).toBe(0);

    expect(runBin(cwd, ['step', '--tool', 'Bash', '--args', 'git commit -m "ok"', '--attempt', 'a4']).status).toBe(0);
    expect(spawnSync('git', ['commit', '--no-gpg-sign', '-qm', 'ok'], { cwd, env: ISOLATED_GIT_ENV }).status).toBe(0);
    expect(runBin(cwd, ['post', '--tool', 'Bash', '--args', 'git commit -m "ok"', '--attempt', 'a4', '--outcome', 'ok']).status).toBe(0);

    expect(JSON.parse(runBin(cwd, ['status', '--json']).stdout).state).toBe('COMMITTED');

    expect(runBin(cwd, ['step', '--tool', 'Bash', '--args', 'git push origin main', '--attempt', 'a5']).status).toBe(0);
    expect(runBin(cwd, ['post', '--tool', 'Bash', '--args', 'git push origin main', '--attempt', 'a5', '--outcome', 'ok']).status).toBe(0);

    const afterPush = JSON.parse(runBin(cwd, ['status', '--json']).stdout);
    expect(afterPush.state).toBe('IDLE');
    expect(afterPush.cyclesCompleted).toBe(1);
  });

  it('soporta preset db-migration de extremo a extremo vía CLI', () => {
    const cwd = initTempGitRepo();
    dirs.push(cwd);

    expect(runBin(cwd, ['init', '--preset', 'db-migration', '--session', 'db-e2e']).status).toBe(0);

    // prisma migrate deploy sin inspeccionar ni dry-run -> bloqueado (exit 2)
    expect(
      runBin(cwd, ['step', '--tool', 'Bash', '--args', 'prisma migrate deploy', '--attempt', 'm0']).status
    ).toBe(2);

    // 1. DB_INSPECT
    expect(runBin(cwd, ['step', '--tool', 'Bash', '--args', 'alembic current', '--attempt', 'd1']).status).toBe(0);
    expect(runBin(cwd, ['post', '--tool', 'Bash', '--args', 'alembic current', '--attempt', 'd1', '--outcome', 'ok']).status).toBe(0);

    // 2. DB_DRY_RUN
    expect(runBin(cwd, ['step', '--tool', 'Bash', '--args', 'prisma migrate diff', '--attempt', 'd2']).status).toBe(0);
    expect(runBin(cwd, ['post', '--tool', 'Bash', '--args', 'prisma migrate diff', '--attempt', 'd2', '--outcome', 'ok']).status).toBe(0);

    // 3. DB_MIGRATE
    expect(runBin(cwd, ['step', '--tool', 'Bash', '--args', 'prisma migrate deploy', '--attempt', 'd3']).status).toBe(0);
    expect(runBin(cwd, ['post', '--tool', 'Bash', '--args', 'prisma migrate deploy', '--attempt', 'd3', '--outcome', 'ok']).status).toBe(0);
    expect(JSON.parse(runBin(cwd, ['status', '--json']).stdout).state).toBe('MIGRATED');

    // 4. Verificación post-migración -> DONE
    expect(runBin(cwd, ['step', '--tool', 'Bash', '--args', 'alembic current', '--attempt', 'd4']).status).toBe(0);
    expect(runBin(cwd, ['post', '--tool', 'Bash', '--args', 'alembic current', '--attempt', 'd4', '--outcome', 'ok']).status).toBe(0);
    expect(JSON.parse(runBin(cwd, ['status', '--json']).stdout).state).toBe('DONE');
  });

  it('en modo --strict (sessionScope=single) enlaza el primer session_id de Codex y rechaza sesiones ajenas', () => {
    const cwd = initTempGitRepo();
    dirs.push(cwd);

    // init --strict sin --session con --adapter codex -> sessionScope='single'
    const initRes = runBin(cwd, ['init', '--adapter', 'codex', '--strict']);
    expect(initRes.status, initRes.stderr).toBe(0);
    expect(existsSync(join(cwd, '.codex', 'hooks.json'))).toBe(true);

    // Primera llamada real de Codex trae su propio session_id -> se enlaza y permite READ_FILE (stdout vacío = esquema Codex válido)
    const first = runBin(
      cwd,
      ['step', '--adapter', 'codex'],
      JSON.stringify({
        session_id: 'codex-real-session-01',
        tool_call_id: 'call-1',
        tool_name: 'read_file',
        tool_input: { path: 'app.txt' },
      })
    );
    expect(first.status, first.stderr).toBe(0);
    expect(first.stdout).toBe('');
    expect(JSON.parse(runBin(cwd, ['status', '--json']).stdout).sessionId).toBe('codex-real-session-01');

    // Cerrar post
    expect(
      runBin(
        cwd,
        ['post', '--adapter', 'codex'],
        JSON.stringify({
          session_id: 'codex-real-session-01',
          tool_call_id: 'call-1',
          tool_name: 'read_file',
          tool_input: { path: 'app.txt' },
        })
      ).status
    ).toBe(0);

    // Una sesión ajena posterior SÍ debe ser rechazada con invalid_identity
    const foreign = runBin(
      cwd,
      ['step', '--adapter', 'codex'],
      JSON.stringify({
        session_id: 'otra-sesion-intrusa',
        tool_call_id: 'call-2',
        tool_name: 'edit_file',
        tool_input: { path: 'app.txt' },
      })
    );
    expect(foreign.status).toBe(2);
    expect(foreign.stderr).toContain('invalid_identity');
  });

  it('distingue guard-critical (por defecto: permite exploración/dev-server, bloquea destructivos/compuertas) vs --strict (strict-allowlist)', () => {
    // 1. Modo por defecto: guard-critical
    const cwdDefault = initTempGitRepo();
    dirs.push(cwdDefault);
    expect(runBin(cwdDefault, ['init', '--session', 'gc-1']).status).toBe(0);

    // Exploración con pipe y dev-server pasan sin asfixiar al agente
    expect(
      runBin(cwdDefault, ['step', '--tool', 'Bash', '--args', 'find . -maxdepth 2 | sort', '--attempt', 'g1']).status
    ).toBe(0);
    expect(
      runBin(cwdDefault, ['step', '--tool', 'Bash', '--args', 'CHOKIDAR_USEPOLLING=1 npm run dev', '--attempt', 'g2']).status
    ).toBe(0);

    // Comandos destructivos y compuertas críticas siguen estrictamente bloqueados
    expect(
      runBin(cwdDefault, ['step', '--tool', 'Bash', '--args', 'git reset --hard HEAD', '--attempt', 'g3']).status
    ).toBe(2);
    expect(
      runBin(cwdDefault, ['step', '--tool', 'Edit', '--args', '{"file_path":"app.txt"}', '--attempt', 'g4']).status
    ).toBe(2);

    // Avanzar a CONTEXT_READ reinicia el contador de bloqueos consecutivos (maxConsecutiveDenies=3)
    expect(
      runBin(cwdDefault, ['step', '--tool', 'Read', '--args', '{"file_path":"turing.config.json"}', '--attempt', 'g6']).status
    ).toBe(0);
    expect(
      runBin(cwdDefault, ['post', '--tool', 'Read', '--args', '{"file_path":"turing.config.json"}', '--attempt', 'g6', '--outcome', 'ok']).status
    ).toBe(0);

    // Incluso tras avanzar a CONTEXT_READ, editar turing.config.json o ejecutar `turing reset` desde el agente sigue bloqueado;
    // y al 3er bloqueo consecutivo sin cambiar de estado se dispara deny_limit_reached (HALT_LOOP).
    const editProtected = runBin(cwdDefault, [
      'step',
      '--tool',
      'Edit',
      '--args',
      '{"file_path":"turing.config.json"}',
      '--attempt',
      'g7',
    ]);
    expect(editProtected.status).toBe(2);
    expect(editProtected.stderr).toContain('action=PROTECTED_FILE');
    const shellTamper = runBin(cwdDefault, [
      'step',
      '--tool',
      'Bash',
      '--args',
      "sed -i 's/false/true/' turing.config.json",
      '--attempt',
      'g8',
    ]);
    expect(shellTamper.status).toBe(2);
    expect(shellTamper.stderr).toContain('action=PROTECTED_FILE');
    const cliResetTamper = runBin(cwdDefault, [
      'step',
      '--tool',
      'Bash',
      '--args',
      'turing reset',
      '--attempt',
      'g9',
    ]);
    expect(cliResetTamper.status).toBe(2);
    expect(cliResetTamper.stderr).toContain('action=PROTECTED_FILE');
    expect(cliResetTamper.stderr).toContain('reason=deny_limit_reached');
    expect(cliResetTamper.stderr).toContain('HALT_LOOP');

    // 2. Modo estricto: --strict (strict-allowlist)
    const cwdStrict = initTempGitRepo();
    dirs.push(cwdStrict);
    expect(runBin(cwdStrict, ['init', '--strict', '--session', 'st-1']).status).toBe(0);

    // En modo estricto, pipes y comandos no listados SÍ se bloquean
    expect(
      runBin(cwdStrict, ['step', '--tool', 'Bash', '--args', 'find . -maxdepth 2 | sort', '--attempt', 's1']).status
    ).toBe(2);
    expect(
      runBin(cwdStrict, ['step', '--tool', 'Bash', '--args', 'npm run dev', '--attempt', 's2']).status
    ).toBe(2);
    // Mientras git status puro sigue pasando
    expect(
      runBin(cwdStrict, ['step', '--tool', 'Bash', '--args', 'git status', '--attempt', 's3']).status
    ).toBe(0);
  });

  it('soporta Antigravity (agy) de extremo a extremo: .agents/hooks.json, CWD=.agents/, protojson estricto y exit 0 con decision=deny', () => {
    const cwd = initTempGitRepo();
    dirs.push(cwd);

    // 1. init --adapter antigravity genera .agents/hooks.json
    const initRes = runBin(cwd, ['init', '--adapter', 'antigravity']);
    expect(initRes.status, initRes.stderr).toBe(0);
    const hooksPath = join(cwd, '.agents', 'hooks.json');
    expect(existsSync(hooksPath)).toBe(true);
    const hooksJson = JSON.parse(readFileSync(hooksPath, 'utf8'));
    expect(hooksJson['turing-hook-engine'].PreToolUse).toBeDefined();
    expect(hooksJson['turing-hook-engine'].PostToolUse).toBeDefined();

    // Antigravity ejecuta el hook con CWD = <proyecto>/.agents pero envía payload.cwd = <proyecto>
    const agentsDir = join(cwd, '.agents');

    // 2. Bloqueo en IDLE al intentar edit_file sin leer -> exit 0 + {"decision":"deny","reason":"..."}
    const denyPre = runBin(
      agentsDir,
      ['step', '--adapter', 'antigravity'],
      JSON.stringify({
        conversationId: 'agy-conv-1',
        cwd,
        hookEventName: 'PreToolUse',
        toolCall: { id: 'toolu_01', name: 'edit_file', args: { Path: 'app.txt' } },
      })
    );
    expect(denyPre.status, denyPre.stderr).toBe(0);
    const denyBody = JSON.parse(denyPre.stdout);
    expect(denyBody.decision).toBe('deny');
    expect(denyBody.reason).toContain('reason=out_of_order');

    // 3. read_file permitido -> exit 0 + {"decision":"allow"}; post -> exit 0 + {}
    const allowRead = runBin(
      agentsDir,
      ['step', '--adapter', 'antigravity'],
      JSON.stringify({
        conversationId: 'agy-conv-1',
        cwd,
        hookEventName: 'PreToolUse',
        toolCall: { id: 'toolu_02', name: 'read_file', args: { Path: 'app.txt' } },
      })
    );
    expect(allowRead.status, allowRead.stderr).toBe(0);
    expect(JSON.parse(allowRead.stdout)).toEqual({ decision: 'allow' });

    const postRead = runBin(
      agentsDir,
      ['post', '--adapter', 'antigravity'],
      JSON.stringify({
        conversationId: 'agy-conv-1',
        cwd,
        hookEventName: 'PostToolUse',
        toolCall: { id: 'toolu_02', name: 'read_file', args: { Path: 'app.txt' } },
      })
    );
    expect(postRead.status, postRead.stderr).toBe(0);
    expect(postRead.stdout).toBe('{}');

    // 4. Confirmar estado CONTEXT_READ y sesión auto-enlazada a agy-conv-1
    const statusJson = JSON.parse(runBin(cwd, ['status', '--json']).stdout);
    expect(statusJson.sessionId).toBe('agy-conv-1');
    expect(statusJson.state).toBe('CONTEXT_READ');

    // 5. En modo por defecto (sessionScope='per-session'), abrir una segunda pestaña (agy-conv-2)
    //    NO choca con invalid_identity y puede ejecutar `npm run dev` libremente mientras mantiene su propia máquina
    const tab2Dev = runBin(
      agentsDir,
      ['step', '--adapter', 'antigravity'],
      JSON.stringify({
        conversationId: 'agy-conv-2',
        cwd,
        hookEventName: 'PreToolUse',
        toolCall: { id: 'toolu_99', name: 'run_command', args: { CommandLine: 'npm run dev' } },
      })
    );
    expect(tab2Dev.status, tab2Dev.stderr).toBe(0);
    expect(JSON.parse(tab2Dev.stdout)).toEqual({ decision: 'allow' });

    // Y volver a agy-conv-1 sigue conservando CONTEXT_READ sin invalid_identity!
    const tab1Dev = runBin(
      agentsDir,
      ['step', '--adapter', 'antigravity'],
      JSON.stringify({
        conversationId: 'agy-conv-1',
        cwd,
        hookEventName: 'PreToolUse',
        toolCall: { id: 'toolu_03', name: 'run_command', args: { CommandLine: 'npm run dev' } },
      })
    );
    expect(tab1Dev.status, tab1Dev.stderr).toBe(0);
    expect(JSON.parse(tab1Dev.stdout)).toEqual({ decision: 'allow' });
    expect(JSON.parse(runBin(cwd, ['status', '--json', '--session', 'agy-conv-1']).stdout).state).toBe('CONTEXT_READ');
    expect(JSON.parse(runBin(cwd, ['status', '--json', '--session', 'agy-conv-2']).stdout).state).toBe('IDLE');

    // 6. `turing sessions` lista y agrupa ambas pestañas sin colisiones
    const sessionsJson = JSON.parse(runBin(cwd, ['sessions', '--active', '--json']).stdout);
    expect(sessionsJson.count).toBe(2);
    const groupedJson = JSON.parse(runBin(cwd, ['sessions', '--grouped', '--json']).stdout);
    expect(groupedJson.grouped.CONTEXT_READ.map((s: { sessionId: string }) => s.sessionId)).toEqual(['agy-conv-1']);
    expect(groupedJson.grouped.IDLE.map((s: { sessionId: string }) => s.sessionId)).toEqual(['agy-conv-2']);
  });

  it('soporta `turing describe` (texto/JSON/Mermaid) y guarda declarativa de rama (`forbidBranches`) E2E', () => {
    const cwd = initTempGitRepo();
    dirs.push(cwd);

    expect(runBin(cwd, ['init', '--session', 'g-branch-1']).status).toBe(0);

    // Agregar guarda declarativa prohibiendo push directo en main + mensaje personalizado
    const cfgPath = join(cwd, 'turing.config.json');
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    cfg.guards = [
      {
        id: 'forbid-main-push',
        on: 'GIT_PUSH',
        forbidBranches: ['main'],
        message: 'Prohibido hacer push directo a main; crea una rama feature.',
      },
    ];
    writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');

    // 1. `turing describe` en Mermaid y JSON
    const descMermaid = runBin(cwd, ['describe', '--mermaid']);
    expect(descMermaid.status, descMermaid.stderr).toBe(0);
    expect(descMermaid.stdout).toContain('stateDiagram-v2');
    expect(descMermaid.stdout).toContain('COMMITTED --> PUSHING: pre:GIT_PUSH');

    const descJson = JSON.parse(runBin(cwd, ['describe', '--json']).stdout);
    expect(descJson.id).toBe('code-refactor-v2');
    expect(descJson.guards).toHaveLength(1);
    expect(descJson.guards[0].id).toBe('forbid-main-push');

    // 2. Avanzar flujo completo hasta COMMITTED en rama `main`
    expect(runBin(cwd, ['step', '--action', 'READ_FILE', '--attempt', 'a1']).status).toBe(0);
    expect(runBin(cwd, ['post', '--action', 'READ_FILE', '--attempt', 'a1', '--outcome', 'ok']).status).toBe(0);
    expect(runBin(cwd, ['step', '--action', 'EDIT_FILE', '--attempt', 'a2']).status).toBe(0);
    writeFileSync(join(cwd, 'app.txt'), 'v2\n', 'utf8');
    spawnSync('git', ['add', 'app.txt'], { cwd, env: ISOLATED_GIT_ENV });
    expect(runBin(cwd, ['post', '--action', 'EDIT_FILE', '--attempt', 'a2', '--outcome', 'ok']).status).toBe(0);
    expect(runBin(cwd, ['step', '--action', 'RUN_TESTS', '--attempt', 'a3']).status).toBe(0);
    expect(runBin(cwd, ['post', '--action', 'RUN_TESTS', '--attempt', 'a3', '--outcome', 'ok']).status).toBe(0);
    expect(runBin(cwd, ['step', '--action', 'GIT_COMMIT', '--attempt', 'a4']).status).toBe(0);
    expect(spawnSync('git', ['commit', '--no-gpg-sign', '-qm', 'v2'], { cwd, env: ISOLATED_GIT_ENV }).status).toBe(0);
    expect(runBin(cwd, ['post', '--action', 'GIT_COMMIT', '--attempt', 'a4', '--outcome', 'ok']).status).toBe(0);

    // 3. En rama `main`, GIT_PUSH es rechazado por la guarda declarativa (`guard_refused`)
    const blockedPush = runBin(cwd, ['step', '--tool', 'Bash', '--args', 'git push origin main', '--attempt', 'a5']);
    expect(blockedPush.status).toBe(2);
    expect(blockedPush.stderr).toContain('reason=guard_refused');
    expect(blockedPush.stderr).toContain('Prohibido hacer push directo a main');

    // 4. Al cambiar a una rama `feat/ok` (mismo árbol HEAD^{tree}), GIT_PUSH sí es permitido
    expect(spawnSync('git', ['checkout', '-qb', 'feat/ok'], { cwd, env: ISOLATED_GIT_ENV }).status).toBe(0);
    const allowedPush = runBin(cwd, ['step', '--tool', 'Bash', '--args', 'git push origin feat/ok', '--attempt', 'a6']);
    expect(allowedPush.status, allowedPush.stderr).toBe(0);
  });

  it('instala automáticamente skills/turing-hook/SKILL.md por adaptador en `turing init` y respeta --no-skill', () => {
    const cases = [
      { adapter: 'claude-code', expectedRel: join('.claude', 'skills', 'turing-hook', 'SKILL.md') },
      { adapter: 'antigravity', expectedRel: join('.agents', 'skills', 'turing-hook', 'SKILL.md') },
      { adapter: 'codex', expectedRel: join('.codex', 'skills', 'turing-hook', 'SKILL.md') },
    ] as const;

    for (const c of cases) {
      const cwd = initTempGitRepo();
      dirs.push(cwd);
      const res = runBin(cwd, ['init', '--adapter', c.adapter]);
      expect(res.status, res.stderr).toBe(0);
      const target = join(cwd, c.expectedRel);
      expect(existsSync(target), `SKILL.md instalado para ${c.adapter}`).toBe(true);
      expect(readFileSync(target, 'utf8')).toContain('name: turing-hook-engine');
      expect(res.stdout).toContain(`Skill:   ${target}`);
    }

    // --no-skill omite la copia de SKILL.md
    const cwdNoSkill = initTempGitRepo();
    dirs.push(cwdNoSkill);
    const resNoSkill = runBin(cwdNoSkill, ['init', '--adapter', 'claude-code', '--no-skill', '--json']);
    expect(resNoSkill.status, resNoSkill.stderr).toBe(0);
    expect(existsSync(join(cwdNoSkill, '.claude', 'skills', 'turing-hook', 'SKILL.md'))).toBe(false);
    expect(JSON.parse(resNoSkill.stdout).skillFile).toBeUndefined();

    // --single-task (y --strict) cierran terminal en DONE exigiendo turing reset (continue:false en Claude Code)
    const cwdSingle = initTempGitRepo();
    dirs.push(cwdSingle);
    expect(runBin(cwdSingle, ['init', '--adapter', 'claude-code', '--no-push', '--single-task', '--session', 'st-done']).status).toBe(0);
    for (const [idx, call] of [
      { tool_name: 'Read', tool_input: { file_path: 'app.txt' } },
      { tool_name: 'Edit', tool_input: { file_path: 'app.txt' } },
      { tool_name: 'Bash', tool_input: { command: 'npx vitest run' } },
    ].entries()) {
      expect(runBin(cwdSingle, ['step', '--adapter', 'claude-code'], JSON.stringify({ session_id: 'st-done', tool_use_id: `s${idx}`, ...call })).status).toBe(0);
      if (call.tool_name === 'Edit') {
        writeFileSync(join(cwdSingle, 'app.txt'), 'v2\n', 'utf8');
        spawnSync('git', ['add', 'app.txt'], { cwd: cwdSingle, env: ISOLATED_GIT_ENV });
      }
      expect(runBin(cwdSingle, ['post', '--adapter', 'claude-code'], JSON.stringify({ session_id: 'st-done', tool_use_id: `s${idx}`, ...call })).status).toBe(0);
    }
    expect(runBin(cwdSingle, ['step', '--adapter', 'claude-code'], JSON.stringify({ session_id: 'st-done', tool_use_id: 'sc', tool_name: 'Bash', tool_input: { command: 'git commit -m "done"' } })).status).toBe(0);
    expect(spawnSync('git', ['commit', '--no-gpg-sign', '-qm', 'done'], { cwd: cwdSingle, env: ISOLATED_GIT_ENV }).status).toBe(0);
    expect(runBin(cwdSingle, ['post', '--adapter', 'claude-code'], JSON.stringify({ session_id: 'st-done', tool_use_id: 'sc', tool_name: 'Bash', tool_input: { command: 'git commit -m "done"' } })).status).toBe(0);

    expect(JSON.parse(runBin(cwdSingle, ['status', '--json']).stdout).state).toBe('DONE');
    const afterDone = runBin(
      cwdSingle,
      ['step', '--adapter', 'claude-code'],
      JSON.stringify({ session_id: 'st-done', tool_use_id: 'after', tool_name: 'Read', tool_input: { file_path: 'app.txt' } })
    );
    expect(afterDone.status).toBe(0);
    expect(JSON.parse(afterDone.stdout).continue).toBe(false);
    expect(JSON.parse(afterDone.stdout).stopReason).toContain('terminal_accept');
  });
});

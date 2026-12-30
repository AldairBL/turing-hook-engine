// Comando `turing init`: genera turing.config.json, inicializa .turing/state.json y opcionalmente registra hooks y skill del agente.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AdapterOutput } from '../../adapters/index.js';
import { PRESET_NAMES, type PresetName } from '../../config/presets/index.js';
import {
  buildDefaultConfig,
  DEFAULT_CONFIG_FILENAME,
  resolveMachineDefinition,
} from '../../config/schema.js';
import { FileStore } from '../../store/file-store.js';

const CLAUDE_CODE_TOOL_MATCHER = 'Read|Edit|MultiEdit|Write|NotebookEdit|Bash|Grep|Glob|LS';

function registerClaudeCodeHooks(cwd: string): string {
  const claudeDir = join(cwd, '.claude');
  mkdirSync(claudeDir, { recursive: true });
  const settingsPath = join(claudeDir, 'settings.json');

  let existing: Record<string, unknown> = {};
  if (existsSync(settingsPath)) {
    existing = JSON.parse(readFileSync(settingsPath, 'utf8')) as Record<string, unknown>;
  }

  const hooks = (typeof existing.hooks === 'object' && existing.hooks !== null
    ? { ...(existing.hooks as Record<string, unknown>) }
    : {}) as Record<string, unknown>;

  hooks.PreToolUse = [
    {
      matcher: CLAUDE_CODE_TOOL_MATCHER,
      hooks: [{ type: 'command', command: 'turing step --adapter claude-code' }],
    },
  ];
  hooks.PostToolUse = [
    {
      matcher: CLAUDE_CODE_TOOL_MATCHER,
      hooks: [{ type: 'command', command: 'turing post --adapter claude-code' }],
    },
  ];
  hooks.PostToolUseFailure = [
    {
      matcher: CLAUDE_CODE_TOOL_MATCHER,
      hooks: [{ type: 'command', command: 'turing post --adapter claude-code --outcome fail' }],
    },
  ];

  const updated = { ...existing, hooks };
  writeFileSync(settingsPath, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return settingsPath;
}

function registerCodexHooks(cwd: string): string {
  const codexDir = join(cwd, '.codex');
  mkdirSync(codexDir, { recursive: true });
  const hooksPath = join(codexDir, 'hooks.json');

  let existing: Record<string, unknown> = {};
  if (existsSync(hooksPath)) {
    existing = JSON.parse(readFileSync(hooksPath, 'utf8')) as Record<string, unknown>;
  }

  const hooks = (typeof existing.hooks === 'object' && existing.hooks !== null
    ? { ...(existing.hooks as Record<string, unknown>) }
    : {}) as Record<string, unknown>;

  hooks.PreToolUse = [
    {
      matcher: '.*',
      hooks: [{ type: 'command', command: 'turing step --adapter codex' }],
    },
  ];
  hooks.PostToolUse = [
    {
      matcher: '.*',
      hooks: [{ type: 'command', command: 'turing post --adapter codex' }],
    },
  ];

  const updated = { ...existing, hooks };
  writeFileSync(hooksPath, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return hooksPath;
}

const ANTIGRAVITY_TOOL_MATCHER =
  'read_file|view_file|view_file_outline|view_code_item|grep_search|find_by_name|list_dir|edit_file|write_file|write_to_file|replace_file_content|multi_replace_file_content|apply_patch|run_command';

function registerAntigravityHooks(cwd: string): string {
  const agentsDir = join(cwd, '.agents');
  mkdirSync(agentsDir, { recursive: true });
  const hooksPath = join(agentsDir, 'hooks.json');

  let existing: Record<string, unknown> = {};
  if (existsSync(hooksPath)) {
    existing = JSON.parse(readFileSync(hooksPath, 'utf8')) as Record<string, unknown>;
  }

  existing['turing-hook-engine'] = {
    enabled: true,
    PreToolUse: [
      {
        matcher: ANTIGRAVITY_TOOL_MATCHER,
        hooks: [{ type: 'command', command: 'turing step --adapter antigravity', timeout: 15 }],
      },
    ],
    PostToolUse: [
      {
        matcher: ANTIGRAVITY_TOOL_MATCHER,
        hooks: [{ type: 'command', command: 'turing post --adapter antigravity', timeout: 15 }],
      },
    ],
  };

  writeFileSync(hooksPath, JSON.stringify(existing, null, 2) + '\n', 'utf8');
  return hooksPath;
}

const ADAPTER_SKILL_DIR: Readonly<Record<'claude-code' | 'codex' | 'antigravity', string>> = {
  'claude-code': '.claude/skills/turing-hook',
  codex: '.codex/skills/turing-hook',
  antigravity: '.agents/skills/turing-hook',
};

function installBundledSkill(
  cwd: string,
  adapter: 'claude-code' | 'codex' | 'antigravity'
): string | undefined {
  const thisDir = dirname(fileURLToPath(import.meta.url));
  const bundledSkillPath = resolve(thisDir, '..', '..', '..', 'skills', 'turing-hook', 'SKILL.md');
  if (!existsSync(bundledSkillPath)) {
    return undefined;
  }
  const targetDir = join(cwd, ADAPTER_SKILL_DIR[adapter]);
  mkdirSync(targetDir, { recursive: true });
  const targetPath = join(targetDir, 'SKILL.md');
  copyFileSync(bundledSkillPath, targetPath);
  return targetPath;
}

export function runInitCommand(
  cwd: string,
  flags: Readonly<Record<string, string | boolean | undefined>>
): AdapterOutput {
  const rawPreset = typeof flags.preset === 'string' ? flags.preset : 'code-refactor';
  if (!PRESET_NAMES.includes(rawPreset as PresetName)) {
    throw new Error(`Preset inválido: "${rawPreset}" (disponibles: ${PRESET_NAMES.join(', ')})`);
  }
  const preset = rawPreset as PresetName;
  const scopeId = typeof flags.scope === 'string' ? flags.scope : undefined;
  const allowGlobalRead = flags['no-global-read'] === true ? false : true;
  const allowReadOnlyShell = flags['no-readonly-shell'] === true ? false : true;
  const allowChecks = flags['no-checks'] === true ? false : true;
  const guardMode = flags.strict === true ? 'strict-allowlist' : 'guard-critical';
  const enableGitPush =
    flags['no-push'] === true ? false : flags.push === true ? true : undefined;
  const cycleMode =
    flags['single-task'] === true
      ? 'single-task'
      : flags.continuous === true
        ? 'continuous'
        : undefined;
  const force = flags.force === true;

  const configPath = resolve(cwd, DEFAULT_CONFIG_FILENAME);
  if (existsSync(configPath) && !force) {
    throw new Error(
      `${DEFAULT_CONFIG_FILENAME} ya existe en ${configPath}. Usa --force para sobrescribir.`
    );
  }

  const config = buildDefaultConfig(preset, {
    guardMode,
    ...(cycleMode !== undefined ? { cycleMode } : {}),
    ...(scopeId !== undefined ? { scopeId } : {}),
    allowGlobalRead,
    allowReadOnlyShell,
    allowChecks,
    ...(enableGitPush !== undefined ? { enableGitPush } : {}),
  });
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');

  const def = resolveMachineDefinition(config);
  const store = new FileStore(cwd, {
    stateDir: config.store.stateDir,
    auditLog: config.store.auditLog,
    ...(config.store.sessionScope !== undefined ? { sessionScope: config.store.sessionScope } : {}),
  });
  const sessionId = typeof flags.session === 'string' ? flags.session : undefined;
  const envelope = store.reset(def, sessionId);

  const installSkill = flags['no-skill'] !== true;
  let hooksFile: string | undefined;
  let skillFile: string | undefined;
  let hooksAdapterLabel: 'claude-code' | 'codex' | 'antigravity' | undefined;
  if (flags.adapter === 'claude-code') {
    hooksFile = registerClaudeCodeHooks(cwd);
    hooksAdapterLabel = 'claude-code';
  } else if (flags.adapter === 'codex') {
    hooksFile = registerCodexHooks(cwd);
    hooksAdapterLabel = 'codex';
  } else if (flags.adapter === 'antigravity') {
    hooksFile = registerAntigravityHooks(cwd);
    hooksAdapterLabel = 'antigravity';
  }
  if (hooksAdapterLabel && installSkill) {
    skillFile = installBundledSkill(cwd, hooksAdapterLabel);
  }

  if (flags.json === true) {
    return {
      exitCode: 0,
      stdout: JSON.stringify(
        {
          ok: true,
          configPath,
          statePath: store.statePath,
          definitionId: def.id,
          sessionId: envelope.snapshot.sessionId,
          initialState: envelope.snapshot.state,
          ...(hooksFile ? { hooksFile } : {}),
          ...(skillFile ? { skillFile } : {}),
        },
        null,
        2
      ),
    };
  }

  const lines = [
    `Inicializado Turing Hook Engine (${def.id})`,
    `  Modo:    ${config.guardMode ?? 'guard-critical'}`,
    ...(config.enableGitPush !== undefined
      ? [
          `  Push:    ${config.enableGitPush ? 'habilitado (protegido por HEAD^{tree}; usa --no-push para desactivar)' : 'deshabilitado (usa --push para habilitar)'}`,
        ]
      : []),
    `  Ciclo:   ${config.cycleMode === 'continuous' ? 'continuo (vuelve limpio a IDLE tras completar; usa --single-task para cerrar en DONE)' : 'tarea única (cierra en DONE; exige turing reset)'}`,
    `  Config:  ${configPath}`,
    `  Estado:  ${store.statePath}`,
    `  Sesión:  ${envelope.snapshot.sessionId} (estado inicial: ${envelope.snapshot.state})`,
  ];
  if (hooksFile) {
    lines.push(`  Hooks:   ${hooksFile} (${hooksAdapterLabel})`);
  }
  if (skillFile) {
    lines.push(`  Skill:   ${skillFile}`);
  }
  return { exitCode: 0, stdout: lines.join('\n') };
}

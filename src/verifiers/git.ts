// Verificador externo de correspondencia con el mundo (Nivel 3):
// mide el árbol exacto preparado (`git write-tree`) y el árbol registrado en HEAD (`HEAD^{tree}`).
// Nunca modifica el índice ni instala hooks de Git.
import { spawnSync } from 'node:child_process';
import type { ActionSymbol, ArtifactTarget, ToolOutcome } from '../core/index.js';
import type { VerifierConfig } from '../config/schema.js';

export interface ArtifactVerifier {
  measurePreTarget(action: ActionSymbol): ArtifactTarget | undefined;
  measurePostObservedTarget(action: ActionSymbol, outcome: ToolOutcome): ArtifactTarget | null | undefined;
}

const INDEX_TREE_ACTIONS = new Set<ActionSymbol>([
  'RUN_TESTS',
  'GIT_COMMIT',
  'DB_DRY_RUN',
  'DB_MIGRATE',
]);

function runGitReadOnly(cwd: string, args: readonly string[]): { readonly ok: boolean; readonly stdout: string } {
  const res = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return {
    ok: res.status === 0,
    stdout: (res.stdout ?? '').trim(),
  };
}

export function readGitIndexTree(cwd: string): string | null {
  const res = runGitReadOnly(cwd, ['write-tree']);
  return res.ok && res.stdout.length > 0 ? res.stdout : null;
}

export function readGitHeadTree(cwd: string): string | null {
  const res = runGitReadOnly(cwd, ['rev-parse', '--verify', '--quiet', 'HEAD^{tree}']);
  return res.ok && res.stdout.length > 0 ? res.stdout : null;
}

export function readGitBranch(cwd: string): string | null {
  const res = runGitReadOnly(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
  return res.ok && res.stdout.length > 0 && res.stdout !== 'HEAD' ? res.stdout : null;
}

export function createGitArtifactVerifier(
  cwd: string,
  config: VerifierConfig
): ArtifactVerifier {
  if (config.mode === 'none') {
    return {
      measurePreTarget: () => undefined,
      measurePostObservedTarget: () => undefined,
    };
  }

  return {
    measurePreTarget(action: ActionSymbol): ArtifactTarget | undefined {
      if (action === 'GIT_PUSH') {
        const head = readGitHeadTree(cwd);
        return head ? { artifactId: head, scopeId: config.scopeId } : undefined;
      }
      if (!INDEX_TREE_ACTIONS.has(action)) {
        return undefined;
      }
      const tree = readGitIndexTree(cwd);
      if (!tree) return undefined;
      return { artifactId: tree, scopeId: config.scopeId };
    },

    measurePostObservedTarget(action: ActionSymbol, outcome: ToolOutcome): ArtifactTarget | null | undefined {
      if (action !== 'GIT_PUSH' && !INDEX_TREE_ACTIONS.has(action)) {
        return undefined;
      }
      if (outcome !== 'ok') {
        return null;
      }
      const tree =
        action === 'GIT_COMMIT' || action === 'GIT_PUSH'
          ? readGitHeadTree(cwd)
          : readGitIndexTree(cwd);
      if (!tree) return null;
      return { artifactId: tree, scopeId: config.scopeId };
    },
  };
}

import type { TuringMachineDefinition } from '../../core/index.js';
import {
  buildCodeRefactorDefinition,
  type CodeRefactorPresetOptions,
} from './code-refactor.js';
import {
  buildDbMigrationDefinition,
  type DbMigrationPresetOptions,
} from './db-migration.js';
import { buildStrictTddDefinition, type StrictTddPresetOptions } from './strict-tdd.js';

export type PresetName = 'code-refactor' | 'strict-tdd' | 'db-migration';

export const PRESET_NAMES: readonly PresetName[] = [
  'code-refactor',
  'strict-tdd',
  'db-migration',
] as const;

export type PresetOptions =
  | CodeRefactorPresetOptions
  | StrictTddPresetOptions
  | DbMigrationPresetOptions;

export function resolvePreset(
  preset: PresetName,
  overrides?: PresetOptions
): TuringMachineDefinition {
  switch (preset) {
    case 'code-refactor':
      return buildCodeRefactorDefinition(overrides as CodeRefactorPresetOptions | undefined);
    case 'strict-tdd':
      return buildStrictTddDefinition(overrides as StrictTddPresetOptions | undefined);
    case 'db-migration':
      return buildDbMigrationDefinition(overrides as DbMigrationPresetOptions | undefined);
  }
}

export {
  buildCodeRefactorDefinition,
  type CodeRefactorPresetOptions,
} from './code-refactor.js';
export {
  buildDbMigrationDefinition,
  type DbMigrationPresetOptions,
} from './db-migration.js';
export { buildStrictTddDefinition, type StrictTddPresetOptions } from './strict-tdd.js';

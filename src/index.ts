// Exports públicos de Turing Hook Engine como librería TypeScript/ESM.
export * from './core/index.js';
export * from './config/guards.js';
export * from './config/presets/index.js';
export * from './config/schema.js';
export * from './store/file-store.js';
export * from './verifiers/git.js';
export * from './adapters/index.js';
export { CLI_VERSION, runCli, type RunCliOptions } from './cli/index.js';

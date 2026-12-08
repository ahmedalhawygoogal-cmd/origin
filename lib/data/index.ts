/**
 * The repository boundary. Screens import types and hooks from here only, so
 * Phase 2 can add a Supabase-backed implementation without touching them.
 */
export { DataProvider, useStudio } from "./store";
export type { StudioActions } from "./store";
export type { MockDatabase } from "./seed";
export { DEMO_PROJECT_ID } from "./seed";
export * from "./types";
export * from "./selectors";

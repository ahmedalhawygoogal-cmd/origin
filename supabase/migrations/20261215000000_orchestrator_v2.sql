-- Orchestrator v2
-- Adds nullable per-character and per-project visual tags, rolling story memory,
-- per-scene visual briefs, and the stored seed used for a consistent redraw.
-- Every column is nullable, so existing rows stay valid.

alter table public.characters
  add column if not exists visual_tag text;

alter table public.projects
  add column if not exists world_style_tag text,
  add column if not exists rolling_summary text,
  add column if not exists rolling_through integer,
  add column if not exists rolling_fingerprint text;

alter table public.scenes
  add column if not exists visual_brief text;

alter table public.scene_images
  add column if not exists seed bigint;

-- Ask PostgREST to pick up the new columns without a project restart.
notify pgrst, 'reload schema';

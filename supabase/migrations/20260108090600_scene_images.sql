-- 07. Scene images
-- One active image per scene. Older generations are kept (is_active = false) so
-- a regeneration replaces what is displayed without destroying history.

create table public.scene_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  scene_id uuid not null references public.scenes (id) on delete cascade,
  prompt text not null default '',
  provider text not null default '',
  storage_path text,
  style_lock_snapshot jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  is_fallback boolean not null default false,
  created_at timestamptz not null default now()
);

create index scene_images_scene_created_idx
  on public.scene_images (scene_id, created_at desc);

-- The database, not the client, guarantees "one active image per scene".
create unique index scene_images_one_active_idx
  on public.scene_images (scene_id)
  where is_active;

alter table public.scene_images enable row level security;

create policy "scene_images: read own"
  on public.scene_images for select
  to authenticated
  using (public.owns_project(project_id));

create policy "scene_images: insert own"
  on public.scene_images for insert
  to authenticated
  with check (public.owns_project(project_id));

create policy "scene_images: update own"
  on public.scene_images for update
  to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

create policy "scene_images: delete own"
  on public.scene_images for delete
  to authenticated
  using (public.owns_project(project_id));

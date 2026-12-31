-- 17. Story Map: character positions, relationships, and world pins
-- One JSON document per project. The map falls back to localStorage until
-- this migration is applied.

create table if not exists public.story_maps (
  project_id uuid primary key references public.projects (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.story_maps enable row level security;

drop policy if exists "story_maps: read own" on public.story_maps;
create policy "story_maps: read own"
  on public.story_maps for select
  to authenticated
  using (public.owns_project(project_id));

drop policy if exists "story_maps: insert own" on public.story_maps;
create policy "story_maps: insert own"
  on public.story_maps for insert
  to authenticated
  with check (public.owns_project(project_id));

drop policy if exists "story_maps: update own" on public.story_maps;
create policy "story_maps: update own"
  on public.story_maps for update
  to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

drop policy if exists "story_maps: delete own" on public.story_maps;
create policy "story_maps: delete own"
  on public.story_maps for delete
  to authenticated
  using (public.owns_project(project_id));

drop trigger if exists story_maps_set_updated_at on public.story_maps;
create trigger story_maps_set_updated_at
  before update on public.story_maps
  for each row execute function public.set_updated_at();

notify pgrst, 'reload schema';

-- 06. Roleplay sessions
-- One live transcript per scene. Saving to script copies turns into scene blocks;
-- the transcript itself stays as it was.

create table public.roleplay_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  scene_id uuid not null unique references public.scenes (id) on delete cascade,
  transcript jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.roleplay_sessions enable row level security;

create policy "roleplay_sessions: read own"
  on public.roleplay_sessions for select
  to authenticated
  using (public.owns_project(project_id));

create policy "roleplay_sessions: insert own"
  on public.roleplay_sessions for insert
  to authenticated
  with check (public.owns_project(project_id));

create policy "roleplay_sessions: update own"
  on public.roleplay_sessions for update
  to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

create policy "roleplay_sessions: delete own"
  on public.roleplay_sessions for delete
  to authenticated
  using (public.owns_project(project_id));

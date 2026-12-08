-- 05. Proposals
-- AI output lands here first. Nothing in the World Bible or the script changes
-- until the user accepts, so these tables are the audit trail of every suggestion.

create table public.canon_proposals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  scene_id uuid not null references public.scenes (id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now()
);

create index canon_proposals_project_status_idx
  on public.canon_proposals (project_id, status, created_at desc);

create table public.scene_proposals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  scene_id uuid not null references public.scenes (id) on delete cascade,
  block_id text,
  proposed_text text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now()
);

create index scene_proposals_scene_status_idx
  on public.scene_proposals (scene_id, status, created_at desc);

alter table public.canon_proposals enable row level security;
alter table public.scene_proposals enable row level security;

create policy "canon_proposals: read own"
  on public.canon_proposals for select
  to authenticated
  using (public.owns_project(project_id));

create policy "canon_proposals: insert own"
  on public.canon_proposals for insert
  to authenticated
  with check (public.owns_project(project_id));

create policy "canon_proposals: update own"
  on public.canon_proposals for update
  to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

create policy "canon_proposals: delete own"
  on public.canon_proposals for delete
  to authenticated
  using (public.owns_project(project_id));

create policy "scene_proposals: read own"
  on public.scene_proposals for select
  to authenticated
  using (public.owns_project(project_id));

create policy "scene_proposals: insert own"
  on public.scene_proposals for insert
  to authenticated
  with check (public.owns_project(project_id));

create policy "scene_proposals: update own"
  on public.scene_proposals for update
  to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

create policy "scene_proposals: delete own"
  on public.scene_proposals for delete
  to authenticated
  using (public.owns_project(project_id));

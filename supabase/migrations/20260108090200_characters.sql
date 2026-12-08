-- 03. Characters

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null default '',
  role text not null default 'other'
    check (role in ('protagonist', 'antagonist', 'ally', 'mentor', 'other')),
  bio text not null default '',
  voice_card jsonb not null default '{"style":"","vocabulary":"","tics":""}'::jsonb,
  appearance_prompt text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index characters_project_sort_idx
  on public.characters (project_id, sort_order);

alter table public.characters enable row level security;

create policy "characters: read own"
  on public.characters for select
  to authenticated
  using (public.owns_project(project_id));

create policy "characters: insert own"
  on public.characters for insert
  to authenticated
  with check (public.owns_project(project_id));

create policy "characters: update own"
  on public.characters for update
  to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

create policy "characters: delete own"
  on public.characters for delete
  to authenticated
  using (public.owns_project(project_id));

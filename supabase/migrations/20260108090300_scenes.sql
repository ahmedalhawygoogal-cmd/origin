-- 04. Scenes
-- Blocks are jsonb: a scene is written and reordered as one document, and block
-- ids are stable strings that proposals, roleplay and images refer to.

create table public.scenes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  order_index integer not null default 0,
  title text not null default '',
  beat text not null default '',
  blocks jsonb not null default '[]'::jsonb,
  status text not null default 'beats'
    check (status in ('beats', 'draft', 'script', 'locked')),
  summary text not null default '',
  language_hint text
    check (language_hint in ('ar', 'en', 'mixed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index scenes_project_order_idx
  on public.scenes (project_id, order_index);

alter table public.scenes enable row level security;

create policy "scenes: read own"
  on public.scenes for select
  to authenticated
  using (public.owns_project(project_id));

create policy "scenes: insert own"
  on public.scenes for insert
  to authenticated
  with check (public.owns_project(project_id));

create policy "scenes: update own"
  on public.scenes for update
  to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

create policy "scenes: delete own"
  on public.scenes for delete
  to authenticated
  using (public.owns_project(project_id));

create trigger scenes_set_updated_at
  before update on public.scenes
  for each row execute function public.set_updated_at();

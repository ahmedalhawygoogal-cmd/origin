-- 02. Projects (the World Bible container)
-- Canon facts and the style lock live as jsonb on the project: they are always
-- read and edited as a whole, so a child table would only add round trips.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '',
  logline text not null default '',
  genre text not null default 'scifi',
  tone text not null default 'dark',
  language_mode text not null default 'mixed'
    check (language_mode in ('ar', 'en', 'mixed')),
  canon jsonb not null default '[]'::jsonb,
  summary text not null default '',
  style_lock jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_owner_updated_idx
  on public.projects (owner_id, updated_at desc);

alter table public.projects enable row level security;

create policy "projects: read own"
  on public.projects for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy "projects: insert own"
  on public.projects for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "projects: update own"
  on public.projects for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "projects: delete own"
  on public.projects for delete
  to authenticated
  using (owner_id = (select auth.uid()));

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- Shared predicate for every child table. `security invoker` keeps the projects
-- RLS in force, so a user can never reach a project they cannot select.
create or replace function public.owns_project(p_project_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = p_project_id
      and p.owner_id = (select auth.uid())
  );
$$;

grant execute on function public.owns_project(uuid) to authenticated;

-- 12. Daily spark
-- One free creative prompt per user per Cairo day. The primary key enforces the
-- daily guard; the API route never charges the text quota for a spark.

alter table public.ai_events
  drop constraint if exists ai_events_surface_check;

alter table public.ai_events
  add constraint ai_events_surface_check
  check (surface in ('text', 'roleplay', 'image', 'spark'));

create table if not exists public.daily_sparks (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  project_id uuid references public.projects (id) on delete set null,
  text text not null,
  provider text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.daily_sparks enable row level security;

drop policy if exists "daily_sparks: read own" on public.daily_sparks;
create policy "daily_sparks: read own"
  on public.daily_sparks for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "daily_sparks: insert own" on public.daily_sparks;
create policy "daily_sparks: insert own"
  on public.daily_sparks for insert
  to authenticated
  with check (user_id = (select auth.uid()));

-- No update or delete policy: the day's spark is written once.

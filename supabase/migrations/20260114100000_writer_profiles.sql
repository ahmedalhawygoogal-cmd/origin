-- 13. Writer profile memory
-- One private row per user, read only by that user. It records preferred genres
-- and tones, the characters of the project they are working in, and how their
-- daily sparks were received, so the spark route can target the real story.
-- The table is a hint for prompts, never a source of truth: a missing row is
-- simply a fresh writer.

create table if not exists public.writer_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  preferred_genres text[] not null default '{}',
  preferred_tones text[] not null default '{}',
  active_characters text[] not null default '{}',
  spark_liked integer not null default 0 check (spark_liked >= 0),
  spark_disliked integer not null default 0 check (spark_disliked >= 0),
  spark_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.writer_profiles enable row level security;

drop policy if exists "writer_profiles: read own" on public.writer_profiles;
create policy "writer_profiles: read own"
  on public.writer_profiles for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "writer_profiles: insert own" on public.writer_profiles;
create policy "writer_profiles: insert own"
  on public.writer_profiles for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "writer_profiles: update own" on public.writer_profiles;
create policy "writer_profiles: update own"
  on public.writer_profiles for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop trigger if exists writer_profiles_set_updated_at on public.writer_profiles;
create trigger writer_profiles_set_updated_at
  before update on public.writer_profiles
  for each row execute function public.set_updated_at();

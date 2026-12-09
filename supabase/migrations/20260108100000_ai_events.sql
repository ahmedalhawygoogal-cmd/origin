-- 10. AI events
-- One row per provider attempt, written by the API routes with the user's own
-- session. No prompt, no completion, no key: provider, outcome, category and
-- latency only, so a degrading free tier is visible without storing content.

create table if not exists public.ai_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  request_id text not null,
  surface text not null check (surface in ('text', 'roleplay', 'image')),
  provider text not null default '',
  outcome text not null
    check (outcome in ('ok', 'fallback', 'refused', 'error', 'retry', 'retry_free')),
  category text
    check (
      category is null
      or category in ('rate_limit', 'quota', 'auth', 'timeout', 'server', 'bad_output')
    ),
  latency_ms integer not null default 0 check (latency_ms >= 0),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists ai_events_user_created_idx
  on public.ai_events (user_id, created_at desc);

create index if not exists ai_events_request_idx
  on public.ai_events (request_id);

alter table public.ai_events enable row level security;

drop policy if exists "ai_events: insert own" on public.ai_events;
create policy "ai_events: insert own"
  on public.ai_events for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "ai_events: read own" on public.ai_events;
create policy "ai_events: read own"
  on public.ai_events for select
  to authenticated
  using (user_id = (select auth.uid()));

-- No update or delete policy: the log is append-only for its owner.

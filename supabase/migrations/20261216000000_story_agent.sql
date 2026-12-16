-- 14. Origin Creative Story Agent
-- Conversations, messages, approval cards and story secrets.
--
-- Every row is owned by one auth user. Project-scoped rows are also guarded by
-- `owns_project(project_id)`, so the same RLS predicate as the rest of the
-- studio decides access. Card rows are safe to store while pending: approval
-- is a later request that applies the stored payload only once.
--
-- Safe to run more than once in the Supabase SQL Editor.

-- ---------------------------------------------------------------------------
-- 1. Story secrets
-- Explicit hidden/revealed facts for the timeline_secrets read tool. Without
-- these rows the audit can only guess secrets from the story bible.
-- ---------------------------------------------------------------------------
create table if not exists public.story_secrets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null default '',
  content text not null default '',
  status text not null default 'hidden'
    check (status in ('hidden', 'revealed')),
  reveal_scene_id uuid references public.scenes (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists story_secrets_project_status_idx
  on public.story_secrets (project_id, status, created_at);

alter table public.story_secrets enable row level security;

drop policy if exists "story_secrets: read own" on public.story_secrets;
create policy "story_secrets: read own"
  on public.story_secrets for select
  to authenticated
  using (public.owns_project(project_id));

drop policy if exists "story_secrets: insert own" on public.story_secrets;
create policy "story_secrets: insert own"
  on public.story_secrets for insert
  to authenticated
  with check (public.owns_project(project_id));

drop policy if exists "story_secrets: update own" on public.story_secrets;
create policy "story_secrets: update own"
  on public.story_secrets for update
  to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

drop policy if exists "story_secrets: delete own" on public.story_secrets;
create policy "story_secrets: delete own"
  on public.story_secrets for delete
  to authenticated
  using (public.owns_project(project_id));

drop trigger if exists story_secrets_set_updated_at on public.story_secrets;
create trigger story_secrets_set_updated_at
  before update on public.story_secrets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Agent conversations
-- project_id is nullable: a null row is a global brainstorm session.
-- ---------------------------------------------------------------------------
create table if not exists public.agent_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  title text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agent_conversations_user_updated_idx
  on public.agent_conversations (user_id, updated_at desc);

create index if not exists agent_conversations_project_updated_idx
  on public.agent_conversations (project_id, updated_at desc);

alter table public.agent_conversations enable row level security;

drop policy if exists "agent_conversations: read own" on public.agent_conversations;
create policy "agent_conversations: read own"
  on public.agent_conversations for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and (project_id is null or public.owns_project(project_id))
  );

drop policy if exists "agent_conversations: insert own" on public.agent_conversations;
create policy "agent_conversations: insert own"
  on public.agent_conversations for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (project_id is null or public.owns_project(project_id))
  );

drop policy if exists "agent_conversations: update own" on public.agent_conversations;
create policy "agent_conversations: update own"
  on public.agent_conversations for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and (project_id is null or public.owns_project(project_id))
  )
  with check (
    user_id = (select auth.uid())
    and (project_id is null or public.owns_project(project_id))
  );

drop policy if exists "agent_conversations: delete own" on public.agent_conversations;
create policy "agent_conversations: delete own"
  on public.agent_conversations for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and (project_id is null or public.owns_project(project_id))
  );

drop trigger if exists agent_conversations_set_updated_at on public.agent_conversations;
create trigger agent_conversations_set_updated_at
  before update on public.agent_conversations
  for each row execute function public.set_updated_at();

-- Shared ownership predicate for child rows. Security invoker keeps the
-- conversation RLS in force, like owns_project.
create or replace function public.owns_agent_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
    from public.agent_conversations c
    where c.id = p_conversation_id
      and c.user_id = (select auth.uid())
      and (c.project_id is null or public.owns_project(c.project_id))
  );
$$;

grant execute on function public.owns_agent_conversation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Agent messages
-- Append-only transcript: one row per user, assistant and tool message.
-- ---------------------------------------------------------------------------
create table if not exists public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.agent_conversations (id) on delete cascade,
  role text not null
    check (role in ('user', 'assistant', 'tool', 'system')),
  content text not null default '',
  tool_calls jsonb not null default '[]'::jsonb
    check (jsonb_typeof(tool_calls) = 'array'),
  tool_call_id text,
  tool_name text,
  created_at timestamptz not null default now()
);

create index if not exists agent_messages_conversation_created_idx
  on public.agent_messages (conversation_id, created_at);

alter table public.agent_messages enable row level security;

drop policy if exists "agent_messages: read own" on public.agent_messages;
create policy "agent_messages: read own"
  on public.agent_messages for select
  to authenticated
  using (public.owns_agent_conversation(conversation_id));

drop policy if exists "agent_messages: insert own" on public.agent_messages;
create policy "agent_messages: insert own"
  on public.agent_messages for insert
  to authenticated
  with check (public.owns_agent_conversation(conversation_id));

-- No update or delete policy: the transcript is append-only. Removing the
-- conversation cascades to its messages.

-- ---------------------------------------------------------------------------
-- 4. Agent approval cards
-- A write tool stores its exact payload here as 'pending'. Approving applies
-- that stored payload; rejecting only changes the card status.
-- ---------------------------------------------------------------------------
create table if not exists public.agent_cards (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.agent_conversations (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  tool_name text not null,
  title text not null default '',
  summary text not null default '',
  payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(payload) = 'object'),
  diff jsonb
    check (diff is null or jsonb_typeof(diff) = 'object'),
  status text not null default 'pending'
    check (status in ('pending', 'applied', 'rejected', 'failed')),
  result jsonb
    check (result is null or jsonb_typeof(result) = 'object'),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz
);

create index if not exists agent_cards_conversation_created_idx
  on public.agent_cards (conversation_id, created_at);

create index if not exists agent_cards_conversation_status_idx
  on public.agent_cards (conversation_id, status);

alter table public.agent_cards enable row level security;

drop policy if exists "agent_cards: read own" on public.agent_cards;
create policy "agent_cards: read own"
  on public.agent_cards for select
  to authenticated
  using (
    public.owns_agent_conversation(conversation_id)
    and (project_id is null or public.owns_project(project_id))
  );

drop policy if exists "agent_cards: insert own" on public.agent_cards;
create policy "agent_cards: insert own"
  on public.agent_cards for insert
  to authenticated
  with check (
    public.owns_agent_conversation(conversation_id)
    and (project_id is null or public.owns_project(project_id))
  );

drop policy if exists "agent_cards: update own" on public.agent_cards;
create policy "agent_cards: update own"
  on public.agent_cards for update
  to authenticated
  using (
    public.owns_agent_conversation(conversation_id)
    and (project_id is null or public.owns_project(project_id))
  )
  with check (
    public.owns_agent_conversation(conversation_id)
    and (project_id is null or public.owns_project(project_id))
  );

-- No delete policy: cards are an audit trail. Removing the conversation
-- cascades to its cards.

drop trigger if exists agent_cards_set_updated_at on public.agent_cards;
create trigger agent_cards_set_updated_at
  before update on public.agent_cards
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. AI events surface
-- Allow the agent lane to write its provider attempts to ai_events.
-- ---------------------------------------------------------------------------
alter table public.ai_events
  drop constraint if exists ai_events_surface_check;

alter table public.ai_events
  add constraint ai_events_surface_check
  check (surface in ('text', 'roleplay', 'image', 'spark', 'agent'));

-- Ask PostgREST to pick up the new tables without a project restart.
notify pgrst, 'reload schema';

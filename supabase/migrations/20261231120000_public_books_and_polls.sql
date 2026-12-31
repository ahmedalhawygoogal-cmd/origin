-- 18. Public story books and reader polls
-- A published book is a safe snapshot of chosen scenes. Private story tables
-- stay closed to anon; public readers only use the narrow SECURITY DEFINER
-- RPCs below.

create table if not exists public.published_books (
  token text primary key,
  project_id uuid not null unique references public.projects (id) on delete cascade,
  title text not null,
  author_name text,
  default_mode text not null default 'novel'
    check (default_mode in ('novel', 'manga')),
  chapters jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.published_books enable row level security;

revoke all on table public.published_books from public, anon;
grant select, insert, update, delete on table public.published_books to authenticated;

drop policy if exists "published_books: read own" on public.published_books;
create policy "published_books: read own"
  on public.published_books for select
  to authenticated
  using (public.owns_project(project_id));

drop policy if exists "published_books: insert own" on public.published_books;
create policy "published_books: insert own"
  on public.published_books for insert
  to authenticated
  with check (public.owns_project(project_id));

drop policy if exists "published_books: update own" on public.published_books;
create policy "published_books: update own"
  on public.published_books for update
  to authenticated
  using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

drop policy if exists "published_books: delete own" on public.published_books;
create policy "published_books: delete own"
  on public.published_books for delete
  to authenticated
  using (public.owns_project(project_id));

drop trigger if exists published_books_set_updated_at on public.published_books;
create trigger published_books_set_updated_at
  before update on public.published_books
  for each row execute function public.set_updated_at();

create table if not exists public.book_poll_votes (
  id uuid primary key default gen_random_uuid(),
  token text not null references public.published_books (token) on delete cascade,
  chapter_id text not null,
  voter_key text not null,
  option_index integer not null check (option_index >= 0 and option_index <= 10),
  created_at timestamptz not null default now(),
  unique (token, chapter_id, voter_key)
);

create index if not exists book_poll_votes_token_chapter_idx
  on public.book_poll_votes (token, chapter_id);

-- Votes have no direct anon or authenticated table access: every read and
-- write goes through the RPCs below, and RLS has no policies on purpose.
alter table public.book_poll_votes enable row level security;
revoke all on table public.book_poll_votes from public, anon, authenticated;

create or replace function public.get_public_book(p_token text)
returns table (
  token text,
  title text,
  author_name text,
  default_mode text,
  chapters jsonb,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select b.token, b.title, b.author_name, b.default_mode, b.chapters, b.updated_at
  from public.published_books b
  where p_token is not null
    and length(btrim(p_token)) > 0
    and b.token = p_token
  limit 1;
$$;

revoke all on function public.get_public_book(text) from public, anon, authenticated;
grant execute on function public.get_public_book(text) to anon, authenticated;

create or replace function public.get_book_poll_counts(p_token text)
returns table (
  chapter_id text,
  option_index integer,
  votes integer
)
language sql
stable
security definer
set search_path = public
as $$
  select v.chapter_id, v.option_index, count(*)::integer as votes
  from public.book_poll_votes v
  where p_token is not null
    and length(btrim(p_token)) > 0
    and v.token = p_token
  group by v.chapter_id, v.option_index
  order by v.chapter_id, v.option_index;
$$;

revoke all on function public.get_book_poll_counts(text) from public, anon, authenticated;
grant execute on function public.get_book_poll_counts(text) to anon, authenticated;

create or replace function public.vote_book_poll(
  p_token text,
  p_chapter_id text,
  p_option_index integer,
  p_voter_key text
)
returns table (
  chapter_id text,
  option_index integer,
  votes integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chapters jsonb;
  v_chapter jsonb;
  v_poll jsonb;
  v_voter text;
  v_option_count integer;
begin
  if p_token is null or length(btrim(p_token)) = 0 then
    raise exception 'invalid token' using errcode = '22023';
  end if;

  if p_chapter_id is null or length(btrim(p_chapter_id)) = 0 then
    raise exception 'invalid chapter' using errcode = '22023';
  end if;

  v_voter := btrim(coalesce(p_voter_key, ''));
  if length(v_voter) = 0 or length(v_voter) > 128 then
    raise exception 'invalid voter key' using errcode = '22023';
  end if;

  if p_option_index is null or p_option_index < 0 or p_option_index > 10 then
    raise exception 'option out of range' using errcode = '22023';
  end if;

  select b.chapters into v_chapters
  from public.published_books b
  where b.token = p_token;

  if not found then
    raise exception 'published book not found' using errcode = 'P0002';
  end if;

  select c.value into v_chapter
  from jsonb_array_elements(coalesce(v_chapters, '[]'::jsonb)) c
  where c.value ->> 'id' = p_chapter_id
  limit 1;

  if v_chapter is null then
    raise exception 'chapter not found' using errcode = '22023';
  end if;

  v_poll := v_chapter -> 'poll';
  if v_poll is null
     or jsonb_typeof(v_poll) <> 'object'
     or v_poll -> 'options' is null
     or jsonb_typeof(v_poll -> 'options') <> 'array' then
    raise exception 'chapter has no poll' using errcode = '22023';
  end if;

  v_option_count := jsonb_array_length(v_poll -> 'options');
  if v_option_count is null
     or v_option_count < 2
     or p_option_index >= v_option_count then
    raise exception 'option out of range' using errcode = '22023';
  end if;

  insert into public.book_poll_votes (token, chapter_id, voter_key, option_index)
  values (p_token, p_chapter_id, v_voter, p_option_index)
  on conflict (token, chapter_id, voter_key)
  do update set option_index = excluded.option_index, created_at = now();

  return query
  select v.chapter_id, v.option_index, count(*)::integer as votes
  from public.book_poll_votes v
  where v.token = p_token
    and v.chapter_id = p_chapter_id
  group by v.chapter_id, v.option_index
  order by v.option_index;
end;
$$;

revoke all on function public.vote_book_poll(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.vote_book_poll(text, text, integer, text) to anon, authenticated;

notify pgrst, 'reload schema';

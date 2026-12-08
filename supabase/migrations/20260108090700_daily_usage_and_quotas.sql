-- 08. Daily quotas
-- Counters can only change through the SECURITY DEFINER functions below. There is
-- no insert/update/delete policy on daily_usage, so even the anon key with a valid
-- session cannot write a counter directly.
--
-- A "day" is a calendar day in Africa/Cairo, matching the copy in Settings.

create table public.quota_limits (
  surface text primary key check (surface in ('text', 'image')),
  max_per_day integer not null check (max_per_day >= 0)
);

insert into public.quota_limits (surface, max_per_day)
values ('text', 50), ('image', 3)
on conflict (surface) do nothing;

alter table public.quota_limits enable row level security;

create policy "quota_limits: read"
  on public.quota_limits for select
  to authenticated
  using (true);

create table public.daily_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  text_used integer not null default 0 check (text_used >= 0),
  image_used integer not null default 0 check (image_used >= 0),
  primary key (user_id, day)
);

alter table public.daily_usage enable row level security;

create policy "daily_usage: read own"
  on public.daily_usage for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Intentionally no insert/update/delete policies: writes go through the RPCs.

create or replace function public.quota_day()
returns date
language sql
stable
as $$
  select (now() at time zone 'Africa/Cairo')::date;
$$;

create or replace function public.quota_resets_at()
returns timestamptz
language sql
stable
as $$
  select (((now() at time zone 'Africa/Cairo')::date + 1)::timestamp)
    at time zone 'Africa/Cairo';
$$;

-- Atomically increments a counter for today and reports the resulting state.
-- Returns allowed = false (and does not increment) when the limit is reached.
create or replace function public.consume_quota(p_surface text default 'text')
returns table (
  allowed boolean,
  used integer,
  quota_limit integer,
  resets_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_day date := public.quota_day();
  v_limit integer;
  v_used integer;
begin
  if v_user is null then
    raise exception 'consume_quota: not authenticated' using errcode = '28000';
  end if;

  select q.max_per_day into v_limit
  from public.quota_limits q
  where q.surface = p_surface;

  if v_limit is null then
    raise exception 'consume_quota: unknown surface %', p_surface using errcode = '22023';
  end if;

  insert into public.daily_usage (user_id, day)
  values (v_user, v_day)
  on conflict (user_id, day) do nothing;

  -- Row lock serialises concurrent requests for the same user and day.
  select case when p_surface = 'text' then u.text_used else u.image_used end
  into v_used
  from public.daily_usage u
  where u.user_id = v_user and u.day = v_day
  for update;

  if v_used >= v_limit then
    return query select false, v_used, v_limit, public.quota_resets_at();
    return;
  end if;

  update public.daily_usage u
  set text_used = case when p_surface = 'text' then u.text_used + 1 else u.text_used end,
      image_used = case when p_surface = 'image' then u.image_used + 1 else u.image_used end
  where u.user_id = v_user and u.day = v_day;

  return query select true, v_used + 1, v_limit, public.quota_resets_at();
end;
$$;

-- Gives back one unit after a total provider failure (never goes below zero).
create or replace function public.refund_quota(p_surface text default 'text')
returns table (
  used integer,
  quota_limit integer,
  resets_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_day date := public.quota_day();
  v_limit integer;
  v_used integer;
begin
  if v_user is null then
    raise exception 'refund_quota: not authenticated' using errcode = '28000';
  end if;

  select q.max_per_day into v_limit
  from public.quota_limits q
  where q.surface = p_surface;

  if v_limit is null then
    raise exception 'refund_quota: unknown surface %', p_surface using errcode = '22023';
  end if;

  insert into public.daily_usage (user_id, day)
  values (v_user, v_day)
  on conflict (user_id, day) do nothing;

  update public.daily_usage u
  set text_used = case when p_surface = 'text' then greatest(u.text_used - 1, 0) else u.text_used end,
      image_used = case when p_surface = 'image' then greatest(u.image_used - 1, 0) else u.image_used end
  where u.user_id = v_user and u.day = v_day;

  select case when p_surface = 'text' then u.text_used else u.image_used end
  into v_used
  from public.daily_usage u
  where u.user_id = v_user and u.day = v_day;

  return query select v_used, v_limit, public.quota_resets_at();
end;
$$;

-- Both surfaces at once, for rendering the quota badge without two round trips.
create or replace function public.quota_status()
returns table (
  surface text,
  used integer,
  quota_limit integer,
  resets_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_day date := public.quota_day();
begin
  if v_user is null then
    raise exception 'quota_status: not authenticated' using errcode = '28000';
  end if;

  return query
    select
      q.surface,
      coalesce(
        case when q.surface = 'text' then u.text_used else u.image_used end,
        0
      )::integer,
      q.max_per_day,
      public.quota_resets_at()
    from public.quota_limits q
    left join public.daily_usage u
      on u.user_id = v_user and u.day = v_day
    order by q.surface;
end;
$$;

-- Day helpers are only meaningful inside the definer functions.
revoke all on function public.quota_day() from public, anon;
revoke all on function public.quota_resets_at() from public, anon;
grant execute on function public.quota_day() to authenticated;
grant execute on function public.quota_resets_at() to authenticated;

revoke all on function public.consume_quota(text) from public, anon;
revoke all on function public.refund_quota(text) from public, anon;
revoke all on function public.quota_status() from public, anon;
grant execute on function public.consume_quota(text) to authenticated;
grant execute on function public.refund_quota(text) to authenticated;
grant execute on function public.quota_status() to authenticated;

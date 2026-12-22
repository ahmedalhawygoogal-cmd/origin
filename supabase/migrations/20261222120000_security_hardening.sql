-- Security hardening: shared scene reader, quota refund lock-down.

-- 1. Shared scenes are read through a narrow SECURITY DEFINER RPC instead of
--    exposing every column of a shared row through RLS.
drop policy if exists "scenes: read shared" on public.scenes;

create or replace function public.get_shared_scene(p_token text)
returns table (
  title text,
  blocks jsonb,
  status text
)
language sql
stable
security definer
set search_path = public
as $$
  select s.title, s.blocks, s.status
  from public.scenes s
  where p_token is not null
    and length(btrim(p_token)) > 0
    and s.share_token = p_token
  limit 1;
$$;

revoke all on function public.get_shared_scene(text) from public, anon, authenticated;
grant execute on function public.get_shared_scene(text) to anon, authenticated;

-- 2. Clients may not refund their own quota. Refunds only happen server-side
--    through the service role after a failed AI call.
revoke all on function public.refund_quota(text) from public, anon, authenticated;

create or replace function public.refund_quota_for_user(
  p_user_id uuid,
  p_surface text default 'text'
)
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
  v_day date := public.quota_day();
  v_limit integer;
  v_used integer;
begin
  if p_user_id is null then
    raise exception 'refund_quota_for_user: user id required' using errcode = '22023';
  end if;

  select q.max_per_day into v_limit
  from public.quota_limits q
  where q.surface = p_surface;

  if v_limit is null then
    raise exception 'refund_quota_for_user: unknown surface %', p_surface using errcode = '22023';
  end if;

  insert into public.daily_usage (user_id, day)
  values (p_user_id, v_day)
  on conflict (user_id, day) do nothing;

  update public.daily_usage u
  set text_used = case when p_surface = 'text' then greatest(u.text_used - 1, 0) else u.text_used end,
      image_used = case when p_surface = 'image' then greatest(u.image_used - 1, 0) else u.image_used end
  where u.user_id = p_user_id and u.day = v_day;

  select case when p_surface = 'text' then u.text_used else u.image_used end
  into v_used
  from public.daily_usage u
  where u.user_id = p_user_id and u.day = v_day;

  return query select v_used, v_limit, public.quota_resets_at();
end;
$$;

revoke all on function public.refund_quota_for_user(uuid, text) from public, anon, authenticated;
grant execute on function public.refund_quota_for_user(uuid, text) to service_role;

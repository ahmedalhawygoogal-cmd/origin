-- 11. Writer bio + read-only scene sharing
-- A scene is public ONLY while it has a share token. A null token means private,
-- and the existing owner policies stay the only way in.

alter table public.profiles
  add column if not exists bio text not null default '';

alter table public.scenes
  add column if not exists share_token text;

alter table public.scenes
  drop constraint if exists scenes_share_token_format;

alter table public.scenes
  add constraint scenes_share_token_format
  check (share_token is null or share_token ~ '^[A-Za-z0-9_-]{16,64}$');

create unique index if not exists scenes_share_token_key
  on public.scenes (share_token)
  where share_token is not null;

-- Anonymous readers may select shared rows and nothing else.
drop policy if exists "scenes: read shared" on public.scenes;

create policy "scenes: read shared"
  on public.scenes for select
  to anon, authenticated
  using (share_token is not null);

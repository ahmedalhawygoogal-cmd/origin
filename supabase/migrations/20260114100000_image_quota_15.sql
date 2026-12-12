-- 13. Image quota
-- A scene now supports five aspect ratios, so one panel per try is not enough:
-- the daily ceiling is 15 images per user. Text stays at 50.
--
-- The update is written as an upsert so a fresh database (seeded with 3 by the
-- earlier migration) and an already-migrated one end up at the same number.

insert into public.quota_limits (surface, max_per_day)
values ('image', 15)
on conflict (surface) do update set max_per_day = excluded.max_per_day;

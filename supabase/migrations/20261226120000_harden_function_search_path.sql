-- Security hardening: pin search_path on shared trigger and quota helpers so
-- callers cannot shadow objects through a writable schema.

alter function public.set_updated_at() set search_path = public;
alter function public.quota_day() set search_path = public;
alter function public.quota_resets_at() set search_path = public;

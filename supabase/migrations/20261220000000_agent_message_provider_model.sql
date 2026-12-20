-- 16. Persist agent reply provider and model
-- Adds two nullable metadata columns to agent_messages so the UI can show the
-- subtle provider · model label after a reload or history reopen.
-- Legacy rows keep NULL and render without the label. Safe to run more than
-- once in the Supabase SQL Editor.

alter table public.agent_messages
  add column if not exists provider text,
  add column if not exists model text;

-- Ask PostgREST to pick up the new columns without a project restart.
notify pgrst, 'reload schema';

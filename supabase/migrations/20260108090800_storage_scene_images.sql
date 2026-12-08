-- 09. Storage: private scene images
-- Objects live at {user_id}/{project_id}/{scene_id}/{filename}. The first folder
-- must equal the caller's uid, so the policy alone is enough to isolate users.
-- Only signed URLs are handed to the browser; the bucket is never public.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'scene-images',
  'scene-images',
  false,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "scene-images: read own folder" on storage.objects;
drop policy if exists "scene-images: upload to own folder" on storage.objects;
drop policy if exists "scene-images: update own folder" on storage.objects;
drop policy if exists "scene-images: delete own folder" on storage.objects;

create policy "scene-images: read own folder"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'scene-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "scene-images: upload to own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'scene-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "scene-images: update own folder"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'scene-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'scene-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "scene-images: delete own folder"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'scene-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

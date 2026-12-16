-- Classbook pictures. Run this once in Supabase (SQL Editor → New query → paste → Run).
-- New setups get it as part of schema.sql; run it on its own only if your Classbook was set up before pictures were added.
-- Safe to run more than once.

-- A public bucket: students can see pictures through the agenda without signing in.
-- File names are random, so a picture can only be found from the agenda it's in.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('classbook-images', 'classbook-images', true, 5242880, array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Each course keeps its pictures in a folder named after the course. Only that course's owner and co-teachers can add or remove them.
drop policy if exists "classbook teachers add pictures" on storage.objects;
create policy "classbook teachers add pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'classbook-images'
    and (public.is_course_owner((storage.foldername(name))[1]) or public.is_course_editor((storage.foldername(name))[1])));

drop policy if exists "classbook teachers remove pictures" on storage.objects;
create policy "classbook teachers remove pictures" on storage.objects for delete to authenticated
  using (bucket_id = 'classbook-images'
    and (public.is_course_owner((storage.foldername(name))[1]) or public.is_course_editor((storage.foldername(name))[1])));

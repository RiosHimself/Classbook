-- Classbook database setup.
-- Paste this whole file into Supabase → SQL Editor → New query, then click Run. Safe to run again.

-- One row per course. The agenda itself (units, days, sections, theme) is stored as JSON in "data".
-- "public_data" is the student-safe copy the app writes on every save: published and scheduled days only,
-- with teacher-only sections removed. Students can only ever read public_data, through get_shared_course().
create table if not exists public.courses (
  id            text primary key default gen_random_uuid()::text,
  owner         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null default 'Untitled course',
  data          jsonb not null,
  public_data   jsonb,
  share_token   text not null unique default replace(gen_random_uuid()::text, '-', ''),
  share_enabled boolean not null default true,
  updated_at    timestamptz not null default now()
);

-- Co-teachers who may view and edit a course, by email.
create table if not exists public.course_editors (
  course_id text not null references public.courses (id) on delete cascade,
  email     text not null,
  primary key (course_id, email)
);

alter table public.courses enable row level security;
alter table public.course_editors enable row level security;

-- Helper checks. "security definer" lets them look across both tables without the rules calling each other in a loop.
create or replace function public.is_course_owner(cid text) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.courses where id = cid and owner = auth.uid());
$$;

create or replace function public.is_course_editor(cid text) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.course_editors
                 where course_id = cid and email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- Courses: owners and co-teachers can read and edit; only owners can create, delete, or hand over.
drop policy if exists "read own or shared courses" on public.courses;
create policy "read own or shared courses" on public.courses for select to authenticated
  using (owner = auth.uid() or public.is_course_editor(id));

drop policy if exists "create own courses" on public.courses;
create policy "create own courses" on public.courses for insert to authenticated
  with check (owner = auth.uid());

drop policy if exists "edit own or shared courses" on public.courses;
create policy "edit own or shared courses" on public.courses for update to authenticated
  using (owner = auth.uid() or public.is_course_editor(id))
  with check (owner = auth.uid() or public.is_course_editor(id));

drop policy if exists "delete own courses" on public.courses;
create policy "delete own courses" on public.courses for delete to authenticated
  using (owner = auth.uid());

-- Co-teacher list: the course owner manages it; a co-teacher can see the rows that name them.
drop policy if exists "see editors" on public.course_editors;
create policy "see editors" on public.course_editors for select to authenticated
  using (public.is_course_owner(course_id) or email = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "owner adds editors" on public.course_editors;
create policy "owner adds editors" on public.course_editors for insert to authenticated
  with check (public.is_course_owner(course_id));

drop policy if exists "owner removes editors" on public.course_editors;
create policy "owner removes editors" on public.course_editors for delete to authenticated
  using (public.is_course_owner(course_id));

-- Co-teachers may not change who owns a course.
create or replace function public.keep_owner() returns trigger
language plpgsql as $$
begin
  if new.owner <> old.owner and old.owner <> auth.uid() then
    raise exception 'Only the course owner can change the owner';
  end if;
  return new;
end $$;
drop trigger if exists keep_owner on public.courses;
create trigger keep_owner before update on public.courses for each row execute function public.keep_owner();

-- The student link. Anyone with the token gets the student-safe copy, minus days scheduled for later.
create or replace function public.get_shared_course(token text) returns jsonb
language sql security definer set search_path = public stable as $$
  select jsonb_set(
           c.public_data, '{days}',
           coalesce((select jsonb_agg(d order by d ->> 'date')
                     from jsonb_array_elements(c.public_data -> 'days') d
                     where coalesce(d ->> 'publishAt', '') = ''
                        or (d ->> 'publishAt')::timestamptz <= now()),
                    '[]'::jsonb))
  from public.courses c
  where c.share_token = token and c.share_enabled and c.public_data is not null;
$$;

revoke all on function public.get_shared_course(text) from public;
grant execute on function public.get_shared_course(text) to anon, authenticated;
grant select, insert, update, delete on public.courses, public.course_editors to authenticated;
revoke all on public.courses, public.course_editors from anon;

-- Pictures in sections (same as supabase/images.sql)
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

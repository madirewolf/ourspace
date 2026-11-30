-- Reels: short videos a viewer chooses by topic.
--
-- Design notes:
-- * No ranking, no view counts, no likes, no watch-time tracking. A feed is
--   "this topic, newest first", so the only index we need is (topic, created_at).
-- * Topic ids match REEL_TOPICS in packages/core/src/reels.ts.
-- * Videos live in their own public bucket at <account id>/<file>; only the
--   owner may add or remove them. Rows are public; only the owner writes.

create table public.reels (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles (id) on delete cascade,
  topic            text not null check (topic in (
                     'cooking', 'art', 'music', 'making', 'movement',
                     'nature', 'science', 'languages', 'fixing', 'film')),
  title            text not null check (char_length(btrim(title)) between 1 and 80),
  note             text not null default '' check (char_length(note) <= 300),
  video_path       text not null unique,
  duration_seconds real not null check (duration_seconds > 0 and duration_seconds <= 181),
  created_at       timestamptz not null default now(),
  -- The file must sit in the owner's own folder.
  check (split_part(video_path, '/', 1) = owner_id::text)
);

comment on table public.reels is
  'Short topic videos. Feeds are per topic, newest first; nothing here ranks or tracks viewers.';

create index reels_topic_created_idx on public.reels (topic, created_at desc, id desc);
create index reels_owner_idx on public.reels (owner_id);

alter table public.reels enable row level security;

create policy "reels are public"
  on public.reels for select
  to anon, authenticated
  using (true);

create policy "people share reels as themselves"
  on public.reels for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "people remove their own reels"
  on public.reels for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- --------------------------------------------------------------- video files
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'reels',
  'reels',
  true,
  52428800, -- 50 MB
  array['video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do nothing;

create policy "people upload reels to their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'reels'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "people delete their own reel files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'reels'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "people see their own reel files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'reels'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

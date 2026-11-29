-- Accounts, profiles, follows and media storage for Ourspace.
--
-- Design notes (see docs/adr/0004-supabase-accounts.md):
-- * One row per person. The ProfileDoc's modules stay a single JSON document
--   ("documents are parameters"); fields we search on are real columns.
-- * Row level security on every table: anyone may read, only the owner writes.
-- * No engagement tracking: no view counts, no activity logs.

create extension if not exists citext with schema extensions;

-- ------------------------------------------------------------------ profiles
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    extensions.citext not null unique
              check (username ~ '^[a-z0-9_]{3,20}$'),
  name        text not null check (char_length(name) between 1 and 80),
  about       text not null default '' check (char_length(about) <= 2000),
  avatar      jsonb not null,
  crafts      text[] not null default '{}',
  modules     jsonb not null default '[]'::jsonb
              check (jsonb_typeof(modules) = 'array' and pg_column_size(modules) < 512000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is
  'One public portfolio per account. modules holds ModuleDoc[] from @ourspace/core.';

-- updated_at is server-owned so devices can detect stale writes.
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

create policy "profiles are public"
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy "people create their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "people edit their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "people delete their own profile"
  on public.profiles for delete
  to authenticated
  using ((select auth.uid()) = id);

-- ------------------------------------------------------------------- follows
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

create index follows_followee_idx on public.follows (followee_id);

alter table public.follows enable row level security;

create policy "follows are public"
  on public.follows for select
  to anon, authenticated
  using (true);

create policy "people follow as themselves"
  on public.follows for insert
  to authenticated
  with check ((select auth.uid()) = follower_id);

create policy "people unfollow as themselves"
  on public.follows for delete
  to authenticated
  using ((select auth.uid()) = follower_id);

-- --------------------------------------------------------------------- media
-- Public bucket: portfolios are meant to be seen. Files live at
-- <account id>/<file id>.<ext>; only the owner may add or remove them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  26214400, -- 25 MB
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav',
    'audio/x-wav', 'audio/webm', 'audio/flac'
  ]
)
on conflict (id) do nothing;

create policy "people upload to their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "people replace their own files"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "people delete their own files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Public URLs serve files without this; it only lets owners list and remove
-- their own files (Storage needs select alongside delete). Nobody can list
-- someone else's folder.
create policy "people see their own files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

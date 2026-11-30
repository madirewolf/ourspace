-- Real people in discovery, server-side follows, and a privacy switch.
--
-- * profiles.discoverable: whether a person is listed in discovery. A hidden
--   person's page still opens from a direct /@username link, but nobody can
--   list or enumerate them through the API.
-- * follows become private: only the two people in a follow can see it. The
--   app never shows follower counts, so nothing else needs to read them.
-- * Small security definer functions cover the lookups that must see hidden
--   rows (a link to a hidden person, checking a username is free, your own
--   orbit). Each returns only what that one job needs.

alter table public.profiles
  add column discoverable boolean not null default true;

comment on column public.profiles.discoverable is
  'Listed in discovery. false = reachable only by direct link.';

-- Discovery lists newest first among people who opted in.
create index profiles_discoverable_created_idx
  on public.profiles (created_at desc)
  where discoverable;

-- Only bump updated_at when the portfolio itself changes, so flipping the
-- discovery switch never looks like an edit from another device.
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.username, new.name, new.about, new.avatar, new.crafts, new.modules)
     is distinct from
     (old.username, old.name, old.about, old.avatar, old.crafts, old.modules) then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------- profile reads
alter policy "profiles are public" on public.profiles
  rename to "discoverable profiles are listed";

alter policy "discoverable profiles are listed" on public.profiles
  using (discoverable or (select auth.uid()) = id);

-- One profile by username, hidden or not: what a shared link needs.
create function public.profile_by_username(handle text)
returns table (
  username text,
  name text,
  about text,
  avatar jsonb,
  crafts text[],
  modules jsonb,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select p.username::text, p.name, p.about, p.avatar, p.crafts, p.modules, p.created_at
  from public.profiles p
  where p.username = handle::extensions.citext
  limit 1;
$$;

-- Whether a username is free (hidden people still own theirs).
create function public.username_available(handle text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.profiles p
    where p.username = handle::extensions.citext
      and p.id is distinct from (select auth.uid())
  );
$$;

-- ------------------------------------------------------------------ follows
alter policy "follows are public" on public.follows
  rename to "people see their own follows";

alter policy "people see their own follows" on public.follows
  to authenticated
  using ((select auth.uid()) in (follower_id, followee_id));

-- Follow or unfollow someone by username, as yourself.
create function public.set_follow(target text, following boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  them uuid;
begin
  if me is null then
    raise exception 'sign in to follow people' using errcode = '42501';
  end if;
  select p.id into them from public.profiles p
  where p.username = target::extensions.citext;
  if them is null or them = me then
    return;
  end if;
  if following then
    insert into public.follows (follower_id, followee_id)
    values (me, them)
    on conflict do nothing;
  else
    delete from public.follows where follower_id = me and followee_id = them;
  end if;
end;
$$;

-- Usernames of the people you follow, oldest follow first.
create function public.my_orbit()
returns setof text
language sql stable security definer set search_path = '' as $$
  select p.username::text
  from public.follows f
  join public.profiles p on p.id = f.followee_id
  where f.follower_id = (select auth.uid())
  order by f.created_at;
$$;

revoke execute on function public.profile_by_username(text) from public;
revoke execute on function public.username_available(text) from public;
revoke execute on function public.set_follow(text, boolean) from public;
revoke execute on function public.my_orbit() from public;
grant execute on function public.profile_by_username(text) to anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.set_follow(text, boolean) to authenticated;
grant execute on function public.my_orbit() to authenticated;
revoke execute on function public.set_follow(text, boolean) from anon;
revoke execute on function public.my_orbit() from anon;

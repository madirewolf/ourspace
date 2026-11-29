-- Friend circles (DRAFT, not yet applied to the live project).
--
-- Matching answers are private: unlike profiles, nobody but the owner can
-- read them. Circles will be formed server-side (a scheduled job or Edge
-- Function running formCircles from @ourspace/core with the service role),
-- which writes circles and memberships. People only ever see the circles
-- they are in, never anyone's answers or votes.
--
-- Location is stored only as a point rounded on the device to a ~2 km grid.

-- ------------------------------------------------------------ circle_answers
create table public.circle_answers (
  id          uuid primary key references public.profiles (id) on delete cascade,
  answers     jsonb not null
              check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) < 4096),
  updated_at  timestamptz not null default now()
);

create trigger circle_answers_touch_updated_at
  before update on public.circle_answers
  for each row execute function public.touch_updated_at();

alter table public.circle_answers enable row level security;

create policy "people read their own circle answers"
  on public.circle_answers for select to authenticated
  using ((select auth.uid()) = id);
create policy "people save their own circle answers"
  on public.circle_answers for insert to authenticated
  with check ((select auth.uid()) = id);
create policy "people change their own circle answers"
  on public.circle_answers for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "people delete their own circle answers"
  on public.circle_answers for delete to authenticated
  using ((select auth.uid()) = id);

-- ------------------------------------------------------------------- circles
create table public.circles (
  id          uuid primary key default gen_random_uuid(),
  round       int not null,
  anchor      text not null,
  slot        text not null check (slot in ('weekday-evenings', 'weekend-days', 'weekend-evenings')),
  created_at  timestamptz not null default now()
);

create table public.circle_members (
  circle_id   uuid not null references public.circles (id) on delete cascade,
  member_id   uuid not null references public.profiles (id) on delete cascade,
  explorer    boolean not null default false,
  primary key (circle_id, member_id)
);

create index circle_members_member_idx on public.circle_members (member_id);

-- Security definer so the membership check does not recurse through RLS.
create function public.is_circle_member(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.circle_members
    where circle_id = target and member_id = (select auth.uid())
  );
$$;

alter table public.circles enable row level security;
alter table public.circle_members enable row level security;

-- Read-only for people; only the matching job (service role) writes.
create policy "members see their circles"
  on public.circles for select to authenticated
  using (public.is_circle_member(id));
create policy "members see who is in their circles"
  on public.circle_members for select to authenticated
  using (public.is_circle_member(circle_id));

-- -------------------------------------------------------------- circle_votes
-- "Meet again?" answers. Private to the voter; only the matching job reads
-- everyone's, to keep mutual yeses together and split any "not again".
create table public.circle_votes (
  voter_id    uuid not null references public.profiles (id) on delete cascade,
  about_id    uuid not null references public.profiles (id) on delete cascade,
  again       boolean not null,
  updated_at  timestamptz not null default now(),
  primary key (voter_id, about_id),
  check (voter_id <> about_id)
);

create trigger circle_votes_touch_updated_at
  before update on public.circle_votes
  for each row execute function public.touch_updated_at();

alter table public.circle_votes enable row level security;

create policy "people see their own votes"
  on public.circle_votes for select to authenticated
  using ((select auth.uid()) = voter_id);
create policy "people vote as themselves"
  on public.circle_votes for insert to authenticated
  with check ((select auth.uid()) = voter_id);
create policy "people change their own votes"
  on public.circle_votes for update to authenticated
  using ((select auth.uid()) = voter_id) with check ((select auth.uid()) = voter_id);
create policy "people take back their own votes"
  on public.circle_votes for delete to authenticated
  using ((select auth.uid()) = voter_id);

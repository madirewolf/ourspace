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

-- ====================================================================
-- Circle life (DRAFT, not applied): crews, warm-up answers, the photo
-- wall, plan votes and mixers. House rule enforced by the schema: every
-- row belongs to a circle (or a crew). There is no table through which
-- one person can reach one other person.
-- ====================================================================

-- --------------------------------------------------------------- crews
-- Friends who sign up together. The matching job never splits a crew.
create table public.crews (
  id          uuid primary key default gen_random_uuid(),
  invite_code text not null unique default encode(extensions.gen_random_bytes(6), 'hex'),
  created_by  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.crew_members (
  crew_id     uuid not null references public.crews (id) on delete cascade,
  member_id   uuid not null references public.profiles (id) on delete cascade,
  primary key (crew_id, member_id),
  unique (member_id) -- one crew at a time
);

create function public.is_crew_member(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.crew_members
    where crew_id = target and member_id = (select auth.uid())
  );
$$;

-- Joining is by invite code only, and a crew holds at most three people.
create function public.join_crew(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  select id into target from public.crews where invite_code = code;
  if target is null then raise exception 'unknown invite code'; end if;
  if (select count(*) from public.crew_members where crew_id = target) >= 3 then
    raise exception 'this crew is full';
  end if;
  insert into public.crew_members (crew_id, member_id) values (target, (select auth.uid()));
  return target;
end;
$$;
revoke execute on function public.join_crew(text) from public, anon;
grant execute on function public.join_crew(text) to authenticated;

alter table public.crews enable row level security;
alter table public.crew_members enable row level security;

create policy "crew members see their crew"
  on public.crews for select to authenticated
  using (created_by = (select auth.uid()) or public.is_crew_member(id));
create policy "people start a crew"
  on public.crews for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "crew members see each other"
  on public.crew_members for select to authenticated
  using (public.is_crew_member(crew_id));
create policy "founders add themselves"
  on public.crew_members for insert to authenticated
  with check (
    member_id = (select auth.uid())
    and exists (select 1 from public.crews where id = crew_id and created_by = (select auth.uid()))
  );
create policy "people leave a crew"
  on public.crew_members for delete to authenticated
  using (member_id = (select auth.uid()));

-- ------------------------------------------------------ warm-up answers
-- Reciprocity lives in the policy: you can read the circle's answers to a
-- question only once your own answer exists.
create table public.circle_warmup_answers (
  circle_id   uuid not null references public.circles (id) on delete cascade,
  member_id   uuid not null references public.profiles (id) on delete cascade,
  question_id text not null,
  answer      text not null check (char_length(answer) between 1 and 140),
  created_at  timestamptz not null default now(),
  primary key (circle_id, member_id, question_id)
);

create function public.has_answered(target uuid, question text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.circle_warmup_answers
    where circle_id = target and question_id = question and member_id = (select auth.uid())
  );
$$;

alter table public.circle_warmup_answers enable row level security;

create policy "answers open once you have answered"
  on public.circle_warmup_answers for select to authenticated
  using (
    member_id = (select auth.uid())
    or (public.is_circle_member(circle_id) and public.has_answered(circle_id, question_id))
  );
create policy "members answer as themselves"
  on public.circle_warmup_answers for insert to authenticated
  with check (member_id = (select auth.uid()) and public.is_circle_member(circle_id));
create policy "members remove their own answer"
  on public.circle_warmup_answers for delete to authenticated
  using (member_id = (select auth.uid()));

-- ----------------------------------------------------------- photo wall
-- Unlike portfolio media, wall photos are private to the circle, so they
-- live in their own non-public bucket at <circle id>/<member id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('circle-walls', 'circle-walls', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "members see their circle's wall"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'circle-walls'
    and public.is_circle_member(((storage.foldername(name))[1])::uuid)
  );
create policy "members pin to their own folder on the wall"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'circle-walls'
    and public.is_circle_member(((storage.foldername(name))[1])::uuid)
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
create policy "members take down their own wall photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'circle-walls'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create table public.circle_photos (
  id          uuid primary key default gen_random_uuid(),
  circle_id   uuid not null references public.circles (id) on delete cascade,
  member_id   uuid not null references public.profiles (id) on delete cascade,
  path        text not null,
  prompt_id   text not null,
  caption     text not null default '' check (char_length(caption) <= 80),
  created_at  timestamptz not null default now()
);
create index circle_photos_circle_idx on public.circle_photos (circle_id);

-- At most three photos per person per circle.
create function public.limit_circle_photos() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.circle_photos
      where circle_id = new.circle_id and member_id = new.member_id) >= 3 then
    raise exception 'three photos per circle';
  end if;
  return new;
end;
$$;
create trigger circle_photos_limit before insert on public.circle_photos
  for each row execute function public.limit_circle_photos();

alter table public.circle_photos enable row level security;

create policy "members see their circle's photos"
  on public.circle_photos for select to authenticated
  using (public.is_circle_member(circle_id));
create policy "members pin as themselves"
  on public.circle_photos for insert to authenticated
  with check (member_id = (select auth.uid()) and public.is_circle_member(circle_id));
create policy "members take down their own photos"
  on public.circle_photos for delete to authenticated
  using (member_id = (select auth.uid()));

-- ----------------------------------------------------------- plan votes
create table public.circle_plan_votes (
  circle_id   uuid not null references public.circles (id) on delete cascade,
  member_id   uuid not null references public.profiles (id) on delete cascade,
  option_id   text not null,
  updated_at  timestamptz not null default now(),
  primary key (circle_id, member_id)
);

alter table public.circle_plan_votes enable row level security;

create policy "members see their circle's plan votes"
  on public.circle_plan_votes for select to authenticated
  using (public.is_circle_member(circle_id));
create policy "members vote on the plan as themselves"
  on public.circle_plan_votes for insert to authenticated
  with check (member_id = (select auth.uid()) and public.is_circle_member(circle_id));
create policy "members change their plan vote"
  on public.circle_plan_votes for update to authenticated
  using (member_id = (select auth.uid()))
  with check (member_id = (select auth.uid()) and public.is_circle_member(circle_id));

-- --------------------------------------------------------------- mixers
-- Two circles sharing one outing. Suggested by the matching job; it only
-- happens when more than half of each circle says yes.
create table public.circle_mixers (
  id          uuid primary key default gen_random_uuid(),
  circle_a    uuid not null references public.circles (id) on delete cascade,
  circle_b    uuid not null references public.circles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  check (circle_a <> circle_b)
);

create table public.circle_mixer_votes (
  mixer_id    uuid not null references public.circle_mixers (id) on delete cascade,
  member_id   uuid not null references public.profiles (id) on delete cascade,
  joining     boolean not null,
  primary key (mixer_id, member_id)
);

create function public.is_mixer_member(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.circle_mixers m
    where m.id = target
      and (public.is_circle_member(m.circle_a) or public.is_circle_member(m.circle_b))
  );
$$;

alter table public.circle_mixers enable row level security;
alter table public.circle_mixer_votes enable row level security;

create policy "both circles see their mixer"
  on public.circle_mixers for select to authenticated
  using (public.is_circle_member(circle_a) or public.is_circle_member(circle_b));
create policy "both circles see the mixer votes"
  on public.circle_mixer_votes for select to authenticated
  using (public.is_mixer_member(mixer_id));
create policy "members answer a mixer as themselves"
  on public.circle_mixer_votes for insert to authenticated
  with check (member_id = (select auth.uid()) and public.is_mixer_member(mixer_id));
create policy "members change their mixer answer"
  on public.circle_mixer_votes for update to authenticated
  using (member_id = (select auth.uid()))
  with check (member_id = (select auth.uid()) and public.is_mixer_member(mixer_id));

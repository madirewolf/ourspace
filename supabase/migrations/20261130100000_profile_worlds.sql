-- Profile worlds: which template a profile is shown as (room, river, planet,
-- and more later). Applied to the live database on 2026-11-30 with the
-- owner's approval; WORLD_COLUMN = true in
-- apps/web/src/backend/profiles.ts.
--
-- Stored as a small JSON document so templates can carry their own settings,
-- and a later hand-built page can live here too. Null means the room.

alter table public.profiles
  add column world jsonb
    check (
      world is null
      or (
        jsonb_typeof(world) = 'object'
        and jsonb_typeof(world -> 'template') = 'string'
        and char_length(world ->> 'template') between 1 and 40
        and pg_column_size(world) < 8192
      )
    );

comment on column public.profiles.world is
  'WorldDoc from @ourspace/core: { template, settings? }. Null shows the room.';

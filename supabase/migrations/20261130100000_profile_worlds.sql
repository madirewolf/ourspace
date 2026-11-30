-- Profile worlds: which template a profile is shown as (room, river, planet,
-- and more later). DRAFT: not applied to the live database yet; the owner
-- approves live database changes. After applying, set WORLD_COLUMN = true in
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

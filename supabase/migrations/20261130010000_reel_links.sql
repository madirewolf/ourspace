-- Reels by link: a reel may point at a YouTube video instead of a hosted file.
-- The video stays on YouTube (official embed player); we store only its id.
--
-- * Exactly one of video_path / youtube_id is set.
-- * owner_id may be null only for starter picks added by the project owner
--   through SQL. People still share only as themselves: the insert policy
--   requires auth.uid() = owner_id, which a null owner can never satisfy.

alter table public.reels
  alter column owner_id drop not null,
  alter column video_path drop not null,
  alter column duration_seconds drop not null,
  add column youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  add column credit text not null default '' check (char_length(credit) <= 80),
  add constraint reels_one_source check ((video_path is null) <> (youtube_id is null)),
  add constraint reels_hosted_complete check (
    video_path is null or (owner_id is not null and duration_seconds is not null)
  ),
  add constraint reels_topic_youtube_unique unique (topic, youtube_id);

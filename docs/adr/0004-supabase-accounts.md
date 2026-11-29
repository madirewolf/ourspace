# ADR 0004: Accounts and saved data on Supabase

Status: accepted · Date: 2026-11-29

## Context

The prototype kept one profile per browser in localStorage: login was typing
the username, images were inlined as data URLs, and audio vanished on reload.
P3 needs real accounts so a person sees the same space on every device.

## Decision

- Supabase (hosted Postgres, auth and storage), project `ourspace` in
  ca-central-1. Schema lives in `supabase/migrations`.
- Sign-in is a 6-digit email code (no password). A code, unlike a magic link,
  works when the email is opened on another device.
- `public.profiles` holds one row per account. `modules` stays one JSON
  document (principle 3); username, name and crafts are real columns for
  lookup and matching. Usernames are `^[a-z0-9_]{3,20}$`, unique ignoring case.
- `public.follows` (follower, followee) backs follows.
- Media lives in the public `media` bucket at `<account id>/<file id>.<ext>`.
  The profile document stores public URLs in the existing `src` fields.
- Row level security everywhere: anyone reads, only the owner writes.
- No engagement tracking columns or tables.
- The client stays local-first: edits apply to the zustand store instantly,
  then `apps/web/src/backend/session.ts` uploads any inline media and saves
  about a second later. Each save names the `updated_at` it last saw; a stale
  device reloads the newer version instead of overwriting it.
- Without `VITE_SUPABASE_*` settings, or in `?demo=1`, the app runs fully
  offline exactly as before.

## Consequences

- Profiles shrink from megabytes of base64 to a few kilobytes of URLs.
- Two devices editing at the same moment: the later save loses and reloads.
  Fine for one person; revisit if spaces become collaborative.
- supabase-js adds about 60 KB gzipped to the bundle.
- Supabase's built-in email only reaches project team members and is rate
  limited; a real email sender is needed before public launch.

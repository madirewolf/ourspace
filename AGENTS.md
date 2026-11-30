Product name: ourspace (see Naming at the bottom)

What this is

A portfolio-first social platform for artists and creators — the intersection
of LinkedIn and Instagram with forum features later, built to remove
liminality rather than farm engagement. Every person is represented by a
clay avatar they build themselves; every profile is a warm, curated page
of modules showing their work; and their image-based modules can be entered
as small 3D spaces, walked through in third person like a private gallery.
Reference feeling: https://thevertmenthe.dault-lafon.fr/ — quiet, personal,
the art is the point.

Product principles (non-negotiable)

1. Profile-first, never feed-first. The unit of the platform is a person's
   space, not a stream of content. Discovery happens by visiting people.
2. Warm, not liminal. Every surface should feel inhabited and intentional —
   a studio apartment, not an airport.
3. Documents are parameters, not meshes. An avatar is a compact JSON document
   (AvatarDoc); a profile is a compact JSON document (ProfileDoc). Rendering
   is deterministic on the client. Cheap to store, fast to sync, portable.
4. Archetypes are starting points, never cages. The onboarding quiz assembles
   a first profile; everything it builds can be rebuilt, mixed, or removed.
   A musician-painter stacks a music module on top of a painting module.
5. The work is the centerpiece. Modules present it; galleries stage it.
   Chrome stays out of the way.
6. Soft things craft. Paper, clay and cloth on a breathing fabric backdrop,
   stop motion feel (think Coraline or Kubo), slow scenic cinematic camera,
   colours drawn from the owner's art. Never photoreal, never sterile. No
   striped glitch bars.
7. You choose, nothing is served. People choose how their space looks, what
   they watch and who they meet. Rank only from what someone chose on purpose
   (topics, follows, saves), never from how long they lingered. No endless
   scroll, no autoplay into something they did not pick.

The story, in one sentence: ourspace is the internet where you choose: build
a space that is fully yours, watch only what you pick, and turn shared taste
into real friends. The picture that holds it together is a sky of handmade
spaces you travel between by paper ship.

Word list (use these words in the interface; code names can lag behind)

- Space: a person's page, flat or 3D. Not "profile", "world" or "home" in copy.
- Template: a look a space can wear (room, river, planet, ...). A 3D template
  can be described as a world.
- Section: one thing inside a space (gallery, song, writing). Code calls it a
  module.
- Home, Wander, Watch, Circles: the four destinations on the map
  (components/Compass.tsx). Wander replaces "orbit" and "flight" as names;
  the paper ship can stay as the vehicle. Watch is the short video shelf.
- Circle: a group of 3 to 6 people. Matching is always in groups.

Cohesion rules for any new screen or template

- The map (Compass) stays reachable; every back link names where it goes.
- Moving between features uses the shared transitions in motion/.
- Sound off by default, still under reduced motion, readable on a phone.
- A new template holds everything from the space inside it, full screen.

Core concepts and vocabulary

- Avatar: the user's clay character, built during onboarding, defined by
  an AvatarDoc (skin, hair style/color, outfit colors, accessory).
- Profile: a person's page — avatar top-left, name/username, About Me, then
  their modules. Defined by a ProfileDoc.
- Module: one block of a profile — photos, music, moodboard, text. Typed,
  orderable, addable/removable at will.
- Archetype: the module set the onboarding quiz assembles from a person's
  crafts (musician, visual artist, photographer, writer, ...).
- Room: the walkable 3D rendering of a module — framed works on walls, the
  visitor's avatar in third person.
- Lobby (future): a shared room where multiple avatars hang out — groups,
  forums, co-browsing.

Architecture

Client (now)

- TypeScript, React, Vite; three.js via react-three-fiber, drei, zustand
- Local-first v0: ProfileDoc persists to localStorage; no accounts yet
- Avatars and rooms are built from primitives at runtime — no modeled
  assets, no GLTF pipeline yet; parameters in, geometry out
- Performance budget: 60 frames per second on a mid-range laptop, room
  scenes under 150 draw calls, profile page interactive in under 2 seconds

Backend (next, deliberately deferred)

- Likely Supabase (auth, Postgres, storage for images/audio) once the
  local-first experience is proven; profiles publish at /@username
- Forums and presence come after profiles work: apps/presence already
  sketches the ephemeral co-browsing contract (never persist location)

Repo layout (pnpm workspaces)

```
apps/
  web/            # Vite + React + react-three-fiber client
  presence/       # WebSocket presence server (future lobbies; stub)
packages/
  core/           # pure TypeScript: ProfileDoc/AvatarDoc types, archetype
                  # logic, seeded PRNG, color utils. No three.js, no DOM.
  avatar/         # react-three-fiber low-poly avatar built from AvatarDoc
  ui/             # shared 2D UI components
docs/             # design docs and architecture decision records (ADRs)
```

Conventions

- TypeScript strict mode everywhere. No `any` without an explanatory comment.
- Prettier and ESLint, enforced in continuous integration (CI).
- Conventional Commits: `feat:`, `fix:`, `chore:`, `refactor:`, `docs:`.
- Small pull requests (PRs), one reviewer minimum, no direct pushes to `main`.
- `packages/core` stays pure and deterministic: no `Math.random`, no clocks,
  no three.js, no DOM (enforced by ESLint). Seeded PRNG only, so a username
  can deterministically seed a default avatar.
- Every new dependency gets a one-line justification in the PR description.

Team workflow (GitHub CLI)

```bash
gh repo create <org>/<name> --private --clone
gh issue create -t "P1: avatar builder" -b "acceptance criteria..."
git switch -c feat/12-avatar-hair      # branch names reference issue numbers
gh pr create --fill
gh pr merge --squash
```

- Trunk-based development: short-lived branches off `main`, squash merges.
- Every task starts as an issue; PRs close issues via `Closes #N`.
- Tag releases `v0.x`; generate changelogs from commit history.

Roadmap

The three pillars, connected through the space:

- Friend matching: groups only, circles of 3 to 6, few questions.
- Spaces you can build: pick or borrow a template (credited), describe one
  and have it built, or open the code. Custom code must run walled off from
  accounts and other people's data.
- Short videos you pick: on the maker's space and on the Watch shelf.

Order of work for cohesion (plan dated 2026-11-30): word list and this guide;
the map on every screen; settle motion, then arrival title cards; one shared
interests list for Wander, Circles and Watch; templates as data with "use this
look"; videos living on spaces; a first visit that walks the whole loop;
describe-it builder; security design, then the code door; bring discovery,
gallery and sound rooms under these rules and polish all ten templates.

Working agreement for Codex

- Read this file at the start of every session.
- Prefer small, reviewable diffs. Never commit directly to `main`.
- Run `pnpm typecheck && pnpm lint && pnpm test` before proposing any commit.
- Ask before adding dependencies or changing document schemas.
- Keep `packages/core` free of side effects and nondeterminism.
- When product direction is ambiguous, re-read Product principles and pick
  the warmer, more personal option.
- Codex docs, if needed: https://docs.Codex.com/en/docs/Codex/overview

Naming

The product is called ourspace (lowercase in the logo and copy). "Atrium" was
an earlier working title and is retired. A few texture seeds in the code still
use the string "atrium" (for example createRng("atrium-oak")); leave them,
because changing a seed changes how every room looks. The store also reads the
old "atrium-v1" localStorage key once to migrate early profiles.
Verify trademark and domain availability for "ourspace" before public launch.

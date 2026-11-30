import { useCallback, useEffect } from "react";
import {
  CRAFTS,
  neonAccent,
  worldTemplateOf,
  type ModuleDoc,
  type MusicModule,
  type TrackItem,
} from "@ourspace/core";
import { LazyAvatarStage as AvatarStage } from "../components/LazyAvatarStage";
import { usePublicProfile } from "../data/directory";
import { useNavigate } from "../navigation";
import { ShareLinkButton } from "../components/ShareLinkButton";
import { useDocumentTitle } from "../components/useDocumentTitle";
import { useApp } from "../store";
import { readableOn } from "../art/palette";
import { useArtPalette } from "../art/useArtPalette";
import { useBackdropPalette } from "../components/SoftBackdrop";
import { isImmersive, RoomHero, useProfileView } from "../profile/room/RoomHero";
import type { WorldExtra } from "../profile/worlds/places";
import { scrollToModule } from "../profile/room/scrollToModule";
import { SpaceReels } from "../reels/SpaceReels";

function favoriteTrack(modules: ModuleDoc[]): { track: TrackItem; module: MusicModule } | null {
  for (const module of modules) {
    if (module.kind !== "music" || !module.favoriteTrackId) continue;
    const track = module.tracks.find((item) => item.id === module.favoriteTrackId);
    if (track) return { track, module };
  }
  return null;
}

export function VisitorProfilePage({ username }: { username: string }) {
  const setScreen = useNavigate();
  const lookup = usePublicProfile(username);
  const hasOwnSpace = useApp((s) => Boolean(s.profile) && !s.signedOut);
  const following = useApp((s) => s.orbit.includes(username));
  const setFollowing = useApp((s) => s.setFollowing);
  const creator = lookup.status === "found" ? lookup.creator : null;
  const palette = useArtPalette(creator?.profile ?? null);
  useBackdropPalette(creator ? palette : null);
  const [view, setView, canRoom] = useProfileView();
  // Someone who arrived from a shared link has no orbit to return to yet.
  const leave = useCallback(
    () => setScreen(hasOwnSpace ? { name: "discovery", resume: true } : { name: "profile" }),
    [hasOwnSpace, setScreen],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") leave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave]);

  useDocumentTitle(creator ? `${creator.profile.name} (@${username}) · ourspace` : null);

  if (lookup.status === "loading") {
    return <div className="route-loading">finding @{username}…</div>;
  }
  if (!creator) {
    return (
      <div className="visitor-shell">
        <main className="visitor-profile visitor-missing">
          <section className="card">
            <div className="profile-kicker">nobody home at @{username}</div>
            <h1 className="display">Nobody lives here yet.</h1>
            <p>
              There is no space at @{username}. The link may have a typo, or this person changed
              their name.
            </p>
            <button type="button" className="btn primary" onClick={leave}>
              {hasOwnSpace ? "← Back to orbit" : "Make your own space ↗"}
            </button>
          </section>
        </main>
      </div>
    );
  }

  const profile = creator.profile;
  const favorite = favoriteTrack(profile.modules);
  const accent = palette.fromArt ? palette.accent : neonAccent(creator.planetAccent);
  const enterModule = (module: ModuleDoc) => {
    if (module.kind === "photos")
      setScreen({ name: "visitorGallery", username, moduleId: module.id });
    if (module.kind === "music") setScreen({ name: "visitorRave", username, moduleId: module.id });
  };
  const followButton = hasOwnSpace && (
    <button
      type="button"
      className={`btn ${following ? "ghost" : "primary"}${view === "room" ? " small" : ""}`}
      onClick={() => setFollowing(username, !following)}
    >
      {following ? "✓ In your orbit" : "+ Add to orbit"}
    </button>
  );

  const moduleBody = (module: ModuleDoc) => (
    <>
      {module.kind === "photos" && (
        <>
          <div className="photo-grid">
            {module.items.map((item) => (
              <figure key={item.id} className="photo">
                <img src={item.src} alt={item.caption ?? "artwork"} />
              </figure>
            ))}
          </div>
          <div className="module-actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => setScreen({ name: "visitorGallery", username, moduleId: module.id })}
            >
              Walk their gallery ↗
            </button>
          </div>
        </>
      )}
      {module.kind === "music" && (
        <>
          <ul className="tracks">
            {module.tracks.map((track, trackIndex) => (
              <li
                key={track.id}
                className={`track${track.id === module.favoriteTrackId ? " favorite" : ""}`}
              >
                <span className="track-n">{String(trackIndex + 1).padStart(2, "0")}</span>
                <span className="track-title">
                  {track.title}
                  {track.id === module.favoriteTrackId && <small>PROFILE SONG</small>}
                </span>
                <span className="track-missing">theirs to play</span>
              </li>
            ))}
          </ul>
          <div className="module-actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => setScreen({ name: "visitorRave", username, moduleId: module.id })}
            >
              Enter their sound room ↗
            </button>
          </div>
        </>
      )}
      {module.kind === "moodboard" && (
        <div className="mood-grid">
          {module.items.map((item) => (
            <div key={item.id} className={`mood mood-${item.kind}`}>
              {item.kind === "image" && (
                <img src={item.src} alt={`${profile.name}'s inspiration`} />
              )}
              {item.kind === "note" && <p>{item.text}</p>}
              {item.kind === "color" && (
                <div className="mood-color" style={{ background: item.value }}>
                  <code>{item.value}</code>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {module.kind === "text" && (
        <div className="text-module">
          {module.body.split("\n\n").map((paragraph, paragraphIndex) => (
            <p key={paragraphIndex}>{paragraph}</p>
          ))}
        </div>
      )}
    </>
  );

  const firstName = profile.name.split(/\s+/)[0] || profile.username;
  const extras: WorldExtra[] = [
    {
      id: "extra-about",
      kind: "about",
      at: "start",
      title: `Hi, I'm ${firstName}`,
      line: `@${profile.username}`,
      label: "WHO LIVES HERE",
      body: (
        <div className="world-about">
          <div className="world-about-avatar">
            <AvatarStage doc={profile.avatar} turntable />
          </div>
          <div className="craft-tags">
            {profile.crafts.map((craft) => (
              <span key={craft}>{CRAFTS.find((item) => item.id === craft)?.label ?? craft}</span>
            ))}
          </div>
          <p>{profile.about}</p>
          <div className="visitor-signal">◎ {creator.signal}</div>
          <div className="room-sheet-actions">
            {followButton}
            <ShareLinkButton username={username} name={profile.name} className="btn ghost" />
          </div>
        </div>
      ),
    },
    ...(favorite
      ? [
          {
            id: "extra-song",
            kind: "song" as const,
            at: "start" as const,
            title: favorite.track.title,
            line: "their song",
            label: "PLAYING IN THIS WORLD",
            body: (
              <div className="world-song">
                <p className="room-sheet-empty">A preview, no sound attached yet.</p>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() =>
                    setScreen({ name: "visitorRave", username, moduleId: favorite.module.id })
                  }
                >
                  Enter sound room ↗
                </button>
              </div>
            ),
          },
        ]
      : []),
    {
      id: "extra-orbit",
      kind: "orbit",
      at: "end",
      title: hasOwnSpace ? "Keep wandering" : "Make your own",
      line: hasOwnSpace ? "back to orbit" : "your own world",
      label: "WHERE TO NEXT",
      body: (
        <div>
          <p>You visited @{profile.username} without changing a thing.</p>
          <button type="button" className="btn primary" onClick={leave}>
            {hasOwnSpace ? "← Back to orbit" : "Make your own space ↗"}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div
      className="visitor-shell"
      style={{ ["--accent" as string]: accent, ["--on-accent" as string]: readableOn(accent) }}
    >
      <nav className="visitor-nav">
        <button type="button" className="visitor-back" onClick={leave}>
          {hasOwnSpace ? "← Back to orbit" : "← ourspace"}
        </button>
        <div className="visitor-location">
          <span /> you are visiting @{profile.username}
        </div>
        <button
          type="button"
          className="visitor-home"
          onClick={() => setScreen({ name: "profile" })}
        >
          {hasOwnSpace ? "my space ↗" : "make your own ↗"}
        </button>
      </nav>

      {view === "room" && (
        <RoomHero
          profile={profile}
          palette={palette}
          onEnter={enterModule}
          onRead={(module) => scrollToModule(module.id)}
          extras={extras}
          renderModule={moduleBody}
        >
          <div className="profile-kicker">
            the world of {/^[aeiou]/i.test(creator.vibe) ? "an" : "a"} {creator.vibe.toLowerCase()}
          </div>
          <h1 className="display">{profile.name}</h1>
          <div className="preview-crafts craft-tags">
            {profile.crafts.map((craft) => (
              <span key={craft}>{CRAFTS.find((item) => item.id === craft)?.label ?? craft}</span>
            ))}
          </div>
          {profile.about && <p className="about">{profile.about}</p>}
          <div className="room-tools">
            {followButton}
            <ShareLinkButton username={username} name={profile.name} className="btn small ghost" />
            <button type="button" className="btn small ghost" onClick={() => setView("read")}>
              ☰ Read view
            </button>
          </div>
        </RoomHero>
      )}

      <main
        className={`visitor-profile${view === "room" && isImmersive(worldTemplateOf(profile)) ? " beside-world" : ""}`}
      >
        {view === "read" && (
          <header className="visitor-hero card">
            <div
              className="visitor-planet-mark"
              style={{
                ["--planet" as string]: creator.planetColor,
                ["--planet-accent" as string]: creator.planetAccent,
              }}
            >
              <i />
              <span />
            </div>
            <div className="visitor-avatar">
              <AvatarStage doc={profile.avatar} turntable />
            </div>
            <div className="visitor-identity">
              <div className="profile-kicker">
                the world of {/^[aeiou]/i.test(creator.vibe) ? "an" : "a"}{" "}
                {creator.vibe.toLowerCase()}
              </div>
              <h1 className="display">{profile.name}</h1>
              <div className="username">@{profile.username}</div>
              <p>{profile.about}</p>
              <div className="preview-crafts">
                {profile.crafts.map((craft) => (
                  <span key={craft}>
                    {CRAFTS.find((item) => item.id === craft)?.label ?? craft}
                  </span>
                ))}
              </div>
              <div className="visitor-signal">◎ {creator.signal}</div>
            </div>
            <div className="visitor-actions">
              {followButton}
              <ShareLinkButton username={username} name={profile.name} />
              {canRoom && (
                <button type="button" className="btn ghost" onClick={() => setView("room")}>
                  ▦ Room view
                </button>
              )}
              <small>Read-only visit · their space stays theirs</small>
            </div>
          </header>
        )}

        {favorite && (
          <section className="visitor-soundbar card">
            <div className="soundtrack-disc">
              <i />
              <span>♪</span>
            </div>
            <div>
              <small>playing in this world</small>
              <strong>{favorite.track.title}</strong>
            </div>
            <span className="track-missing">a preview, no sound attached yet</span>
            <button
              type="button"
              className="btn tiny"
              onClick={() =>
                setScreen({ name: "visitorRave", username, moduleId: favorite.module.id })
              }
            >
              Enter sound room ↗
            </button>
          </section>
        )}

        <div className="visitor-module-count">
          <span>inside @{profile.username}</span>
          <b>
            {profile.modules.length} {profile.modules.length === 1 ? "thing" : "things"}
          </b>
        </div>
        {profile.modules.map((module, index) => (
          <section
            key={module.id}
            id={`module-${module.id}`}
            className={`card visitor-module module-${module.kind}`}
          >
            <div className="module-head">
              <div className="module-title-wrap">
                <span className="module-index">{String(index + 1).padStart(2, "0")}</span>
                <h2 className="module-title">{module.title}</h2>
                <span className="module-kind">
                  {module.kind === "music" ? "SOUND ROOM" : module.kind.toUpperCase()}
                </span>
              </div>
            </div>
            {moduleBody(module)}
          </section>
        ))}

        <SpaceReels username={profile.username} />

        <footer className="visitor-footer">
          <button type="button" onClick={leave}>
            {hasOwnSpace ? "← keep wandering" : "← make a space of your own"}
          </button>
          <span>you visited @{profile.username} without changing a thing</span>
        </footer>
      </main>
    </div>
  );
}

import { useState, useSyncExternalStore } from "react";
import {
  CRAFTS,
  worldTemplateOf,
  type ModuleDoc,
  type ModuleKind,
  type MusicModule,
  type TrackItem,
} from "@ourspace/core";
import { makeId } from "../ids";
import { getStorageFailed, subscribeStorageHealth, useApp } from "../store";
import { LazyAvatarStage as AvatarStage } from "../components/LazyAvatarStage";
import { ShareLinkButton } from "../components/ShareLinkButton";
import { AvatarBuilder } from "../onboarding/AvatarBuilder";
import { MoodboardView, MusicView, PhotosView, TextView } from "./moduleViews";
import { goTo, useNavigate, withTransition } from "../navigation";
import { cloudEnabled } from "../backend/client";
import { readableOn } from "../art/palette";
import { useArtPalette } from "../art/useArtPalette";
import { useBackdropPalette } from "../components/SoftBackdrop";
import { isImmersive, RoomHero, useProfileView } from "./room/RoomHero";
import type { WorldExtra } from "./worlds/places";
import { scrollToModule } from "./room/scrollToModule";
import { WorldPicker } from "./worlds/WorldPicker";
import { SpaceReels } from "../reels/SpaceReels";
import { WORLD_COLUMN } from "../backend/profiles";
import { signOut as cloudSignOut, useSession, type SyncStatus } from "../backend/session";

interface AddableModule {
  kind: ModuleKind;
  title: string;
  label: string;
  mark: string;
}

const ADDABLE: AddableModule[] = [
  { kind: "photos", title: "Images", label: "Image room", mark: "IMG" },
  { kind: "music", title: "Sounds", label: "Sounds", mark: "SND" },
  { kind: "music", title: "Sound moodboard", label: "Sound moodboard", mark: "MIX" },
  { kind: "moodboard", title: "Moodboard", label: "Moodboard", mark: "PIN" },
  { kind: "text", title: "Writing", label: "Writing", mark: "TXT" },
];

function blankModule(spec: AddableModule): ModuleDoc {
  const id = makeId();
  switch (spec.kind) {
    case "photos":
      return { id, kind: spec.kind, title: spec.title, items: [] };
    case "music":
      return { id, kind: spec.kind, title: spec.title, tracks: [] };
    case "moodboard":
      return { id, kind: spec.kind, title: spec.title, items: [] };
    case "text":
      return { id, kind: spec.kind, title: spec.title, body: "" };
  }
}

function ModuleBody({ module, editing }: { module: ModuleDoc; editing: boolean }) {
  switch (module.kind) {
    case "photos":
      return <PhotosView module={module} editing={editing} />;
    case "music":
      return <MusicView module={module} editing={editing} />;
    case "moodboard":
      return <MoodboardView module={module} editing={editing} />;
    case "text":
      return <TextView module={module} editing={editing} />;
  }
}

function findFavorite(modules: ModuleDoc[]): { track: TrackItem; module: MusicModule } | null {
  for (const module of modules) {
    if (module.kind !== "music" || !module.favoriteTrackId) continue;
    const track = module.tracks.find((candidate) => candidate.id === module.favoriteTrackId);
    if (track) return { track, module };
  }
  return null;
}

const SYNC_LABEL: Record<SyncStatus, string> = {
  idle: "online",
  saving: "saving…",
  saved: "saved",
  offline: "offline, will retry",
  conflict: "saved",
  usernameTaken: "not saved",
  invalid: "not saved",
};

const SYNC_ALERT: Partial<Record<SyncStatus, string>> = {
  offline:
    "⚠ Can't reach ourspace right now. Your changes are kept here and will save when you're back online.",
  conflict: "↻ This space was changed on another device, so we loaded that newer version.",
  invalid: "⚠ This change couldn't be saved: it may be too large. Try removing something.",
};

export function ProfilePage() {
  const profile = useApp((s) => s.profile);
  const updateProfile = useApp((s) => s.updateProfile);
  const updateAvatar = useApp((s) => s.updateAvatar);
  const updateModule = useApp((s) => s.updateModule);
  const addModule = useApp((s) => s.addModule);
  const removeModule = useApp((s) => s.removeModule);
  const moveModule = useApp((s) => s.moveModule);
  const signOut = useApp((s) => s.signOut);
  const hasCircleAnswers = useApp((s) => s.circleAnswers !== null);
  const setScreen = useNavigate();

  const [editing, setEditing] = useState(false);
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState<string | null>(null);
  const storageFull = useSyncExternalStore(subscribeStorageHealth, getStorageFailed);
  const sync = useSession((s) => s.sync);
  const logOut = () => (cloudEnabled ? void cloudSignOut() : withTransition(signOut));
  const palette = useArtPalette(profile);
  useBackdropPalette(palette);
  const [view, setView, canRoom] = useProfileView();

  if (!profile) return null;
  const accent = palette.accent;
  const showRoom = view === "room" && !editing;
  // Full-screen worlds hold the whole page inside them; the page below steps aside.
  const immersive = showRoom && isImmersive(worldTemplateOf(profile));
  const enterModule = (module: ModuleDoc) => {
    if (module.kind === "photos") setScreen({ name: "gallery", moduleId: module.id });
    if (module.kind === "music") setScreen({ name: "rave", moduleId: module.id });
  };
  const favorite = findFavorite(profile.modules);
  const craftLabels = profile.crafts
    .map((id) => CRAFTS.find((craft) => craft.id === id)?.label)
    .filter((label): label is string => Boolean(label));

  const removeWithConfirm = (module: ModuleDoc) => {
    const hasContent =
      (module.kind === "photos" && module.items.length > 0) ||
      (module.kind === "music" && module.tracks.length > 0) ||
      (module.kind === "moodboard" && module.items.length > 0) ||
      (module.kind === "text" && module.body.trim() !== "");
    if (hasContent && confirmingRemove !== module.id) {
      setConfirmingRemove(module.id);
      return;
    }
    if (module.kind === "music") {
      for (const track of module.tracks) {
        if (track.src?.startsWith("blob:")) URL.revokeObjectURL(track.src);
      }
    }
    setConfirmingRemove(null);
    removeModule(module.id);
  };

  const launchIntoOrbit = () => goTo({ name: "discovery" }, "orbit");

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
          {craftLabels.length > 0 && (
            <div className="craft-tags">
              {craftLabels.map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>
          )}
          <p>{profile.about || "This space is still introducing itself."}</p>
          <small>ourspace.com/@{profile.username}</small>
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
            line: "my song",
            label: "PLAYING IN THIS WORLD",
            body: (
              <div className="world-song">
                {favorite.track.src ? (
                  <audio
                    key={favorite.track.id}
                    src={favorite.track.src}
                    controls
                    preload="metadata"
                  />
                ) : (
                  <p className="room-sheet-empty">No sound yet: re-add the audio file to play.</p>
                )}
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => setScreen({ name: "rave", moduleId: favorite.module.id })}
                >
                  Enter sound room ↗
                </button>
              </div>
            ),
          },
        ]
      : []),
    {
      id: "extra-circles",
      kind: "circles",
      at: "end",
      title: hasCircleAnswers ? "My circle" : "People nearby",
      line: "a small circle",
      label: "PEOPLE NEAR YOU",
      body: (
        <div>
          <p>
            Six quick questions, then a few people close to you who like the same things, a time
            you're all free and a first thing to do together.
          </p>
          <button type="button" className="btn primary" onClick={() => goTo({ name: "circles" })}>
            {hasCircleAnswers ? "See my circle" : "Find my circle"} →
          </button>
        </div>
      ),
    },
    {
      id: "extra-orbit",
      kind: "orbit",
      at: "end",
      title: "The ship",
      line: "launch into orbit",
      label: "THE SHIP IS READY",
      body: (
        <div>
          <p>
            Hop off your page and fly through other people’s worlds: friends, kindred spirits,
            complete opposites, or whoever the universe sends.
          </p>
          <button type="button" className="btn primary" onClick={launchIntoOrbit}>
            Launch into orbit ↗
          </button>
        </div>
      ),
    },
  ];

  return (
    <div
      className="profile-shell"
      style={{ ["--accent" as string]: accent, ["--on-accent" as string]: readableOn(accent) }}
    >
      <nav className="site-nav profile-nav">
        <button
          className="wordmark wordmark-button"
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          our<span>space</span>
          <i>★</i>
        </button>
        <div className="profile-nav-actions">
          <span className="nav-status">
            <span /> @{profile.username} {cloudEnabled ? SYNC_LABEL[sync] : "at home"}
          </span>
          <button type="button" className="nav-link" onClick={() => goTo({ name: "reels" })}>
            watch
          </button>
          <button type="button" className="nav-link" onClick={logOut}>
            log out ↗
          </button>
        </div>
      </nav>

      {showRoom && (
        <RoomHero
          profile={profile}
          palette={palette}
          onEnter={enterModule}
          onRead={(module) => scrollToModule(module.id)}
          extras={extras}
          renderModule={(module) => <ModuleBody module={module} editing={false} />}
        >
          <div className="profile-kicker">welcome to @{profile.username}</div>
          <h1 className="display">{profile.name}</h1>
          {craftLabels.length > 0 && (
            <div className="craft-tags">
              {craftLabels.map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>
          )}
          {profile.about && <p className="about">{profile.about}</p>}
          <div className="room-tools">
            <button
              type="button"
              className="btn small primary"
              onClick={() => withTransition(() => setEditing(true))}
            >
              ✎ Edit space
            </button>
            {cloudEnabled && (
              <ShareLinkButton
                username={profile.username}
                name={profile.name}
                className="btn small ghost"
              />
            )}
            <button
              type="button"
              className="btn small ghost"
              onClick={() =>
                withTransition(() => {
                  setEditing(true);
                  requestAnimationFrame(() =>
                    document.getElementById("world-picker")?.scrollIntoView({ block: "center" }),
                  );
                })
              }
            >
              ◍ Change world
            </button>
            <button type="button" className="btn small ghost" onClick={() => setView("read")}>
              ☰ Read view
            </button>
          </div>
        </RoomHero>
      )}

      <main className={`profile${immersive ? " beside-world" : ""}`}>
        {cloudEnabled && SYNC_ALERT[sync] && (
          <div className="storage-banner" role="alert">
            {SYNC_ALERT[sync]}
          </div>
        )}
        {storageFull && !cloudEnabled && (
          <div className="storage-banner" role="alert">
            ⚠ Browser storage is full, so new changes are not being saved. Remove some images to
            keep your page safe.
          </div>
        )}

        {!showRoom && (
          <header className="profile-header card">
            <div className="profile-avatar">
              <AvatarStage doc={profile.avatar} turntable={!editingAvatar} />
            </div>
            <div className="profile-id">
              <div className="profile-kicker">welcome to @{profile.username}</div>
              <h1 className="display">{profile.name}</h1>
              <div className="username">ourspace.com/@{profile.username}</div>
              {craftLabels.length > 0 && (
                <div className="craft-tags">
                  {craftLabels.map((label) => (
                    <span key={label}>{label}</span>
                  ))}
                </div>
              )}
              {editing ? (
                <textarea
                  className="about-input"
                  value={profile.about}
                  rows={4}
                  onChange={(e) => updateProfile({ about: e.target.value })}
                  placeholder="About you…"
                />
              ) : profile.about ? (
                <p className="about">{profile.about}</p>
              ) : (
                <p className="empty-hint">This space is still introducing itself.</p>
              )}
            </div>
            <div className="profile-tools">
              <button
                type="button"
                className="btn small primary"
                onClick={() =>
                  withTransition(() => setEditing(!editing), editing ? "back" : "fade")
                }
              >
                {editing ? "✓ Publish changes" : "✎ Edit space"}
              </button>
              {cloudEnabled && !editing && (
                <ShareLinkButton
                  username={profile.username}
                  name={profile.name}
                  className="btn small ghost"
                />
              )}
              {canRoom && !editing && (
                <button type="button" className="btn small ghost" onClick={() => setView("room")}>
                  ▦ Room view
                </button>
              )}
              {editing && (
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => setEditingAvatar(!editingAvatar)}
                >
                  {editingAvatar ? "Done with avatar" : "Edit avatar"}
                </button>
              )}
            </div>
            <span className="profile-sticker">
              WELCOME
              <br />2 MY
              <br />
              WORLD
            </span>
          </header>
        )}

        {editing && (
          <WorldPicker
            profile={profile}
            onChoose={(template) => updateProfile({ world: { template } })}
            note={
              cloudEnabled && !WORLD_COLUMN
                ? "For now your world is saved on this device only. Visitors still see your room until worlds go live."
                : "You'll see it when you publish your changes."
            }
          />
        )}

        <section className="orbit-launch-card card">
          <div className="launch-orbit-visual" aria-hidden="true">
            <i />
            <span>★</span>
            <b>⌁</b>
          </div>
          <div className="launch-orbit-copy">
            <span className="module-code">the ship is ready</span>
            <h2>Leave your page. Find a person.</h2>
            <p>
              Hop off your page and fly through other people’s worlds: friends, kindred spirits,
              complete opposites, or whoever the universe sends.
            </p>
          </div>
          <button
            type="button"
            className="btn primary launch-orbit-button"
            onClick={launchIntoOrbit}
          >
            Launch into orbit ↗
          </button>
          <small className="launch-orbit-hint">one long flight, no waiting rooms</small>
        </section>

        <section className="circles-invite card">
          <div>
            <span className="module-code">people near you</span>
            <h2>{hasCircleAnswers ? "Your circle is waiting." : "Find a small circle nearby."}</h2>
            <p>
              Six quick questions, then a few people close to you who like the same things, a time
              you're all free and a first thing to do together.
            </p>
          </div>
          <button type="button" className="btn primary" onClick={() => goTo({ name: "circles" })}>
            {hasCircleAnswers ? "See my circle" : "Find my circle"} →
          </button>
        </section>

        {favorite && (
          <section className={`profile-soundtrack card${favorite.track.src ? " has-sound" : ""}`}>
            <div className="soundtrack-disc">
              <i />
              <span>♪</span>
            </div>
            <div className="soundtrack-copy">
              <span>your song</span>
              <strong>{favorite.track.title}</strong>
              <small>selected by @{profile.username}</small>
            </div>
            {favorite.track.src ? (
              <audio
                key={favorite.track.id}
                src={favorite.track.src}
                controls
                autoPlay
                loop
                preload="metadata"
              />
            ) : (
              <div className="signal-missing">
                no sound yet
                <br />
                <small>re-add the audio file to play</small>
              </div>
            )}
            <button
              type="button"
              className="btn tiny"
              onClick={() => setScreen({ name: "rave", moduleId: favorite.module.id })}
            >
              Enter sound room ↗
            </button>
          </section>
        )}

        {editing && editingAvatar && (
          <section
            className="card builder-card"
            ref={(node) => node?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <div className="module-code">avatar workshop</div>
            <AvatarBuilder value={profile.avatar} onChange={updateAvatar} />
          </section>
        )}

        <div className="module-stack-label">
          <span>what lives here</span>
          <b>
            {profile.modules.length} {profile.modules.length === 1 ? "thing" : "things"}
          </b>
        </div>
        {profile.modules.map((module, index) => (
          <section
            key={module.id}
            id={`module-${module.id}`}
            className={`card module module-${module.kind}`}
          >
            <div className="module-head">
              <div className="module-title-wrap">
                <span className="module-index">{String(index + 1).padStart(2, "0")}</span>
                {editing ? (
                  <input
                    className="module-title-input"
                    value={module.title}
                    onChange={(e) => updateModule({ ...module, title: e.target.value })}
                  />
                ) : (
                  <h2 className="module-title">{module.title}</h2>
                )}
                <span className="module-kind">
                  {module.kind === "music" ? "SOUND ROOM" : module.kind.toUpperCase()}
                </span>
              </div>
              {editing && (
                <div className="module-tools">
                  <button
                    type="button"
                    className="btn tiny"
                    disabled={index === 0}
                    onClick={() => moveModule(module.id, -1)}
                    aria-label="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn tiny"
                    disabled={index === profile.modules.length - 1}
                    onClick={() => moveModule(module.id, 1)}
                    aria-label="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={`btn tiny danger${confirmingRemove === module.id ? " confirming" : ""}`}
                    onClick={() => removeWithConfirm(module)}
                    aria-label="Remove module"
                  >
                    {confirmingRemove === module.id ? "remove?" : "×"}
                  </button>
                </div>
              )}
            </div>
            <ModuleBody module={module} editing={editing} />
          </section>
        ))}

        {editing && (
          <section className="card add-module">
            <div>
              <span className="builder-label">add something new</span>
              <p>Another corner for your work. You can always take it down again.</p>
            </div>
            <div className="module-actions">
              {ADDABLE.map((item) => (
                <button
                  key={`${item.kind}-${item.title}`}
                  type="button"
                  className="add-module-button"
                  onClick={() => addModule(blankModule(item))}
                >
                  <b>{item.mark}</b>
                  <span>+ {item.label}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {!editing && <SpaceReels username={profile.username} own />}

        <footer className="profile-footer">
          <span>ourspace, forever</span>
          <span>made by hand for people who make things</span>
        </footer>
      </main>
    </div>
  );
}

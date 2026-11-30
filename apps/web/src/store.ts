import { create } from "zustand";
import { persist, type StateStorage, createJSONStorage } from "zustand/middleware";
import { DEFAULT_ORBIT } from "./discovery/catalog";
import { isPublicScreen } from "./routes";
import type {
  AvatarDoc,
  CircleAnswers,
  ModuleDoc,
  MoodItem,
  PhotoItem,
  ProfileDoc,
} from "@ourspace/core";
import { DEFAULT_ROUND_SIZE } from "@ourspace/core";
import { replaceSrcs } from "./backend/mediaRefs";

export type Screen =
  | { name: "profile" }
  | { name: "gallery"; moduleId: string }
  | { name: "rave"; moduleId: string }
  | { name: "discovery"; resume?: boolean }
  | { name: "circles" }
  | { name: "visitor"; username: string }
  | { name: "visitorGallery"; username: string; moduleId: string }
  | { name: "visitorRave"; username: string; moduleId: string }
  | { name: "reels"; topic?: string };

/** A saved video: enough to show it again without asking the server. */
export interface SavedReel {
  id: string;
  ownerId: string | null;
  username: string;
  name: string;
  topic: string;
  title: string;
  note: string;
  src: string;
  path: string;
  youtubeId: string | null;
  credit: string;
  durationSeconds: number | null;
  createdAt: string;
}

export type DiscoveryMode = "all" | "friends" | "similar" | "opposite" | "random" | "new";

interface DiscoveryNavState {
  mode: DiscoveryMode;
  query: string;
  selectedId: string;
  randomSeed: number;
}

/* ------------------------------------------------------------------ */
/* Persistence plumbing.                                               */
/*                                                                     */
/* localStorage writes are debounced (typing must not re-serialize a   */
/* multi-megabyte profile per keystroke), guarded against quota        */
/* overflow (the UI shows a banner instead of silently losing data),   */
/* and disabled entirely in demo mode so ?demo=1 can never become the  */
/* browser's permanent profile.                                        */
/* ------------------------------------------------------------------ */

let writesEnabled = true;

/** Demo mode calls this before seeding — demo data must never persist. */
export function disableStorageWrites(): void {
  writesEnabled = false;
}

let storageFailed = false;
const storageSubscribers = new Set<() => void>();

function setStorageFailed(failed: boolean): void {
  if (failed !== storageFailed) {
    storageFailed = failed;
    for (const cb of storageSubscribers) cb();
  }
}

/** For useSyncExternalStore: has the last save failed (storage full)? */
export function subscribeStorageHealth(cb: () => void): () => void {
  storageSubscribers.add(cb);
  return () => storageSubscribers.delete(cb);
}
export function getStorageFailed(): boolean {
  return storageFailed;
}

const WRITE_DEBOUNCE_MS = 400;
let pendingWrite: { name: string; value: string } | null = null;
let writeTimer: number | undefined;

function flushWrite(): void {
  if (!pendingWrite) return;
  const { name, value } = pendingWrite;
  pendingWrite = null;
  try {
    window.localStorage.setItem(name, value);
    setStorageFailed(false);
  } catch {
    // QuotaExceededError (or private-mode weirdness): keep the app running
    // from memory and tell the user their page is no longer being saved.
    setStorageFailed(true);
  }
}

window.addEventListener("beforeunload", flushWrite);

const guardedStorage: StateStorage = {
  getItem: (name) =>
    window.localStorage.getItem(name) ??
    (name === "ourspace-v1" ? window.localStorage.getItem("atrium-v1") : null),
  setItem: (name, value) => {
    if (!writesEnabled) return;
    pendingWrite = { name, value };
    window.clearTimeout(writeTimer);
    writeTimer = window.setTimeout(flushWrite, WRITE_DEBOUNCE_MS);
  },
  removeItem: (name) => window.localStorage.removeItem(name),
};

/** Session-only blob: URLs (audio uploads) must not be persisted — a dead
 * blob string would defeat the "re-add it" fallback after reload. */
function stripSessionUrls(profile: ProfileDoc): ProfileDoc {
  return {
    ...profile,
    modules: profile.modules.map((m) =>
      m.kind === "music"
        ? {
            ...m,
            tracks: m.tracks.map(({ src, ...track }) =>
              src !== undefined && !src.startsWith("blob:") ? { ...track, src } : track,
            ),
          }
        : m,
    ),
  };
}

/* ------------------------------------------------------------------ */

interface AppState {
  /** null until onboarding finishes — App shows the account gateway while null. */
  profile: ProfileDoc | null;
  /** Offline mode only: the local "logged out" state. Cloud mode uses the auth session. */
  signedOut: boolean;
  /**
   * Cloud mode: the account this cached profile belongs to. Absent on a
   * profile made before accounts existed (offered for import on sign-in).
   */
  ownerId?: string;
  screen: Screen;
  /** Session-only browsing context, preserved while moving through other people's spaces. */
  discovery: DiscoveryNavState;
  /** Usernames in your orbit (people you follow). Saved locally until the
   * accounts backend stores follows; see data/directory.ts. */
  orbit: string[];
  /** Reel topics this viewer chose to keep as tabs, in their order. */
  reelTabs: string[];
  setReelTab: (topic: string, kept: boolean) => void;
  /** Videos this viewer saved. Kept on this device for now. */
  savedReels: SavedReel[];
  setReelSaved: (reel: SavedReel, saved: boolean) => void;
  /** How many videos the viewer wants per round on Watch. */
  reelRound: number;
  setReelRound: (size: number) => void;
  setFollowing: (username: string, following: boolean) => void;
  /** Friend-matching taps. Kept on this device for now (see circles/README). */
  circleAnswers: CircleAnswers | null;
  /** Private "meet again?" answers for this round, keyed by circle member id. */
  circleVotes: Record<string, boolean>;
  /** Answers from earlier rounds. They shape the next circles, never the current one. */
  circlePastVotes: Record<string, boolean>;
  /** Which matching round this person is on; a new round reshuffles circles. */
  circleRound: number;
  setCircleAnswers: (answers: CircleAnswers | null) => void;
  voteMeetAgain: (memberId: string, again: boolean | null) => void;
  nextCircleRound: () => void;
  setScreen: (screen: Screen) => void;
  updateDiscovery: (patch: Partial<DiscoveryNavState>) => void;
  signIn: () => void;
  signOut: () => void;
  createProfile: (profile: ProfileDoc) => void;
  updateProfile: (patch: Partial<Omit<ProfileDoc, "modules" | "avatar">>) => void;
  updateAvatar: (avatar: AvatarDoc) => void;
  addModule: (module: ModuleDoc) => void;
  updateModule: (module: ModuleDoc) => void;
  removeModule: (id: string) => void;
  moveModule: (id: string, direction: -1 | 1) => void;
  /** Append against *current* state — async file ingestion must not write
   * back a stale render-time snapshot of the module. */
  appendPhotos: (moduleId: string, items: PhotoItem[]) => void;
  appendMoodItems: (moduleId: string, items: MoodItem[]) => void;
  /** Cloud mode: point uploaded media at its storage URL (against current state). */
  replaceMedia: (replacements: ReadonlyMap<string, string>) => void;
  /** Cloud mode: show this account's profile (or none yet). */
  adoptProfile: (profile: ProfileDoc | null, ownerId: string | undefined) => void;
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      profile: null,
      signedOut: false,
      screen: { name: "profile" },
      discovery: {
        mode: "all",
        query: "",
        selectedId: "mara-vale",
        randomSeed: 0,
      },
      orbit: DEFAULT_ORBIT,
      savedReels: [],
      setReelSaved: (reel, saved) =>
        set((s) => {
          const without = s.savedReels.filter((r) => r.id !== reel.id);
          return { savedReels: saved ? [reel, ...without] : without };
        }),
      reelRound: DEFAULT_ROUND_SIZE,
      setReelRound: (reelRound) => set({ reelRound }),
      reelTabs: [],
      setReelTab: (topic, kept) =>
        set((s) => {
          if (kept === s.reelTabs.includes(topic)) return s;
          return {
            reelTabs: kept ? [...s.reelTabs, topic] : s.reelTabs.filter((t) => t !== topic),
          };
        }),
      setFollowing: (username, following) =>
        set((s) => {
          const without = s.orbit.filter((name) => name !== username);
          return { orbit: following ? [...without, username] : without };
        }),
      circleAnswers: null,
      circleVotes: {},
      circlePastVotes: {},
      circleRound: 1,
      setCircleAnswers: (circleAnswers) =>
        set(
          circleAnswers
            ? { circleAnswers }
            : { circleAnswers, circleVotes: {}, circlePastVotes: {}, circleRound: 1 },
        ),
      voteMeetAgain: (memberId, again) =>
        set((s) => {
          const circleVotes = { ...s.circleVotes };
          if (again === null) delete circleVotes[memberId];
          else circleVotes[memberId] = again;
          return { circleVotes };
        }),
      nextCircleRound: () =>
        set((s) => ({
          circleRound: s.circleRound + 1,
          circlePastVotes: { ...s.circlePastVotes, ...s.circleVotes },
          circleVotes: {},
        })),
      setScreen: (screen) => set({ screen }),
      updateDiscovery: (patch) => set((state) => ({ discovery: { ...state.discovery, ...patch } })),
      signIn: () => set({ signedOut: false, screen: { name: "profile" } }),
      signOut: () => set({ signedOut: true, screen: { name: "profile" } }),
      createProfile: (profile) => set({ profile, signedOut: false, screen: { name: "profile" } }),
      replaceMedia: (replacements) =>
        set((s) => (s.profile ? { profile: replaceSrcs(s.profile, replacements) } : s)),
      adoptProfile: (profile, ownerId) =>
        set((s) => ({
          profile,
          ownerId,
          signedOut: false,
          // An account loading in the background must not pull someone out of
          // a space they opened from a shared link (unless it is their own).
          screen:
            (isPublicScreen(s.screen) && s.screen.username !== profile?.username) ||
            s.screen.name === "reels"
              ? s.screen
              : { name: "profile" },
        })),
      updateProfile: (patch) =>
        set((s) => (s.profile ? { profile: { ...s.profile, ...patch } } : s)),
      updateAvatar: (avatar) => set((s) => (s.profile ? { profile: { ...s.profile, avatar } } : s)),
      addModule: (module) =>
        set((s) =>
          s.profile ? { profile: { ...s.profile, modules: [...s.profile.modules, module] } } : s,
        ),
      updateModule: (module) =>
        set((s) =>
          s.profile
            ? {
                profile: {
                  ...s.profile,
                  modules: s.profile.modules.map((m) => (m.id === module.id ? module : m)),
                },
              }
            : s,
        ),
      removeModule: (id) =>
        set((s) =>
          s.profile
            ? { profile: { ...s.profile, modules: s.profile.modules.filter((m) => m.id !== id) } }
            : s,
        ),
      moveModule: (id, direction) =>
        set((s) => {
          if (!s.profile) return s;
          const modules = [...s.profile.modules];
          const from = modules.findIndex((m) => m.id === id);
          const to = from + direction;
          if (from < 0 || to < 0 || to >= modules.length) return s;
          const [moved] = modules.splice(from, 1);
          modules.splice(to, 0, moved as ModuleDoc);
          return { profile: { ...s.profile, modules } };
        }),
      appendPhotos: (moduleId, items) =>
        set((s) =>
          s.profile
            ? {
                profile: {
                  ...s.profile,
                  modules: s.profile.modules.map((m) =>
                    m.id === moduleId && m.kind === "photos"
                      ? { ...m, items: [...m.items, ...items] }
                      : m,
                  ),
                },
              }
            : s,
        ),
      appendMoodItems: (moduleId, items) =>
        set((s) =>
          s.profile
            ? {
                profile: {
                  ...s.profile,
                  modules: s.profile.modules.map((m) =>
                    m.id === moduleId && m.kind === "moodboard"
                      ? { ...m, items: [...m.items, ...items] }
                      : m,
                  ),
                },
              }
            : s,
        ),
    }),
    {
      // getItem reads the legacy key once so existing local profiles survive the rename.
      name: "ourspace-v1",
      storage: createJSONStorage(() => guardedStorage),
      partialize: (s) => ({
        profile: s.profile ? stripSessionUrls(s.profile) : null,
        signedOut: s.signedOut,
        orbit: s.orbit,
        reelTabs: s.reelTabs,
        // Session blob videos can't be replayed after a reload, so don't keep them.
        savedReels: s.savedReels.filter((r) => !r.src.startsWith("blob:")),
        reelRound: s.reelRound,
        ownerId: s.ownerId,
        circleAnswers: s.circleAnswers,
        circleVotes: s.circleVotes,
        circlePastVotes: s.circlePastVotes,
        circleRound: s.circleRound,
      }),
    },
  ),
);

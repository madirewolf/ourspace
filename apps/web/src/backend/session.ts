import { create } from "zustand";
import type { ProfileDoc } from "@ourspace/core";
import { useApp } from "../store";
import { supabase } from "./client";
import { deleteMedia, uploadMedia } from "./media";
import { inlineSrcs, removedSrcs } from "./mediaRefs";
import { clearOrbitAccount, syncOrbit } from "./follows";
import {
  fetchOwnProfile,
  insertProfile,
  InvalidProfileError,
  setDiscoverable as saveDiscoverable,
  updateProfile,
  UsernameTakenError,
} from "./profiles";

/**
 * Cloud session: who is signed in, and keeping their profile in step with
 * the database. Only active when `supabase` is configured; offline mode
 * never touches this module's state.
 *
 * Saving model: edits land in the local zustand store first (instant UI,
 * cached in localStorage), then a debounced save uploads any media still
 * held in the browser and writes the profile row. Each save names the
 * updated_at it last saw, so a stale device cannot overwrite newer work
 * from another device; it reloads instead.
 */

export type SyncStatus =
  "idle" | "saving" | "saved" | "offline" | "conflict" | "usernameTaken" | "invalid";

interface SessionState {
  status: "loading" | "signedOut" | "signedIn";
  userId: string | null;
  email: string | null;
  /** Whether this account has a profile row: unknown until fetched. */
  remote: "unknown" | "loading" | "found" | "missing" | "error";
  sync: SyncStatus;
  /** Whether this account is listed in discovery; null until known. */
  discoverable: boolean | null;
}

export const useSession = create<SessionState>()(() => ({
  status: supabase ? "loading" : "signedOut",
  userId: null,
  email: null,
  remote: "unknown",
  sync: "idle",
  discoverable: null,
}));

const SAVE_DEBOUNCE_MS = 1000;
const RETRY_MS = 5000;
const LOCAL_BACKUP_KEY = "ourspace-local-backup";

/** The last version this device knows the server holds. */
let baseline: { doc: ProfileDoc; updatedAt: string } | null = null;
let saveTimer: number | undefined;
let saving: Promise<void> | null = null;
/** Inline src -> uploaded URL, so a retried save never uploads twice. */
const uploaded = new Map<string, string>();

function setSync(sync: SyncStatus) {
  if (useSession.getState().sync !== sync) useSession.setState({ sync });
}

/* ---------------------------------------------------------------- loading */

function backupLegacyProfile(profile: ProfileDoc) {
  try {
    window.localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(profile));
  } catch {
    // Best effort: the import prompt is the main path for legacy profiles.
  }
}

async function loadAccount(userId: string) {
  useSession.setState({ remote: "loading" });
  try {
    const remote = await fetchOwnProfile(userId);
    const app = useApp.getState();
    if (remote) {
      if (app.profile && app.ownerId === undefined) backupLegacyProfile(app.profile);
      baseline = remote;
      useApp.getState().adoptProfile(remote.doc, userId);
      useSession.setState({ remote: "found", sync: "saved", discoverable: remote.discoverable });
      startOrbitSync(userId);
      return;
    }
    baseline = null;
    if (app.profile && app.ownerId !== undefined && app.ownerId !== userId) {
      // Someone else's cached space on a shared browser: never show it.
      useApp.getState().adoptProfile(null, undefined);
    }
    useSession.setState({ remote: "missing" });
    // A profile made on this device before its first save reached the
    // server: finish that save now.
    if (useApp.getState().profile && useApp.getState().ownerId === userId) scheduleSave(0);
  } catch {
    useSession.setState({ remote: "error" });
    window.setTimeout(() => {
      if (useSession.getState().userId === userId) void loadAccount(userId);
    }, RETRY_MS);
  }
}

/** Pull newer work saved from another device, unless we have edits pending. */
async function refreshFromServer() {
  const { userId, remote } = useSession.getState();
  if (!userId || remote !== "found" || saveTimer !== undefined || saving || !baseline) return;
  try {
    const latest = await fetchOwnProfile(userId);
    if (!latest || latest.updatedAt === baseline.updatedAt) return;
    if (saveTimer !== undefined || saving) return; // an edit started meanwhile
    baseline = latest;
    useApp.setState({ profile: latest.doc });
  } catch {
    // Offline: try again next time the tab is shown.
  }
}

/** Move follows to the server; retried quietly while offline. */
function startOrbitSync(userId: string) {
  syncOrbit(userId).catch(() => {
    window.setTimeout(() => {
      if (useSession.getState().userId === userId) startOrbitSync(userId);
    }, RETRY_MS);
  });
}

/** Show or hide your space in discovery (it stays reachable by link). */
export async function setDiscoverable(discoverable: boolean): Promise<void> {
  const { userId, remote, discoverable: before } = useSession.getState();
  if (!userId || remote !== "found") return;
  useSession.setState({ discoverable });
  try {
    await saveDiscoverable(userId, discoverable);
  } catch (error) {
    useSession.setState({ discoverable: before });
    throw error;
  }
}

/* ----------------------------------------------------------------- saving */

export function scheduleSave(delay = SAVE_DEBOUNCE_MS) {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = undefined;
    void runSave();
  }, delay);
}

async function uploadInline(userId: string, profile: ProfileDoc) {
  const pending = inlineSrcs(profile).filter((src) => !uploaded.has(src));
  for (const src of pending) {
    const blob = await (await fetch(src)).blob();
    uploaded.set(src, await uploadMedia(userId, blob));
  }
  const replacements = new Map(
    inlineSrcs(profile).flatMap((src) => {
      const url = uploaded.get(src);
      return url ? [[src, url] as const] : [];
    }),
  );
  if (replacements.size > 0) {
    useApp.getState().replaceMedia(replacements);
    for (const src of replacements.keys()) {
      if (src.startsWith("blob:")) URL.revokeObjectURL(src);
    }
  }
}

async function saveOnce() {
  const { userId } = useSession.getState();
  const { profile, ownerId } = useApp.getState();
  if (!userId || !profile || ownerId !== userId) return;

  setSync("saving");
  await uploadInline(userId, profile);

  // Media added while uploading gets its own save; never write inline data.
  const doc = useApp.getState().profile;
  if (!doc) return;
  if (baseline && doc === baseline.doc) {
    setSync("saved");
    return;
  }
  if (inlineSrcs(doc).length > 0) {
    scheduleSave(0);
    return;
  }

  if (!baseline) {
    const updatedAt = await insertProfile(userId, doc);
    baseline = { doc, updatedAt };
    // New rows start discoverable (database default).
    useSession.setState({ remote: "found", discoverable: true });
    startOrbitSync(userId);
  } else {
    const updatedAt = await updateProfile(userId, doc, baseline.updatedAt);
    if (updatedAt === null) {
      // Another device saved first. Its version wins; show it.
      const latest = await fetchOwnProfile(userId);
      if (latest) {
        baseline = latest;
        useApp.setState({ profile: latest.doc });
      }
      setSync("conflict");
      return;
    }
    void deleteMedia(removedSrcs(baseline.doc, doc));
    baseline = { doc, updatedAt };
  }
  setSync(useApp.getState().profile === doc ? "saved" : "saving");
}

async function runSave() {
  if (saving) {
    // One save at a time; the running one is followed by a fresh pass.
    await saving;
  }
  saving = saveOnce()
    .catch((error: unknown) => {
      if (error instanceof UsernameTakenError) {
        setSync("usernameTaken");
        return;
      }
      if (error instanceof InvalidProfileError) {
        setSync("invalid");
        return;
      }
      setSync("offline");
      scheduleSave(RETRY_MS);
    })
    .finally(() => {
      saving = null;
    });
  await saving;
}

/** Save anything pending right now (before signing out). */
async function flush() {
  if (saveTimer !== undefined) {
    window.clearTimeout(saveTimer);
    saveTimer = undefined;
    await runSave();
  } else if (saving) {
    await saving;
  }
}

/* ------------------------------------------------------------------- auth */

export async function sendCode(email: string): Promise<void> {
  if (!supabase) throw new Error("cloud is not configured");
  const { error } = await supabase.auth.signInWithOtp({
    email,
    // Supabase's default email (no custom sender yet) carries a sign-in link
    // rather than a code; it lands back here and signs in this device.
    options: { shouldCreateUser: true, emailRedirectTo: window.location.origin },
  });
  if (error) throw error;
}

export async function verifyCode(email: string, code: string): Promise<void> {
  if (!supabase) throw new Error("cloud is not configured");
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  await flush();
  baseline = null;
  uploaded.clear();
  clearOrbitAccount();
  useSession.setState({ discoverable: null });
  // Shared browsers: the next person must not see this space.
  useApp.getState().adoptProfile(null, undefined);
  await supabase?.auth.signOut({ scope: "local" });
}

/** Keep a brand-new (onboarding) or imported profile with this account. */
export function claimLocalProfile(profile?: ProfileDoc) {
  const { userId } = useSession.getState();
  if (!userId) return;
  useApp.getState().adoptProfile(profile ?? useApp.getState().profile, userId);
  scheduleSave(0);
}

/* ------------------------------------------------------------------- boot */

let started = false;

export function startSession() {
  if (!supabase || started) return;
  started = true;

  supabase.auth.onAuthStateChange((event, session) => {
    const user = session?.user ?? null;
    if (!user) {
      useSession.setState({ status: "signedOut", userId: null, email: null, remote: "unknown" });
      return;
    }
    const changed = useSession.getState().userId !== user.id;
    useSession.setState({ status: "signedIn", userId: user.id, email: user.email ?? null });
    // Defer: Supabase forbids awaiting its own calls inside this callback.
    if (changed || event === "SIGNED_IN") window.setTimeout(() => void loadAccount(user.id), 0);
  });

  // Every edit to this account's profile schedules a save.
  useApp.subscribe((state, previous) => {
    const { userId } = useSession.getState();
    if (!userId || state.ownerId !== userId || !state.profile) return;
    if (state.profile === previous.profile) return;
    if (baseline && state.profile === baseline.doc) return;
    scheduleSave();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void refreshFromServer();
  });
  window.addEventListener("beforeunload", (event) => {
    if (saveTimer !== undefined || saving) event.preventDefault();
  });
}

import { useApp } from "../store";
import { getCreatorByUsername } from "../discovery/catalog";
import { fetchOrbit, saveFollow } from "./profiles";

/**
 * Your orbit (the people you follow), kept on the server once you have an
 * account. The local store still holds the list so the UI answers instantly
 * and works offline or signed out; the server is the source of truth for
 * real people. Sample creators are not real accounts, so following them
 * stays on this device.
 *
 * session.ts tells this module which account is active; nothing here reads
 * the session store, which keeps the import graph acyclic.
 */

const MIGRATED_KEY = "ourspace-orbit-migrated:";

/** The signed-in account whose profile row exists, or null. */
let account: string | null = null;

const isSample = (username: string) => getCreatorByUsername(username) !== undefined;

function readFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Without storage the migration simply runs again next time; it is idempotent.
  }
}

/**
 * Called once the account's profile row exists. The first time on this
 * device, follows made before signing in are copied up; after that the
 * server list wins, so an unfollow on another device sticks.
 */
export async function syncOrbit(userId: string): Promise<void> {
  account = userId;
  const local = useApp.getState().orbit;
  const flag = `${MIGRATED_KEY}${userId}`;
  if (!readFlag(flag)) {
    const real = local.filter((name) => !isSample(name));
    await Promise.all(real.map((name) => saveFollow(name, true)));
    writeFlag(flag);
  }
  const server = await fetchOrbit();
  if (account !== userId) return; // signed out meanwhile
  const samples = useApp.getState().orbit.filter(isSample);
  useApp.setState({ orbit: [...samples, ...server.filter((name) => !samples.includes(name))] });
}

/** Signing out: forget the account and the real people it follows. */
export function clearOrbitAccount() {
  account = null;
  useApp.setState((s) => ({ orbit: s.orbit.filter(isSample) }));
}

/** Add someone to (or remove them from) your orbit. */
export async function setFollowing(username: string, following: boolean): Promise<void> {
  useApp.getState().setFollowing(username, following);
  if (!account || isSample(username)) return;
  try {
    await saveFollow(username, following);
  } catch {
    // Not saved: show the truth rather than a follow that never happened.
    useApp.getState().setFollowing(username, !following);
  }
}

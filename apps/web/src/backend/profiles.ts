import type { AvatarDoc, ModuleDoc, ProfileDoc } from "@ourspace/core";
import { supabase } from "./client";

export { normalizeUsername, usernameProblem } from "./username";

/** A row of public.profiles (see supabase/migrations). */
interface ProfileRow {
  id: string;
  username: string;
  name: string;
  about: string;
  avatar: AvatarDoc;
  crafts: string[];
  modules: ModuleDoc[];
  updated_at: string;
  discoverable: boolean;
}

const COLUMNS = "id, username, name, about, avatar, crafts, modules, updated_at, discoverable";

export interface RemoteProfile {
  doc: ProfileDoc;
  updatedAt: string;
  /** Listed in discovery (false = reachable by direct link only). */
  discoverable: boolean;
}

/** Someone else's public profile, as discovery and links see it. */
export interface PublicProfile {
  doc: ProfileDoc;
  createdAt: string;
}

/** What profile_by_username and the discovery list return. */
interface PublicRow {
  username: string;
  name: string;
  about: string;
  avatar: AvatarDoc;
  crafts: string[];
  modules: ModuleDoc[];
  created_at: string;
}

const PUBLIC_COLUMNS = "username, name, about, avatar, crafts, modules, created_at";

function rowToDoc(row: Omit<ProfileRow, "id" | "updated_at" | "discoverable">): ProfileDoc {
  return {
    version: 1,
    name: row.name,
    username: row.username,
    about: row.about,
    avatar: row.avatar,
    crafts: row.crafts,
    modules: row.modules,
  };
}

function docToRow(doc: ProfileDoc) {
  return {
    username: doc.username,
    name: doc.name,
    about: doc.about,
    avatar: doc.avatar,
    crafts: doc.crafts,
    modules: doc.modules,
  };
}

function client() {
  if (!supabase) throw new Error("cloud is not configured");
  return supabase;
}

export async function fetchOwnProfile(userId: string): Promise<RemoteProfile | null> {
  const { data, error } = await client()
    .from("profiles")
    .select(COLUMNS)
    .eq("id", userId)
    .maybeSingle<ProfileRow>();
  if (error) throw error;
  return data
    ? { doc: rowToDoc(data), updatedAt: data.updated_at, discoverable: data.discoverable }
    : null;
}

/**
 * Anyone's profile by username, including people hidden from discovery: a
 * direct link always works. Hidden people cannot be listed, only looked up.
 */
export async function fetchPublicProfile(username: string): Promise<PublicProfile | null> {
  const { data, error } = await client()
    .rpc("profile_by_username", { handle: username })
    .maybeSingle<PublicRow>();
  if (error) throw error;
  return data ? { doc: rowToDoc(data), createdAt: data.created_at } : null;
}

/**
 * People who chose to be listed in discovery, newest first. The database
 * only returns discoverable rows (plus your own, which is filtered out here).
 */
export async function listDiscoverableProfiles(
  limit: number,
  excludeUserId?: string | null,
): Promise<PublicProfile[]> {
  let query = client()
    .from("profiles")
    .select(PUBLIC_COLUMNS)
    .eq("discoverable", true)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (excludeUserId) query = query.neq("id", excludeUserId);
  const { data, error } = await query.returns<PublicRow[]>();
  if (error) throw error;
  return data.map((row) => ({ doc: rowToDoc(row), createdAt: row.created_at }));
}

/** Show or hide your space in discovery. Never changes updated_at. */
export async function setDiscoverable(userId: string, discoverable: boolean): Promise<void> {
  const { error } = await client().from("profiles").update({ discoverable }).eq("id", userId);
  if (error) throw error;
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await client().rpc("username_available", { handle: username });
  if (error) throw error;
  return data === true;
}

/* ---------------------------------------------------------------- follows */

/** Usernames of the people you follow (server side, signed in only). */
export async function fetchOrbit(): Promise<string[]> {
  const { data, error } = await client().rpc("my_orbit");
  if (error) throw error;
  return (data as string[] | null) ?? [];
}

export async function saveFollow(username: string, following: boolean): Promise<void> {
  const { error } = await client().rpc("set_follow", { target: username, following });
  if (error) throw error;
}

export class UsernameTakenError extends Error {
  constructor() {
    super("That username is taken.");
  }
}

/** The database refused the profile's shape (bad username, too large). */
export class InvalidProfileError extends Error {}

function classify(error: { code?: string; message: string }): Error {
  if (error.code === "23505") return new UsernameTakenError();
  if (error.code === "23514") return new InvalidProfileError(error.message);
  return new Error(error.message);
}

export async function insertProfile(userId: string, doc: ProfileDoc): Promise<string> {
  const { data, error } = await client()
    .from("profiles")
    .insert({ id: userId, ...docToRow(doc) })
    .select("updated_at")
    .single<{ updated_at: string }>();
  if (error) throw classify(error);
  return data.updated_at;
}

/**
 * Save only if nobody else saved since `expectedUpdatedAt` (another device).
 * Returns the new updated_at, or null on such a conflict.
 */
export async function updateProfile(
  userId: string,
  doc: ProfileDoc,
  expectedUpdatedAt: string,
): Promise<string | null> {
  const { data, error } = await client()
    .from("profiles")
    .update(docToRow(doc))
    .eq("id", userId)
    .eq("updated_at", expectedUpdatedAt)
    .select("updated_at")
    .maybeSingle<{ updated_at: string }>();
  if (error) throw classify(error);
  return data?.updated_at ?? null;
}

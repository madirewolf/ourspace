import {
  isWorldTemplateId,
  type AvatarDoc,
  type ModuleDoc,
  type ProfileDoc,
  type WorldDoc,
} from "@ourspace/core";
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
  world?: WorldDoc | null;
  updated_at: string;
}

/**
 * The profiles.world column (migration 20261130100000_profile_worlds.sql).
 * Applied to the live database on 2026-11-30, so each person's world choice
 * is saved with their profile. Turn off only if the column is ever removed.
 */
export const WORLD_COLUMN = true;

const COLUMNS = `id, username, name, about, avatar, crafts, modules,${WORLD_COLUMN ? " world," : ""} updated_at`;

function readWorld(value: unknown): WorldDoc | undefined {
  if (!value || typeof value !== "object") return undefined;
  const template = (value as { template?: unknown }).template;
  return isWorldTemplateId(template) ? (value as WorldDoc) : undefined;
}

export interface RemoteProfile {
  doc: ProfileDoc;
  updatedAt: string;
}

function rowToDoc(row: ProfileRow): ProfileDoc {
  return {
    version: 1,
    name: row.name,
    username: row.username,
    about: row.about,
    avatar: row.avatar,
    crafts: row.crafts,
    modules: row.modules,
    ...(readWorld(row.world) ? { world: readWorld(row.world) } : {}),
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
    ...(WORLD_COLUMN ? { world: doc.world ?? null } : {}),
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
  return data ? { doc: rowToDoc(data), updatedAt: data.updated_at } : null;
}

/** Anyone's public profile by username (profiles are publicly readable). */
export async function fetchPublicProfile(username: string): Promise<ProfileDoc | null> {
  const { data, error } = await client()
    .from("profiles")
    .select(COLUMNS)
    .eq("username", username)
    .maybeSingle<ProfileRow>();
  if (error) throw error;
  return data ? rowToDoc(data) : null;
}

export async function isUsernameAvailable(username: string, userId?: string): Promise<boolean> {
  const { data, error } = await client()
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle<{ id: string }>();
  if (error) throw error;
  return data === null || data.id === userId;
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

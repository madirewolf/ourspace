import { REEL_LIMITS } from "@ourspace/core";
import { supabase } from "../backend/client";
import { makeId } from "../ids";
import type { SavedReel } from "../store";

/**
 * Where reels come from. Cloud mode reads public.reels and the "reels"
 * bucket; offline mode keeps reels you share in memory for this visit only,
 * so the feature can be tried without an account.
 *
 * A page is always "this topic, newest first". Nothing is ranked, and nothing
 * about what a viewer watches is recorded anywhere.
 */

export const REELS_BUCKET = "reels";

export type Reel = SavedReel;

export interface ReelPage {
  reels: Reel[];
  /** Pass back to load the next batch; null when this topic has no more. */
  cursor: string | null;
}

export interface NewReel {
  topic: string;
  title: string;
  note: string;
  durationSeconds: number;
  file: Blob;
}

export interface NewLinkReel {
  topic: string;
  title: string;
  note: string;
  credit: string;
  youtubeId: string;
}

export interface Author {
  userId: string;
  username: string;
  name: string;
}

/* ------------------------------------------------------------- offline */

const localReels: Reel[] = [];

function localPage(topic: string, cursor: string | null, limit: number): ReelPage {
  const all = localReels
    .filter((reel) => reel.topic === topic)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const start = cursor ? all.findIndex((reel) => reel.createdAt < cursor) : 0;
  const reels = start < 0 ? [] : all.slice(start, start + limit);
  const last = reels.at(-1);
  return {
    reels,
    cursor: last && start + limit < all.length ? last.createdAt : null,
  };
}

/* --------------------------------------------------------------- cloud */

interface ReelRow {
  id: string;
  owner_id: string | null;
  topic: string;
  title: string;
  note: string;
  video_path: string | null;
  duration_seconds: number | null;
  youtube_id: string | null;
  credit: string;
  created_at: string;
  profiles: { username: string; name: string } | null;
}

const COLUMNS =
  "id, owner_id, topic, title, note, video_path, duration_seconds, youtube_id, credit, created_at, profiles(username, name)";

function rowToReel(row: ReelRow): Reel {
  const src =
    supabase && row.video_path
      ? supabase.storage.from(REELS_BUCKET).getPublicUrl(row.video_path).data.publicUrl
      : "";
  return {
    id: row.id,
    ownerId: row.owner_id,
    username: row.profiles?.username ?? "",
    name: row.profiles?.name ?? "",
    topic: row.topic,
    title: row.title,
    note: row.note,
    src,
    path: row.video_path ?? "",
    youtubeId: row.youtube_id,
    credit: row.credit,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
  };
}

function extensionFor(type: string): string {
  if (type === "video/webm") return "webm";
  if (type === "video/quicktime") return "mov";
  return "mp4";
}

/* ----------------------------------------------------------------- api */

/** One batch of a topic's reels, newest first, older than `cursor`. */
export async function fetchReels(
  topic: string,
  cursor: string | null = null,
  limit: number = REEL_LIMITS.batchSize,
): Promise<ReelPage> {
  if (!supabase) return localPage(topic, cursor, limit);
  let query = supabase
    .from("reels")
    .select(COLUMNS)
    .eq("topic", topic)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (cursor) query = query.lt("created_at", cursor);
  const { data, error } = await query.returns<ReelRow[]>();
  if (error) throw error;
  const rows = data ?? [];
  const reels = rows.slice(0, limit).map(rowToReel);
  return { reels, cursor: rows.length > limit ? (reels.at(-1)?.createdAt ?? null) : null };
}

export async function shareReel(author: Author, draft: NewReel): Promise<Reel> {
  const base = {
    ownerId: author.userId,
    username: author.username,
    name: author.name,
    topic: draft.topic,
    title: draft.title.trim(),
    note: draft.note.trim(),
    durationSeconds: draft.durationSeconds,
  };
  if (!supabase) {
    const reel: Reel = {
      ...base,
      id: makeId(),
      src: URL.createObjectURL(draft.file),
      path: "",
      youtubeId: null,
      credit: "",
      createdAt: new Date().toISOString(),
    };
    localReels.push(reel);
    return reel;
  }

  const path = `${author.userId}/${makeId()}.${extensionFor(draft.file.type)}`;
  const upload = await supabase.storage.from(REELS_BUCKET).upload(path, draft.file, {
    contentType: draft.file.type || undefined,
    cacheControl: "31536000",
    upsert: false,
  });
  if (upload.error) throw upload.error;

  const { data, error } = await supabase
    .from("reels")
    .insert({
      owner_id: author.userId,
      topic: base.topic,
      title: base.title,
      note: base.note,
      video_path: path,
      duration_seconds: base.durationSeconds,
    })
    .select(COLUMNS)
    .single<ReelRow>();
  if (error) {
    // Don't leave an orphaned video behind a failed share.
    await supabase.storage.from(REELS_BUCKET).remove([path]);
    throw error;
  }
  return rowToReel(data);
}

/** Everything one maker has shared, newest first, for their space. */
export async function fetchReelsByMaker(username: string, limit = 24): Promise<Reel[]> {
  if (!supabase) {
    return localReels
      .filter((reel) => reel.username === username)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
  const { data, error } = await supabase
    .from("reels")
    .select(COLUMNS.replace("profiles(", "profiles!inner("))
    .eq("profiles.username", username)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<ReelRow[]>();
  if (error) throw error;
  return (data ?? []).map(rowToReel);
}

/**
 * The videos Watch may choose from: recent ones in the viewer's topics and
 * from people they follow. Asked for by those choices only; nothing about
 * the viewer is sent or stored.
 */
export async function fetchWatchPool(
  topics: readonly string[],
  follows: readonly string[],
): Promise<Reel[]> {
  if (!supabase) {
    return localReels.filter(
      (reel) => topics.includes(reel.topic) || follows.includes(reel.username),
    );
  }
  const client = supabase;
  const byTopic = async () => {
    if (topics.length === 0) return [];
    // A fair share per topic, so one busy topic can't crowd out the rest.
    const perTopic = Math.max(12, Math.floor(120 / topics.length));
    const pages = await Promise.all(topics.map((topic) => fetchReels(topic, null, perTopic)));
    return pages.flatMap((page) => page.reels);
  };
  const byFollow = async () => {
    if (follows.length === 0) return [];
    const { data, error } = await client
      .from("reels")
      .select(COLUMNS.replace("profiles(", "profiles!inner("))
      .in("profiles.username", follows.slice(0, 100))
      .order("created_at", { ascending: false })
      .limit(60)
      .returns<ReelRow[]>();
    if (error) throw error;
    return (data ?? []).map(rowToReel);
  };
  const [a, b] = await Promise.all([byTopic(), byFollow()]);
  return [...a, ...b];
}

/** Thrown when this YouTube video is already in the topic. */
export class DuplicateReelError extends Error {}

/** Share a YouTube video by link. Only its id is stored; it plays from YouTube. */
export async function shareLinkReel(author: Author, draft: NewLinkReel): Promise<Reel> {
  if (!supabase) {
    if (localReels.some((r) => r.topic === draft.topic && r.youtubeId === draft.youtubeId)) {
      throw new DuplicateReelError();
    }
    const reel: Reel = {
      id: makeId(),
      ownerId: author.userId,
      username: author.username,
      name: author.name,
      topic: draft.topic,
      title: draft.title.trim(),
      note: draft.note.trim(),
      src: "",
      path: "",
      youtubeId: draft.youtubeId,
      credit: draft.credit.trim(),
      durationSeconds: null,
      createdAt: new Date().toISOString(),
    };
    localReels.push(reel);
    return reel;
  }
  const { data, error } = await supabase
    .from("reels")
    .insert({
      owner_id: author.userId,
      topic: draft.topic,
      title: draft.title.trim(),
      note: draft.note.trim(),
      credit: draft.credit.trim(),
      youtube_id: draft.youtubeId,
    })
    .select(COLUMNS)
    .single<ReelRow>();
  if (error) {
    if (error.code === "23505") throw new DuplicateReelError();
    throw error;
  }
  return rowToReel(data);
}

export async function removeReel(reel: Reel): Promise<void> {
  if (!supabase) {
    const index = localReels.findIndex((r) => r.id === reel.id);
    if (index >= 0) localReels.splice(index, 1);
    if (reel.src.startsWith("blob:")) URL.revokeObjectURL(reel.src);
    return;
  }
  const { error } = await supabase.from("reels").delete().eq("id", reel.id);
  if (error) throw error;
  if (!reel.path) return;
  // Best effort: an orphaned file is harmless, a thrown error here is not.
  await supabase.storage
    .from(REELS_BUCKET)
    .remove([reel.path])
    .catch(() => undefined);
}

/** Reads a video file's length in seconds (NaN if the browser can't). */
export function readVideoDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    const done = (seconds: number) => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      resolve(seconds);
    };
    video.onloadedmetadata = () => done(video.duration);
    video.onerror = () => done(Number.NaN);
    video.src = url;
  });
}

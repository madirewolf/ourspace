import { makeId } from "../ids";
import { MEDIA_BUCKET, supabase } from "./client";

/** Public URL prefix of this project's media bucket, for ownership checks. */
function publicPrefix(): string | null {
  if (!supabase) return null;
  return supabase.storage.from(MEDIA_BUCKET).getPublicUrl("").data.publicUrl;
}

function extensionFor(type: string, fallbackName: string): string {
  const fromType: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/x-m4a": "m4a",
    "audio/aac": "aac",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/webm": "webm",
    "audio/flac": "flac",
  };
  return fromType[type] ?? fallbackName.split(".").pop()?.toLowerCase() ?? "bin";
}

/** Upload a blob to the signed-in person's folder; returns its public URL. */
export async function uploadMedia(userId: string, blob: Blob, name = "file"): Promise<string> {
  if (!supabase) throw new Error("cloud storage is not configured");
  const path = `${userId}/${makeId()}.${extensionFor(blob.type, name)}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
    contentType: blob.type || undefined,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;
  return supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Is this src a file in our bucket (as opposed to sample art or a link)? */
export function isStoredMedia(src: string | undefined): src is string {
  const prefix = publicPrefix();
  return Boolean(prefix && src?.startsWith(prefix));
}

/** Best-effort delete of files that left the profile. Never throws. */
export async function deleteMedia(srcs: (string | undefined)[]): Promise<void> {
  const prefix = publicPrefix();
  if (!supabase || !prefix) return;
  const paths = srcs
    .filter(isStoredMedia)
    .map((src) => decodeURIComponent(src.slice(prefix.length)));
  if (paths.length === 0) return;
  try {
    await supabase.storage.from(MEDIA_BUCKET).remove(paths);
  } catch {
    // An orphaned file is harmless; a thrown error here would break editing.
  }
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return response.blob();
}

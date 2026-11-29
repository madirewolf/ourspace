import type { ModuleDoc, ProfileDoc } from "@ourspace/core";

/**
 * Pure helpers over the media a profile points at. Kept free of Supabase so
 * they are easy to test.
 */

/** Every image/audio src in the profile, in document order. */
export function mediaSrcs(profile: ProfileDoc): string[] {
  const srcs: string[] = [];
  for (const m of profile.modules) {
    if (m.kind === "photos") for (const item of m.items) srcs.push(item.src);
    if (m.kind === "moodboard") {
      for (const item of m.items) if (item.kind === "image") srcs.push(item.src);
    }
    if (m.kind === "music") for (const track of m.tracks) if (track.src) srcs.push(track.src);
  }
  return srcs;
}

/** Media held only in this browser (inline data or a session blob). */
export function isInlineSrc(src: string): boolean {
  return src.startsWith("data:") || src.startsWith("blob:");
}

export function inlineSrcs(profile: ProfileDoc): string[] {
  return [...new Set(mediaSrcs(profile).filter(isInlineSrc))];
}

function mapModule(m: ModuleDoc, swap: (src: string) => string): ModuleDoc {
  switch (m.kind) {
    case "photos":
      return { ...m, items: m.items.map((item) => ({ ...item, src: swap(item.src) })) };
    case "moodboard":
      return {
        ...m,
        items: m.items.map((item) =>
          item.kind === "image" ? { ...item, src: swap(item.src) } : item,
        ),
      };
    case "music":
      return {
        ...m,
        tracks: m.tracks.map((t) => (t.src === undefined ? t : { ...t, src: swap(t.src) })),
      };
    case "text":
      return m;
  }
}

/** Swap srcs per `replacements`; untouched srcs stay as they are. */
export function replaceSrcs(
  profile: ProfileDoc,
  replacements: ReadonlyMap<string, string>,
): ProfileDoc {
  if (replacements.size === 0) return profile;
  const swap = (src: string) => replacements.get(src) ?? src;
  return { ...profile, modules: profile.modules.map((m) => mapModule(m, swap)) };
}

/** Srcs present in `before` but gone from `after`. */
export function removedSrcs(before: ProfileDoc, after: ProfileDoc): string[] {
  const kept = new Set(mediaSrcs(after));
  return [...new Set(mediaSrcs(before))].filter((src) => !kept.has(src));
}

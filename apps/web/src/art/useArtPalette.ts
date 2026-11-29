import { useEffect, useMemo, useState } from "react";
import type { ProfileDoc } from "@ourspace/core";
import {
  avatarPalette,
  blendSwatches,
  extractSwatches,
  roomPalette,
  type RoomPalette,
  type Swatch,
} from "./palette";

/** How many works feed the palette. The first few set the mood. */
const MAX_IMAGES = 8;
/** Each work is sampled at this size: plenty for color, trivial to cluster. */
const SAMPLE = 40;

const cache = new Map<string, Promise<Swatch[]>>();

function swatchesOf(src: string): Promise<Swatch[]> {
  const hit = cache.get(src);
  if (hit) return hit;
  const job = new Promise<Swatch[]>((resolve) => {
    const img = new Image();
    // Cloud-stored works are served with CORS; without this flag the canvas
    // would be tainted and unreadable.
    if (/^https?:/.test(src)) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE;
        canvas.height = SAMPLE;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return resolve([]);
        context.drawImage(img, 0, 0, SAMPLE, SAMPLE);
        resolve(extractSwatches(context.getImageData(0, 0, SAMPLE, SAMPLE).data));
      } catch {
        resolve([]);
      }
    };
    img.onerror = () => resolve([]);
    img.src = src;
  });
  cache.set(src, job);
  return job;
}

/** The images and pinned colors a profile's palette is drawn from. */
export function paletteSources(profile: ProfileDoc | null): { images: string[]; colors: string[] } {
  const images: string[] = [];
  const colors: string[] = [];
  for (const module of profile?.modules ?? []) {
    if (module.kind === "photos") for (const item of module.items) images.push(item.src);
    if (module.kind === "moodboard") {
      for (const item of module.items) {
        if (item.kind === "image") images.push(item.src);
        if (item.kind === "color") colors.push(item.value);
      }
    }
  }
  return { images: [...new Set(images)].slice(0, MAX_IMAGES), colors };
}

/**
 * The room palette for a profile, from its own works. Starts from the avatar's
 * colors (instant, never blank) and settles on the art's once the images are
 * sampled, usually within a frame or two.
 */
export function useArtPalette(profile: ProfileDoc | null): RoomPalette {
  const top = profile?.avatar.top ?? "#8a6fc0";
  const hair = profile?.avatar.hairColor ?? "#241f1c";
  const sources = useMemo(() => paletteSources(profile), [profile]);
  const key = `${sources.images.join("|")}#${sources.colors.join(",")}#${top}${hair}`;
  const fallback = useMemo(() => avatarPalette({ top, hair }), [top, hair]);
  const [result, setResult] = useState<{ key: string; palette: RoomPalette } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (sources.images.length === 0 && sources.colors.length === 0) return;
    void Promise.all(sources.images.map(swatchesOf)).then((lists) => {
      if (cancelled) return;
      const swatches = blendSwatches(lists, sources.colors);
      setResult({ key, palette: roomPalette(swatches, { top, hair }, sources.colors) });
    });
    return () => {
      cancelled = true;
    };
    // `key` captures every input; `sources` itself changes identity with each edit.
  }, [key]);

  return result && result.key === key ? result.palette : fallback;
}

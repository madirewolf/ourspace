import { clamp, hexToRgb, hslToRgb, rgbToHex, rgbToHsl, type Rgb } from "@ourspace/core";

/**
 * Colors pulled from a person's own work, and the room palette built from
 * them. Pure and deterministic: same pixels in, same palette out. Runs on the
 * visitor's device; nothing is sent anywhere.
 */

export interface Swatch {
  /** Hex color. */
  color: string;
  /** Share of the sampled pixels (0..1) this color stands for. */
  weight: number;
}

export interface RoomPalette {
  /** Wall plaster tint: a pale, quiet color from the work. */
  wall: string;
  /** Floor boards: a deep tone from the work. */
  floor: string;
  /** Skirting, frames and the diorama's cut edges. */
  trim: string;
  /** The work's boldest color, pushed bright enough to glow on dark UI. */
  accent: string;
  /** Warm key-light color, nudged toward the accent. */
  light: string;
  /** The page background glow behind the room. */
  haze: string;
  /** The swatches the palette came from, strongest first (for the UI). */
  swatches: string[];
  /** True when the colors came from uploads rather than the avatar. */
  fromArt: boolean;
}

/**
 * Cluster RGBA pixels (as from getImageData) into at most `k` swatches with a
 * small deterministic k-means. Transparent pixels are skipped.
 */
export function extractSwatches(pixels: ArrayLike<number>, k = 6, iterations = 8): Swatch[] {
  const points: Rgb[] = [];
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue;
    points.push([pixels[index] / 255, pixels[index + 1] / 255, pixels[index + 2] / 255]);
  }
  if (points.length === 0) return [];

  // Deterministic farthest-point seeding: start from the median-luminance
  // pixel, then keep adding whichever pixel is farthest from every centre.
  const byLuma = [...points].sort((a, b) => luma(a) - luma(b));
  let centres: Rgb[] = [[...byLuma[Math.floor(byLuma.length / 2)]] as Rgb];
  const nearestDistance = points.map((point) => distance2(point, centres[0]));
  while (centres.length < k) {
    let far = -1;
    let farDistance = 1e-6;
    for (let index = 0; index < points.length; index++) {
      if (nearestDistance[index] > farDistance) {
        farDistance = nearestDistance[index];
        far = index;
      }
    }
    if (far < 0) break; // Fewer distinct colors than k.
    const centre = [...points[far]] as Rgb;
    centres.push(centre);
    for (let index = 0; index < points.length; index++) {
      nearestDistance[index] = Math.min(nearestDistance[index], distance2(points[index], centre));
    }
  }
  const count = centres.length;
  let sizes = new Array<number>(count).fill(0);

  for (let round = 0; round < iterations; round++) {
    const sums = centres.map(() => [0, 0, 0]);
    sizes = new Array<number>(count).fill(0);
    for (const point of points) {
      const nearest = nearestIndex(point, centres);
      sums[nearest][0] += point[0];
      sums[nearest][1] += point[1];
      sums[nearest][2] += point[2];
      sizes[nearest] += 1;
    }
    centres = centres.map((centre, index) =>
      sizes[index] > 0
        ? ([
            sums[index][0] / sizes[index],
            sums[index][1] / sizes[index],
            sums[index][2] / sizes[index],
          ] as Rgb)
        : centre,
    );
  }

  return centres
    .map((centre, index) => ({ color: rgbToHex(centre), weight: sizes[index] / points.length }))
    .filter((swatch) => swatch.weight > 0)
    .sort((a, b) => b.weight - a.weight);
}

/** Merge swatch lists from several works (each work counts equally). */
export function blendSwatches(lists: Swatch[][], extra: string[] = []): Swatch[] {
  const parts = lists.filter((list) => list.length > 0);
  const total = parts.length + (extra.length > 0 ? 1 : 0);
  if (total === 0) return [];
  const merged: Swatch[] = [];
  for (const list of parts) {
    for (const swatch of list) merged.push({ color: swatch.color, weight: swatch.weight / total });
  }
  for (const color of extra) merged.push({ color, weight: 1 / total / extra.length });
  return merged.sort((a, b) => b.weight - a.weight);
}

export interface PaletteFallback {
  /** Avatar shirt color: the accent when there is no art yet. */
  top: string;
  hair: string;
}

/**
 * Turn swatches into the colors a room needs. Each role picks the swatch that
 * suits it best (weighted by how much of the work it covers), then clamps it
 * into a safe range, so a near-black painting still gets readable walls and a
 * pastel one still gets a glowing accent.
 */
export function roomPalette(
  swatches: Swatch[],
  fallback: PaletteFallback,
  /** Colors the person pinned on purpose: a vivid one wins the accent. */
  pinned: string[] = [],
): RoomPalette {
  const usable = swatches.filter((swatch) => swatch.weight >= 0.015);
  if (usable.length === 0) return avatarPalette(fallback);

  const hsl = usable.map((swatch) => ({ ...swatch, hsl: rgbToHsl(hexToRgb(swatch.color)) }));
  const best = (score: (entry: (typeof hsl)[number]) => number) =>
    hsl.reduce((top, entry) => (score(entry) > score(top) ? entry : top), hsl[0]);

  const vividness = ([, sat, light]: [number, number, number]) =>
    sat * (1 - Math.abs(light - 0.5) * 1.2);
  const vivid = best((entry) => vividness(entry.hsl) * (0.35 + Math.sqrt(entry.weight) * 2));
  const pale = best((entry) => entry.hsl[2] * 1.2 - entry.hsl[1] * 0.3 + entry.weight * 0.5);
  const deep = best(
    (entry) => 1 - entry.hsl[2] + entry.weight * 0.4 + (entry === vivid ? -0.3 : 0),
  );

  const chosen = pinned
    .map((color) => rgbToHsl(hexToRgb(color)))
    .filter((value) => vividness(value) > 0.25)
    .sort((a, b) => vividness(b) - vividness(a))[0];
  // A gray-only body of work still deserves a color: borrow the avatar's.
  const accentSource =
    chosen ?? (vivid.hsl[1] < 0.12 ? rgbToHsl(hexToRgb(fallback.top)) : vivid.hsl);
  const accent = toHex(
    accentSource[0],
    Math.max(accentSource[1], 0.6),
    clamp(accentSource[2], 0.58, 0.7),
  );
  const wall = toHex(pale.hsl[0], clamp(pale.hsl[1], 0.06, 0.2), clamp(pale.hsl[2], 0.8, 0.88));
  const floor = toHex(deep.hsl[0], clamp(deep.hsl[1], 0.12, 0.42), clamp(deep.hsl[2], 0.2, 0.32));
  const trim = toHex(
    deep.hsl[0],
    clamp(deep.hsl[1], 0.1, 0.35),
    clamp(deep.hsl[2] * 0.6, 0.1, 0.18),
  );
  const light = mixHex("#ffe9d2", accent, 0.18);
  const haze = toHex(accentSource[0], 0.55, 0.12);

  return {
    wall,
    floor,
    trim,
    accent,
    light,
    haze,
    swatches: distinct(
      usable.map((swatch) => swatch.color),
      6,
    ),
    fromArt: true,
  };
}

/** A room for someone who hasn't uploaded anything yet: dressed from the avatar. */
export function avatarPalette({ top, hair }: PaletteFallback): RoomPalette {
  const [h, s] = rgbToHsl(hexToRgb(top));
  const [hairH, hairS] = rgbToHsl(hexToRgb(hair));
  const accent = toHex(h, Math.max(s, 0.6), 0.64);
  return {
    wall: toHex(h, clamp(s, 0.08, 0.22), 0.84),
    floor: toHex(hairH, clamp(hairS, 0.12, 0.35), 0.26),
    trim: toHex(hairH, clamp(hairS, 0.1, 0.3), 0.14),
    accent,
    light: mixHex("#ffe9d2", accent, 0.18),
    haze: toHex(h, 0.55, 0.12),
    swatches: [top, hair],
    fromArt: false,
  };
}

/** Up to `limit` colors, skipping any too close to one already kept. */
export function distinct(colors: string[], limit: number): string[] {
  const kept: Rgb[] = [];
  const out: string[] = [];
  for (const color of colors) {
    const rgb = hexToRgb(color);
    if (
      kept.some(
        (other) => Math.hypot(rgb[0] - other[0], rgb[1] - other[1], rgb[2] - other[2]) < 0.16,
      )
    )
      continue;
    kept.push(rgb);
    out.push(color);
    if (out.length === limit) break;
  }
  return out;
}

/**
 * The same palette re-cut for the soft clay room: the deep floor tone becomes
 * a mid pastel (felt), and the near-black trim becomes a warm mid clay, so the
 * room reads as modelling clay instead of a dark box.
 */
export function clayRoom(palette: RoomPalette): RoomPalette {
  const floor = rgbToHsl(hexToRgb(palette.floor));
  const accent = rgbToHsl(hexToRgb(palette.accent));
  return {
    ...palette,
    floor: toHex(floor[0], clamp(floor[1] + 0.1, 0.28, 0.5), 0.7),
    trim: toHex(accent[0], clamp(accent[1], 0.3, 0.5), 0.56),
    light: mixHex("#fff1e0", palette.accent, 0.1),
  };
}

function toHex(h: number, s: number, l: number): string {
  return rgbToHex(hslToRgb([h, s, l]));
}

function mixHex(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

function luma([r, g, b]: Rgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function distance2(a: Rgb, b: Rgb): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

function nearestIndex(point: Rgb, centres: Rgb[]): number {
  let best = 0;
  let bestDistance = Infinity;
  for (let index = 0; index < centres.length; index++) {
    const d = distance2(point, centres[index]);
    if (d < bestDistance) {
      bestDistance = d;
      best = index;
    }
  }
  return best;
}

/** Ink or paper, whichever reads better on top of the given color. */
export function readableOn(hex: string): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6);
  const value = parseInt(full, 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  return luminance > 0.36 ? "#4a1f2b" : "#fff8ef";
}

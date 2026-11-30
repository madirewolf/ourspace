import * as THREE from "three";
import type { RoomPalette } from "../../../art/palette";
import { RIVER } from "./riverLayout";

/**
 * The river changes as you row: every couple of islands it passes into a new
 * stretch with its own colours and its own kind of trees, from spring meadow
 * to autumn wood, lavender fields, a snowy pine reach and a sunset bend.
 * Sky, fog and water blend from one stretch to the next as the boat moves.
 */

export type TreeStyle = "blossom" | "round" | "poplar" | "pine" | "willow";

export interface Stretch {
  name: string;
  hills: [string, string];
  leaves: string[];
  trunk: string;
  island: string;
  water: string;
  /** Multiplies the paper sky, so the whole panorama shifts. */
  sky: string;
  fog: string;
  trees: TreeStyle;
}

export const STRETCHES: Stretch[] = [
  {
    name: "meadow",
    hills: ["#9fc47a", "#6f9a58"],
    leaves: ["#5f8a52", "#f0b6c0", "#f7d5dc"],
    trunk: "#7a5236",
    island: "#9cc174",
    water: "#6fb0c4",
    sky: "#ffffff",
    fog: "#f3eadb",
    trees: "blossom",
  },
  {
    name: "autumn wood",
    hills: ["#d7a35a", "#b5703f"],
    leaves: ["#e07b39", "#c8452c", "#f2b33d"],
    trunk: "#5e3b28",
    island: "#c9a35c",
    water: "#5f9a92",
    sky: "#ffdcbc",
    fog: "#f4d6b6",
    trees: "round",
  },
  {
    name: "lavender fields",
    hills: ["#b9a3d6", "#8f78b8"],
    leaves: ["#6b5a8e", "#e6c3f0", "#a98bd0"],
    trunk: "#5a4660",
    island: "#b6a2d8",
    water: "#8a8ccc",
    sky: "#ead2f2",
    fog: "#e6d5ee",
    trees: "poplar",
  },
  {
    name: "snowy reach",
    hills: ["#f4f1ec", "#d9e2ec"],
    leaves: ["#3f6b5a", "#2f5747", "#ffffff"],
    trunk: "#5b4a40",
    island: "#eef0f2",
    water: "#5a82a3",
    sky: "#d8e6f6",
    fog: "#e8eef5",
    trees: "pine",
  },
  {
    name: "sunset bend",
    hills: ["#ef9f7d", "#b86b74"],
    leaves: ["#6f3f5a", "#8d4f63", "#f3c37a"],
    trunk: "#4b2e3a",
    island: "#e8a984",
    water: "#d58a7c",
    sky: "#ffbea0",
    fog: "#f4b99d",
    trees: "willow",
  },
];

/** Length of river (downstream, along -z) that each stretch covers. */
export const STRETCH_LENGTH = RIVER.spacing * 2;
/** Distance over which one stretch melts into the next. */
const BLEND = RIVER.spacing * 0.9;

export interface StretchMix {
  a: number;
  b: number;
  /** 0 is all `a`, 1 is all `b`. */
  t: number;
}

/** Which stretches a point downstream falls between. */
export function stretchAt(z: number): StretchMix {
  const along = Math.max(0, -z - RIVER.spacing * 0.6);
  const index = Math.floor(along / STRETCH_LENGTH);
  const into = along - index * STRETCH_LENGTH;
  const a = index % STRETCHES.length;
  const b = (index + 1) % STRETCHES.length;
  const start = STRETCH_LENGTH - BLEND;
  const t = into <= start ? 0 : (into - start) / BLEND;
  return { a, b, t: t * t * (3 - 2 * t) };
}

/** The stretch that mostly owns a point. */
export function stretchOf(z: number): Stretch {
  const mix = stretchAt(z);
  return STRETCHES[mix.t < 0.5 ? mix.a : mix.b];
}

/** A stretch colour, nudged toward the person's palette so it still feels like theirs. */
export function tone(color: string, palette: RoomPalette, amount = 0.12): THREE.Color {
  return new THREE.Color(color).lerp(new THREE.Color(palette.accent), amount);
}

import { createRng } from "@ourspace/core";

/**
 * The pure rules of the discovery sky: which kind of hand-made world a person
 * gets and where the nth world hangs. No three.js, so it can be unit tested.
 */

export function hash(value: string): number {
  let result = 2166136261;
  for (let index = 0; index < value.length; index++) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

const WORLD_KINDS = ["yarn", "crumple", "quilt", "net", "felt", "marble"] as const;
export type WorldKind = (typeof WORLD_KINDS)[number];

/** A person keeps the same kind of world whatever filter is on. */
export function worldKind(id: string): WorldKind {
  // The seed is chosen so the six sample people each get a different kind. The
  // low bits of this hash barely mix, so take higher ones.
  return WORLD_KINDS[(hash(`world110:${id}`) >>> 11) % WORLD_KINDS.length]!;
}

export type Place = [number, number, number];

const WIDE_PLACES: Place[] = [
  [-4.2, 2.1, -8.5],
  [-1.35, 0.75, -10.8],
  [3.1, 2.15, -9.7],
  [-3.2, -1.25, -12.5],
  [0.75, -1.1, -11.8],
  [4.25, -0.35, -13.3],
];
/** On a tall phone screen the worlds hang deeper, in the gap between the panels. */
const TALL_PLACES: Place[] = [
  [-1.9, 3.6, -13],
  [0.15, 2.9, -14.2],
  [2.0, 3.8, -13.2],
  [-1.8, 0.95, -12.4],
  [0.35, 0.2, -13.6],
  [1.95, 1.05, -12.6],
];

/**
 * Where the nth world hangs. The first six have hand-picked places; any more
 * hang further back in a seeded scatter, so no two share a spot.
 */
export function worldPlace(index: number, tall: boolean): Place {
  const near = tall ? TALL_PLACES : WIDE_PLACES;
  const place = near[index];
  if (place) return place;
  const rng = createRng(`discovery-place:${index}`);
  const columns = tall ? 3 : 5;
  const column = (index - near.length) % columns;
  const row = Math.floor((index - near.length) / columns);
  const spread = tall ? 2 : 3.4;
  // Jitter stays well inside the grid spacing, so neighbours never touch.
  return [
    (column - (columns - 1) / 2) * spread + (rng() - 0.5) * 0.6,
    (tall ? 6 : 4.4) - (row % 3) * 3.1 + (rng() - 0.5) * 0.8,
    (tall ? -18 : -17.5) - row * 3 - rng() * 1.2,
  ];
}

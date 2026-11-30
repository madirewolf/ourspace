import type { ModuleDoc } from "@ourspace/core";

/**
 * The river trip, as plain numbers: a winding course and one island per
 * module, alternating banks. Pure, so a profile always gets the same river.
 * The scene turns `course` into a Catmull-Rom curve; control point k sits at
 * curve parameter k / (course.length - 1), which is where the boat stops.
 */

export type Vec3 = [number, number, number];

export const RIVER = {
  /** Distance downstream between stops. */
  spacing: 10,
  /** How far the course swings left and right. */
  swing: 2.6,
  /** Island centre distance from the course. */
  islandOffset: 4.6,
} as const;

export interface IslandStop {
  module: ModuleDoc;
  /** Curve parameter (0..1) where the boat pauses for this island. */
  t: number;
  /** Island centre, on the water (y = 0). */
  island: Vec3;
  /** -1 for the left bank, 1 for the right (as you travel). */
  side: -1 | 1;
  radius: number;
}

export interface RiverChart {
  course: Vec3[];
  stops: IslandStop[];
}

export function chartRiver(modules: ModuleDoc[]): RiverChart {
  // A start, one point per island, and a last bend past the final island.
  const count = modules.length + 2;
  const course: Vec3[] = [];
  for (let index = 0; index < count; index++) {
    const x = Math.sin(index * 1.25) * RIVER.swing;
    course.push([round(x), 0, round(-index * RIVER.spacing)]);
  }
  const stops = modules.map((module, index): IslandStop => {
    const k = index + 1;
    const before = course[k - 1];
    const after = course[k + 1];
    // Perpendicular to the local direction of travel, on the water plane.
    let dx = after[0] - before[0];
    let dz = after[2] - before[2];
    const length = Math.hypot(dx, dz) || 1;
    dx /= length;
    dz /= length;
    const side: -1 | 1 = index % 2 === 0 ? -1 : 1;
    // Right of the direction of travel (y up).
    const rightX = -dz;
    const rightZ = dx;
    const point = course[k];
    const radius = module.kind === "photos" ? 2.3 : 1.9;
    return {
      module,
      t: k / (count - 1),
      island: [
        round(point[0] + rightX * side * RIVER.islandOffset),
        0,
        round(point[2] + rightZ * side * RIVER.islandOffset),
      ],
      side,
      radius,
    };
  });
  return { course, stops };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

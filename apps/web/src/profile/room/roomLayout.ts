import type { ModuleDoc, ModuleKind } from "@ourspace/core";

/**
 * Where each module lives in a profile room. The room is a corner diorama:
 * a back wall (facing +z), a left wall (facing +x) and an open floor. Pure,
 * so the same profile always furnishes the same room.
 */

export type Vec3 = [number, number, number];

export const ROOM = {
  /** Floor runs -half..half on x and z. */
  half: 4,
  wallHeight: 3.6,
  wallThickness: 0.24,
  slab: 0.32,
} as const;

export type SlotId =
  | "backLeft"
  | "backRight"
  | "leftWall"
  | "floorBackRight"
  | "floorBackLeft"
  | "floorFrontRight"
  | "floorFrontLeft";

export interface Slot {
  id: SlotId;
  /** Wall slots hang things; floor slots stand things up. */
  mount: "wall" | "floor";
  position: Vec3;
  /** Y rotation so the object faces into the room. */
  rotY: number;
  /** Where the camera goes to look at this object up close. */
  view: { eye: Vec3; target: Vec3 };
}

const H = ROOM.half;

export const SLOTS: Record<SlotId, Slot> = {
  backLeft: {
    id: "backLeft",
    mount: "wall",
    position: [-1.25, 1.95, -H],
    rotY: 0,
    view: { eye: [-1.0, 2.0, -0.2], target: [-1.25, 1.85, -H] },
  },
  backRight: {
    id: "backRight",
    mount: "wall",
    position: [2.1, 2.05, -H],
    rotY: 0,
    view: { eye: [2.1, 2.0, -0.6], target: [2.1, 1.9, -H] },
  },
  leftWall: {
    id: "leftWall",
    mount: "wall",
    position: [-H, 1.95, -0.6],
    rotY: Math.PI / 2,
    view: { eye: [-0.4, 2.0, -0.4], target: [-H, 1.85, -0.6] },
  },
  floorBackRight: {
    id: "floorBackRight",
    mount: "floor",
    position: [2.15, 0, -3.15],
    rotY: 0,
    view: { eye: [2.2, 2.2, -0.6], target: [2.15, 0.85, -3.15] },
  },
  floorBackLeft: {
    id: "floorBackLeft",
    mount: "floor",
    position: [-3.05, 0, -3.0],
    rotY: Math.PI / 4,
    view: { eye: [-1.0, 2.3, -1.0], target: [-3.05, 0.85, -3.0] },
  },
  floorFrontRight: {
    id: "floorFrontRight",
    mount: "floor",
    position: [3.0, 0, 0.3],
    rotY: -Math.PI / 3,
    view: { eye: [1.2, 1.9, 2.0], target: [3.0, 0.65, 0.3] },
  },
  floorFrontLeft: {
    id: "floorFrontLeft",
    mount: "floor",
    position: [-3.0, 0, 1.9],
    rotY: Math.PI / 2,
    view: { eye: [-0.6, 2.2, 2.4], target: [-3.0, 0.8, 1.9] },
  },
};

/** Each kind's favourite spots, best first. */
const PREFERENCES: Record<ModuleKind, SlotId[]> = {
  photos: ["backLeft", "backRight", "leftWall"],
  moodboard: ["leftWall", "backRight", "backLeft"],
  music: ["floorBackRight", "floorFrontRight", "floorFrontLeft"],
  text: ["floorBackLeft", "floorFrontLeft", "floorFrontRight"],
};

export interface Placement {
  module: ModuleDoc;
  slot: Slot;
}

/**
 * Seat modules in document order, each in its first free preferred slot.
 * Modules that find no seat are left for the read view.
 */
export function furnish(modules: ModuleDoc[]): { placed: Placement[]; unplaced: ModuleDoc[] } {
  const taken = new Set<SlotId>();
  const placed: Placement[] = [];
  const unplaced: ModuleDoc[] = [];
  for (const module of modules) {
    const id = PREFERENCES[module.kind].find((candidate) => !taken.has(candidate));
    if (!id) {
      unplaced.push(module);
      continue;
    }
    taken.add(id);
    placed.push({ module, slot: SLOTS[id] });
  }
  return { placed, unplaced };
}

/** The overview camera: framed for the viewport's shape. */
export function overviewCamera(aspect: number): { eye: Vec3; target: Vec3; fov: number } {
  // Portrait screens: a wider lens from further back, aimed high so the room
  // sits in the lower part of the screen under the name.
  const t = Math.min(1, Math.max(0, (1.25 - aspect) / 0.75));
  const fov = 32 + t * 16;
  const distance = 14.3 + t * 10;
  const direction: Vec3 = [0.53, 0.44, 0.72];
  const target: Vec3 = [-0.25 + t * 0.8, 1.2 + t * 2.2, -0.6 - t * 0.6];
  return {
    eye: [
      target[0] + direction[0] * distance,
      1.2 + direction[1] * distance,
      target[2] + direction[2] * distance,
    ],
    target,
    fov,
  };
}

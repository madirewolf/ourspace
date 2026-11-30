import { describe, expect, it } from "vitest";
import type { ModuleDoc } from "@ourspace/core";
import { ROOM, SLOTS, furnish } from "../src/profile/room/roomLayout";

const photos = (id: string): ModuleDoc => ({ id, kind: "photos", title: id, items: [] });
const music = (id: string): ModuleDoc => ({ id, kind: "music", title: id, tracks: [] });
const mood = (id: string): ModuleDoc => ({ id, kind: "moodboard", title: id, items: [] });
const text = (id: string): ModuleDoc => ({ id, kind: "text", title: id, body: "" });

describe("furnish", () => {
  it("gives each kind its favourite spot", () => {
    const { placed, unplaced } = furnish([photos("p"), music("m"), mood("b"), text("t")]);
    expect(Object.fromEntries(placed.map((entry) => [entry.module.id, entry.slot.id]))).toEqual({
      p: "backLeft",
      m: "floorBackRight",
      b: "leftWall",
      t: "floorBackLeft",
    });
    expect(unplaced).toEqual([]);
  });

  it("never seats two modules in one slot, and leaves extras for the read view", () => {
    const modules = [photos("a"), photos("b"), photos("c"), mood("d"), music("e"), music("f")];
    const { placed, unplaced } = furnish(modules);
    const slots = placed.map((entry) => entry.slot.id);
    expect(new Set(slots).size).toBe(slots.length);
    expect(unplaced.map((module) => module.id)).toEqual(["d"]);
  });

  it("hangs wall things on walls and stands floor things inside the room", () => {
    for (const slot of Object.values(SLOTS)) {
      const [x, , z] = slot.position;
      expect(Math.abs(x)).toBeLessThanOrEqual(ROOM.half);
      expect(Math.abs(z)).toBeLessThanOrEqual(ROOM.half);
      if (slot.mount === "wall")
        expect(Math.abs(x) === ROOM.half || Math.abs(z) === ROOM.half).toBe(true);
    }
  });
});

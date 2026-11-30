import { describe, expect, it } from "vitest";
import { worldKind, worldPlace } from "../src/discovery/worlds";

const SAMPLE_IDS = ["mara-vale", "ari-flux", "kaito-moss", "june-hex", "odo-bloom", "soft-static"];

describe("discovery worlds", () => {
  it("gives the six sample people six different kinds of world", () => {
    expect(new Set(SAMPLE_IDS.map(worldKind)).size).toBe(6);
  });

  it("keeps a person's kind stable", () => {
    expect(worldKind("mara-vale")).toBe(worldKind("mara-vale"));
  });

  for (const tall of [false, true]) {
    it(`hangs 30 worlds without two sharing a spot (${tall ? "phone" : "desktop"})`, () => {
      const places = Array.from({ length: 30 }, (_, index) => worldPlace(index, tall));
      for (let a = 0; a < places.length; a++) {
        for (let b = a + 1; b < places.length; b++) {
          const [ax, ay, az] = places[a]!;
          const [bx, by, bz] = places[b]!;
          expect(Math.hypot(ax - bx, ay - by, az - bz)).toBeGreaterThan(1.3);
        }
      }
    });
  }

  it("places the same index in the same spot every time", () => {
    expect(worldPlace(11, false)).toEqual(worldPlace(11, false));
  });
});

describe("uprightFov", () => {
  it("keeps the lens on wide screens and widens it on tall phones, within a cap", async () => {
    const { uprightFov } = await import("../src/profile/worlds/lens");
    expect(uprightFov(55, 1.6, true)).toBe(55);
    const phone = uprightFov(55, 412 / 915, true);
    expect(phone).toBeGreaterThan(55);
    expect(uprightFov(62, 0.4, false)).toBe(78);
  });
});

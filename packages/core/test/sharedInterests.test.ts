import { describe, expect, it } from "vitest";
import { INTERESTS, MAX_INTERESTS } from "../src/matching";
import { CRAFTS } from "../src/archetypes";
import { craftsFromInterests, interestsFromCrafts } from "../src/sharedInterests";

describe("one interests thread", () => {
  it("suggests real circle interests from a space's crafts, capped", () => {
    const ids = new Set(INTERESTS.map((i) => i.id));
    const all = interestsFromCrafts(CRAFTS.map((c) => c.id));
    expect(all.length).toBe(MAX_INTERESTS);
    for (const id of all) expect(ids.has(id)).toBe(true);
    expect(interestsFromCrafts(["music"])).toEqual(["making-music", "live-music"]);
  });

  it("maps every craft somewhere and back", () => {
    for (const craft of CRAFTS) {
      const interests = interestsFromCrafts([craft.id]);
      expect(interests.length).toBeGreaterThan(0);
      expect(craftsFromInterests(interests)).toContain(craft.id);
    }
  });
});

import { describe, expect, it } from "vitest";
import { placeOf } from "../src/components/compassPlaces";

describe("map places", () => {
  it("keeps your own rooms under Home and other people's under Wander", () => {
    expect(placeOf({ name: "profile" })).toBe("home");
    expect(placeOf({ name: "gallery", moduleId: "m" })).toBe("home");
    expect(placeOf({ name: "discovery" })).toBe("wander");
    expect(placeOf({ name: "visitorRave", username: "sam", moduleId: "m" })).toBe("wander");
    expect(placeOf({ name: "circles" })).toBe("circles");
  });
});

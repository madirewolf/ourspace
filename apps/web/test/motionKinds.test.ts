import { describe, expect, it } from "vitest";
import { inferTransition, isRoom } from "../src/motion/kinds";

describe("inferTransition", () => {
  it("crumples the page when walking into a room", () => {
    expect(inferTransition({ name: "profile" }, { name: "gallery", moduleId: "m1" })).toBe(
      "crumple",
    );
    expect(
      inferTransition(
        { name: "visitor", username: "sam" },
        { name: "visitorRave", username: "sam", moduleId: "m2" },
      ),
    ).toBe("crumple");
  });

  it("unfolds a page when leaving a room, whichever way you leave", () => {
    expect(inferTransition({ name: "rave", moduleId: "m1" }, { name: "profile" })).toBe("unfold");
    expect(inferTransition({ name: "discovery" }, { name: "visitor", username: "sam" }, true)).toBe(
      "unfold",
    );
  });

  it("tears forward between flat pages and tears the other way on back", () => {
    expect(inferTransition({ name: "profile" }, { name: "visitor", username: "sam" })).toBe("fade");
    expect(inferTransition({ name: "visitor", username: "sam" }, { name: "profile" }, true)).toBe(
      "back",
    );
  });

  it("knows which screens are rooms", () => {
    expect(isRoom({ name: "discovery" })).toBe(true);
    expect(isRoom({ name: "profile" })).toBe(false);
  });
});

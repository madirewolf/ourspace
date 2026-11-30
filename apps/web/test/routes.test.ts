import { describe, expect, it } from "vitest";
import { pathToScreen, screenToPath } from "../src/routes";

describe("routes", () => {
  it("maps someone else's space both ways", () => {
    const screen = { name: "visitor", username: "maravale" } as const;
    expect(screenToPath(screen, "samellery")).toBe("/@maravale");
    expect(pathToScreen("/@maravale", "samellery")).toEqual(screen);
  });

  it("treats your own username as your space", () => {
    expect(pathToScreen("/@SamEllery", "samellery")).toEqual({ name: "profile" });
    expect(screenToPath({ name: "profile" }, "samellery")).toBe("/@samellery");
    expect(screenToPath({ name: "profile" }, null)).toBe("/");
  });

  it("round-trips rooms and sound rooms", () => {
    const screens = [
      { name: "visitorGallery", username: "ariflux", moduleId: "ari-flux-photos" },
      { name: "visitorRave", username: "ariflux", moduleId: "ari-flux-music" },
    ] as const;
    for (const screen of screens) {
      expect(pathToScreen(screenToPath(screen, null), null)).toEqual(screen);
    }
    expect(pathToScreen("/@me/room/abc", "me")).toEqual({ name: "gallery", moduleId: "abc" });
    expect(pathToScreen("/@me/sound/abc", "me")).toEqual({ name: "rave", moduleId: "abc" });
  });

  it("maps reel topics both ways", () => {
    expect(pathToScreen("/reels", null)).toEqual({ name: "reels" });
    expect(pathToScreen("/reels/cooking", "me")).toEqual({ name: "reels", topic: "cooking" });
    expect(pathToScreen("/watch/saved", "me")).toEqual({ name: "reels", topic: "saved" });
    expect(pathToScreen("/watch", null)).toEqual({ name: "reels" });
    expect(screenToPath({ name: "reels", topic: "cooking" }, "me")).toBe("/watch/cooking");
    expect(screenToPath({ name: "reels" }, null)).toBe("/watch");
    expect(pathToScreen("/reels/cooking/extra", null)).toBeNull();
  });

  it("knows the orbit and the root", () => {
    expect(pathToScreen("/discover", null)).toEqual({ name: "discovery" });
    expect(pathToScreen("/", null)).toEqual({ name: "profile" });
  });

  it("maps the friend circle page both ways", () => {
    expect(pathToScreen("/circles", "me")).toEqual({ name: "circles" });
    expect(screenToPath({ name: "circles" }, "me")).toBe("/circles");
  });

  it("rejects unknown or malformed paths", () => {
    expect(pathToScreen("/nope", null)).toBeNull();
    expect(pathToScreen("/@", null)).toBeNull();
    expect(pathToScreen("/@bad%zz", null)).toBeNull();
    expect(pathToScreen("/@a/elsewhere/x", null)).toBeNull();
  });
});

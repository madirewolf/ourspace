import { describe, expect, it } from "vitest";
import type { ProfileDoc } from "@ourspace/core";
import { inlineSrcs, mediaSrcs, removedSrcs, replaceSrcs } from "../src/backend/mediaRefs";
import { normalizeUsername, usernameProblem } from "../src/backend/username";

const avatar = {
  version: 1,
  skin: "#000",
  hairColor: "#000",
  eyeColor: "#000",
  top: "#000",
  bottom: "#000",
  shoes: "#000",
  hairStyle: "short",
  accessory: "none",
} as const;

function profile(): ProfileDoc {
  return {
    version: 1,
    name: "Sam",
    username: "sam",
    about: "",
    avatar,
    crafts: [],
    modules: [
      { id: "p", kind: "photos", title: "Works", items: [{ id: "1", src: "data:image/jpeg;a" }] },
      {
        id: "m",
        kind: "moodboard",
        title: "Mood",
        items: [
          { id: "2", kind: "image", src: "https://x/media/u/2.jpg" },
          { id: "3", kind: "note", text: "hi" },
        ],
      },
      {
        id: "s",
        kind: "music",
        title: "Sounds",
        tracks: [
          { id: "4", title: "a", src: "blob:abc" },
          { id: "5", title: "b" },
        ],
      },
      { id: "t", kind: "text", title: "Words", body: "x" },
    ],
  };
}

describe("media references", () => {
  it("lists every image and audio src", () => {
    expect(mediaSrcs(profile())).toEqual([
      "data:image/jpeg;a",
      "https://x/media/u/2.jpg",
      "blob:abc",
    ]);
  });

  it("finds media held only in the browser", () => {
    expect(inlineSrcs(profile())).toEqual(["data:image/jpeg;a", "blob:abc"]);
  });

  it("swaps uploaded srcs without touching the rest", () => {
    const swapped = replaceSrcs(profile(), new Map([["blob:abc", "https://x/media/u/4.mp3"]]));
    expect(mediaSrcs(swapped)).toEqual([
      "data:image/jpeg;a",
      "https://x/media/u/2.jpg",
      "https://x/media/u/4.mp3",
    ]);
  });

  it("reports media that left the profile", () => {
    const before = profile();
    const after = { ...before, modules: before.modules.filter((m) => m.id !== "m") };
    expect(removedSrcs(before, after)).toEqual(["https://x/media/u/2.jpg"]);
  });
});

describe("usernames", () => {
  it("normalizes typed handles", () => {
    expect(normalizeUsername(" @Sam.Ellery ")).toBe("sam_ellery");
  });

  it("explains invalid handles", () => {
    expect(usernameProblem("ab")).not.toBeNull();
    expect(usernameProblem("sam_ellery")).toBeNull();
  });
});

describe("parseSignInLink", () => {
  it("reads the one-time token and its kind from a pasted email link", async () => {
    const { parseSignInLink } = await import("../src/backend/signInLink");
    const link =
      "https://sqbgvokxizyhbbizegil.supabase.co/auth/v1/verify?token=abc123&type=magiclink&redirect_to=https://ourspace-lake.vercel.app";
    expect(parseSignInLink(link)).toEqual({ tokenHash: "abc123", type: "magiclink" });
    expect(parseSignInLink("https://x/verify?token=t&type=weird").type).toBe("email");
    expect(parseSignInLink("123456").tokenHash).toBeNull();
    const wrapped = `https://www.google.com/url?q=${encodeURIComponent(link)}&sa=D`;
    expect(parseSignInLink(wrapped)).toEqual({ tokenHash: "abc123", type: "magiclink" });
  });
});

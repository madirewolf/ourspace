import { describe, expect, it } from "vitest";
import { hasWatchChoices, rankForWatch, type WatchCandidate } from "../src";

const video = (id: string, patch: Partial<WatchCandidate> = {}): WatchCandidate => ({
  id,
  topic: "cooking",
  username: "",
  credit: "",
  createdAt: "2026-11-30T00:00:00Z",
  ...patch,
});

describe("watch", () => {
  it("shows nothing the viewer did not choose", () => {
    const picks = rankForWatch(
      [video("a", { topic: "art" }), video("b", { topic: "music", username: "mara" })],
      {
        topics: ["cooking"],
        follows: [],
        saved: [],
      },
    );
    expect(picks).toEqual([]);
    expect(hasWatchChoices({ topics: [], follows: [], saved: [] })).toBe(false);
  });

  it("explains every pick and ranks more reasons first, then newest", () => {
    const picks = rankForWatch(
      [
        video("old", { createdAt: "2026-11-01T00:00:00Z" }),
        video("new", { createdAt: "2026-11-29T00:00:00Z" }),
        video("friend", { topic: "art", username: "Mara", createdAt: "2026-10-01T00:00:00Z" }),
        video("both", { username: "mara", createdAt: "2026-09-01T00:00:00Z" }),
      ],
      { topics: ["cooking"], follows: ["mara"], saved: [] },
    );
    expect(picks.map((p) => p.id)).toEqual(["both", "friend", "new", "old"]);
    expect(picks[0]?.reasons).toEqual([
      { kind: "follow", username: "mara" },
      { kind: "topic", topic: "cooking" },
    ]);
  });

  it("uses saves to find more by the same maker, and leaves saved videos out", () => {
    const saved = video("s", { topic: "music", credit: "Pianote" });
    const picks = rankForWatch(
      [
        saved,
        video("more", { topic: "music", credit: "pianote " }),
        video("other", { topic: "music" }),
      ],
      { topics: [], follows: [], saved: [saved] },
    );
    expect(picks).toEqual([{ id: "more", reasons: [{ kind: "savedMaker", maker: "pianote " }] }]);
  });

  it("is stable for the same input", () => {
    const input = [video("b"), video("a"), video("a")];
    const choices = { topics: ["cooking"], follows: [], saved: [] };
    expect(rankForWatch(input, choices).map((p) => p.id)).toEqual(["a", "b"]);
  });
});

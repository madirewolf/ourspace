import { describe, expect, it } from "vitest";
import { formatReelLength, reelDraftProblems, REEL_TOPICS, type ReelDraft } from "../src";

const good: ReelDraft = {
  topic: "cooking",
  title: "Folding dumplings",
  note: "",
  fileType: "video/mp4",
  fileBytes: 5_000_000,
  durationSeconds: 42,
};

describe("reels", () => {
  it("accepts a short video with a topic and title", () => {
    expect(reelDraftProblems(good)).toEqual([]);
  });

  it("explains what is wrong in plain words", () => {
    expect(
      reelDraftProblems({
        ...good,
        topic: "everything",
        title: "  ",
        fileType: "video/x-msvideo",
        fileBytes: 60 * 1024 * 1024,
        durationSeconds: 200,
      }),
    ).toEqual([
      "Pick a topic.",
      "Give it a title.",
      "Use an MP4, WebM or MOV video.",
      "Keep the video under 50 MB.",
      "Keep it to 3 minutes or less.",
    ]);
    expect(reelDraftProblems({ ...good, durationSeconds: Number.NaN })).toEqual([
      "This video couldn't be read. Try another file.",
    ]);
  });

  it("has topic ids the database and URLs accept", () => {
    for (const topic of REEL_TOPICS) expect(topic.id).toMatch(/^[a-z]+$/);
    expect(new Set(REEL_TOPICS.map((t) => t.id)).size).toBe(REEL_TOPICS.length);
  });

  it("formats lengths", () => {
    expect(formatReelLength(65)).toBe("1:05");
    expect(formatReelLength(180)).toBe("3:00");
  });
});

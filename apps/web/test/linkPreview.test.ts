import { describe, expect, it } from "vitest";
import { personalizeHtml, previewImage, usernameFromPath } from "../src/linkPreview";

const SHELL = `<html><head>
    <meta name="description" content="generic" />
    <meta property="og:title" content="generic" />
    <meta name="twitter:card" content="summary" />
    <title>ourspace — generic</title>
  </head><body></body></html>`;

describe("usernameFromPath", () => {
  it("reads profile, room and sound paths", () => {
    expect(usernameFromPath("/@MaraVale")).toBe("maravale");
    expect(usernameFromPath("/@sam_e/room/abc")).toBe("sam_e");
    expect(usernameFromPath("/discover")).toBeNull();
    expect(usernameFromPath("/@a")).toBeNull();
  });
});

describe("previewImage", () => {
  it("prefers uploaded photos, then moodboard images, never inline data", () => {
    const modules = [
      { kind: "moodboard", items: [{ kind: "image", src: "https://x/mood.jpg" }] },
      { kind: "photos", items: [{ src: "data:image/png;base64,AA" }, { src: "https://x/p.jpg" }] },
    ];
    expect(previewImage(modules)).toBe("https://x/p.jpg");
    expect(previewImage([modules[0]])).toBe("https://x/mood.jpg");
    expect(previewImage("nope")).toBeNull();
  });
});

describe("personalizeHtml", () => {
  it("swaps the generic card for the person's, escaping their words", () => {
    const html = personalizeHtml(
      SHELL,
      {
        username: "sam",
        name: 'Sam "<b>"',
        about: "Paints   rivers.",
        modules: [{ kind: "photos", items: [{ src: "https://x/p.jpg" }] }],
      },
      "https://ourspace.example/@sam",
    );
    expect(html).not.toContain("generic");
    expect(html).toContain("<title>Sam &quot;&lt;b&gt;&quot; (@sam) on ourspace</title>");
    expect(html).toContain('<meta property="og:description" content="Paints rivers." />');
    expect(html).toContain('<meta property="og:image" content="https://x/p.jpg" />');
    expect(html).toContain('content="summary_large_image"');
    expect(html.match(/twitter:card/g)).toHaveLength(1);
  });

  it("falls back to a friendly line when there is no about text", () => {
    const html = personalizeHtml(
      SHELL,
      { username: "lee", name: "Lee", about: "", modules: [] },
      "u",
    );
    expect(html).toContain("Visit Lee&#39;s space on ourspace.");
    expect(html).toContain('<meta name="twitter:card" content="summary" />');
  });
});

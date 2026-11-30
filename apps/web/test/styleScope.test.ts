import { describe, expect, it } from "vitest";
import { scopeCss, scopeSelector } from "../styleScope";

describe("style scoping", () => {
  it("scopes every selector without changing its specificity", () => {
    expect(scopeSelector(".btn", "soft")).toBe(':where(html[data-style="soft"]) .btn');
    expect(scopeSelector(":root", "soft")).toBe(':root:where([data-style="soft"])');
    expect(scopeSelector('html[data-scene="room"] .x', "soft")).toBe(
      'html:where([data-style="soft"])[data-scene="room"] .x',
    );
    expect(scopeSelector("::view-transition-old(root)", "soft")).toBe(
      'html:where([data-style="soft"])::view-transition-old(root)',
    );
  });

  it("leaves keyframes alone and scopes rules inside media queries", () => {
    const out = scopeCss(
      "@keyframes boil { from { opacity: 0 } } @media (max-width: 9px) { .a, body .b { color: red } }",
      "soft",
    );
    expect(out).toContain("from { opacity: 0 }");
    expect(out).toContain(':where(html[data-style="soft"]) .a');
    expect(out).toContain(':where(html[data-style="soft"]) body .b');
  });
});

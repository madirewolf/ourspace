import { describe, expect, it } from "vitest";
import { titleFor } from "../src/components/titleCards";

const ctx = {
  ownNoun: "river",
  sectionTitle: (id: string) => (id === "w" ? "Works" : undefined),
};

describe("arrival title cards", () => {
  it("names where you arrived in the word list's words", () => {
    expect(titleFor({ name: "profile" }, ctx)).toEqual({ kicker: "home", title: "your river" });
    expect(titleFor({ name: "gallery", moduleId: "w" }, ctx).title).toBe("Works");
    expect(titleFor({ name: "gallery", moduleId: "x" }, ctx).title).toBe("your gallery");
    expect(titleFor({ name: "visitor", username: "maya" }, ctx)).toEqual({
      kicker: "wander",
      title: "@maya's space",
    });
    expect(titleFor({ name: "circles" }, ctx).kicker).toBe("circles");
  });
});

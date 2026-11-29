import { describe, expect, it } from "vitest";
import {
  agesCompatible,
  answersComplete,
  explainFit,
  formCircles,
  historyFromVotes,
  pairFit,
  roughenPoint,
  type CircleAnswers,
  type Person,
} from "../src/matching";
import { sampleNeighbours } from "../src/matchingSamples";

const base: CircleAnswers = {
  version: 1,
  interests: ["cooking", "hiking", "film"],
  city: "Toronto",
  point: { lat: 43.66, lng: -79.4 },
  reach: 6,
  slots: ["weekend-days"],
  energy: "between",
  seeking: "friends",
  ageBand: "25-34",
};

function person(id: string, patch: Partial<CircleAnswers> = {}): Person {
  return { id, answers: { ...base, ...patch } };
}

describe("taps", () => {
  it("rounds location to a coarse grid", () => {
    const p = roughenPoint(43.65432, -79.38765);
    expect(p).toEqual({ lat: 43.66, lng: -79.38 });
  });

  it("needs 3 to 5 interests and every answer", () => {
    expect(answersComplete(base)).toBe(true);
    expect(answersComplete({ ...base, interests: ["cooking"] })).toBe(false);
    expect(answersComplete({ ...base, slots: [] })).toBe(false);
    expect(answersComplete({ ...base, city: " " })).toBe(false);
  });
});

describe("pairs", () => {
  it("keeps minors with minors and adults in neighbouring bands", () => {
    expect(agesCompatible("16-17", "18-24")).toBe(false);
    expect(agesCompatible("16-17", "16-17")).toBe(true);
    expect(agesCompatible("18-24", "25-34")).toBe(true);
    expect(agesCompatible("18-24", "35-49")).toBe(false);
  });

  it("refuses people too far apart, with no shared time, or blocked", () => {
    expect(pairFit(base, { ...base, point: { lat: 44.5, lng: -79.4 } })).toBeNull();
    expect(pairFit(base, { ...base, slots: ["weekday-evenings"] })).toBeNull();
    expect(pairFit(base, base, "blocked")).toBeNull();
  });

  it("falls back to the same city when someone skipped location", () => {
    const { point: _ignored, ...noPoint } = base;
    void _ignored;
    expect(pairFit(base, { ...noPoint, city: " toronto " })?.distance).toBe("same-city");
    expect(pairFit(base, { ...noPoint, city: "Montreal" })).toBeNull();
  });

  it("scores shared interests above neighbouring ones, and bonds above both", () => {
    const shared = pairFit(base, { ...base, interests: ["cooking", "books", "yoga"] });
    const near = pairFit(base, { ...base, interests: ["baking", "books", "yoga"] });
    expect(shared && near && shared.score > near.score).toBe(true);
    const bonded = pairFit(base, { ...base, interests: ["baking", "books", "yoga"] }, "bonded");
    expect(bonded && near && bonded.score > near.score).toBe(true);
  });

  it("explains a match in plain words", () => {
    const reasons = explainFit(base, { ...base, interests: ["cooking", "baking", "yoga"] });
    expect(reasons[0]).toBe("You both picked cooking");
    expect(reasons[1]).toContain("baking");
    expect(reasons.some((r) => r.startsWith("Free weekend daytime"))).toBe(true);
  });
});

describe("meet again", () => {
  it("bonds only on mutual yes and blocks on any no", () => {
    const history = historyFromVotes([
      { from: "a", to: "b", again: true },
      { from: "b", to: "a", again: true },
      { from: "a", to: "c", again: true },
      { from: "c", to: "a", again: false },
      { from: "b", to: "c", again: true },
    ]);
    expect(history.get("a|b")).toBe("bonded");
    expect(history.get("a|c")).toBe("blocked");
    expect(history.get("b|c")).toBeUndefined();
  });
});

describe("circles", () => {
  const town = sampleNeighbours(80, "test", {
    city: "Toronto",
    point: { lat: 43.65, lng: -79.38 },
  });

  it("is reproducible", () => {
    expect(formCircles(town, { seed: "x" })).toEqual(formCircles(town, { seed: "x" }));
  });

  it("only groups people who all fit each other, around a shared interest and time", () => {
    const { circles, waiting } = formCircles(town);
    const byId = new Map(town.map((p) => [p.id, p]));
    const placed = circles.flatMap((c) => c.memberIds);
    expect(new Set(placed).size).toBe(placed.length);
    expect(placed.length + waiting.length).toBe(town.length);
    // Most of a dense town should find a circle.
    expect(placed.length / town.length).toBeGreaterThan(0.7);

    for (const circle of circles) {
      expect(circle.memberIds.length).toBeGreaterThanOrEqual(3);
      expect(circle.memberIds.length).toBeLessThanOrEqual(6);
      const members = circle.memberIds.map((id) => byId.get(id)!.answers);
      for (const m of members) expect(m.slots).toContain(circle.slot);
      const outsiders = circle.memberIds.filter(
        (id) => !byId.get(id)!.answers.interests.includes(circle.anchor),
      );
      expect(outsiders.length).toBeLessThanOrEqual(1);
      if (outsiders.length === 1) expect(circle.explorerId).toBe(outsiders[0]);
      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) {
          expect(pairFit(members[i]!, members[j]!)).not.toBeNull();
        }
      }
    }
  });

  it("leaves someone waiting rather than force a bad circle", () => {
    const lonely = person("far", { point: { lat: 49, lng: -123 }, city: "Vancouver" });
    const { waiting } = formCircles([...town, lonely]);
    expect(waiting).toContain("far");
  });

  it("never regroups a blocked pair and keeps a bonded pair together", () => {
    const four = [person("a"), person("b"), person("c"), person("d")];
    const blocked = formCircles(four, { votes: [{ from: "a", to: "b", again: false }] });
    for (const c of blocked.circles) {
      expect(c.memberIds.includes("a") && c.memberIds.includes("b")).toBe(false);
    }

    const pool = sampleNeighbours(40, "bond", {
      city: "Toronto",
      point: { lat: 43.65, lng: -79.38 },
    });
    const first = formCircles(pool).circles[0]!;
    const [x, y] = first.memberIds as [string, string];
    const votes = [
      { from: x, to: y, again: true },
      { from: y, to: x, again: true },
    ];
    const again = formCircles(pool, { seed: "round-2", votes });
    const home = again.circles.find((c) => c.memberIds.includes(x));
    expect(home?.memberIds).toContain(y);
  });
});

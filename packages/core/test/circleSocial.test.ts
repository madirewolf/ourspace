import { describe, expect, it } from "vitest";
import { formCircles, pairFit, type CircleAnswers, type Person } from "../src/matching";
import { sampleNeighbours } from "../src/matchingSamples";
import {
  assignRoles,
  commonGround,
  guessCards,
  planOptions,
  suggestMixers,
  tallyPlan,
  visibleAnswers,
  warmupQuestionFor,
  warmupStage,
} from "../src/circleSocial";

const base: CircleAnswers = {
  version: 1,
  interests: ["cooking", "hiking", "film"],
  city: "Toronto",
  point: { lat: 43.66, lng: -79.4 },
  reach: 15,
  slots: ["weekend-days"],
  energy: "between",
  seeking: "friends",
  ageBand: "25-34",
};
const town = sampleNeighbours(80, "social", {
  city: "Toronto",
  point: { lat: 43.65, lng: -79.38 },
});

describe("crews", () => {
  it("keeps friends who join together in the same circle, with someone new", () => {
    const me: Person = { id: "me", answers: base };
    // A friend with nothing in common on paper: different interests and age band.
    const friend: Person = {
      id: "friend",
      answers: { ...base, interests: ["tech", "languages", "running"], ageBand: "35-49" },
    };
    const { circles, waiting } = formCircles([me, friend, ...town], { crews: [["me", "friend"]] });
    const mine = circles.find((c) => c.memberIds.includes("me"));
    if (mine) {
      expect(mine.memberIds).toContain("friend");
      expect(mine.memberIds.length).toBeGreaterThanOrEqual(3);
      expect(mine.memberIds.length).toBeLessThanOrEqual(6);
    } else {
      expect(waiting).toEqual(expect.arrayContaining(["me", "friend"]));
    }
    expect(mine).toBeDefined();
  });

  it("never splits a crew and never makes a circle of only the crew", () => {
    const trio: Person[] = ["a", "b", "c"].map((id) => ({ id, answers: base }));
    const alone = formCircles(trio, { crews: [["a", "b", "c"]] });
    expect(alone.circles).toHaveLength(0);
    expect(alone.waiting.sort()).toEqual(["a", "b", "c"]);

    const crews = [
      [town[0]!.id, town[1]!.id],
      [town[2]!.id, town[3]!.id, town[4]!.id],
    ];
    const { circles } = formCircles(town, { crews });
    for (const crew of crews) {
      const homes = new Set(crew.map((id) => circles.find((c) => c.memberIds.includes(id))?.id));
      expect(homes.size).toBe(1);
    }
    for (const c of circles) expect(c.memberIds.length).toBeLessThanOrEqual(6);
  });

  it("still keeps strangers apart when they don't fit", () => {
    const friend: Person = { id: "friend", answers: { ...base, ageBand: "50+" } };
    const { circles } = formCircles([{ id: "me", answers: base }, friend, ...town], {
      crews: [["me", "friend"]],
    });
    const byId = new Map([...town, friend].map((p) => [p.id, p.answers]));
    const mine = circles.find((c) => c.memberIds.includes("friend"));
    for (const id of mine?.memberIds ?? []) {
      if (id === "me" || id === "friend") continue;
      expect(pairFit(byId.get("friend")!, byId.get(id)!)).not.toBeNull();
    }
  });
});

describe("warm-up", () => {
  it("gives a circle the same question all round", () => {
    expect(warmupQuestionFor("c1", 1)).toEqual(warmupQuestionFor("c1", 1));
  });

  it("seals answers until you answer", () => {
    const answers = { a: "tea", b: "toast" };
    expect(visibleAnswers(answers, "me")).toEqual({});
    expect(visibleAnswers({ ...answers, me: " " }, "me")).toEqual({});
    expect(Object.keys(visibleAnswers({ ...answers, me: "soup" }, "me"))).toHaveLength(3);
  });

  it("deals guess cards without the viewer's own answer", () => {
    expect(guessCards({ a: "tea", b: "toast" }, "me", "s")).toEqual([]);
    const cards = guessCards({ a: "tea", b: "toast", me: "soup" }, "me", "s");
    expect(cards.map((c) => c.writerId).sort()).toEqual(["a", "b"]);
  });

  it("moves in slow steps", () => {
    expect(warmupStage({ answered: false, photosDone: true, planChosen: true })).toBe("question");
    expect(warmupStage({ answered: true, photosDone: false, planChosen: false })).toBe("photos");
    expect(warmupStage({ answered: true, photosDone: true, planChosen: false })).toBe("plan");
    expect(warmupStage({ answered: true, photosDone: true, planChosen: true })).toBe("ready");
  });

  it("finds common ground", () => {
    const lines = commonGround([base, { ...base, interests: ["cooking", "books", "yoga"] }, base]);
    expect(lines[0]).toBe("All of you picked cooking");
    expect(lines).toContain("Everyone is free weekend daytime");
  });
});

describe("plan and roles", () => {
  it("offers three ideas led by the circle's own interest", () => {
    const options = planOptions({ id: "c1", anchor: "cooking" });
    expect(options).toHaveLength(3);
    expect(options[0]!.id).toBe("cooking");
    expect(new Set(options.map((o) => o.id)).size).toBe(3);
  });

  it("needs more than half the circle to settle a plan", () => {
    expect(tallyPlan({ a: "x", b: "x" }, 4).winner).toBeUndefined();
    expect(tallyPlan({ a: "x", b: "x", c: "x", d: "y" }, 4).winner).toBe("x");
  });

  it("gives everyone a different small role", () => {
    const roles = assignRoles(["a", "b", "c", "d"], "c1");
    expect(new Set(Object.values(roles).map((r) => r.id)).size).toBe(4);
    expect(assignRoles(["d", "c", "b", "a"], "c1")).toEqual(roles);
  });
});

describe("circles meeting circles", () => {
  it("pairs compatible circles at most once each, within the headcount cap", () => {
    const { circles } = formCircles(town);
    const mixers = suggestMixers(circles, town);
    expect(mixers.length).toBeGreaterThan(0);
    const used = mixers.flatMap((m) => m.circleIds);
    expect(new Set(used).size).toBe(used.length);
    const byId = new Map(circles.map((c) => [c.id, c]));
    for (const mixer of mixers) {
      const [a, b] = mixer.circleIds.map((id) => byId.get(id)!);
      expect(a!.slot).toBe(b!.slot);
      expect(mixer.headcount).toBeLessThanOrEqual(12);
    }
  });

  it("never mixes minors with adults", () => {
    const teens = sampleNeighbours(30, "teens", { city: "Toronto", ageBand: "16-17" });
    const all = [...town, ...teens];
    const { circles } = formCircles(all);
    const age = new Map(all.map((p) => [p.id, p.answers.ageBand]));
    const byId = new Map(circles.map((c) => [c.id, c]));
    for (const mixer of suggestMixers(circles, all)) {
      const ages = mixer.circleIds.flatMap((id) => byId.get(id)!.memberIds.map((m) => age.get(m)));
      const minors = ages.filter((a) => a === "16-17").length;
      expect(minors === 0 || minors === ages.length).toBe(true);
    }
  });
});

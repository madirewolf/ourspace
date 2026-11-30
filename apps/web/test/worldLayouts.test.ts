import { describe, expect, it } from "vitest";
import { WORLD_TEMPLATE_IDS, worldTemplateOf, type ModuleDoc } from "@ourspace/core";
import { chartRiver, RIVER } from "../src/profile/worlds/river/riverLayout";
import { chartPlanet, landAt } from "../src/profile/worlds/planet/planetLayout";
import { WORLD_TEMPLATES } from "../src/profile/worlds/registry";
import { buildPlaces, type WorldPlace } from "../src/profile/worlds/places";

function modules(count: number): WorldPlace[] {
  return buildPlaces(moduleDocs(count), [], 99);
}

function moduleDocs(count: number): ModuleDoc[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `m${index}`,
    kind: "text" as const,
    title: `Module ${index}`,
    body: "",
  }));
}

describe("world templates", () => {
  it("defaults to the room and ignores unknown templates", () => {
    expect(worldTemplateOf(null)).toBe("room");
    expect(worldTemplateOf({})).toBe("room");
    expect(worldTemplateOf({ world: { template: "river" } })).toBe("river");
    // A stored template this build doesn't know yet still shows something.
    expect(worldTemplateOf({ world: { template: "garden" as never } })).toBe("room");
  });

  it("has registry metadata for every template", () => {
    for (const id of WORLD_TEMPLATE_IDS) expect(WORLD_TEMPLATES[id].id).toBe(id);
  });
});

describe("river chart", () => {
  it("puts one island per module, alternating banks, away from the course", () => {
    const chart = chartRiver(modules(5));
    expect(chart.course).toHaveLength(7);
    expect(chart.stops.map((stop) => stop.side)).toEqual([-1, 1, -1, 1, -1]);
    chart.stops.forEach((stop, index) => {
      const point = chart.course[index + 1];
      const distance = Math.hypot(stop.island[0] - point[0], stop.island[2] - point[2]);
      expect(distance).toBeCloseTo(RIVER.islandOffset, 2);
      expect(stop.t).toBeCloseTo((index + 1) / 6);
    });
  });

  it("is deterministic and handles an empty profile", () => {
    expect(chartRiver(modules(3))).toEqual(chartRiver(modules(3)));
    expect(chartRiver([]).stops).toEqual([]);
  });
});

describe("planet chart", () => {
  it("is seeded by username", () => {
    expect(chartPlanet(modules(4), "sam")).toEqual(chartPlanet(modules(4), "sam"));
    expect(chartPlanet(modules(4), "sam")).not.toEqual(chartPlanet(modules(4), "june"));
  });

  it("puts each continent's middle on land that belongs to it", () => {
    const continents = chartPlanet(modules(6), "sam");
    continents.forEach((continent, index) => {
      const length = Math.hypot(...continent.center);
      expect(length).toBeCloseTo(1, 5);
      expect(landAt(continent.center, continents)).toBe(index);
    });
  });

  it("leaves the far side of a lone continent as sea", () => {
    const [only] = chartPlanet(modules(1), "sam");
    const opposite: [number, number, number] = [-only.center[0], -only.center[1], -only.center[2]];
    expect(landAt(opposite, [only])).toBe(-1);
  });
});

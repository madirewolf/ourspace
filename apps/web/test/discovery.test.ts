import { describe, expect, it } from "vitest";
import type { ProfileDoc } from "@ourspace/core";
import type { DiscoveryCreator } from "../src/discovery/catalog";
import {
  creatorFromProfile,
  mergeDiscovery,
  NEW_FOR_DAYS,
  SAMPLE_TOP_UP_BELOW,
} from "../src/data/discoveryList";

const avatar = {
  version: 1,
  skin: "#000",
  hairColor: "#000",
  eyeColor: "#000",
  top: "#111",
  bottom: "#222",
  shoes: "#000",
  hairStyle: "short",
  accessory: "none",
} as const;

function doc(username: string): ProfileDoc {
  return { version: 1, name: username, username, about: "", avatar, crafts: [], modules: [] };
}

const NOW = Date.parse("2026-11-29T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

function person(username: string): DiscoveryCreator {
  return creatorFromProfile({ doc: doc(username), createdAt: daysAgo(1) }, NOW);
}

function sample(username: string): DiscoveryCreator {
  return { ...person(username), id: username, sample: true };
}

describe("creatorFromProfile", () => {
  it("marks recent sign-ups as new and colors the planet from the avatar", () => {
    const fresh = creatorFromProfile({ doc: doc("sam"), createdAt: daysAgo(2) }, NOW);
    expect(fresh).toMatchObject({ id: "user:sam", relation: "new", planetColor: "#111" });
    expect(fresh.sample).toBeUndefined();
    const older = creatorFromProfile(
      { doc: doc("sam"), createdAt: daysAgo(NEW_FOR_DAYS + 1) },
      NOW,
    );
    expect(older.relation).toBe("stranger");
  });
});

describe("mergeDiscovery", () => {
  const samples = ["maravale", "ariflux"].map(sample);

  it("tops up with samples while there are few real people, never repeating a name", () => {
    const merged = mergeDiscovery([person("sam"), person("MaraVale")], samples);
    expect(merged.map((c) => c.id)).toEqual(["user:sam", "user:MaraVale", "ariflux"]);
  });

  it("never lists yourself", () => {
    const merged = mergeDiscovery([person("sam"), person("lee")], samples, "Sam");
    expect(merged.map((c) => c.profile.username)).not.toContain("sam");
  });

  it("drops the samples once enough real people are discoverable", () => {
    const real = Array.from({ length: SAMPLE_TOP_UP_BELOW }, (_, i) => person(`p${i}`));
    expect(mergeDiscovery(real, samples)).toEqual(real);
  });
});

import { describe, expect, it } from "vitest";
import { createRng, type AvatarDoc } from "@ourspace/core";
import {
  ACCESSORIES,
  BUILDS,
  CHEEKS,
  EYE_STYLES,
  FACIAL_HAIR,
  HAIR_STYLES,
  HELD,
  MOUTHS,
  OUTFITS,
  PATTERNS,
  randomAvatar,
} from "../../../packages/avatar/src/catalog";
import { disposeSculpture, sculpt } from "../../../packages/avatar/src/sculpt";

/** An avatar exactly as it was saved before the clay rework added fields. */
const LEGACY: AvatarDoc = {
  version: 1,
  skin: "#eec1a3",
  hairColor: "#4a342a",
  eyeColor: "#2b2420",
  top: "#57a773",
  bottom: "#3a4a6b",
  shoes: "#26221c",
  hairStyle: "bowl",
  accessory: "none",
};

function drawCalls(doc: AvatarDoc): number {
  const sculpture = sculpt(doc);
  const per = (bone: keyof typeof sculpture) => Object.keys(sculpture[bone]).length;
  // Arms, thighs, shins and feet are drawn twice; the blink lids only for a frame.
  const calls =
    per("head") +
    per("torso") +
    per("held") +
    2 * (per("arm") + per("thigh") + per("shin") + per("foot"));
  disposeSculpture(sculpture);
  return calls;
}

describe("clay avatar", () => {
  it("sculpts an avatar saved before the optional fields existed", () => {
    const sculpture = sculpt(LEGACY);
    expect(sculpture.head.skin).toBeDefined();
    expect(sculpture.head.hair).toBeDefined();
    expect(sculpture.torso.top).toBeDefined();
    for (const bone of Object.values(sculpture)) {
      for (const geometry of Object.values(bone)) {
        const position = geometry.getAttribute("position");
        expect(position.count).toBeGreaterThan(0);
        expect(Number.isFinite(position.getX(0))).toBe(true);
      }
    }
    disposeSculpture(sculpture);
  });

  it("keeps the ids that saved avatars already use", () => {
    const hair = HAIR_STYLES.map((entry) => entry.id);
    const extras = ACCESSORIES.map((entry) => entry.id);
    expect(hair.slice(0, 8)).toEqual([
      "none",
      "buzz",
      "bowl",
      "spiky",
      "ponytail",
      "buns",
      "afro",
      "long",
    ]);
    expect(extras.slice(0, 5)).toEqual(["none", "glasses", "shades", "beret", "headphones"]);
  });

  it("ignores ids it does not know instead of failing", () => {
    const odd = { ...LEGACY, hairStyle: "from-the-future", accessory: "jetpack", build: "giant" };
    expect(() => disposeSculpture(sculpt(odd))).not.toThrow();
  });

  it("sculpts every catalog choice within the draw call budget", () => {
    const fields = {
      hairStyle: HAIR_STYLES,
      accessory: ACCESSORIES,
      build: BUILDS,
      mouth: MOUTHS,
      eyeStyle: EYE_STYLES,
      cheeks: CHEEKS,
      facialHair: FACIAL_HAIR,
      pattern: PATTERNS,
      outfit: OUTFITS,
      held: HELD,
    } as const;
    for (const [field, entries] of Object.entries(fields)) {
      for (const entry of entries) {
        expect(drawCalls({ ...LEGACY, [field]: entry.id })).toBeLessThanOrEqual(34);
      }
    }
  });

  it("makes the same surprise avatar from the same seed", () => {
    expect(randomAvatar(createRng("june"))).toEqual(randomAvatar(createRng("june")));
  });
});

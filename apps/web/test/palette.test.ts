import { describe, expect, it } from "vitest";
import { hexToRgb, rgbToHsl } from "@ourspace/core";
import {
  avatarPalette,
  blendSwatches,
  distinct,
  extractSwatches,
  roomPalette,
} from "../src/art/palette";

/** RGBA pixels: `count` of each color, in order. */
function pixels(...runs: Array<[string, number]>): number[] {
  const out: number[] = [];
  for (const [hex, count] of runs) {
    const [r, g, b] = hexToRgb(hex).map((c) => Math.round(c * 255));
    for (let index = 0; index < count; index++) out.push(r, g, b, 255);
  }
  return out;
}

const lightness = (hex: string) => rgbToHsl(hexToRgb(hex))[2];
const saturation = (hex: string) => rgbToHsl(hexToRgb(hex))[1];
const hue = (hex: string) => rgbToHsl(hexToRgb(hex))[0];
const FALLBACK = { top: "#8a6fc0", hair: "#241f1c" };

describe("extractSwatches", () => {
  it("finds the colors a picture is made of, biggest share first", () => {
    const swatches = extractSwatches(
      pixels(["#f0ece4", 600], ["#af483d", 300], ["#26221c", 100]),
      3,
    );
    expect(swatches.map((s) => s.color)).toEqual(["#f0ece4", "#af483d", "#26221c"]);
    expect(swatches[0].weight).toBeCloseTo(0.6);
  });

  it("is deterministic and skips transparent pixels", () => {
    const data = pixels(["#3a4a6b", 50], ["#e8c84a", 50]);
    data.push(255, 0, 0, 0);
    expect(extractSwatches(data)).toEqual(extractSwatches(data));
    expect(extractSwatches(data).some((s) => s.color === "#ff0000")).toBe(false);
  });

  it("returns nothing for an empty or fully transparent image", () => {
    expect(extractSwatches([])).toEqual([]);
    expect(extractSwatches([0, 0, 0, 0])).toEqual([]);
  });
});

describe("roomPalette", () => {
  const painting = blendSwatches([
    extractSwatches(pixels(["#f0ece4", 500], ["#af483d", 250], ["#26221c", 250])),
  ]);

  it("takes the accent from the work's boldest color", () => {
    const palette = roomPalette(painting, FALLBACK);
    expect(palette.fromArt).toBe(true);
    // Red work, red accent (hue near 6 degrees), bright enough to glow on dark UI.
    expect(Math.min(hue(palette.accent), 360 - hue(palette.accent))).toBeLessThan(20);
    expect(lightness(palette.accent)).toBeGreaterThanOrEqual(0.57);
  });

  it("keeps walls pale and quiet and floors deep, whatever the work", () => {
    const dark = roomPalette(extractSwatches(pixels(["#050505", 900], ["#1a0f2e", 100])), FALLBACK);
    const pastel = roomPalette(
      extractSwatches(pixels(["#fde2f3", 900], ["#c9f2ff", 100])),
      FALLBACK,
    );
    for (const palette of [dark, pastel]) {
      expect(lightness(palette.wall)).toBeGreaterThanOrEqual(0.79);
      expect(saturation(palette.wall)).toBeLessThanOrEqual(0.22);
      expect(lightness(palette.floor)).toBeLessThanOrEqual(0.33);
    }
  });

  it("lets a color the person pinned win the accent", () => {
    const palette = roomPalette(painting, FALLBACK, ["#241f1c", "#2f9e6b"]);
    expect(hue(palette.accent)).toBeGreaterThan(140);
    expect(hue(palette.accent)).toBeLessThan(170);
  });

  it("borrows the avatar's color when the work is all grays", () => {
    const grays = extractSwatches(pixels(["#eeeeee", 500], ["#333333", 500]));
    const palette = roomPalette(grays, FALLBACK);
    expect(Math.abs(hue(palette.accent) - hue(FALLBACK.top))).toBeLessThan(2);
  });

  it("falls back to the avatar when there is no art", () => {
    expect(roomPalette([], FALLBACK)).toEqual(avatarPalette(FALLBACK));
    expect(avatarPalette(FALLBACK).fromArt).toBe(false);
  });
});

describe("distinct", () => {
  it("drops near-duplicates and respects the limit", () => {
    expect(distinct(["#f0ece4", "#eeeae2", "#af483d", "#26221c"], 2)).toEqual([
      "#f0ece4",
      "#af483d",
    ]);
  });
});

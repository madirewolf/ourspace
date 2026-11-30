import { INTERESTS, MAX_INTERESTS } from "./matching";

/**
 * One interests thread through the whole product. The crafts someone picks
 * for their space (visual, music, ...) and the interests circles gather
 * around (painting, making music, ...) describe the same person, so each
 * screen can start from what was already said instead of asking again.
 */
const CRAFT_TO_INTERESTS: Readonly<Record<string, readonly string[]>> = {
  visual: ["painting", "drawing"],
  photography: ["photography"],
  music: ["making-music", "live-music"],
  writing: ["writing", "books"],
  film: ["film"],
  maker: ["pottery", "sewing", "tech"],
};

const KNOWN = new Set(INTERESTS.map((interest) => interest.id));

/** Circle interests suggested from a space's crafts, at most MAX_INTERESTS. */
export function interestsFromCrafts(crafts: readonly string[]): string[] {
  const out: string[] = [];
  for (const craft of crafts) {
    for (const id of CRAFT_TO_INTERESTS[craft] ?? []) {
      if (KNOWN.has(id) && !out.includes(id)) out.push(id);
    }
  }
  return out.slice(0, MAX_INTERESTS);
}

/** The crafts a set of circle interests points at, for wandering by taste. */
export function craftsFromInterests(interests: readonly string[]): string[] {
  const out: string[] = [];
  for (const [craft, ids] of Object.entries(CRAFT_TO_INTERESTS)) {
    if (ids.some((id) => interests.includes(id))) out.push(craft);
  }
  return out;
}

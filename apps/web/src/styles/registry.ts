/**
 * Styles: what everything is made of (colours, type, textures, backdrop,
 * motion feel). A style is a stylesheet named `<id>.style.css`; the Vite
 * plugin in styleScope.ts scopes it to `html[data-style="<id>"]`, so the
 * look swaps by changing one attribute. Templates (room, river, ...) are a
 * separate dial: they decide what surrounds your things, styles decide what
 * it is made of. Structure (the map, title cards, words) never changes.
 */
export type StyleId = "soft" | "doodle" | "night" | "plain";

export interface StyleInfo {
  id: StyleId;
  name: string;
  line: string;
  /** Which living backdrop draws behind pages, if any. */
  backdrop: "soft" | "doodle" | "night" | null;
  /** Offered in the interface. Unfinished styles stay reachable by ?style=. */
  listed: boolean;
}

export const STYLES: Record<StyleId, StyleInfo> = {
  soft: {
    id: "soft",
    name: "Soft things",
    line: "clay, paper and cloth, in stop motion",
    backdrop: "soft",
    listed: true,
  },
  doodle: {
    id: "doodle",
    name: "Doodle",
    line: "ballpoint and highlighter in a notebook margin",
    backdrop: "doodle",
    listed: true,
  },
  // Unlisted until it is rebuilt to redraw everything, 3D included, the way
  // Doodle does. Still reachable with ?style=night.
  night: {
    id: "night",
    name: "Night Garden",
    line: "a moonlit garden of glowing leaves and fireflies",
    backdrop: "night",
    listed: false,
  },
  plain: {
    id: "plain",
    name: "Plain",
    line: "the bare base, quiet and fast",
    backdrop: null,
    listed: false,
  },
};

export const DEFAULT_STYLE: StyleId = "soft";

export function isStyleId(value: unknown): value is StyleId {
  return typeof value === "string" && value in STYLES;
}

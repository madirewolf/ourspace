/**
 * Styles: what everything is made of (colours, type, textures, backdrop,
 * motion feel). A style is a stylesheet named `<id>.style.css`; the Vite
 * plugin in styleScope.ts scopes it to `html[data-style="<id>"]`, so the
 * look swaps by changing one attribute. Templates (room, river, ...) are a
 * separate dial: they decide what surrounds your things, styles decide what
 * it is made of. Structure (the map, title cards, words) never changes.
 */
export type StyleId = "soft" | "plain";

export interface StyleInfo {
  id: StyleId;
  name: string;
  line: string;
  /** Whether the living paper, cloth and mesh backdrop draws behind pages. */
  backdrop: boolean;
  /** Offered in the interface. Unfinished styles stay reachable by ?style=. */
  listed: boolean;
}

export const STYLES: Record<StyleId, StyleInfo> = {
  soft: {
    id: "soft",
    name: "Soft things",
    line: "clay, paper and cloth, in stop motion",
    backdrop: true,
    listed: true,
  },
  plain: {
    id: "plain",
    name: "Plain",
    line: "the bare base, quiet and fast",
    backdrop: false,
    listed: false,
  },
};

export const DEFAULT_STYLE: StyleId = "soft";

export function isStyleId(value: unknown): value is StyleId {
  return typeof value === "string" && value in STYLES;
}

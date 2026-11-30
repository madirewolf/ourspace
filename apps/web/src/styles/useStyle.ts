import { create } from "zustand";
import { DEFAULT_STYLE, isStyleId, STYLES, type StyleId } from "./registry";

/**
 * The style you see the app in (your own app view). Kept on this device.
 * `?style=<id>` in the address previews any style, listed or not, without
 * saving it. A space's own style (what visitors see) comes later, once the
 * space document can hold it.
 */
const KEY = "ourspace-style";

function initialStyle(): StyleId {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("style");
    if (isStyleId(fromUrl)) return fromUrl;
    const saved = window.localStorage.getItem(KEY);
    if (isStyleId(saved)) return saved;
  } catch {
    // Private windows can refuse storage; fall back to the default.
  }
  return DEFAULT_STYLE;
}

interface StyleState {
  style: StyleId;
  setStyle: (style: StyleId) => void;
}

export const useStyle = create<StyleState>((set) => ({
  style: initialStyle(),
  setStyle: (style) => {
    try {
      window.localStorage.setItem(KEY, style);
    } catch {
      // Best effort.
    }
    set({ style });
  },
}));

/** Keeps `<html data-style>` in step with the chosen style. */
export function installStyle() {
  const apply = (style: StyleId) => {
    document.documentElement.dataset.style = style;
  };
  apply(useStyle.getState().style);
  useStyle.subscribe((state) => apply(state.style));
}

export function useStyleInfo() {
  return STYLES[useStyle((s) => s.style)];
}

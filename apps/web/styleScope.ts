import postcss from "postcss";
import type { Plugin } from "vite";

/**
 * Styles are swappable layers (see src/styles). A style's stylesheet is
 * written like any other CSS, and this plugin scopes every rule in it to
 * `html[data-style="<id>"]` at build time, so switching the attribute swaps
 * the whole look without a reload.
 *
 * `:where()` keeps each rule's specificity exactly what it was, so the
 * cascade between a style and the base stylesheet does not change.
 */
export function scopeSelector(selector: string, styleId: string): string {
  const s = selector.trim();
  const on = `:where([data-style="${styleId}"])`;
  if (s.startsWith(":root")) return `:root${on}${s.slice(5)}`;
  if (/^html(?![\w-])/.test(s)) return `html${on}${s.slice(4)}`;
  if (s.startsWith("::")) return `html${on}${s}`;
  return `:where(html[data-style="${styleId}"]) ${s}`;
}

export function scopeCss(css: string, styleId: string): string {
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    const parent = rule.parent;
    if (parent?.type === "atrule" && /keyframes$/i.test((parent as postcss.AtRule).name)) return;
    rule.selectors = rule.selectors.map((selector) => scopeSelector(selector, styleId));
  });
  return root.toString();
}

/** Scope files named `<id>.style.css` to the style `<id>`. */
export function styleScope(): Plugin {
  return {
    name: "ourspace-style-scope",
    enforce: "pre",
    transform(code, id) {
      const match = /([a-z0-9-]+)\.style\.css$/.exec(id.split("?")[0] ?? "");
      if (!match?.[1]) return null;
      return { code: scopeCss(code, match[1]), map: null };
    },
  };
}

/**
 * Per-person link previews. When someone pastes ourspace.app/@name into a
 * chat app, the preview should show that person's name, words and work,
 * not the generic site card. The host's middleware (middleware.ts at the
 * repository root) looks the person up and calls these pure helpers to
 * rewrite the <head> of index.html. No tracking: nothing is logged or stored.
 */

export interface PreviewPerson {
  username: string;
  name: string;
  about: string;
  modules: unknown;
}

/** /@name, /@name/room/x, /@name/sound/x -> "name" (lowercased), else null. */
export function usernameFromPath(pathname: string): string | null {
  const match = /^\/@([A-Za-z0-9_]{3,20})(?:\/|$)/.exec(pathname);
  return match?.[1] ? match[1].toLowerCase() : null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/**
 * The first uploaded picture in their space (photos first, then moodboard
 * images). Only https URLs count: inline data never leaves the browser.
 */
export function previewImage(modules: unknown): string | null {
  if (!Array.isArray(modules)) return null;
  const pick = (kind: string, test: (item: Record<string, unknown>) => boolean) => {
    for (const module of modules as Record<string, unknown>[]) {
      if (module?.kind !== kind || !Array.isArray(module.items)) continue;
      for (const item of module.items as Record<string, unknown>[]) {
        if (test(item) && typeof item.src === "string" && item.src.startsWith("https://")) {
          return item.src;
        }
      }
    }
    return null;
  };
  return pick("photos", () => true) ?? pick("moodboard", (item) => item.kind === "image");
}

/** index.html with its title, description and preview tags made personal. */
export function personalizeHtml(html: string, person: PreviewPerson, pageUrl: string): string {
  const title = escapeHtml(`${clip(person.name, 60)} (@${person.username}) on ourspace`);
  const description = escapeHtml(
    clip(person.about, 180) || `Visit ${clip(person.name, 60)}'s space on ourspace.`,
  );
  const image = previewImage(person.modules);
  const url = escapeHtml(pageUrl);

  const replaced = html
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(
      /\s*<meta\s+(?:name|property)="(?:description|og:[a-z_:]+|twitter:[a-z_:]+)"[^>]*>/g,
      "",
    );

  const tags = [
    `<meta name="description" content="${description}" />`,
    `<meta property="og:site_name" content="ourspace" />`,
    `<meta property="og:type" content="profile" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="profile:username" content="${escapeHtml(person.username)}" />`,
    ...(image
      ? [
          `<meta property="og:image" content="${escapeHtml(image)}" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
          `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
        ]
      : [`<meta name="twitter:card" content="summary" />`]),
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
  ];
  return replaced.replace("</head>", `    ${tags.join("\n    ")}\n  </head>`);
}

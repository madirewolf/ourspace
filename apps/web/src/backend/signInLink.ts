const LINK_TYPES = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const;
export type LinkType = (typeof LINK_TYPES)[number];

/**
 * Pulls the one-time token and its kind out of a pasted sign-in link. Mail
 * apps sometimes wrap links in their own redirect (the real link then sits
 * encoded inside), so this looks through the decoded text. Pure, for tests.
 */
export function parseSignInLink(link: string): { tokenHash: string | null; type: LinkType } {
  let text = link.replace(/&amp;/g, "&");
  for (let i = 0; i < 2; i++) {
    try {
      text = decodeURIComponent(text);
    } catch {
      break;
    }
  }
  const tokenHash = /[?&]token(?:_hash)?=([^&#\s]+)/.exec(text)?.[1] ?? null;
  const raw = /[?&]type=([^&#\s]+)/.exec(text)?.[1] ?? "";
  const type = (LINK_TYPES as readonly string[]).includes(raw) ? (raw as LinkType) : "email";
  return { tokenHash, type };
}

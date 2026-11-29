/** Handle rules, mirrored by the check constraint on public.profiles.username. */
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

/** Lowercase and strip a typed handle down to what the database accepts. */
export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .slice(0, 20);
}

export function usernameProblem(username: string): string | null {
  if (username.length < 3) return "Usernames need at least 3 characters.";
  if (!USERNAME_PATTERN.test(username)) {
    return "Use lowercase letters, numbers and underscores (3 to 20).";
  }
  return null;
}

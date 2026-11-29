import type { DiscoveryCreator } from "../discovery/catalog";
import type { PublicProfile } from "../backend/profiles";

/** Below this many real people, discovery also shows the sample creators. */
export const SAMPLE_TOP_UP_BELOW = 6;
/** Joined within this many days: shown under the "new" filter. */
export const NEW_FOR_DAYS = 21;

/** Wraps a real person's profile in the discovery card shape. */
export function creatorFromProfile(
  { doc, createdAt }: PublicProfile,
  now = Date.now(),
): DiscoveryCreator {
  const fresh = (now - Date.parse(createdAt)) / 86_400_000 <= NEW_FOR_DAYS;
  return {
    id: `user:${doc.username}`,
    profile: doc,
    relation: fresh ? "new" : "stranger",
    vibe: "their own corner",
    signal: fresh ? "new on ourspace" : "on ourspace",
    planetColor: doc.avatar.top,
    planetAccent: doc.avatar.bottom,
  };
}

/**
 * Real people first (never yourself), then the samples while ourspace is
 * still small, without repeating a username.
 */
export function mergeDiscovery(
  real: readonly DiscoveryCreator[],
  samples: readonly DiscoveryCreator[],
  ownUsername?: string,
): DiscoveryCreator[] {
  const own = ownUsername?.toLowerCase();
  const people = real.filter((c) => c.profile.username.toLowerCase() !== own);
  if (people.length >= SAMPLE_TOP_UP_BELOW) return people;
  const taken = new Set(people.map((c) => c.profile.username.toLowerCase()));
  if (own) taken.add(own);
  return [...people, ...samples.filter((c) => !taken.has(c.profile.username.toLowerCase()))];
}

import { useEffect, useState } from "react";
import { getCreatorByUsername, type DiscoveryCreator } from "../discovery/catalog";

/**
 * The public directory: how the app finds other people's spaces.
 *
 * Today it reads the sample creators bundled with the app. When the accounts
 * backend lands, replace the body of `fetchProfile` with a request for the
 * public profile row by username; screens only use this module, so nothing
 * else has to change.
 */

async function fetchProfile(username: string): Promise<DiscoveryCreator | null> {
  return getCreatorByUsername(username) ?? null;
}

/** Synchronous answer when the profile is already known, to avoid a loading flash. */
function cachedProfile(username: string): DiscoveryCreator | null {
  return getCreatorByUsername(username) ?? null;
}

export type ProfileLookup =
  { status: "loading" } | { status: "found"; creator: DiscoveryCreator } | { status: "missing" };

export function usePublicProfile(username: string): ProfileLookup {
  const [fetched, setFetched] = useState<{ username: string; lookup: ProfileLookup } | null>(null);
  const cached = cachedProfile(username);

  useEffect(() => {
    if (cached) return;
    let cancelled = false;
    fetchProfile(username).then(
      (creator) => {
        if (cancelled) return;
        setFetched({
          username,
          lookup: creator ? { status: "found", creator } : { status: "missing" },
        });
      },
      () => {
        if (!cancelled) setFetched({ username, lookup: { status: "missing" } });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [cached, username]);

  if (cached) return { status: "found", creator: cached };
  if (fetched?.username === username) return fetched.lookup;
  return { status: "loading" };
}

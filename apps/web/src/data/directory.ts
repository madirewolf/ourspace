import { useEffect, useMemo, useState } from "react";
import {
  DISCOVERY_CREATORS,
  getCreatorByUsername,
  type DiscoveryCreator,
} from "../discovery/catalog";
import { fetchPublicProfile, listDiscoverableProfiles } from "../backend/profiles";
import { cloudEnabled } from "../backend/client";
import { useSession } from "../backend/session";
import { creatorFromProfile, mergeDiscovery } from "./discoveryList";

export { setFollowing } from "../backend/follows";

/**
 * The public directory: how the app finds other people's spaces.
 *
 * The sample creators bundled with the app answer first; everyone else is
 * looked up in the public profiles table when the cloud is configured.
 * Discovery lists real people who chose to be discoverable, topped up with
 * the samples while ourspace is still small. Screens only use this module.
 */

/** How many real people one discovery visit loads. */
const DISCOVERY_PAGE = 60;

/** Real people seen this session, so opening one from discovery is instant. */
const seen = new Map<string, DiscoveryCreator>();

function remember(creator: DiscoveryCreator): DiscoveryCreator {
  seen.set(creator.profile.username.toLowerCase(), creator);
  return creator;
}

async function fetchProfile(username: string): Promise<DiscoveryCreator | null> {
  const sample = getCreatorByUsername(username);
  if (sample) return sample;
  if (!cloudEnabled) return null;
  const profile = await fetchPublicProfile(username);
  return profile ? remember(creatorFromProfile(profile)) : null;
}

/** Synchronous answer when the profile is already known, to avoid a loading flash. */
function cachedProfile(username: string): DiscoveryCreator | null {
  return getCreatorByUsername(username) ?? seen.get(username.toLowerCase()) ?? null;
}

/**
 * Everyone discovery can show. Starts with the samples (instant, offline)
 * and swaps in real people once they arrive.
 */
export function useDiscoveryPeople(ownUsername: string | undefined): DiscoveryCreator[] {
  const userId = useSession((s) => s.userId);
  const [real, setReal] = useState<DiscoveryCreator[]>([]);

  useEffect(() => {
    if (!cloudEnabled) return;
    let cancelled = false;
    listDiscoverableProfiles(DISCOVERY_PAGE, userId).then(
      (rows) => {
        if (cancelled) return;
        const now = Date.now();
        setReal(rows.map((row) => remember(creatorFromProfile(row, now))));
      },
      () => {
        // Offline: the samples keep discovery usable.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return useMemo(() => mergeDiscovery(real, DISCOVERY_CREATORS, ownUsername), [real, ownUsername]);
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

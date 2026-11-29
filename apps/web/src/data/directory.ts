import { useEffect, useState } from "react";
import type { ProfileDoc } from "@ourspace/core";
import { getCreatorByUsername, type DiscoveryCreator } from "../discovery/catalog";
import { fetchPublicProfile } from "../backend/profiles";
import { cloudEnabled } from "../backend/client";

/**
 * The public directory: how the app finds other people's spaces.
 *
 * The sample creators bundled with the app answer first; everyone else is
 * looked up in the public profiles table when the cloud is configured.
 * Screens only use this module.
 */

/** Wraps a real person's profile in the discovery card shape. */
function creatorFromProfile(profile: ProfileDoc): DiscoveryCreator {
  return {
    id: `user:${profile.username}`,
    profile,
    relation: "stranger",
    vibe: "their own corner",
    signal: "on ourspace",
    planetColor: profile.avatar.top,
    planetAccent: profile.avatar.bottom,
  };
}

async function fetchProfile(username: string): Promise<DiscoveryCreator | null> {
  const sample = getCreatorByUsername(username);
  if (sample) return sample;
  if (!cloudEnabled) return null;
  const profile = await fetchPublicProfile(username);
  return profile ? creatorFromProfile(profile) : null;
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

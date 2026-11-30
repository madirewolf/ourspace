import type { Screen } from "./store";

/**
 * URL <-> Screen mapping. Pure so it can be unit tested.
 *
 *   /                          your own space (or the account gateway)
 *   /discover                  the discovery orbit
 *   /circles                   your friend circle
 *   /@username                 a person's space (yours if it is your username)
 *   /@username/room/:moduleId  their walkable photo gallery
 *   /@username/sound/:moduleId their sound room
 *   /watch                     Watch: videos from your own choices
 *   /watch/:topic              one topic, newest first (also "topics", "saved")
 *   /reels...                  the old address for the same screens
 */

const USERNAME = /^[a-z0-9_.-]{1,40}$/;

export function normalizeUsername(raw: string): string | null {
  let value: string;
  try {
    value = decodeURIComponent(raw);
  } catch {
    return null;
  }
  value = value.toLowerCase();
  return USERNAME.test(value) ? value : null;
}

export function profilePath(username: string): string {
  return `/@${encodeURIComponent(username)}`;
}

export function screenToPath(screen: Screen, ownUsername: string | null): string {
  switch (screen.name) {
    case "profile":
      return ownUsername ? profilePath(ownUsername) : "/";
    case "discovery":
      return "/discover";
    case "circles":
      return "/circles";
    case "gallery":
      return ownUsername
        ? `${profilePath(ownUsername)}/room/${encodeURIComponent(screen.moduleId)}`
        : "/";
    case "rave":
      return ownUsername
        ? `${profilePath(ownUsername)}/sound/${encodeURIComponent(screen.moduleId)}`
        : "/";
    case "visitor":
      return profilePath(screen.username);
    case "visitorGallery":
      return `${profilePath(screen.username)}/room/${encodeURIComponent(screen.moduleId)}`;
    case "visitorRave":
      return `${profilePath(screen.username)}/sound/${encodeURIComponent(screen.moduleId)}`;
    case "reels":
      return screen.topic ? `/watch/${encodeURIComponent(screen.topic)}` : "/watch";
  }
}

/** Returns null for paths the app does not know, so the caller can fall back. */
export function pathToScreen(pathname: string, ownUsername: string | null): Screen | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return { name: "profile" };
  if (parts.length === 1 && parts[0] === "discover") return { name: "discovery" };
  if (parts[0] === "watch" || parts[0] === "reels") {
    if (parts.length === 1) return { name: "reels" };
    const topic = parts.length === 2 ? normalizeUsername(parts[1] ?? "") : null;
    return topic ? { name: "reels", topic } : null;
  }
  if (parts.length === 1 && parts[0] === "circles") return { name: "circles" };

  const head = parts[0] ?? "";
  if (!head.startsWith("@")) return null;
  const username = normalizeUsername(head.slice(1));
  if (!username) return null;
  const own = ownUsername !== null && username === ownUsername.toLowerCase();

  if (parts.length === 1) return own ? { name: "profile" } : { name: "visitor", username };
  if (parts.length === 3) {
    let moduleId: string;
    try {
      moduleId = decodeURIComponent(parts[2] ?? "");
    } catch {
      return null;
    }
    if (!moduleId) return null;
    if (parts[1] === "room") {
      return own ? { name: "gallery", moduleId } : { name: "visitorGallery", username, moduleId };
    }
    if (parts[1] === "sound") {
      return own ? { name: "rave", moduleId } : { name: "visitorRave", username, moduleId };
    }
  }
  return null;
}

/** Screens a signed-out visitor (someone who followed a shared link) may see. */
export function isPublicScreen(
  screen: Screen,
): screen is Extract<Screen, { name: "visitor" | "visitorGallery" | "visitorRave" }> {
  return (
    screen.name === "visitor" || screen.name === "visitorGallery" || screen.name === "visitorRave"
  );
}

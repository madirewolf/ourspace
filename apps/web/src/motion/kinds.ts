import type { Screen } from "../store";

/**
 * How one screen hands over to the next. Everything is paper:
 *
 *   fade     the next page is pulled across like a torn sheet (going forward)
 *   back     the same tear, run the other way (browser back)
 *   crumple  the page is balled up and tossed aside to reveal a 3D room
 *   unfold   a paper ball lands and opens flat (coming back out of a room)
 *   orbit    the page is folded into a paper plane and thrown (into discovery)
 *   flip     the page is turned over like a sheet (room view and read view)
 */
export type TransitionKind = "fade" | "back" | "crumple" | "unfold" | "orbit" | "flip";

const ROOMS: ReadonlySet<Screen["name"]> = new Set([
  "gallery",
  "rave",
  "discovery",
  "visitorGallery",
  "visitorRave",
]);

/** Full-screen 3D scenes, as opposed to flat paper pages. */
export function isRoom(screen: Screen): boolean {
  return ROOMS.has(screen.name);
}

/**
 * Picks the transition for a screen change. Pure, so it is unit tested.
 * `back` is true when the change came from the browser's back or forward button.
 */
export function inferTransition(from: Screen, to: Screen, back = false): TransitionKind {
  const fromRoom = isRoom(from);
  const toRoom = isRoom(to);
  if (!fromRoom && toRoom) return "crumple";
  if (fromRoom && !toRoom) return "unfold";
  return back ? "back" : "fade";
}

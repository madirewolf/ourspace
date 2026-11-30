import type { Screen } from "../store";

/** Where each screen sits on the map. Pure, so it can be unit tested. */

export type Place = "home" | "wander" | "circles";

export const PLACES: { id: Place; label: string; line: string; screen: Screen }[] = [
  { id: "home", label: "Home", line: "your space", screen: { name: "profile" } },
  { id: "wander", label: "Wander", line: "other people's spaces", screen: { name: "discovery" } },
  { id: "circles", label: "Circles", line: "small groups, real life", screen: { name: "circles" } },
];

export function placeOf(screen: Screen): Place | null {
  switch (screen.name) {
    case "profile":
    case "gallery":
    case "rave":
      return "home";
    case "discovery":
    case "visitor":
    case "visitorGallery":
    case "visitorRave":
      return "wander";
    case "circles":
      return "circles";
  }
}

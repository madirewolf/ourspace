import type { Screen } from "../store";

/**
 * The words on the stop motion title card that greets you when you arrive
 * somewhere. Pure, so it can be unit tested. Uses the word list in AGENTS.md.
 */
export interface TitleContext {
  /** The noun of your own space's template: "room", "river", "planet". */
  ownNoun: string;
  /** Looks up one of your own sections by id. */
  sectionTitle: (moduleId: string) => string | undefined;
}

export interface TitleCardText {
  kicker: string;
  title: string;
}

export function titleFor(screen: Screen, ctx: TitleContext): TitleCardText {
  switch (screen.name) {
    case "profile":
      return { kicker: "home", title: `your ${ctx.ownNoun}` };
    case "gallery":
      return {
        kicker: "home · gallery",
        title: ctx.sectionTitle(screen.moduleId) ?? "your gallery",
      };
    case "rave":
      return {
        kicker: "home · sound room",
        title: ctx.sectionTitle(screen.moduleId) ?? "your sound room",
      };
    case "discovery":
      return { kicker: "wander", title: "other people's spaces" };
    case "circles":
      return { kicker: "circles", title: "small groups, real life" };
    case "visitor":
      return { kicker: "wander", title: `@${screen.username}'s space` };
    case "visitorGallery":
      return { kicker: "wander · gallery", title: `@${screen.username}'s gallery` };
    case "visitorRave":
      return { kicker: "wander · sound room", title: `@${screen.username}'s sound room` };
  }
}

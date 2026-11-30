import type { ModuleKind, WorldTemplateId } from "@ourspace/core";

/**
 * The profile worlds a person can choose from. Each one stages the same
 * profile (works, sounds, moodboards, writing) in its own place. Adding a
 * world means: an entry here, a scene component in scenes.ts, and nothing
 * else; the name, about, chips and detail sheet around it are shared.
 */
export interface WorldTemplate {
  id: WorldTemplateId;
  /** Shown in the picker. */
  name: string;
  /** One line for the picker. */
  line: string;
  /** A tiny mark for the picker tile. */
  mark: string;
  /** What the world is, for "back to the …" and labels: "room", "river". */
  noun: string;
  /** What each module becomes here, plural: "things", "islands". */
  places: string;
  /** Shown when the profile has no modules yet. */
  empty: string;
  /** The small label over a module's detail sheet. */
  sheetLabel: Record<ModuleKind, string>;
  /** Most modules a world stages at once; the rest stay on the page below. */
  maxPlaces: number;
}

export const WORLD_TEMPLATES: Record<WorldTemplateId, WorldTemplate> = {
  room: {
    id: "room",
    name: "Room",
    line: "A little clay room. Your work hangs on the walls.",
    mark: "▦",
    noun: "room",
    places: "Things in this room",
    empty: "This room is still moving in.",
    sheetLabel: {
      photos: "WORKS ON THE WALL",
      music: "ON THE RECORD PLAYER",
      moodboard: "PINNED UP",
      text: "ON THE DESK",
    },
    maxPlaces: 7,
  },
  river: {
    id: "river",
    name: "River",
    line: "You row visitors downstream and point out each island.",
    mark: "≋",
    noun: "river",
    places: "Islands on this river",
    empty: "The river is still quiet. No islands yet.",
    sheetLabel: {
      photos: "AN ISLAND OF WORK",
      music: "AN ISLAND THAT HUMS",
      moodboard: "AN ISLAND OF PINNED THINGS",
      text: "THE LIGHTHOUSE NOTE",
    },
    maxPlaces: 14,
  },
  planet: {
    id: "planet",
    name: "Planet",
    line: "A small planet. Each continent is one part of you.",
    mark: "◍",
    noun: "planet",
    places: "Continents on this planet",
    empty: "This planet is still cooling. No continents yet.",
    sheetLabel: {
      photos: "A CONTINENT OF WORK",
      music: "A CONTINENT THAT HUMS",
      moodboard: "A CONTINENT OF PINNED THINGS",
      text: "A CONTINENT OF WORDS",
    },
    maxPlaces: 14,
  },
};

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
  train: {
    id: "train",
    name: "Train ride",
    line: "Each carriage holds one part of you, with your world rolling past the windows.",
    mark: "⊟",
    noun: "train",
    places: "Carriages on this train",
    empty: "The train is still in the yard.",
    sheetLabel: {
      photos: "THE GALLERY CARRIAGE",
      music: "THE MUSIC CARRIAGE",
      moodboard: "THE SCRAPBOOK CARRIAGE",
      text: "THE READING CARRIAGE",
    },
    maxPlaces: 14,
  },
  treehouse: {
    id: "treehouse",
    name: "Treehouse",
    line: "Climb up through the floors, one per part of you, with rope bridges between.",
    mark: "⌂",
    noun: "treehouse",
    places: "Floors of this treehouse",
    empty: "The treehouse is still being built.",
    sheetLabel: {
      photos: "A FLOOR OF WORK",
      music: "A FLOOR THAT HUMS",
      moodboard: "A FLOOR OF PINNED THINGS",
      text: "THE READING NOOK",
    },
    maxPlaces: 14,
  },
  market: {
    id: "market",
    name: "Night market",
    line: "Wander lantern-lit stalls, each one selling a piece of you.",
    mark: "✶",
    noun: "market",
    places: "Stalls at this market",
    empty: "The stalls are still setting up.",
    sheetLabel: {
      photos: "A STALL OF WORK",
      music: "A STALL OF SOUNDS",
      moodboard: "A STALL OF PINNED THINGS",
      text: "A STALL OF WORDS",
    },
    maxPlaces: 14,
  },
  balloon: {
    id: "balloon",
    name: "Hot air balloon",
    line: "Drift over a patchwork quilt and dip down into each field.",
    mark: "◓",
    noun: "sky",
    places: "Fields below the balloon",
    empty: "The fields are still being sewn.",
    sheetLabel: {
      photos: "A FIELD OF WORK",
      music: "A FIELD THAT HUMS",
      moodboard: "A FIELD OF PINNED THINGS",
      text: "A FIELD OF WORDS",
    },
    maxPlaces: 14,
  },
  dive: {
    id: "dive",
    name: "Aquarium dive",
    line: "Sink through the depths. The deeper you go, the more personal.",
    mark: "◒",
    noun: "water",
    places: "Depths of this dive",
    empty: "The water is still clear. Nothing down here yet.",
    sheetLabel: {
      photos: "A SHELF OF WORK",
      music: "A SHELF THAT HUMS",
      moodboard: "A SHELF OF PINNED THINGS",
      text: "A SHELF OF WORDS",
    },
    maxPlaces: 14,
  },
  book: {
    id: "book",
    name: "Pop-up book",
    line: "Turn giant pages. Each spread unfolds into a little scene.",
    mark: "▤",
    noun: "book",
    places: "Pages of this book",
    empty: "The pages are still blank.",
    sheetLabel: {
      photos: "A PAGE OF WORK",
      music: "A PAGE THAT HUMS",
      moodboard: "A PAGE OF PINNED THINGS",
      text: "A PAGE OF WORDS",
    },
    maxPlaces: 14,
  },
  stars: {
    id: "stars",
    name: "Constellation",
    line: "Connect the stars. Each one you reach reveals a part of you.",
    mark: "✧",
    noun: "sky",
    places: "Stars in this constellation",
    empty: "The sky is still dark. No stars yet.",
    sheetLabel: {
      photos: "A STAR OF WORK",
      music: "A STAR THAT HUMS",
      moodboard: "A STAR OF PINNED THINGS",
      text: "A STAR OF WORDS",
    },
    maxPlaces: 14,
  },
};
